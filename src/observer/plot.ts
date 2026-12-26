import { sampleMagnitude, type FlightObserver } from '../simulation/flights/observer'
import { magnitudeFromIntensity } from '../simulation/flights/model'
import type { FlightSample, FlightSolution, Model } from '../simulation/solutions'
import { previousUtc } from '../simulation/solutions/interpolation'
import type { Environment } from '../simulation/visibility/environment'
import type { CloudOptics } from '../simulation/clouds/direct'
import { terrainBlocks, type Terrain } from './terrain'
import { canScale, decimal, magnitude, standalone } from './measurements'

export const modelColors: Record<Model, string> = {
  empirical: '#ffae60',
  classical: '#c5a1ff',
  thermal: '#85d8f2',
  experiment: '#96e4bb',
}
export const modelLabels: Record<Model, string> = {
  empirical: 'Empirical',
  classical: 'Classical',
  thermal: 'Thermal',
  experiment: 'Experiment',
}
export const modelDashes: Record<Model, string> = {
  empirical: '9 3 2 3',
  classical: '7 4',
  thermal: '2 4',
  experiment: 'none',
}

// The graph, its hover readings and the model selector all use this catalog.
// Keep SI conversions here so the solver and detector stay display-independent.
export const metrics = {
  power: ['Light', 'Emitted optical power', 'W', 0],
  absolute: ['Light', 'Absolute magnitude', 'mag', 2],
  received: ['Light', 'Received magnitude', 'mag', 2],
  efficiency: ['Light', 'Luminous efficiency', '%', 3],
  height: ['Motion', 'Altitude', 'km', 2],
  velocity: ['Motion', 'Velocity', 'km/s', 3],
  deceleration: ['Motion', 'Deceleration', 'km/s²', 2],
  lag: ['Motion', 'Distance lag', 'm', 2],
  angular: ['Motion', 'Angular speed', '°/s', 2],
  mass: ['Material', 'Remaining mass', 'mg', 2],
  diameter: ['Material', 'Diameter', 'mm', 3],
  massLoss: ['Material', 'Mass loss rate', 'mg/s', 3],
  temperature: ['Thermal', 'Temperature', 'K', 0],
  core: ['Thermal', 'Core temperature', 'K', 0],
  dissipation: ['Energy', 'Energy dissipation', 'kW', 2],
  density: ['Environment', 'Air density', 'mg/m³', 2],
  pressure: ['Environment', 'Aerodynamic pressure', 'kPa', 3],
  range: ['Environment', 'Observer range', 'km', 2],
  separation: ['Fragmentation', 'Fragment separation', 'm', 2],
  vaporized: ['Fragmentation', 'Vaporized mass', 'mg', 3],
} as const
export type Metric = keyof typeof metrics

export function metricValue(
  metric: Metric,
  p: FlightSample,
  observer: FlightObserver,
  extinction: number,
  terrain: Terrain,
  weather?: { optics: CloudOptics; utcMs: number },
): number | null {
  switch (metric) {
    case 'power':
      return p.opticalW
    case 'absolute':
      return p.intensity > 0 ? magnitudeFromIntensity(p.intensity) : null
    case 'received': {
      if (p.intensity <= 0) return null
      const mag = sampleMagnitude(
        observer,
        p,
        extinction,
        (dir) => terrainBlocks(terrain, dir),
        weather,
      )
      return Number.isFinite(mag) ? mag : null
    }
    case 'efficiency':
      return p.efficiency === null ? null : p.efficiency * 100
    case 'height':
      return p.heightKm
    case 'velocity':
      return p.speedKmS
    case 'deceleration':
      return p.decelerationKmS2
    case 'lag':
      return p.lagM
    case 'angular':
      return observer.measureSample(p).angularDegS
    case 'mass':
      return p.massMg
    case 'massLoss':
      return p.massLossMgS
    case 'diameter':
      return p.diameterMm
    case 'temperature':
      return p.temperatureK
    case 'core':
      return p.coreTemperatureK
    case 'dissipation':
      return p.dissipationKW
    case 'density':
      return p.densityKgM3 * 1e6
    case 'pressure':
      // Γ = 1 for all current materials. A multi-body pressure would be
      // ambiguous once the particles have different positions and speeds.
      return p.components && p.components.length > 1 ? null : p.densityKgM3 * p.speedKmS ** 2 * 1000
    case 'separation':
      return p.separationM ?? null
    case 'vaporized':
      return p.vaporizedMg ?? null
    case 'range':
      return observer.measureSample(p).rangeKm
  }
}

export function formatMetric(
  metric: Metric,
  sample: FlightSample,
  observer: FlightObserver,
  env: Environment,
  terrain: Terrain,
  context: 'comparison' | 'standalone' = 'comparison',
  utcMs = env.clouds?.utcMs ?? env.sky.utcMs,
) {
  const v = metricValue(
    metric,
    sample,
    observer,
    env.conditions.extinction,
    terrain,
    env.clouds && { optics: env.clouds.optics, utcMs },
  )
  if (v === null) {
    if (metric === 'absolute' || metric === 'received')
      return sample.intensity > 0 ? 'Obscured' : 'No light'
    return 'Unavailable'
  }
  const [, , unit, digits] = metrics[metric]
  if (!Number.isFinite(v)) return 'Unavailable'
  if (context === 'standalone' && canScale(unit)) return standalone(v, unit, digits)
  return (unit === 'mag' ? magnitude(v) : decimal(v, digits)) + ' ' + unit
}

interface PlotPoint {
  utcMs: number
  value: number | null
}
export interface PlotSeries<Key extends string = Model> {
  model: Key
  points: PlotPoint[]
}

/** Resolve sharp maxima explicitly, even when the full flight spans a long
 * grazing pass. Keep dark/blocked samples as gaps in magnitude curves. */
export function plotTimes(
  solution: FlightSolution,
  fromMs: number,
  toMs: number,
  columns: number,
): number[] {
  const start = Math.max(fromMs, solution.entry.utcMs)
  const end = Math.min(toMs, solution.endMs)
  if (start > end) return []
  const count = Math.max(2, Math.min(1536, Math.ceil(columns)))
  const times = new Set([start, end])
  for (let i = 1; i < count; i++) times.add(start + ((end - start) * i) / count)
  const events = [
    solution.onsetMs,
    solution.peakMs,
    solution.maxTemperatureMs,
    solution.maxMassLossMs,
    solution.maxDissipationMs,
    solution.evaporationMs,
  ]
  const half = solution.light.halfMaximum
  if (half)
    events.push(solution.entry.utcMs + half.startS * 1000, solution.entry.utcMs + half.endS * 1000)
  // Preserve both sides of jumps even when they are narrower than a
  // display column. Do not connect the last regular sample to a new peak.
  if (solution.system) {
    for (const b of solution.system.branches)
      events.push(
        previousUtc(b.startMs),
        b.startMs,
        b.peakMs,
        previousUtc(b.endMs),
        b.endMs,
        -previousUtc(-b.endMs),
      )
  } else if (solution.termination === 'split' || solution.termination === 'release') {
    events.push(previousUtc(solution.endMs))
  }
  for (const t of events) if (t !== null && t >= start && t <= end) times.add(t)
  return Array.from(times).sort((a, b) => a - b)
}

export function plotSeries(
  solution: FlightSolution,
  metric: Metric,
  fromMs: number,
  toMs: number,
  columns: number,
  observer: FlightObserver,
  extinction: number,
  terrain: Terrain,
  optics?: CloudOptics,
): PlotSeries {
  const points = plotTimes(solution, fromMs, toMs, columns).map((utcMs) => {
    const sample = solution.sample(utcMs)
    const value =
      sample &&
      metricValue(metric, sample, observer, extinction, terrain, optics && { optics, utcMs })
    return { utcMs, value }
  })
  return { model: solution.model, points }
}

function niceStep(step: number) {
  const scale = 10 ** Math.floor(Math.log10(step))
  return ([1, 2, 2.5, 4, 5, 10].find((n) => n * scale >= step) ?? 10) * scale
}

export function tickLabel(value: number): string {
  if (value < 0) return '−' + tickLabel(-value)
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs < 0.001 || abs >= 1e6)
    return value.toExponential(1).replace('.0e', 'e').replace('e+', 'e')
  if (abs >= 1e4) return Number((value / 1000).toPrecision(4)) + 'k'
  return String(Number(value.toPrecision(5)))
}

/** All plotted models share one y transform. For astronomical magnitude
 * smaller numbers are brighter and should be drawn at the top. */
export function valueScale(
  series: readonly PlotSeries<string>[],
  metric: Metric | 'elements' | 'percent',
  log: boolean,
  divisions: number,
) {
  let low = Infinity,
    high = -Infinity
  for (const line of series)
    for (const { value } of line.points) {
      if (value === null || !Number.isFinite(value) || (log && value <= 0)) continue
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  const empty = low === Infinity
  const reverse = metric === 'received' || metric === 'absolute'
  if (metric === 'percent' && !empty) {
    low = 0
    high = 100
  }
  if (empty) {
    low = log ? 1 : 0
    high = log ? 10 : 1
  }
  if (log) {
    low = Math.floor(Math.log10(low))
    high = Math.max(low + 1, Math.ceil(Math.log10(high)))
  } else {
    if (!reverse && metric !== 'height' && metric !== 'range') low = Math.min(0, low)
    if (high === low) {
      high += 1
      if (low !== 0) low -= 1
    }
  }
  // Leave precision for narrow zoom intervals close to a constant height,
  // where label rounding could otherwise yield identical tick labels.
  const minimumSpan = reverse ? 0.01 : high >= 1000 ? 1 : 0.1
  if (!log && high - low < minimumSpan && (reverse || metric === 'height' || metric === 'range')) {
    const mean = (low + high) / 2
    low = mean - minimumSpan / 2
    high = mean + minimumSpan / 2
  }
  const step = log
    ? Math.max(1, Math.ceil((high - low) / divisions))
    : niceStep((high - low) / divisions)
  if (log) {
    // Anchor the first label at the lowest full decade. Logarithmic axes
    // can otherwise leave almost a complete tick interval empty at both ends.
    high = low + Math.ceil((high - low) / step) * step
  } else {
    low = Math.floor(low / step) * step
    high = Math.ceil(high / step) * step
  }
  function fraction(value: number) {
    const ratio = ((log ? Math.log10(value) : value) - low) / (high - low)
    return reverse ? ratio : 1 - ratio
  }
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => {
    const raw = low + step * i
    const value = log ? 10 ** raw : raw
    return { value, label: tickLabel(value), fraction: fraction(value) }
  })
  return { fraction, ticks, empty }
}

/** The tick period adapts to graph zoom, while values are always relative
 * to the same crossing timestamp. */
export function timeTicks(entryMs: number, fromMs: number, toMs: number, width: number) {
  const span = toMs - fromMs
  if (span <= 0) return []
  const step = niceStep(span / Math.max(2, Math.floor(width / 62)))
  const start = Math.ceil((fromMs - entryMs) / step)
  const last = Math.floor((toMs - entryMs) / step)
  return Array.from({ length: last - start + 1 }, (_, i) => {
    const ms = (start + i) * step
    const label = span < 200 ? Number(ms.toFixed(2)) + ' ms' : Number((ms / 1000).toFixed(4)) + ' s'
    return { label, fraction: (ms - (fromMs - entryMs)) / span }
  })
}
