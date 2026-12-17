import { createArrivals, entryRegion } from '../arrivals'
import { solveMotion, solveTrace, numericalSolution, traceBytes } from '../solutions'
import { development, quantile, reporting } from '../physics/sensitivity'
import { perseidNumericalDefinition } from '../showers/perseidNumerical'
import { perseidMorning } from '../showers/perseidBench'
import { assessVideo, observationCases, anchorAtFirstHeight } from './observations'
import { breakupDefaults, structuralSettings } from './settings'
import type { FragmentSettings } from './types'

const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entry = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))[0]!
function inspect(title: string, settings?: FragmentSettings) {
  const before = performance.now()
  const trace = solveTrace(entry, 'thermal', undefined, settings ? { breakup: settings } : {})
  const solution = numericalSolution(trace)
  const { light, system } = solution
  const balance = system?.budget
  const err = balance ? 1e6 * (balance.initialKg - balance.residualKg - balance.vaporizedKg) : 0
  if (
    balance &&
    (Math.abs(err) > 1e-8 ||
      Math.abs((balance.initialJ - balance.residualJ) * 0.007 - balance.opticalJ) > 1e-7)
  )
    throw new Error('Conservation check failed')
  return {
    title,
    tracks: system?.branches.length ?? 1,
    peakS: light.peak!.elapsedS.toFixed(5),
    watts: light.peak!.opticalW.toFixed(2),
    FWHMms: light.fwhmS === null ? '—' : (1000 * light.fwhmS).toFixed(2),
    D90ms: (1000 * (light.energy95S! - light.energy05S!)).toFixed(2),
    joules: light.opticalJ.toFixed(5),
    'residual ng': balance ? (balance.residualKg * 1e12).toPrecision(4) : '—',
    KiB: (traceBytes(trace) / 1024).toFixed(1),
    'CPU ms': (performance.now() - before).toFixed(2),
  }
}
console.log('Chicago', entry.id, 'Thermal • 3D reference • 0.7% • 1210 W')
console.table([
  inspect('Intact'),
  ...[0.65, 0.85, 1, 1.15, 1.25, 1.35].map((threshold) =>
    inspect('8 at ' + threshold + ' s', {
      ...breakupDefaults('split'),
      trigger: 'time',
      threshold,
    }),
  ),
  ...[1, 2, 4, 8, 16, 32].map((bins) =>
    inspect('Dust · ' + bins + ' bins', { ...breakupDefaults('dust'), bins }),
  ),
  ...[2, 4, 8, 16, 32].map((batches) =>
    inspect('Erosion · ' + batches + ' batches', { ...breakupDefaults('erosion'), batches }),
  ),
  inspect('Combined', breakupDefaults('combined')),
])

const args = process.argv.slice(2)
if (args.includes('--perseids')) {
  const { site, start } = perseidMorning
  const entries = createArrivals(837294, perseidNumericalDefinition).between(
    start,
    start + 60000,
    entryRegion(site, 150),
  )
  console.log('Perseids · Chicago · 08:00 UTC ·', entries.length, 'crossings · Thermal reference')
  const modes = ['intact', 'split', 'dust', 'erosion', 'combined', 'mixed'] as const
  console.table(
    modes.map((mode) => {
      const rows = entries.map((e) => {
        const breakup = structuralSettings(e, mode)
        const f = solveMotion(e, 'thermal', 'reference', 0, breakup)
        if (!f.light.peak || f.termination === 'time-limit' || f.termination === 'step-limit')
          throw new Error('Incomplete PER trace ' + e.id)
        const b = f.layout?.budget
        if (
          b &&
          (Math.abs((b.vaporizedKg + b.residualKg) / b.initialKg - 1) > 1e-10 ||
            Math.abs(b.thermalResidualJ) / b.initialJ > 1e-6 ||
            Math.abs((b.initialJ - b.residualJ) * 0.007 - b.opticalJ) / b.initialJ > 1e-8)
        )
          throw new Error('Invalid fragment budget ' + e.id)
        return {
          assigned: !!breakup,
          triggered: !!f.layout?.events.length,
          tracks: f.layout?.branches.length ?? 1,
          KiB: traceBytes(f) / 1024,
          mag: f.light.peak.absoluteMag,
          ms: f.light.peak.elapsedS * 1000,
        }
      })
      return {
        mode,
        assigned: rows.filter((r) => r.assigned).length,
        triggered: rows.filter((r) => r.triggered).length,
        maxTracks: Math.max(...rows.map((r) => r.tracks)),
        compactKiB: quantile(rows.map((r) => r.KiB)).toFixed(1),
        peakMag: quantile(rows.map((r) => r.mag)).toFixed(3),
        peakMs: quantile(rows.map((r) => r.ms)).toFixed(2),
      }
    }),
  )
}
const exposure = Number(args.find((a) => a.startsWith('--exposure-ms='))?.split('=')[1] ?? 0)
const sigma = Number(args.find((a) => a.startsWith('--blur-m='))?.split('=')[1] ?? 50)
const fmt = (value: number | null) => (value === null ? '—' : value.toFixed(2))
console.log(
  'Video events • exposure',
  exposure,
  'ms • Gaussian sigma',
  sigma,
  'm • apparent source positions within 1500 m of leader',
)
for (const [group, events] of [
  ['Development', development],
  ['Reporting', reporting],
] as const) {
  const selected = events.filter(
    (e) => !(args.includes('--short') && !['22c13127', '22c13157', '22c13196'].includes(e.code)),
  )
  if (!selected.length) continue
  console.log(group, '• per-station light RMS in source file order, positional RMS in m')
  console.table(
    selected.flatMap((event) => {
      const anchor = anchorAtFirstHeight(event)
      return Object.entries(observationCases).map(([name, settings]) => {
        const r = assessVideo(event, settings, anchor, exposure, sigma)
        return {
          id: r.id,
          model: name,
          events: r.events,
          Δms: fmt(r.delayMs),
          Δmag: fmt(r.deltaMag),
          'FWHM ms': fmt(r.widthMs),
          'Obs ms': fmt(r.observedWidthMs),
          'D90 ms': fmt(r.energyMs),
          light: r.lightMatches + '/' + event.light.length,
          magRms: fmt(r.lightRms),
          stations: r.stationRms.map(fmt).join(' / '),
          track: r.trackMatches + '/' + (event.track.length - 1),
          lead: fmt(r.leadRms),
          centroid: fmt(r.centroidRms),
          bright: fmt(r.brightRms),
        }
      })
    }),
  )
}
