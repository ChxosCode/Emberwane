import { describe, expect, it } from 'vitest'
import { createArrivals, createEntryLookup, entryRegion } from './index'
import { geminidShower, perseidShower, showerKey, streamMetrics } from '../showers'
import { meteorControls, naturalMeteors, nextMeteorSeed, withMeteorControls } from './controls'

const seed = 837294
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const region = entryRegion(site, 600)

describe.each([
  [geminidShower, Date.UTC(2026, 11, 14, 8), 261.98],
  [perseidShower, Date.UTC(2026, 7, 13, 8), 140],
] as const)('$0.name observation controls', (shower, start, peak) => {
  const end = start + 60000
  const sample = (activity: number, fireballs: 0 | 1 | 2 | 3 = 0) =>
    withMeteorControls(shower, { activity, fireballs, brightness: 1 })

  it('adds or thins a stable population and reproduces each entry from its exact cell', () => {
    const entries = (rate: number) => createArrivals(seed, sample(rate)).between(start, end, region)
    const standard = createArrivals(seed, shower).between(start, end, region)
    expect(entries(100)).toEqual(standard)
    const half = entries(50)
    const more = entries(175)
    expect(half.length).toBeGreaterThan(0)
    expect(half.length).toBeLessThan(standard.length)
    expect(more.length).toBeGreaterThan(standard.length)
    const lookup = createEntryLookup(seed, sample(175))
    for (const entry of [...half, ...standard, ...more]) expect(lookup(entry)).toEqual(entry)
    const reduced = createEntryLookup(seed, sample(50))
    expect(standard.filter((e) => reduced(e))).toEqual(half)
    const split = start + 24235,
      query = createArrivals(seed, structuredClone(sample(175)))
    expect([...query.between(start, split, region), ...query.between(split, end, region)]).toEqual(
      more,
    )
  })

  it('adds heavy candidates without changing ordinary or already-added arrivals', () => {
    const query = createArrivals(seed, sample(150, 3))
    const ordinary = createArrivals(seed, sample(150)).between(start, end, region)
    const all = query.between(start, end, region)
    const added = all.filter((entry) => entry.id.includes('.heavy1.'))
    expect(added.length).toBeGreaterThan(0)
    expect(all.filter((entry) => !added.includes(entry))).toEqual(ordinary)
    const lookup = createEntryLookup(seed, sample(150, 3))
    for (const entry of added) {
      expect(entry.massMg).toBeGreaterThanOrEqual(10000)
      expect(lookup(entry)).toEqual(entry)
    }
    const base = createArrivals(seed, shower)
    for (const rank of [0, 1, 2, 3] as const) {
      const changed = sample(150, rank)
      const arrivals = createArrivals(seed, changed)
      const metrics = streamMetrics(changed, peak, 0)
      expect(metrics.activity).toBe(1)
      expect(metrics.flux).toBeCloseTo(arrivals.flux(peak), 14)
      expect(arrivals.flux(peak) / base.flux(peak)).toBeCloseTo(
        1.5 * (1 + [0, 0.001, 0.005, 0.02][rank]!),
      )
      expect(arrivals.between(start, end, region).every((entry) => lookup(entry))).toBe(true)
      expect(arrivals.between(Date.UTC(2026, 3, 1), Date.UTC(2026, 3, 1, 0, 1), region)).toEqual([])
    }
  })

  it('separates display gain, global activity, exceptional events and regeneration', () => {
    const sky = withMeteorControls(shower, { ...naturalMeteors, brightness: 12, originalSeed: 0 })
    expect(meteorControls(sky).brightness).toBe(12)
    expect(meteorControls(shower, true).brightness).toBe(40)
    expect(showerKey(sky)).toBe(showerKey(shower))
    expect(showerKey(sample(100, 1))).not.toBe(showerKey(shower))
    expect(showerKey(sample(75))).not.toBe(showerKey(shower))
    expect(withMeteorControls(sky, naturalMeteors)).toEqual(shower)
    expect(nextMeteorSeed(seed)).not.toBe(seed)
    expect(nextMeteorSeed(0xffffffff)).toBeGreaterThanOrEqual(0)
    expect(nextMeteorSeed(0xffffffff)).toBeLessThanOrEqual(0xffffffff)
    expect(() => sample(Infinity)).toThrow()
  })
})
