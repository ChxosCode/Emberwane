// Compare identical intrinsic peaks. Timings exclude event generation, sky
// orientation, asset decoding, worker transfer, display and dense validation.
import { strict as assert } from 'node:assert'
import { flightObserver } from '../simulation/flights/observer'
import { createFlightQuery } from '../simulation/flights/region'
import { defaultConditions } from '../simulation/visibility/environment'
import {
  assessFlight,
  environmentAtPeak,
  type Obstruction,
} from '../simulation/visibility/sightings'
import { maskFixture } from './maskFixture'
import { clearHorizon, obstructionFor } from './obstruction'
import { landscapes } from './registry'
import { denseReading } from './visibilityReference'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const conditions = { ...defaultConditions, azimuthDeg: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const query = createFlightQuery(site, 837294)

function assessment(name: string, blocked: Obstruction) {
  const times: number[] = []
  return { name, blocked, times, candidates: 0, seen: 0, expected: 0 }
}
const control = assessment('Clear Horizon', obstructionFor(clearHorizon))
const landscapesUnderTest = Object.values(landscapes).map((scene) => {
  const mask = maskFixture(scene.id)
  const test = assessment(scene.name, obstructionFor(mask))
  return { scene, mask, test, missed: 0, worst: 0 }
})
const valley = landscapesUnderTest.find(({ scene }) => scene.id === 'mountain-valley')!
const legacy = assessment('Valley, original search', (d) => valley.test.blocked(d))
const cases = [control, legacy, ...landscapesUnderTest.map(({ test }) => test)]
let total = 0,
  gains = 0,
  recovered = 0,
  held = 0
for (let m = 0; m < 60; m++) {
  const from = start + m * 60000,
    to = from + 60000
  const skies = new Map<number, ReturnType<typeof environmentAtPeak>>()
  const events = query(from, to)
    .filter((f) => f.peakMs >= from && f.peakMs < to && f.entry.massMg >= 0.2)
    .map((f) => {
      const sec = Math.floor(f.peakMs / 1000)
      const env = skies.get(sec) ?? environmentAtPeak(f, site, conditions)
      skies.set(sec, env)
      return { f, env }
    })
  total += events.length
  const results = new Map<typeof control, ReturnType<typeof assessFlight>[]>()
  for (const test of cases) {
    const before = performance.now()
    const answers = events.map(({ f, env }) => assessFlight(f, observer, env, test.blocked))
    test.times.push(performance.now() - before)
    for (const s of answers) {
      if (s.probability > 0) test.candidates++
      if (s.seen) test.seen++
      test.expected += s.referenceProbability
    }
    results.set(test, answers)
  }
  // Rotate the order to distribute JIT and GC effects.
  cases.push(cases.shift()!)
  for (const [i, { f, env }] of events.entries()) {
    const open = results.get(control)![i]!
    if (open.probability === 0) continue
    for (const item of landscapesUnderTest) {
      const current = results.get(item.test)![i]!
      const dense = denseReading(f, observer, env, item.test.blocked, 1)
      if (item === valley) {
        const old = results.get(legacy)![i]!
        if (!old.probability && current.probability) {
          gains++
          if (dense.probability > 0) recovered++
        }
        if (dense.probability - old.probability >= 0.1) held++
      }
      if (dense.probability > 0) {
        if (!current.probability) item.missed++
        item.worst = Math.max(item.worst, current.receivedMag - dense.receivedMag)
      }
    }
  }
}
console.log(
  'Chicago Geminids, 2026-12-14 08:00–09:00 UTC · Empirical, ≥0.2 mg, seed 837294, observer 1 facing south',
)
console.log('Identical flights per case', total)
console.table(
  cases.map(({ name, candidates, seen, expected, times }) => {
    times.sort((a, b) => a - b)
    return {
      name,
      candidates,
      seen,
      expected: expected.toFixed(2),
      'median ms/min': times[29]!.toFixed(2),
      'p95 ms/min': times[56]!.toFixed(2),
    }
  }),
)
console.log('Mountain Valley vs original search', {
  gains,
  recovered,
  originalDeficitsAtLeastTenPoints: held,
})
console.log('1 ms validation on clear-horizon candidates')
for (const { scene, mask, missed, worst } of landscapesUnderTest) {
  console.log(scene.name, {
    obstructionRevision: scene.obstructionRevision,
    openPercent: (mask.stats.openFraction * 100).toFixed(4),
    highestDeg: mask.stats.highestDeg.toFixed(3),
    maskBytes: mask.alpha.byteLength,
    indexBytes: mask.columns.firstOpen.byteLength + mask.columns.top.byteLength,
    missed,
    largestRemainingBrightnessDeficitMag: worst.toFixed(6),
  })
  assert.equal(missed, 0, `${scene.name} missed positive dense samples`)
  assert.ok(worst < 0.01, `${scene.name} exceeded the 0.01 magnitude tolerance`)
}
