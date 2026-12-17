import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { createFlight } from '../flights/model'
import { defaultConditions } from './environment'
import { comparePopulation, estimate, skyModels } from './population'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const source = createArrivals(837294)
const time = start + 86_533
const particle = source.between(time, time + 1, entryRegion(site, 150))[0]!
const flight = createFlight(particle)!
const skies = [defaultConditions, { ...defaultConditions, limit: -20 }]

describe('paired population study', () => {
  it('separates a shared physical arrival from reports indexed by each solution’s peak', () => {
    const end = start + 60_000
    const crossing = source
      .between(start + 59_111, start + 59_112, entryRegion(site, 1400))
      .find((e) => e.id.endsWith('2z03k5.4.16.0'))!
    const { results, arrivals } = comparePopulation(
      site,
      start,
      end,
      skies,
      [crossing],
      [createFlight(crossing)!],
    )
    expect(arrivals).toHaveLength(1)
    expect(results.empirical.samples[0]!.peakMs).toBeLessThan(end)
    expect(results.thermal.samples[0]!.peakMs).toBeGreaterThan(end)
    expect(results.thermal.minuteChanges).toBe(1)
    expect(results.thermal.delays[0]).toBeCloseTo(137.036, 2)
    expect(results.thermal.reports[0]!.candidates).toBe(0)
  })

  it('counts an earlier crossing once and keeps its exact half-open peak boundary', () => {
    const before = comparePopulation(site, time, flight.peakMs, skies, [particle], [flight])
    const after = comparePopulation(site, flight.peakMs, time + 3000, skies, [particle], [flight])
    expect(before.arrivals).toHaveLength(1)
    expect(before.results.empirical.reports[0]!.candidates).toBe(0)
    expect(after.arrivals).toHaveLength(0)
    for (const model of skyModels) {
      const [clear, hidden] = after.results[model].reports
      expect(clear!.candidates).toBe(1)
      expect(clear!.expected).toBeGreaterThan(0)
      expect(clear!.bins.reduce((a, b) => a + b, 0)).toBeCloseTo(clear!.expected, 12)
      expect(hidden!).toMatchObject({ candidates: 0, seen: 0, expected: 0 })
    }
    const noNumericalEntries = comparePopulation(
      site,
      flight.peakMs,
      time + 3000,
      skies,
      [],
      [flight],
    )
    expect(noNumericalEntries.results.empirical.reports).toEqual(after.results.empirical.reports)
  })

  it('retains numerical grazing exits even when the empirical shell is never reached', () => {
    const limb = { latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 }
    const at = start + 5742
    const grazer = source
      .between(at, at + 1, entryRegion(limb, 1400))
      .find((e) => e.id.endsWith('2z03k0.63.-14.0'))!
    expect(createFlight(grazer)).toBeNull()
    const { results } = comparePopulation(limb, start, start + 60_000, skies, [grazer], [])
    expect(results.empirical.samples).toHaveLength(0)
    expect(results.thermal.samples[0]!.exit).toBe(true)
    expect(results.thermal.delays).toHaveLength(0)
  })

  it('reports a standard error over seeds only when replication exists', () => {
    expect(estimate([2])).toEqual({ mean: 2, se: null })
    expect(estimate([-1, 3])).toEqual({ mean: 1, se: 2 })
  })
})
