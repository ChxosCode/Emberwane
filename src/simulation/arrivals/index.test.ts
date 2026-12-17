import { describe, expect, it } from 'vitest'
import { WGS84 } from '../../astronomy/earth'
import { ephemerisAt } from '../../astronomy/ephemeris'
import { dot, magnitude, subtract } from '../../astronomy/vector'
import { intersectEntry, streamPlane } from './geometry'
import { createArrivals, entryRegion, ENTRY_KM, geminids, type Shower } from './index'

const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chicago = entryRegion(site, 200)
const base = geminids.populations[0]!

describe('absolute UTC and world identities', () => {
  it('is bit-for-bit stable after a solar light-time query primed the nutation cache', () => {
    const sky = createArrivals(37)
    const region = entryRegion(site, 600)
    const expected = sky.between(start, start + 10000, region)
    expect(expected.length).toBeGreaterThan(0)
    ephemerisAt(start + 499000)
    expect(sky.between(start, start + 10000, region)).toEqual(expected)
  })

  it('rebuilds overlapping windows across midnight, including exact millisecond boundaries', () => {
    const sky = createArrivals(374740)
    const midnight = Date.UTC(2026, 11, 14)
    const from = midnight - 32123
    const to = midnight + 45456
    const whole = sky.between(from, to, chicago)
    expect(whole.some((e) => e.utcMs < midnight)).toBe(true)
    expect(whole.some((e) => e.utcMs >= midnight)).toBe(true)
    expect(new Set(whole.map((e) => e.id)).size).toBe(whole.length)
    const split = whole[Math.floor(whole.length / 2)]!.utcMs
    const right = sky.between(split, to, chicago)
    expect(right[0]!.utcMs).toBe(split)
    expect([...sky.between(from, split, chicago), ...right]).toEqual(whole)
    expect(sky.recent(split, split - from + 1, chicago)).toEqual(
      whole.filter((e) => e.utcMs <= split),
    )
  })

  it('preserves replay across distant seeks and isolates mass draws from entry physics', () => {
    const sky = createArrivals(27)
    const entries = sky.recent(start, 60000, chicago)
    expect(entries.length).toBeGreaterThan(0)
    expect(sky.recent(Date.UTC(2024, 5, 21), 60000, chicago)).toEqual([])
    expect(sky.recent(start, 60000, chicago)).toEqual(entries)
    expect(createArrivals(27).recent(start, 60000, chicago)).toEqual(entries)
    const other = createArrivals(28).recent(start, 60000, chicago)
    expect(other.map((e) => e.utcMs)).not.toEqual(entries.map((e) => e.utcMs))

    const changed = createArrivals(27, {
      ...geminids,
      populations: [{ ...base, mass: { ...base.mass, index: 2.1 } }],
    }).recent(start, 60000, chicago)
    expect(changed.map((e) => e.massMg)).not.toEqual(entries.map((e) => e.massMg))
    expect(changed.map((e, i) => ({ ...e, massMg: entries[i]!.massMg }))).toEqual(entries)
  })

  it('selects identical crossings from overlapping sites and the global sky', () => {
    const sky = createArrivals(2026)
    const global = sky.between(start, start + 2000)
    expect(global.length).toBeGreaterThan(1000)
    // Every downward crossing lands on the expanded ellipsoid.
    const a = WGS84.equatorialRadiusKm + ENTRY_KM
    const c = WGS84.polarRadiusKm + ENTRY_KM
    expect(
      global.every(
        ({ positionEcefKm: { x, y, z }, entryAngleDeg }) =>
          Math.abs((x * x + y * y) / (a * a) + (z * z) / (c * c) - 1) < 1e-10 &&
          entryAngleDeg > 0 &&
          entryAngleDeg <= 90,
      ),
    ).toBe(true)
    for (const lon of [-87, -90]) {
      const region = entryRegion({ ...site, longitudeDeg: lon }, 850)
      const subset = global.filter(
        (e) => magnitude(subtract(e.positionEcefKm, region.centerEcefKm)) <= region.radiusKm,
      )
      expect(subset.length).toBeGreaterThan(0)
      expect(sky.between(start, start + 2000, region)).toEqual(subset)
    }
  })
})

describe('physical flux and population calibration', () => {
  it('matches GMN thresholds and conserves expected counts through arbitrary time splits', () => {
    const sky = createArrivals(1)
    // Vida et al. (2022), §4. Combined 2020–21 flux above 1 mg with quoted uncertainty.
    expect(sky.flux(261.98, 0.2)).toBeCloseTo(0.02004, 9)
    expect(Math.abs(sky.flux(261.98, 1) - 0.0064)).toBeLessThan(0.00016)
    expect(sky.flux(261.98, 1000000)).toBe(0)
    const halfHour = start + 1800000
    const split = start + 300405
    const total = sky.expectedCount(start, halfHour, 100)
    expect(total).toBeCloseTo(1, 2)
    expect(
      sky.expectedCount(start, split, 100) + sky.expectedCount(split, halfHour, 100),
    ).toBeCloseTo(total, 12)
  })

  it('projects a tilted collection patch exactly once and recovers the mass fraction', () => {
    // At 08:00 UTC here the GMN radiant is ~29° up. A small horizontal
    // patch intercepts sin(h) times the flux on the perpendicular plane.
    const region = entryRegion({ latitudeDeg: 0, longitudeDeg: -35, elevationM: 0 }, 310)
    const seeds = 60
    let count = 0
    let above = 0
    for (let seed = 0; seed < seeds; seed++) {
      const events = createArrivals(seed).between(start, start + 120000, region)
      count += events.length
      above += events.filter((e) => e.massMg >= 1).length
    }
    // Approximate a 2-minute spherical cap by its center elevation and peak
    // flux. Allow 2% for this approximation, plus five Poisson deviations.
    const projected = Math.PI * region.radiusKm ** 2 * Math.sin((29 * Math.PI) / 180)
    const expected = 0.02004 * projected * seeds * (2 / 60)
    expect(Math.abs(count - expected)).toBeLessThan(0.02 * expected + 5 * Math.sqrt(expected))
    expect(Math.abs(above / count - 0.0064 / 0.02004)).toBeLessThan(0.035)
  })

  it('adds independent flux to normalized shares and keeps population identities order-independent', () => {
    const commonFlux = {
      nodes: [
        [0, 0.12],
        [360, 0.12],
      ],
    } as const
    const dust = { ...base, id: 'dust', activity: { weight: 3 } }
    const metal = { ...base, id: 'metal', activity: { weight: 1 } }
    const weighted: Shower = { ...geminids, commonFlux, populations: [dust, metal] }
    const sky = createArrivals(37, weighted)
    const mixed = createArrivals(37, { ...weighted, populations: [metal, base, dust] })
    expect(sky.flux(261.98)).toBeCloseTo(0.12, 12)
    expect(mixed.flux(261.98)).toBeCloseTo(0.14004, 12)
    expect(mixed.flux(20)).toBeCloseTo(0.12, 12)
    const entries = sky.recent(start, 300000, chicago)
    const all = mixed.recent(start, 300000, chicago)
    expect(all.filter((e) => e.populationId !== base.id)).toEqual(entries)
    expect(all.filter((e) => e.populationId === base.id)).toEqual(
      createArrivals(37).recent(start, 300000, chicago),
    )
    const ratio = entries.filter((e) => e.populationId === 'dust').length / entries.length
    expect(Math.abs(ratio - 0.75)).toBeLessThan(0.06)
  })

  it('rejects duplicate IDs, unsafe seeds, invalid shares and malformed queries', () => {
    const shared = {
      nodes: [
        [0, 1],
        [360, 1],
      ],
    } as const
    const weight = { ...base, activity: { weight: 1 } }
    const invalid: Shower[] = [
      { ...geminids, version: 0 },
      { ...geminids, populations: [] },
      { ...geminids, populations: [base, base] },
      { ...geminids, populations: [weight] },
      {
        ...geminids,
        commonFlux: shared,
        populations: [{ ...base, activity: { weight: 1, profile: shared } }],
      },
      { ...geminids, commonFlux: shared, populations: [{ ...base, activity: { weight: 0 } }] },
      { ...geminids, populations: [{ ...base, id: 'bad.id' }] },
    ]
    for (const shower of invalid) expect(() => createArrivals(1, shower)).toThrow(RangeError)
    expect(() => createArrivals(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError)
    const sky = createArrivals(0)
    expect(() => sky.between(start, start - 1)).toThrow(RangeError)
    expect(() => sky.between(start, start + 1, { ...chicago, radiusKm: NaN })).toThrow(RangeError)
    expect(() => sky.expectedCount(start, start + 1, -1)).toThrow(RangeError)
    expect(() => sky.expectedCount(start, start, 1, -1)).toThrow(RangeError)
    expect(() => sky.flux(262, -1)).toThrow(RangeError)
    expect(sky.between(start, start, chicago)).toEqual([])
  })
})

describe('upper atmospheric intersection', () => {
  const radius = WGS84.equatorialRadiusKm + ENTRY_KM
  const radiant = { x: 1, y: 0, z: 0 }
  const plane = streamPlane(radiant, 0)
  const frame = {
    gastDeg: 0,
    eciToEcefBasis: [radiant, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }],
  } as const

  it('adds gravitational speed and subtracts the rotating atmosphere at the equator', () => {
    const entry = intersectEntry(plane, frame, 0, radiant, 34, 0, 0)!
    expect(entry.positionEcefKm.x).toBeCloseTo(radius, 9)
    expect(entry.entryKmS ** 2).toBeCloseTo(34 ** 2 + (2 * 398600.4418) / radius, 9)
    expect(entry.velocityEciKmS.x).toBeCloseTo(-entry.entryKmS, 9)
    expect(entry.velocityEcefKmS.y).toBeCloseTo(-7.292115e-5 * radius, 9)
    expect(entry.relativeKmS).toBeGreaterThan(entry.entryKmS)
    expect(entry.flightFromPlaneS).toBeGreaterThan(0)
  })

  it('retains shallow inbound paths but excludes tangencies and misses', () => {
    const entry = intersectEntry(plane, frame, 0, radiant, 34, radius - 0.1, 0)!
    expect(dot(entry.positionEcefKm, entry.velocityEcefKmS)).toBeLessThan(0)
    expect(entry.entryAngleDeg).toBeGreaterThan(0)
    expect(entry.entryAngleDeg).toBeLessThan(1)
    expect(intersectEntry(plane, frame, 0, radiant, 34, radius, 0)).toBeNull()
    expect(intersectEntry(plane, frame, 0, radiant, 34, radius + 1, 0)).toBeNull()
  })
})
