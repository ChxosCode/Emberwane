import { constantPhotometry, gmnPhotometry } from '../photometry'
import { referenceMaterial, solveThermal, type ThermalMaterial, type ThermalState } from './index'
import { compareObserved, comparisonEntry, type ObservedGeminid } from './observed'
import { observedGeminids } from './observed-data'

// Freeze the existing split by recording night. Sensitivity experiments
// never use the reporting night, even when an extra fixture is imported.
export const development = observedGeminids.filter((e) => e.code.startsWith('22c13'))
export const reporting = observedGeminids.filter((e) => e.code.startsWith('22c12'))

export interface ThermalCase {
  readonly name: string
  readonly material: ThermalMaterial
  readonly efficiency?: number
}

export function sensitivityCases(): ThermalCase[] {
  const grid: ThermalCase[] = []
  for (const density of [1400, 2000, 2800]) {
    for (const heat of [4, 6, 8]) {
      grid.push({
        name: `${density} kg/m³ · ${heat} MJ/kg`,
        material: { ...referenceMaterial, bulkDensityKgM3: density, heatOfAblationJKg: heat * 1e6 },
      })
    }
  }
  // Holding A / density^(2/3) fixed conserves projected area at any m.
  const shape = 1.6
  const equivalent =
    referenceMaterial.bulkDensityKgM3 * (referenceMaterial.shapeFactor / shape) ** 1.5
  return [
    ...grid,
    { name: 'Shape 1.6', material: { ...referenceMaterial, shapeFactor: shape } },
    { name: 'Equal-area sphere', material: { ...referenceMaterial, bulkDensityKgM3: equivalent } },
    ...[0.3, 0.7].map((heatTransfer) => ({
      name: 'Heat transfer ' + heatTransfer,
      material: { ...referenceMaterial, heatTransfer },
    })),
    ...[0.0035, 0.014].map((efficiency) => ({
      name: 'Efficiency ' + Number((100 * efficiency).toFixed(2)) + '%',
      material: referenceMaterial,
      efficiency,
    })),
  ]
}

export function thermalTrial(event: ObservedGeminid, trial: ThermalCase) {
  const path: ThermalState[] = []
  const result = solveThermal(comparisonEntry(event), {
    material: trial.material,
    photometry:
      trial.efficiency === undefined ? gmnPhotometry : constantPhotometry(trial.efficiency),
    onSample: (s) => path.push(s),
  })
  if (result.termination === 'step-limit' || result.termination === 'time-limit')
    throw new Error(`Interrupted ${trial.name} for ${event.code}`)
  const c = compareObserved(event, path)
  const { lightMatches, lightTotal, trackMatches, trackTotal } = c
  const { fwhmS, opticalJ } = result.light
  const metrics =
    c.magRms === null || c.observedPeakM === null || fwhmS === null
      ? null
      : {
          deltaKm: (c.modeledPeakM - c.observedPeakM) / 1000,
          delayMs: c.peakDelayS * 1000,
          deltaMag: c.modeledPeakMag - c.observedPeakMag,
          widthRatio: fwhmS / event.fwhmS,
          magRms: c.magRms,
          opticalJ,
        }
  return { lightMatches, lightTotal, trackMatches, trackTotal, metrics, lagRmsM: c.lagRmsM }
}

export type Trial = ReturnType<typeof thermalTrial>
export type Metrics = NonNullable<Trial['metrics']>

export function quantile(values: readonly number[], p = 0.5) {
  if (!values.length || !(0 <= p && p <= 1)) throw new RangeError('Invalid sample or quantile')
  const sorted = [...values].sort((a, b) => a - b)
  const index = (sorted.length - 1) * p
  const lower = sorted[Math.floor(index)]!
  return lower + (sorted[Math.ceil(index)]! - lower) * (index - Math.floor(index))
}

// Collapse draws within each meteor before aggregating across meteors. Any
// missing result blocks that channel's summary. The other channel can still
// be inspected, but the joint comparison is incomplete.
export function summarizeTrials(trials: readonly Trial[]): Trial {
  if (!trials.length) throw new RangeError('Expected at least one sample')
  const sum = (key: Exclude<keyof Trial, 'metrics' | 'lagRmsM'>) =>
    trials.reduce((n, r) => n + r[key], 0)
  const median = (key: keyof Metrics) => quantile(trials.map((r) => r.metrics![key]))
  const metrics = trials.some((r) => !r.metrics)
    ? null
    : {
        deltaKm: median('deltaKm'),
        delayMs: median('delayMs'),
        deltaMag: median('deltaMag'),
        widthRatio: median('widthRatio'),
        magRms: median('magRms'),
        opticalJ: median('opticalJ'),
      }
  return {
    lightMatches: sum('lightMatches'),
    lightTotal: sum('lightTotal'),
    trackMatches: sum('trackMatches'),
    trackTotal: sum('trackTotal'),
    metrics,
    lagRmsM: trials.some((r) => r.lagRmsM === null)
      ? null
      : quantile(trials.map((r) => r.lagRmsM!)),
  }
}

export function formatTrial(trial: Trial) {
  const m = trial.metrics
  return {
    Δkm: m?.deltaKm.toFixed(2) ?? '—',
    Δms: m?.delayMs.toFixed(1) ?? '—',
    Δmag: m?.deltaMag.toFixed(3) ?? '—',
    'Width ×': m?.widthRatio.toFixed(3) ?? '—',
    'RMS mag': m?.magRms.toFixed(3) ?? '—',
    'RMS m': trial.lagRmsM?.toFixed(1) ?? '—',
    'Model J': m?.opticalJ.toFixed(2) ?? '—',
    light: trial.lightMatches + '/' + trial.lightTotal,
    track: trial.trackMatches + '/' + trial.trackTotal,
    joint: m && trial.lagRmsM !== null ? 'complete' : 'incomplete',
  }
}
