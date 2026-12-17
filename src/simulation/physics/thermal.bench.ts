// The 2D Chicago sighting, across models and thermal assumptions.
// No browser, camera, observer thresholds or display gain.
import { createArrivals, entryRegion, type Entry } from '../arrivals'
import { ecefToGeodetic } from '../../astronomy/earth'
import { createFlight, intensityAt, positionAt } from '../flights/model'
import {
  analyzeLight,
  camoPhotometry,
  gmnPhotometry,
  opticalSample,
  type LightPoint,
  type LightSummary,
} from '../photometry'
import { solveEntry, solveThermal, referenceMaterial, type ThermalOptions } from './index'

const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entries = createArrivals(837294).between(start, start + 120000, entryRegion(site, 150))
const event = entries.find((e) => e.id === 'GEM.1.v1.837294.stream.2z03k8.1.11.0')
if (!event) throw new Error('Missing Chicago example')

// Compare the same GMN optical reference throughout the 2C and 3A rows.
function empirical(entry: Entry) {
  const f = createFlight(entry)!
  const curve: LightPoint[] = []
  let opticalJ = 0
  const dt = (f.endMs - f.onsetMs) / 2048
  for (let i = 0; i <= 2048; i++) {
    const at = f.onsetMs + i * dt
    if (i) opticalJ += (intensityAt(f, at - dt / 2) * gmnPhotometry.zeroMagnitudeW * dt) / 1000
    curve.push({
      elapsedS: (at - entry.utcMs) / 1000,
      altitudeM: ecefToGeodetic(positionAt(f, at)).elevationM,
      opticalW: intensityAt(f, at) * gmnPhotometry.zeroMagnitudeW,
      opticalJ,
    })
  }
  return {
    light: analyzeLight(curve, gmnPhotometry, 6.5),
    peakKm: f.peakHeightKm,
    peakS: (f.peakMs - entry.utcMs) / 1000,
  }
}

function classical(entry: Entry) {
  let initialJ = 0
  const curve: LightPoint[] = []
  solveEntry(entry, {
    onSample(s) {
      if (!s.elapsedS) initialJ = s.kineticJ
      const { opticalW } = opticalSample(gmnPhotometry, s.massKg, s.speedMS, s.dissipationW)
      curve.push({
        elapsedS: s.elapsedS,
        altitudeM: s.altitudeM,
        opticalW,
        opticalJ: (initialJ - s.kineticJ) * gmnPhotometry.efficiency,
      })
    },
  })
  return analyzeLight(curve, gmnPhotometry, 6.5)
}

function summary(
  label: string,
  light: LightSummary,
  peakKm = light.peak!.altitudeM / 1000,
  peakS = light.peak!.elapsedS,
) {
  return {
    case: label,
    peakKm: peakKm.toFixed(3),
    peakS: peakS.toFixed(5),
    peakMag: light.peak!.absoluteMag.toFixed(3),
    peakW: light.peak!.opticalW.toFixed(2),
    opticalJ: light.opticalJ.toFixed(3),
    fwhmMs: light.fwhmS === null ? '—' : (light.fwhmS * 1000).toFixed(2),
  }
}

function run(entry: Entry, options: ThermalOptions = {}) {
  const r = solveThermal(entry, options)
  if (r.termination === 'step-limit' || r.termination === 'time-limit')
    throw new Error('Interrupted entry ' + entry.id)
  return r
}
const old = empirical(event)
const ref = run(event)
const finer = run(event, { stepS: 0.0005 })
const shell = run(event, { surfaceMassFraction: 0.25 })
const camo = run(event, { photometry: camoPhotometry })
console.log('Chicago · ' + event.id + ' · ' + new Date(event.utcMs).toISOString())
console.table([
  summary('2C empirical', old.light, old.peakKm, old.peakS),
  summary('3A × 0.7%', classical(event)),
  summary(
    '3B at 25 MJ/kg',
    run(event, { material: { ...referenceMaterial, heatOfAblationJKg: 25e6 } }).light,
  ),
  summary('Threshold', run(event, { law: 'threshold' }).light),
  summary('Evaporation', ref.light),
  summary('Half step', finer.light),
  summary('25% shell', shell.light),
  summary('CAMO · 840 W', camo.light),
])
console.log('Thermal reference • GMN 1,210 W', {
  heatingJ: ref.final.heatingJ,
  radiationJ: ref.final.radiationJ,
  ablationJ: ref.final.ablationJ,
  carriedJ: ref.final.carriedJ,
  sensibleJ: ref.final.sensibleJ,
  residualJ: ref.final.thermalResidualJ,
  evaporationOnset: ref.evaporationOnset,
  hottestK: ref.peakTemperature.temperatureK,
  massLossPeakS: ref.peakMassLoss.elapsedS,
  energy05S: ref.light.energy05S,
  energy95S: ref.light.energy95S,
  threshold: ref.light.intervals,
  termination: ref.termination,
  peakAltitudeDifferenceM: Math.abs(finer.light.peak!.altitudeM - ref.light.peak!.altitudeM),
  camoExtrapolation: camo.final.usedExtrapolation,
})
// Hold speed, direction and all remaining material settings constant.
const sweep = []
for (const massMg of [0.2, 1, 10, 100, 1000, 1e4, 1e6]) {
  for (const bulkDensityKgM3 of [1400, 2000, 2800]) {
    const r = run({ ...event, massMg }, { material: { ...referenceMaterial, bulkDensityKgM3 } })
    sweep.push({
      massMg,
      bulkDensityKgM3,
      peakAltitudeKm: (r.light.peak!.altitudeM / 1000).toFixed(2),
      peakMag: r.light.peak!.absoluteMag.toFixed(2),
      temperatureK: Math.round(r.peakTemperature.temperatureK),
      terminal: r.termination,
      thermalResidual: Math.abs(r.final.thermalResidualJ / r.final.heatingJ).toExponential(2),
    })
  }
}
console.table(sweep)
const times: number[] = []
const deltaMag: number[] = [],
  deltaKm: number[] = [],
  width: number[] = []
for (const e of entries) {
  const before = performance.now()
  const r = run(e)
  times.push(performance.now() - before)
  const baseline = empirical(e)
  deltaKm.push(r.light.peak!.altitudeM / 1000 - baseline.peakKm)
  deltaMag.push(r.light.peak!.absoluteMag - baseline.light.peak!.absoluteMag)
  width.push(r.light.fwhmS! / baseline.light.fwhmS!)
}
function median(xs: number[]) {
  xs.sort((a, b) => a - b)
  return (xs[Math.floor(xs.length / 2)]! + xs[Math.floor((xs.length - 1) / 2)]!) / 2
}
console.log('Chicago · 3B vs 2C · per-entry medians', {
  count: times.length,
  deltaKm: median(deltaKm),
  deltaMag: median(deltaMag),
  widthRatio: median(width),
  solverMs: median(times),
  p95Ms: times[Math.floor(times.length * 0.95)],
})

// More expensive check across incidence angles, including shallow entries.
// Endpoint maxima and incomplete half-power intervals are valid on grazers.
if (process.argv.includes('--global')) {
  const second = createArrivals(837294).between(start, start + 1000)
  const outcomes = new Map<string, number>()
  let maxPeakMag = 0,
    maxOpticalJFraction = 0,
    maxThermalResidual = 0,
    maxTerminalM = 0
  for (const e of second) {
    const a = run(e),
      b = run(e, { stepS: 0.0005 })
    if (a.termination !== b.termination)
      throw new Error('Different stopping conditions for ' + e.id)
    outcomes.set(a.termination, (outcomes.get(a.termination) ?? 0) + 1)
    maxPeakMag = Math.max(
      maxPeakMag,
      Math.abs(a.light.peak!.absoluteMag - b.light.peak!.absoluteMag),
    )
    maxOpticalJFraction = Math.max(
      maxOpticalJFraction,
      Math.abs(a.light.opticalJ / b.light.opticalJ - 1),
    )
    maxThermalResidual = Math.max(
      maxThermalResidual,
      Math.abs(a.final.thermalResidualJ / a.final.heatingJ),
    )
    maxTerminalM = Math.max(maxTerminalM, Math.abs(a.final.altitudeM - b.final.altitudeM))
  }
  console.log('First global second, maximum differences at 1 and 0.5 ms', {
    entries: second.length,
    outcomes: Object.fromEntries(outcomes),
    maxPeakMag,
    maxOpticalJFraction,
    maxTerminalM,
    maxThermalResidual,
  })
}
