// Keep the verifier usable from an offline Node report without loading the
// application or an SSR bundle. Rebuild the sweep, then check the raw rows.
import assert from 'node:assert/strict'
import { profileSettings } from '../../../src/renderer/clouds/profiles.ts'
import type { collectScience } from './qualityScience.ts'

export const crossingIds = ['CL06', 'CL22', 'watch', 'watchPerseids'] as const
export type CrossingId = (typeof crossingIds)[number]
export function slabPaths(radius: number) {
  const paths = []
  for (const [deck, base, thickness, depth] of [
    ['low', 0.3, 0.2, 0.1],
    ['low', 2.5, 3, 24],
    ['high', 6, 0.2, 0.01],
    ['high', 12, 2, 6],
  ] as const) {
    for (const altitudeDeg of [0, 0.01, 1, 5, 35, 90]) {
      // Use an independent quadratic intersection for the expected length.
      const b = radius * Math.sin((altitudeDeg * Math.PI) / 180)
      const distance = (h: number) => Math.sqrt(b * b + h * (2 * radius + h)) - b
      const from = distance(base),
        to = distance(base + thickness)
      for (const rangeKm of [0, from * 0.99, (from + to) / 2, to * 1.01, null]) {
        const expected = (depth * Math.max(0, Math.min(to, rangeKm ?? Infinity) - from)) / thickness
        paths.push({ deck, base, thickness, depth, altitudeDeg, rangeKm, expected })
      }
    }
  }
  return paths
}
export function fieldRays() {
  const rays = []
  for (const id of ['thin', 'dense', 'layers', 'regions', 'moving'] as const)
    for (const offset of [0, 60000, 21600000])
      for (const altitudeDeg of [0, 0.01, 1, 5, 34, 35, 36, 90])
        for (const azimuthDeg of [0, 90, 180, 270])
          rays.push({ id, offset, altitudeDeg, azimuthDeg })
  return rays
}
type Raw = ReturnType<typeof collectScience>

export function scienceSummary(data: Raw) {
  const { crossings, slabs, field, radius } = data
  assert.equal(data.edition, 'C.5.5')
  assert.equal(radius, 6371.18)
  assert.deepEqual(
    crossings.map((c) => c.id),
    crossingIds,
  )
  const profiles = ['balanced', 'linear'] as const
  const shiftsMs = {} as Record<CrossingId, number>
  let worstPeakMs = 0,
    worstPeakMag = 0
  for (const c of crossings) {
    const { result, fine, id } = c
    assert.deepEqual(c.profiles, {
      balanced: profileSettings.balanced,
      linear: profileSettings.linear,
    })
    assert.equal(result.id, c.target.id)
    assert(c.target.utcMs <= c.onset && c.rangeKm > 0 && c.altitudeDeg > 0 && c.speedKmS > 0)
    assert.equal(c.weather.morphology?.generator, 'specialized')
    assert.equal(c.weather.seed, id === 'CL06' || id === 'CL22' ? 126 : 37)
    assert(result.id.startsWith(id === 'watchPerseids' ? 'PER.' : 'GEM.'))
    assert.deepEqual(c.rewind, result, id + ' replay and profile mismatch')
    assert.equal(fine.emittedMs, result.emittedMs)
    assert.equal(fine.id, result.id)
    for (const r of [result, fine]) {
      assert(r.clear && r.cloudy)
      assert(c.onset < r.emittedMs && r.emittedMs < c.end)
      for (const peak of [r.clear, r.cloudy]) {
        assert(peak.utc >= c.onset && peak.utc < c.end)
        assert(Number.isFinite(peak.magnitude) && peak.fraction >= 0 && peak.fraction <= 1)
      }
      assert(r.cloudy.magnitude > r.clear.magnitude && r.cloudy.fraction > 0)
    }
    shiftsMs[id] = result.cloudy!.utc - result.clear!.utc
    for (const type of ['clear', 'cloudy'] as const) {
      worstPeakMs = Math.max(worstPeakMs, Math.abs(result[type]!.utc - fine[type]!.utc))
      worstPeakMag = Math.max(
        worstPeakMag,
        Math.abs(result[type]!.magnitude - fine[type]!.magnitude),
      )
    }
  }
  assert.equal(crossings[0]!.result.id, crossings[1]!.result.id)
  const distinctFlights = new Set(crossings.map((c) => c.result.id)).size
  assert.equal(distinctFlights, 3)
  assert.equal(shiftsMs.CL06, -3.25)
  assert.equal(shiftsMs.CL22, -78.15625)
  // The additional fixtures exercise both a delayed maximum and a
  // substantially earlier maximum under the same placed-cloud rule.
  assert(Math.abs(shiftsMs.watch - 0.3125) < 0.05)
  assert(Math.abs(shiftsMs.watchPerseids + 124.3125) < 0.05)
  assert(worstPeakMs < 2 && worstPeakMag < 0.01, 'Meteor sweep did not converge')
  assert.deepEqual(
    slabs.map(({ actual: _actual, ...spec }) => spec),
    slabPaths(radius),
  )
  const maxDepthError = Math.max(
    ...slabs.map(({ actual, expected }) => {
      assert(Number.isFinite(actual) && actual >= 0)
      return Math.abs(actual - expected)
    }),
  )
  assert(maxDepthError < 1e-8, 'Finite cloud path mismatch')
  assert.deepEqual(
    field.rows.map(({ direct: _direct, fine: _fine, ...spec }) => spec),
    fieldRays(),
  )
  const maxTransmissionError = Math.max(
    ...field.rows.map(({ direct, fine }) => {
      assert(direct >= 0 && direct <= 1 && fine >= 0 && fine <= 1)
      return Math.abs(direct - fine)
    }),
  )
  assert(maxTransmissionError < 0.01, 'Procedural transmission did not converge')
  for (const id of ['regions', 'moving'] as const) {
    const regions = field.fields[id].regions
    assert.equal(regions.length, 8)
    assert.equal(regions[3]!.drift, id === 'moving')
    assert.equal(regions[3]!.radius, 0.1)
    assert.equal(regions[3]!.kind, 'clearing')
    const center = field.rows.filter(
      (r) => r.id === id && r.altitudeDeg === 35 && r.azimuthDeg === 180,
    )
    assert.equal(center[0]!.direct, 1)
    if (id === 'regions') assert.equal(center[1]!.direct, 1)
    else assert(center[1]!.direct < 0.1, 'Expected drifting gap to leave the aim')
  }
  return {
    profiles,
    crossings: crossings.length,
    distinctFlights,
    shiftsMs,
    worstPeakMs,
    worstPeakMag,
    slabPaths: slabs.length,
    maxDepthError,
    fieldRays: field.rows.length,
    maxTransmissionError,
  }
}

export type ScienceReport = Raw & { summary: ReturnType<typeof scienceSummary> }

export function verifyScience(data: ScienceReport) {
  const summary = scienceSummary(data)
  assert.deepEqual(data.summary, summary, 'Incorrect scientific summary')
  return summary
}
