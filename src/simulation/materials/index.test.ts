import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { referenceBody } from '../physics/body'
import { referenceMaterial } from '../physics/thermal'
import {
  materialProfiles,
  prepareMaterialProfile,
  profileKey,
  resolveMaterial,
  type Distribution,
  type MaterialFamily,
  type MaterialProfileId,
} from './index'
import { prepareDistribution } from './distribution'

const example = { id: 'GEM.1.v1.837294.stream.2z03k8.1.11.0' }
const variable = materialProfiles.variable
const aggregate = variable.families[0]!
const custom = (family: Partial<MaterialFamily>) =>
  prepareMaterialProfile({
    ...variable,
    id: 'test',
    families: [{ ...aggregate, ...family }],
  })
const flat = (min: number, max: number): Distribution => ({ kind: 'uniform', min, max })

describe('Bounded material distributions', () => {
  it('evaluates inverse CDFs, including edge modes and unequal shoulders', () => {
    const constant = prepareDistribution({ kind: 'constant', value: 10 })
    const uniform = prepareDistribution(flat(5, 15))
    const triangle = (mode: number) =>
      prepareDistribution({ kind: 'triangular', min: 0, mode, max: 8 })
    expect(constant.at(0.37)).toBe(10)
    expect(uniform.at(0.3)).toBe(8)
    expect(uniform.mean).toBe(10)
    expect(triangle(0).at(0.75)).toBe(4)
    expect(triangle(8).at(0.25)).toBe(4)
    const distribution = triangle(2)
    expect(distribution.mean).toBeCloseTo(10 / 3, 12)
    expect([0, 0.0625, 0.25, 0.8125, 1].map(distribution.at)).toEqual([0, 1, 2, 5, 8])
  })
  it('rejects malformed support, invalid family probabilities and ambiguous identities', () => {
    for (const bulkDensityKgM3 of [
      flat(0, 1400),
      flat(1000, 3100),
      flat(1, Infinity),
      flat(2, 1),
      flat(42, 42),
      { kind: 'constant', value: NaN },
      { kind: 'triangular', min: 1, mode: 3, max: 2 },
      { kind: 'triangular', min: 1, mode: NaN, max: 3 },
    ] as Distribution[])
      expect(() => custom({ bulkDensityKgM3 })).toThrow(RangeError)
    for (const weight of [0, -1, NaN, Infinity])
      expect(() => custom({ weight })).toThrow(RangeError)
    expect(() => custom({ grainDensityKgM3: NaN })).toThrow(RangeError)
    expect(() => prepareMaterialProfile({ ...variable, families: [] })).toThrow(RangeError)
    expect(() => prepareMaterialProfile({ ...variable, families: [aggregate, aggregate] })).toThrow(
      RangeError,
    )
    expect(() => prepareMaterialProfile({ ...variable, version: 1.5 })).toThrow(RangeError)
    expect(() => resolveMaterial(example, 'missing' as MaterialProfileId)).toThrow(RangeError)
    expect(() => resolveMaterial({ id: '' })).toThrow(RangeError)
    for (const i of [-1, NaN, Infinity, 0.25, 2 ** 53])
      expect(() => resolveMaterial(example, 'variable', i)).toThrow(RangeError)
  })
  it('validates whole property supports and combinations of independent draws', () => {
    expect(() => custom({ properties: { emissivity: flat(0.1, 1.1) } })).toThrow(RangeError)
    expect(() => custom({ properties: { ablationS2M2: flat(-1, 1) } })).toThrow(RangeError)
    // Both corresponding endpoint pairs would pass, but the cross-corner violates the heating limit.
    expect(() =>
      custom({ properties: { dragCoefficient: flat(0.2, 1), heatTransfer: flat(0.1, 0.8) } }),
    ).toThrow(RangeError)
  })
})

describe('Seeded materials', () => {
  it('preserves 3D and pins the Chicago crossing to a versioned material realization', () => {
    expect(resolveMaterial(example).thermal).toBe(referenceMaterial)
    expect(resolveMaterial(example).classical).toBe(referenceBody)
    expect(profileKey('reference')).toBe('material-v1.reference.1')
    expect(resolveMaterial(example, 'variable').thermal.bulkDensityKgM3).toBeCloseTo(
      2307.65240098675,
      8,
    )
    const mixed = resolveMaterial(example, 'mixture')
    expect(mixed.familyId).toBe('compact')
    expect(mixed.familyProbability).toBe(0.2)
    expect(mixed.meanDensityKgM3).toBe(1825)
    expect(mixed.thermal.bulkDensityKgM3).toBeCloseTo(2805.101600657833, 8)
    expect(mixed.porosity).toBeCloseTo(1 - mixed.thermal.bulkDensityKgM3 / 3000, 12)
    expect(mixed.classical.bulkDensityKgM3).toBe(mixed.thermal.bulkDensityKgM3)
    for (const value of [
      mixed,
      mixed.classical,
      mixed.thermal,
      materialProfiles,
      variable,
      variable.families,
      aggregate,
      aggregate.bulkDensityKgM3,
    ])
      expect(Object.isFrozen(value)).toBe(true)
  })
  it('preserves incoming crossings, masses and assigned values across query order and filter changes', () => {
    const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
    const start = Date.UTC(2026, 11, 14, 8)
    const query = () =>
      createArrivals(837294).between(start, start + 120000, entryRegion(site, 150))
    const arrivals = query()
    const byId = new Map(arrivals.map((e) => [e.id, resolveMaterial(e, 'mixture')]))
    expect(byId.size).toBe(38)
    for (const entry of query()
      .reverse()
      .filter((e) => e.massMg >= 1)) {
      expect(resolveMaterial(entry, 'mixture')).toEqual(byId.get(entry.id))
    }
    expect(arrivals).toEqual(query())
  })
  it('keeps the same percentiles across revision and property edits, independently of the flight model', () => {
    const source = { ...variable, families: [{ ...aggregate, bulkDensityKgM3: flat(1000, 2000) }] }
    const a = prepareMaterialProfile(source)
    const b = prepareMaterialProfile({
      ...source,
      version: 2,
      families: [
        {
          ...aggregate,
          bulkDensityKgM3: flat(1400, 2600),
          properties: {
            shapeFactor: flat(1, 1.6),
            ablationS2M2: flat(1e-8, 2e-8),
            heatOfAblationJKg: flat(5e6, 7e6),
          },
        },
      ],
    })
    expect(b.key).not.toBe(a.key)
    source.families[0]!.bulkDensityKgM3 = flat(1, 2)
    expect(a.profile.families[0]!.bulkDensityKgM3).toEqual(flat(1000, 2000))
    const prior = a.resolve(example).thermal.bulkDensityKgM3
    const sampled = b.resolve(example)
    const percentile = (sampled.thermal.bulkDensityKgM3 - 1400) / 1200
    expect(percentile).toBeCloseTo((prior - 1000) / 1000, 12)
    expect((sampled.thermal.shapeFactor - 1) / 0.6).not.toBeCloseTo(percentile, 8)
    expect(sampled.thermal.shapeFactor).toBe(sampled.classical.shapeFactor)
    expect(sampled.classical.ablationS2M2).toBeGreaterThan(1e-8)
    expect(sampled.thermal.heatOfAblationJKg).not.toBe(referenceMaterial.heatOfAblationJKg)
    expect(a.resolve(example, 1)).not.toEqual(a.resolve(example))
    expect(a.resolve(example, 1)).toEqual(a.resolve(example, 1))
  })
  it('samples mixture families by relative abundance and preserves the triangular mean', () => {
    const counts: Record<string, number> = {}
    const n = 10000
    let mixedMean = 0,
      variableMean = 0
    for (let i = 0; i < n; i++) {
      const m = resolveMaterial(example, 'mixture', i)
      counts[m.familyId] = (counts[m.familyId] ?? 0) + 1
      mixedMean += m.thermal.bulkDensityKgM3 / n
      variableMean += resolveMaterial(example, 'variable', i).thermal.bulkDensityKgM3 / n
    }
    for (const family of materialProfiles.mixture.families)
      expect(Math.abs(counts[family.id]! / n - family.weight / 100)).toBeLessThan(0.02)
    expect(Math.abs(mixedMean - 1825)).toBeLessThan(20)
    expect(Math.abs(variableMean - 2000)).toBeLessThan(12)
  })
})
