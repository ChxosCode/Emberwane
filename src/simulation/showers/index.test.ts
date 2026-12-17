import { describe, it, expect } from 'vitest'
import { ephemerisAt } from '../../astronomy/ephemeris'
import { createArrivals, entryRegion } from '../arrivals'
import { createFlight } from '../flights/model'
import { empiricalSolution } from '../solutions'
import { testShower, numericalOnlyShower, testSite, testEpoch } from './fixture'
import {
  createShowerRegistry,
  geminidShower,
  perseidShower,
  peakDateUtc,
  showerRegistry,
  prepareShower,
  showerKey,
  modelReason,
  resolveDefaults,
  streamMetrics,
  type ShowerDefinition,
} from './index'

const seed = 837294
const s = testShower
const local = entryRegion(testSite, 150)
const sample = (d: ShowerDefinition) =>
  createArrivals(seed, d).between(testEpoch, testEpoch + 120000, local)
const first = sample(s)[0]!
describe('immutable shower definitions', () => {
  it('keeps the pre-8A opening event identical when alternating two skies with the same seed', () => {
    const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
    const start = Date.UTC(2026, 11, 14, 8)
    const query = createArrivals(seed, geminidShower)
    const chicago = () => query.between(start, start + 120000, entryRegion(site, 150))
    const before = chicago()
    expect(before).toHaveLength(38)
    expect(sample(s).some((e) => e.showerId === 'TEST')).toBe(true)
    expect(chicago()).toEqual(before)
    const entry = before.find((e) => e.id === 'GEM.1.v1.837294.stream.2z03k8.1.11.0')!
    expect(entry.utcMs).toBe(start + 86533)
    expect(entry.massMg).toBeCloseTo(110.73383286231851, 10)
    expect(entry.relativeKmS).toBeCloseTo(35.218985908998185, 10)
    const flight = createFlight(entry, geminidShower)!
    expect(flight.peakMs - start).toBeCloseTo(87462.1323, 3)
    expect(flight.peakMagnitude).toBeCloseTo(0.15538754071821595, 10)
    expect(createFlight(entry)).toEqual(flight)
  })
  it('requires the primary guide to remain valid while only a secondary population is active', () => {
    const populations = s.populations.map((p) =>
      p.id === 'core'
        ? { ...p, motion: { ...p.motion, latitudeDrift: 1 } }
        : p.id === 'fast'
          ? {
              ...p,
              activity: {
                profile: {
                  nodes: [
                    [155, 0],
                    [160, 0.002],
                    [165, 0],
                  ] as const,
                },
              },
            }
          : p,
    )
    expect(() => prepareShower({ ...s, populations })).toThrow(/Drift/)
  })
  it('publishes one supported revision per shower and rejects unknown identities', () => {
    expect(showerRegistry.list.map(showerKey)).toEqual(['GEM.1.1', 'PER.1.2'])
    expect(showerRegistry.get('GEM', 1)).toBe(geminidShower)
    expect(showerRegistry.get('PER', 1)).toBe(perseidShower)
    expect(prepareShower(structuredClone(perseidShower))).toEqual(perseidShower)
    expect(Object.isFrozen(perseidShower.guide.calendar)).toBe(true)
    expect(() => showerRegistry.get('GEM', 2)).toThrow(/Unknown/)
    expect(() => showerRegistry.get('PER', 2)).toThrow(/Unknown/)
    expect(() => showerRegistry.get('TEST', 1)).toThrow(/Unknown/)
    expect(() => createShowerRegistry([s, numericalOnlyShower])).toThrow(/Duplicate/)
    const registry = createShowerRegistry([s, { ...s, version: 2 }])
    expect(registry.get('TEST', 2).version).toBe(2)
  })
  it('owns its nested data and rebuilds after a worker clone', () => {
    const stars = [71683]
    const prepared = prepareShower({ ...s, guide: { ...s.guide, stars } })
    stars.push(7)
    expect(prepared.guide.stars).toEqual([71683])
    expect(Object.isFrozen(prepared.populations[0]!.motion)).toBe(true)
    expect(prepareShower(prepared)).toBe(prepared)
    expect(prepareShower(structuredClone(prepared))).toEqual(prepared)
    expect(prepareShower(JSON.parse(JSON.stringify(prepared)))).toEqual(prepared)
  })
  it('rejects invalid presets before observation or a worker job', () => {
    const broken = (changes: Partial<ShowerDefinition>) => () => prepareShower({ ...s, ...changes })
    expect(broken({ primaryPopulationId: 'missing' })).toThrow(/primary/)
    expect(broken({ calibrationVersion: 0 })).toThrow(/version/)
    expect(broken({ models: { ...s.models, empirical: null } })).toThrow(/default/)
    expect(
      broken({
        guide: {
          ...s.guide,
          calendar: [
            [355, 0, 15],
            [4, 2, 13],
          ],
        },
      }),
    ).toThrow(/calendar/)
    expect(broken({ massThresholds: [2, 3] })).toThrow(/mass/)
    const calibration = s.models.empirical!
    expect(
      broken({ models: { ...s.models, empirical: { ...calibration, maxFlightKm: 100 } } }),
    ).toThrow(/bound/)
    expect(broken({ models: { ...s.models, empirical: { ...calibration, anchors: [] } } })).toThrow(
      /anchor/,
    )
    expect(
      broken({
        models: { ...s.models, thermal: { ...s.models.thermal!, geocentricKmS: [12, 60] } },
      }),
    ).toThrow(/range/)
    const p = s.populations[0]!
    expect(broken({ populations: [...s.populations, p] })).toThrow(/Duplicate/)
    expect(
      broken({
        populations: [
          { ...p, motion: { ...p.motion, latitudeDrift: 41 } },
          ...s.populations.slice(1),
        ],
      }),
    ).toThrow(/Drift/)
  })
})

describe('annual activity maximum in UTC', () => {
  it('uses the J2000 flux maximum and stays inside the chosen year', () => {
    for (const [year, gem, per] of [
      [1900, '12-13', '08-11'],
      [2024, '12-13', '08-12'],
      [2025, '12-14', '08-12'],
      [2026, '12-14', '08-13'],
      [2100, '12-15', '08-14'],
    ] as const) {
      expect(peakDateUtc(geminidShower, year)).toBe(year + '-' + gem)
      expect(peakDateUtc(perseidShower, year)).toBe(year + '-' + per)
    }
    for (const invalid of [1899, 2101, NaN, 2026.5])
      expect(() => peakDateUtc(perseidShower, invalid)).toThrow(RangeError)
  })

  it('brackets each public maximum between UTC midnights for every supported year', () => {
    for (const [shower, peak] of [
      [geminidShower, 261.98],
      [perseidShower, 140],
    ] as const) {
      for (let year = 1900; year <= 2100; year++) {
        const start = Date.parse(peakDateUtc(shower, year))
        expect(ephemerisAt(start).solarLongitudeJ2000Deg).toBeLessThanOrEqual(peak)
        expect(ephemerisAt(start + 86_400_000).solarLongitudeJ2000Deg).toBeGreaterThan(peak)
      }
    }
  })

  it('finds the combined maximum across the longitude wrap, independent of the primary population', () => {
    // The primary in this fixture is a weighted member of the common flux.
    // The independent fast population shifts the combined maximum.
    const combined = prepareShower({
      ...s,
      populations: s.populations.map((p) =>
        p.id === 'fast'
          ? {
              ...p,
              activity: {
                profile: {
                  nodes: [
                    [359, 0],
                    [361, 0.1],
                    [362, 0],
                  ] as const,
                },
              },
            }
          : p,
      ),
    })
    const year = 2026
    expect(peakDateUtc(s, year)).toBe('2026-03-19')
    const start = Date.parse(peakDateUtc(combined, year))
    expect(ephemerisAt(start).solarLongitudeJ2000Deg).toBeLessThan(1)
    expect(ephemerisAt(start + 86_400_000).solarLongitudeJ2000Deg).toBeGreaterThan(1)
  })
})

describe('stream and solution identities', () => {
  it('preserves the keyed event across metadata edits, recalibration and reordering', () => {
    const edited = prepareShower({
      ...s,
      name: 'Renamed',
      parentBody: 'Fictional',
      nominalZhr: 987,
      populations: [...s.populations].reverse(),
    })
    expect(showerKey(edited)).toBe(showerKey(s))
    expect(showerKey(numericalOnlyShower)).not.toBe(showerKey(s))
    expect(sample(edited)).toEqual(sample(s))
    expect(sample(numericalOnlyShower)).toEqual(sample(s))
    expect(first).toMatchObject({ showerId: 'TEST', showerVersion: 1, populationId: 'fast' })
    expect(sample({ ...s, version: 2 }).every((e) => e.id.startsWith('TEST.2.v1.'))).toBe(true)
    expect(() => createFlight(first)).toThrow(/another shower/)
    expect(() => empiricalSolution(first, numericalOnlyShower)).toThrow(/calibration/)
    expect(createFlight(first, s)?.entry).toBe(first)
  })
  it('selects the entry calibration without granting incomplete support to a whole sky', () => {
    const mixed = prepareShower({
      ...s,
      defaults: { ...s.defaults, model: 'thermal' },
      populations: s.populations.map((p) =>
        p.id === 'slow' ? { ...p, models: { empirical: null } } : p,
      ),
    })
    expect(modelReason(mixed, 'empirical')).toContain('slow')
    expect(modelReason(mixed, 'empirical', 'core')).toBeNull()
    expect(resolveDefaults(mixed, 'slow')).toMatchObject({
      profile: 'mixture',
      emission: 'depleted',
    })
    expect(resolveDefaults(mixed, 'slow', 'variable').profile).toBe('variable')
    const tuned = prepareShower({
      ...s,
      calibrationVersion: 3,
      models: { ...s.models, empirical: { ...s.models.empirical!, magnitudeIntercept: 12 } },
    })
    expect(sample(tuned)).toEqual(sample(s))
    expect(
      createFlight(first, tuned)!.peakMagnitude - createFlight(first, s)!.peakMagnitude,
    ).toBeCloseTo(1)
  })
  it('preserves normalized shares and the independent flux when discovering populations separately', () => {
    const all = createArrivals(seed, s)
    const combined = sample(s)
    expect(combined.length).toBeGreaterThan(0)
    for (const p of s.populations) {
      const single = all.forPopulation(p.id)
      expect(single.between(testEpoch, testEpoch + 120000, local)).toEqual(
        combined.filter((e) => e.populationId === p.id),
      )
    }
    expect(all.forPopulation('slow').flux(359)).toBeCloseTo(0.005 / 4, 12)
    expect(all.forPopulation('fast').flux(359)).toBeCloseTo(0.0015, 12)
    expect(() => all.forPopulation('missing')).toThrow(/Unknown/)
    expect(streamMetrics(s, 359, 0).activity).toBeCloseTo(1, 12)
    expect(streamMetrics(s, 95, 0)).toEqual({ activity: 0, flux: 0, speed: null })
  })
})
