import { observeAt } from '../astronomy/observation'
import { environment, type Environment } from '../simulation/visibility/environment'
import type { FlightObserver } from '../simulation/flights/observer'
import { sampleFlash, type SurfaceBeam } from '../simulation/illumination'
import { scatterAt } from './flashPlot'
import {
  readStar,
  starDirection,
  type PerceptionState,
  type PerceptionHistory,
  type PerceptionSettings,
  type Star,
  type StarTarget,
} from '../simulation/perception'
import { terrainBlocks, type Terrain } from './terrain'
import type { Recovery } from './useRecovery'
import type { FlightInspection } from './useFlightInspection'
import { magnitude, significant } from './measurements'

export const eyeMetrics = {
  loss: ['Sensitivity loss', 'mag', 'Combined', 'Fast', 'Slow'],
  limit: ['Gaze limit', 'mag', 'Effective', 'Contrast', 'Baseline'],
  margin: ['Star margin', 'mag', 'Effective', 'Contrast', 'Baseline'],
  light: ['Illuminance at eye', 'µlx', 'Direct', 'Sky'],
  dose: ['Exposure', 'µlx·s', 'Combined', 'Direct', 'Sky'],
  glare: ['At gaze', 'µcd/m²', 'Veil', 'Sky flash'],
} as const
export type EyeMetric = keyof typeof eyeMetrics

export function eyeValue(v: number, digits = 3) {
  return significant(v, digits)
}
export function signed(v: number) {
  return v === 0 ? '+0.000' : magnitude(v, 3)
}
export function ageLabel(ms: number) {
  const sign = ms < 0 ? '−' : '+'
  const t = Math.abs(ms) / 1000
  if (t < 60) return sign + t.toFixed(3) + ' s'
  const s = Math.round(t)
  return sign + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export function eyeValues(metric: Exclude<EyeMetric, 'margin'>, v: PerceptionState): number[] {
  switch (metric) {
    case 'loss':
      return [v.deficitMag, v.fastMag, v.slowMag]
    case 'limit':
      return [v.effectiveLimitMag, v.contrastLimitMag, v.baselineLimitMag]
    case 'light':
      return [v.directLux * 1e6, v.scatteredLux * 1e6]
    case 'dose':
      return [v.exposureLuxS * 1e6, v.accumulatedDirectLuxS * 1e6, v.accumulatedSkyLuxS * 1e6]
    case 'glare':
      return [v.glareCdM2 * 1e6, v.scatterCdM2 * 1e6]
  }
}

// Single-target graph. Compute the sky at the displayed second, independent
// of pan and zoom. Avoid catalog-wide queries for each point of the chart.
type PlotFlight = Pick<FlightInspection, 'start' | 'stop' | 'thermal' | 'shower'> & {
  appearance: Pick<FlightInspection['appearance'], 'illumination'>
}
interface PlotStudy {
  history: PerceptionHistory | null
  observer: FlightObserver | null
  configured: PerceptionSettings
  environment: Environment | null
  star: Star | null
  target: StarTarget
}
type Blocked = (d: Parameters<typeof terrainBlocks>[1]) => boolean
function marginSampler(ui: PlotFlight, study: PlotStudy, blocked: Blocked) {
  const observer = study.observer!,
    solution = ui.thermal!,
    setting = study.configured
  const peak = study.environment!,
    flash = ui.appearance.illumination
  const { conditions } = peak,
    { site } = peak.sky
  const star = study.star,
    target = study.target
  let tick = -Infinity,
    env = peak
  return (v: PerceptionState) => {
    const t = Math.floor(v.utcMs / 1000) * 1000
    if (t !== tick) {
      tick = t
      env = environment(observeAt({ epochUtcMs: t, site }, 0, ui.shower), conditions)
    }
    const beams: SurfaceBeam[] = []
    const sources =
      v.utcMs >= solution.onsetMs && v.utcMs <= solution.endMs
        ? sampleFlash(
            solution,
            v.utcMs,
            observer,
            flash,
            conditions.extinction,
            undefined,
            null,
            blocked,
            (b) => beams.push(b),
            env.clouds?.optics.beam,
          ).sources
        : []
    const scatter = star
      ? scatterAt(
          sources,
          starDirection(star, env),
          flash,
          conditions.extinction,
          site.elevationM,
          v.utcMs,
          env.clouds,
        )
      : v.scatterCdM2
    const r = readStar(star, target, env, setting, v, scatter, beams, blocked)
    return r.blocked
      ? []
      : [r.marginMag, r.contrastLimitMag - r.magnitude, r.baselineLimitMag - r.magnitude]
  }
}

export function recoveryChart(
  ui: PlotFlight,
  study: PlotStudy,
  terrain: Terrain,
  metric: EyeMetric,
) {
  const task = recoveryChartSteps(ui, study, (d) => terrainBlocks(terrain, d), metric)
  let step = task.next()
  while (!step.done) step = task.next()
  return step.value
}

export function* recoveryChartSteps(
  ui: PlotFlight,
  study: PlotStudy,
  blocked: Blocked,
  metric: EyeMetric,
) {
  const history = study.history!
  const lo = ui.start,
    hi = ui.stop,
    span = hi - lo
  // Reuse this exact sampler for the chart's cursor, including terrain masking.
  const valuesAt =
    metric === 'margin'
      ? marginSampler(ui, study, blocked)
      : (v: PerceptionState) => eyeValues(metric, v)
  // Preserve narrow peaks and discontinuities even on a several-minute axis.
  const times = new Set([
    lo,
    hi,
    history.endMs + 0.01,
    history.peakExposureMs,
    history.peakDeficitMs,
    ui.thermal!.peakMs,
  ])
  const stride = Math.max(1, Math.ceil(history.times.length / 560))
  for (let i = 0; i < history.times.length; i += stride) times.add(history.times[i]!)
  for (const branch of ui.thermal!.system?.branches ?? []) {
    times.add(branch.startMs)
    times.add(branch.peakMs)
    times.add(branch.endMs)
  }
  times.add(history.endMs)
  if (history.recoveredMs) times.add(history.recoveredMs)
  for (let i = 0; i <= 240; i++) times.add(history.endMs + (hi - history.endMs) * (i / 240) ** 2)
  const ordered = Array.from(times)
    .filter((t) => t >= lo && t <= hi)
    .sort((a, b) => a - b)
  const values: { x: number; y: number[] }[] = []
  for (const t of ordered) {
    const v = history.sample(t)
    values.push({ x: (t - lo) / span, y: valuesAt(v) })
    if (metric === 'margin') yield
  }
  const range = values.flatMap((p) => p.y)
  let min = metric === 'limit' ? Infinity : 0,
    max = metric === 'limit' ? -Infinity : 0
  for (const n of range) {
    min = Math.min(n, min)
    max = Math.max(n, max)
  }
  if (max - min < 0.000001) {
    max += metric === 'loss' ? 0.05 : 1
  }
  const height = max - min
  const y = (value: number) => 94 - (88 * (value - min)) / height
  const paths = eyeMetrics[metric].slice(2).map((name, index) => {
    let path = '',
      join = false
    for (const p of values) {
      const n = p.y[index]
      if (n === undefined) {
        join = false
        continue
      }
      path += (join ? 'L' : 'M') + (p.x * 1000).toFixed(3) + ' ' + y(n).toFixed(2)
      join = true
    }
    return { name, path }
  })
  return { paths, min, max, zero: y(0), empty: !range.length, valuesAt }
}

export type TargetCrossing =
  { kind: 'already' | 'recovered'; utcMs: number } | { kind: 'blocked' | 'none'; utcMs: null }

/** First post-flight crossing for this target. Solve separately within
 * each stellar snapshot so a step at a UTC second isn't smoothed away. */
export function targetCrossing(
  ui: FlightInspection,
  study: Recovery,
  terrain: Terrain,
): TargetCrossing {
  const history = study.history!
  const read = marginSampler(ui, study, (d) => terrainBlocks(terrain, d))
  const at = (ms: number) => read(history.sample(ms))[0]
  const start = history.endMs + 0.001,
    stop = history.endMs + 600_000
  let t = start
  while (t < stop) {
    const first = at(t)
    // No direction can be sampled behind terrain, below the horizon or
    // behind the solar/lunar disk. A later crossing is unknown in that case.
    if (first === undefined) return { kind: 'blocked', utcMs: null }
    if (first >= 0) return { kind: t === start ? 'already' : 'recovered', utcMs: t }
    let a = t,
      b = Math.min(stop, Math.floor(t / 1000) * 1000 + 999.999)
    const end = b > a ? at(b) : first
    if (end === undefined) return { kind: 'blocked', utcMs: null }
    if (b > a && end >= 0) {
      while (b - a > 0.5) {
        const mid = (a + b) / 2
        const margin = at(mid)
        if (margin === undefined) return { kind: 'blocked', utcMs: null }
        if (margin >= 0) b = mid
        else a = mid
      }
      return { kind: 'recovered', utcMs: b }
    }
    t = (Math.floor(t / 1000) + 1) * 1000
  }
  return { kind: 'none', utcMs: null }
}
