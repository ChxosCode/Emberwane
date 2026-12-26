import { DEG, horizontalToEnu, type Horizontal } from '../astronomy/frames'
import { dot } from '../astronomy/vector'
import type { FlightObserver } from '../simulation/flights/observer'
import {
  fastScatter,
  sampleFlash,
  type FlashSettings,
  type FlashSource,
} from '../simulation/illumination'
import type { CloudContext } from '../simulation/clouds/environment'
import type { FlightSolution } from '../simulation/solutions'
import { luminance } from '../simulation/visibility/environment'
import { plotTimes, type PlotSeries } from './plot'
import { createSurfaceProbe, type SurfaceReference } from './surfacePlot'
import { terrainBlocks, type Terrain } from './terrain'
import { wrap, type View } from './view'

export const skyMetrics = {
  scattered: ['Scattered light at probe', 'µcd/m²', 'Probe'],
  normalLux: ['Direct illuminance', 'µlx', 'Direct'],
  horizontalLux: ['Horizontal illuminance', 'µlx', 'Ground'],
} as const
export const surfaceMetrics = {
  surfaceDirect: ['Direct on surface', 'µlx', 'Beam'],
  surfaceSky: ['Scattered on surface', 'µlx', 'Sky fill'],
  surfaceAdded: ['Added illuminance', 'µlx', 'Added'],
  surfaceTotal: ['Total illuminance', 'µlx', 'Total'],
  surfaceReflected: ['Added reflected luminance', 'µcd/m²', 'Reflected'],
} as const
export const flashMetrics = { ...skyMetrics, ...surfaceMetrics }
export type SurfaceMetric = keyof typeof surfaceMetrics
export type FlashMetric = keyof typeof flashMetrics
export type FlashGraph = ReturnType<typeof createFlashGraph>

export function isSurfaceMetric(metric: FlashMetric | null): metric is SurfaceMetric {
  return metric !== null && Object.hasOwn(surfaceMetrics, metric)
}

const surfaceField = {
  surfaceDirect: 'directLux',
  surfaceSky: 'scatteredLux',
  surfaceAdded: 'addedLux',
  surfaceTotal: 'totalLux',
  surfaceReflected: 'addedCdM2',
} as const

export function viewDirection(view: View): Horizontal {
  return { azimuthDeg: wrap(view.azimuth), altitudeDeg: view.altitude }
}

export function separation(a: Horizontal, b: Horizontal) {
  return Math.acos(Math.max(-1, Math.min(1, dot(horizontalToEnu(a), horizontalToEnu(b))))) / DEG
}

export function skyIncrease(baseMag: number, added: number) {
  const ratio = added / luminance(baseMag)
  return { percent: 100 * ratio, totalMag: baseMag - 2.5 * Math.log10(1 + ratio) }
}

/** Weather affects the incoming beam and diffuse sky on independent paths. */
export function scatterAt(
  sources: readonly FlashSource[],
  direction: Horizontal,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
  utcMs: number,
  clouds?: CloudContext,
) {
  const clear = fastScatter(sources, direction, settings, extinction, elevationM)
  if (!sources.length || clouds?.mode !== 'integrated') return clear
  const bank = clouds.scatter(sources, clouds.weather, utcMs, direction, extinction)
  return clear * bank.airPass + bank.extraCdM2
}

// Resolve maxima from the whole event regardless of plot zoom. Include exact
// transfer times and refine the strongest sampled interval in fractional UTC.
function maximum(times: number[], value: (utcMs: number) => number | null, baseline = 0) {
  let best = baseline,
    index = 0
  for (const [i, t] of times.entries()) {
    const light = value(t) ?? 0
    if (light > best) {
      best = light
      index = i
    }
  }
  if (best === baseline) return null
  let utcMs = times[index]!
  let a = times[index - 1] ?? utcMs,
    b = times[index + 1] ?? utcMs
  for (let i = 0; i < 28 && b - a > 0.001; i++) {
    const x = a + (b - a) / 3,
      y = b - (b - a) / 3
    const first = value(x) ?? 0,
      last = value(y) ?? 0
    if (first > best) {
      best = first
      utcMs = x
    }
    if (last > best) {
      best = last
      utcMs = y
    }
    if (first > last) b = y
    else a = x
  }
  return { utcMs, value: best }
}

/** Physical instantaneous signal. Exposure, inspection gain, lens, component
 * and the camera are deliberately absent from the graph. */
export function createFlashGraph(
  solution: FlightSolution,
  observer: FlightObserver,
  terrain: Terrain,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
  metric: FlashMetric,
  probe: Horizontal | null,
  reference?: SurfaceReference,
  clouds = reference?.env.clouds,
) {
  const blocked = (d: Horizontal) => terrainBlocks(terrain, d)
  const masked = metric === 'scattered' && (!probe || blocked(probe))
  const surface =
    isSurfaceMetric(metric) && reference
      ? createSurfaceProbe(solution, observer, terrain, settings, extinction, elevationM, reference)
      : null
  function value(utcMs: number) {
    if (masked || utcMs < solution.entry.utcMs || utcMs > solution.endMs) return null
    if (isSurfaceMetric(metric)) return surface ? surface(utcMs)[surfaceField[metric]] * 1e6 : null
    const sample = sampleFlash(
      solution,
      utcMs,
      observer,
      settings,
      extinction,
      undefined,
      null,
      blocked,
      undefined,
      clouds?.optics.beam,
    )
    const light =
      metric === 'scattered'
        ? scatterAt(sample.sources, probe!, settings, extinction, elevationM, utcMs, clouds)
        : sample[metric]
    return light * 1e6
  }
  // A flat ambient baseline has no meteor peak.
  const baseline =
    surface && metric === 'surfaceTotal' ? surface(solution.entry.utcMs).baselineLux * 1e6 : 0
  const peak = maximum(
    plotTimes(solution, solution.entry.utcMs, solution.endMs, 300),
    value,
    baseline,
  )
  function series(start: number, stop: number, width: number): PlotSeries {
    const times = plotTimes(solution, start, stop, Math.min(width, 640))
    if (peak && peak.utcMs >= start && peak.utcMs <= stop && !times.includes(peak.utcMs)) {
      times.push(peak.utcMs)
      times.sort((a, b) => a - b)
    }
    return { model: solution.model, points: times.map((utcMs) => ({ utcMs, value: value(utcMs) })) }
  }
  return {
    metric,
    probe,
    value,
    series,
    peak,
    masked,
    surface: surface ? reference?.settings : null,
  }
}
