// Headless fixture from the 2D Chicago sighting at 08:01:27.462 UTC.
import { createArrivals, entryRegion } from '../arrivals'
import { referenceBody, solveEntry } from './index'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const entries = createArrivals(837294).between(start, start + 120_000, entryRegion(site, 150))
const event = entries.find((e) => e.id === 'GEM.1.v1.837294.stream.2z03k8.1.11.0')
if (!event) throw new Error('Chicago reference entry missing')
console.log('Classical entry at', new Date(event.utcMs).toISOString(), event.id)
console.log('Mass (mg)', event.massMg, 'speed relative to air (km/s)', event.relativeKmS)
console.table(
  [1400, 2000, 2800].map((bulkDensityKgM3) => {
    const body = { ...referenceBody, bulkDensityKgM3 }
    const { initial, final, termination } = solveEntry(event, { body })
    const finer = solveEntry(event, { body, stepS: 0.0005 })
    return {
      bulkDensityKgM3,
      diameterMm: (initial.diameterM * 1000).toFixed(3),
      termination,
      elapsedS: final.elapsedS.toFixed(6),
      altitudeM: final.altitudeM.toFixed(2),
      speedMS: final.speedMS.toFixed(1),
      remainingMg: (final.massKg * 1e6).toFixed(6),
      'altitude difference at half step (m)': Math.abs(
        final.altitudeM - finer.final.altitudeM,
      ).toPrecision(3),
    }
  }),
)

// Measure solver cost alone, excluding arrivals, samples, rendering and UI.
for (const entry of entries) solveEntry(entry)
const times: number[] = []
let maxResidual = 0
for (let run = 0; run < 3; run++) {
  for (const entry of entries) {
    const before = performance.now()
    const { initial, final } = solveEntry(entry)
    times.push(performance.now() - before)
    const residual =
      Math.log(final.massKg / initial.massKg) -
      0.5 * referenceBody.ablationS2M2 * (final.speedMS ** 2 - initial.speedMS ** 2)
    maxResidual = Math.max(maxResidual, Math.abs(residual))
  }
}
times.sort((a, b) => a - b)
console.log('Chicago local entries, 1 ms nominal step', {
  entries: entries.length,
  solves: times.length,
  medianMs: times[Math.floor(times.length / 2)]!.toFixed(3),
  p95Ms: times[Math.floor(times.length * 0.95)]!.toFixed(3),
  maxLogMassResidual: maxResidual.toExponential(2),
})

// Opt-in because shallow global arrivals take much longer than local ones.
if (process.argv.includes('--global')) {
  const globalSecond = createArrivals(837294).between(start, start + 1000)
  const outcomes = new Map<string, number>()
  let maxAltitudeDifferenceM = 0
  for (const entry of globalSecond) {
    const a = solveEntry(entry)
    const b = solveEntry(entry, { stepS: 0.0005 })
    if (
      a.termination !== b.termination ||
      a.termination === 'time-limit' ||
      a.termination === 'step-limit'
    )
      throw new Error('Unresolved stopping condition for ' + entry.id)
    outcomes.set(a.termination, (outcomes.get(a.termination) ?? 0) + 1)
    maxAltitudeDifferenceM = Math.max(
      maxAltitudeDifferenceM,
      Math.abs(a.final.altitudeM - b.final.altitudeM),
    )
  }
  console.log('First global second at 1 ms and 0.5 ms', {
    entries: globalSecond.length,
    outcomes: Object.fromEntries(outcomes),
    maxAltitudeDifferenceM,
  })
}
