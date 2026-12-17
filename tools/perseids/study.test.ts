import { expect, it } from 'vitest'
import { solveThermal, referenceMaterial } from '../../src/simulation/physics'
import { magnitudeProxy } from '../../src/simulation/flights/calibration'
import { perseidCalibration } from '../../src/simulation/flights/perseidCalibration'
import { chord, measure, minute, pair, sensitivity } from './physical'
import { camoComparison, gmnGroups, proxyMassMg } from './physicalComparisons'
import report from '../../docs/perseids/physical-results.json'
import observations from '../../docs/perseids/physical-observations.json'
import sources from '../../docs/perseids/flight-sources.json'

it('keeps the same original incident state and changes only density in the porous comparison', () => {
  const entry = minute(837294)[0]!
  const original = structuredClone(entry)
  const { samples } = pair(entry)
  expect(entry).toEqual(original)
  expect(samples.map((row) => row.reached)).toEqual([true, false, false, false])
  expect(samples[2]!.values.peakKm).toBeCloseTo(100.3691, 4)
  const expected = solveThermal(entry, { material: { ...referenceMaterial, bulkDensityKgM3: 365 } })
  const porous = samples[3]!.values
  expect(porous.peakKm).toBeCloseTo(expected.light.peak!.altitudeM / 1000, 9)
  expect(porous.finalKmS).toBeCloseTo(expected.final.speedMS / 1000, 9)
  expect(porous.peakMs).toBeCloseTo(295.938, 3)
  expect(porous.lagM).toBeGreaterThan(0)
  expect(measure(entry, 'thermal')).toEqual(samples[2])
})

it('keeps unavailable pulse widths separate from below-threshold and dark trajectories', () => {
  const base = minute(837294)[0]!
  const entry = {
    ...base,
    ...chord(1e6, 0.01, 60),
    entryAngleDeg: 0.01,
    relativeKmS: 60,
  }
  const dark = measure(entry, 'empirical')
  expect(dark.termination).toBe('dark')
  expect(dark.values.fwhmMs).toBeNull()
  expect(dark.values.aboveMs).toBe(0)
  const grazer = measure(entry, 'classical')
  expect(grazer.termination).toBe('exit')
  expect(grazer.clipped).toBe(true)
  expect(grazer.values.magnitude).not.toBeNull()
  expect(grazer.values.fwhmMs).toBeNull()
})

it('partitions all 2,804 entries without discarding subthreshold particles', () => {
  const { count, all, belowPointTwoMg, atLeastPointTwoMg } = report.population
  expect(count).toBe(2804)
  expect([
    all.empirical.reached,
    all.classical.reached,
    all.thermal.reached,
    all.porous.reached,
  ]).toEqual([2500, 1079, 1386, 1456])
  for (const id of ['empirical', 'classical', 'thermal', 'porous'] as const) {
    expect(Object.values(all[id].terminations).reduce((a, b) => a + b, 0)).toBe(count)
    expect(belowPointTwoMg[id].absolute.peakKm[0]).toBe(2330)
    expect(atLeastPointTwoMg[id].absolute.peakKm[0]).toBe(474)
    expect(belowPointTwoMg[id].reached + atLeastPointTwoMg[id].reached).toBe(all[id].reached)
    expect(all[id].absolute.fwhmMs[0]).toBe(count)
  }
  expect(all.classical.clipped).toBe(17)
  expect(all.thermal.minusEmpirical.peakKm[2]).toBeCloseTo(-5.94215, 4)
})

it('isolates controlled thermal, luminosity and fragmentation sensitivities', () => {
  const study = sensitivity()
  for (const [i, caseData] of study.entries()) {
    expect(caseData.density.map((d) => d.rho)).toEqual([200, 230, 365, 600, 900, 2000])
    const [dim, bright] = caseData.efficiency
    expect(bright!.peakKm).toBe(dim!.peakKm)
    expect(bright!.opticalJ!).toBeCloseTo(4 * dim!.opticalJ, 6)
    expect(caseData.camo.extrapolated).toBe(true)
    expect(caseData.erosion.releasedKg).toBeGreaterThan(0)
    expect(caseData.twoZone.peakKm).toBeCloseTo(report.sensitivity[i]!.twoZone.peakKm, 4)
  }
})

it('repeats each GMN representative from the pinned group inputs and keeps CAMO cases distinct', () => {
  const groups = gmnGroups()
  expect(groups).toHaveLength(48)
  expect(observations.seasons.map((s) => s.sha256)).toEqual(sources.files.map((s) => s.sha256))
  expect(observations.seasons.map((s) => s.groups.reduce((n, g) => n + g.n, 0))).toEqual([
    12185, 18227, 29325, 25583,
  ])
  for (const season of observations.seasons)
    for (const g of season.groups) {
      const mass = proxyMassMg(g.magnitude, g.initialKmS)
      expect(magnitudeProxy(mass, g.initialKmS, perseidCalibration)).toBeCloseTo(g.magnitude, 10)
    }
  for (const [i, g] of groups.entries()) {
    for (const [j, delta] of g.peakDeltaKm.entries())
      expect(delta).toBeCloseTo(report.gmn[i]!.peakDeltaKm[j]!, 4)
  }
  const camo = camoComparison()
  expect(camo.map((e) => e.fittedDensity)).toEqual([232, 900, 274, 207, 214])
  for (const event of camo)
    expect(event.models[2]!.peakKm!).toBeGreaterThan(event.models[1]!.peakKm!)
})
