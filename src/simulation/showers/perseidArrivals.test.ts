import { describe, expect, it } from 'vitest'
import { ecefDirectionToEnu, WGS84 } from '../../astronomy/earth'
import { eciToEcef, ephemerisAt } from '../../astronomy/ephemeris'
import { dot, magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion, type Entry, type EntryRegion } from '../arrivals'
import { intersectEntry, planeBounds, streamPlane } from '../arrivals/geometry'
import { meanStream, sampleStream } from '../arrivals/kinematics'
import { perseidKinematics as motion, perseids } from './perseids'

const start = Date.UTC(2026, 7, 13, 8)
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const local = entryRegion(chicago, 150)
const seed = 837294

function within(global: Entry[], region: EntryRegion) {
  return global.filter(
    (e) => magnitude(subtract(e.positionEcefKm, region.centerEcefKm)) <= region.radiusKm,
  )
}

describe('PER v1 physical crossings', () => {
  it('pins a Chicago crossing and replays the minute across seeks, splits and mass cuts', () => {
    const sky = createArrivals(seed, perseids)
    const end = start + 60_000
    const minute = sky.between(start, end, local)
    expect(minute).toHaveLength(21)
    const first = minute[0]!
    expect(first).toMatchObject({
      id: 'PER.1.v1.837294.stream.2ydbk0.-41.0.0',
      showerId: 'PER',
      showerVersion: 1,
      populationId: 'stream',
      utcMs: start + 2184,
    })
    expect(first.massMg).toBeCloseTo(0.04782195702567, 12)
    expect(first.geocentricKmS).toBeCloseTo(58.2514165672, 9)
    expect(first.relativeKmS).toBeCloseTo(59.4486541314, 9)
    expect(first.latitudeDeg).toBeCloseTo(42.40637267, 7)
    expect(first.longitudeDeg).toBeCloseTo(-89.20197864, 7)

    const aboveCut = minute.filter((e) => e.massMg >= 0.2)
    expect(aboveCut).toHaveLength(5)
    const split = aboveCut[2]!.utcMs
    const right = sky.between(split, end, local)
    expect(right[0]).toEqual(aboveCut[2])
    expect(sky.recent(split, 1, local)).toEqual([aboveCut[2]])
    expect(sky.recent(Date.UTC(2026, 11, 14), 60_000, local)).toEqual([])
    expect([...sky.between(start, split, local), ...right]).toEqual(minute)
    const replay = createArrivals(seed, structuredClone(perseids)).forPopulation('stream')
    expect(replay.flux(140, 0.2)).toBeLessThan(replay.flux(140))
    const restored = replay.recent(end - 1, 60_000, local)
    expect(restored.filter((e) => e.massMg >= 0.2)).toEqual(aboveCut)
    expect(restored).toEqual(minute)
  })

  it('crosses the expanded WGS 84 ellipsoid inward at the gravity- and rotation-corrected speed', () => {
    const a = WGS84.equatorialRadiusKm + 120
    const b = WGS84.polarRadiusKm + 120
    const events = createArrivals(seed, perseids).between(start, start + 60_000, local)
    expect(events.length).toBeGreaterThan(0)
    for (const e of events) {
      const { x, y, z } = e.positionEcefKm
      expect((x * x + y * y) / a ** 2 + (z / b) ** 2).toBeCloseTo(1, 11)
      const normal = { x: x / a ** 2, y: y / a ** 2, z: z / b ** 2 }
      expect(dot(normal, e.velocityEcefKmS)).toBeLessThan(0)
      expect(e.entryAngleDeg).toBeGreaterThan(0)
      expect(e.entryAngleDeg).toBeLessThanOrEqual(90)
      const speed = Math.sqrt(
        e.geocentricKmS ** 2 + (2 * 398600.4418) / magnitude(e.positionEcefKm),
      )
      expect(e.entryKmS).toBeCloseTo(speed, 10)
      expect(dot(e.velocityEciKmS, e.radiantEci)).toBeCloseTo(-speed, 10)
      // Compare the block's spin approximation with a fresh orientation at the crossing.
      const air = { x: -7.292115e-5 * y, y: 7.292115e-5 * x, z: 0 }
      const relative = subtract(eciToEcef(e.velocityEciKmS, ephemerisAt(e.utcMs)), air)
      expect(magnitude(subtract(e.velocityEcefKmS, relative))).toBeLessThan(1e-7)
      expect(e.relativeKmS).toBeCloseTo(magnitude(relative), 7)
    }
  })

  it.each([
    [seed, start],
    [1, start - 6 * 3_600_000],
  ])('matches a whole-Earth scan across overlapping and polar regions for seed %i', (seed, t) => {
    const sky = createArrivals(seed, perseids)
    const from = t - 500,
      to = t + 500
    const global = sky.between(from, to)
    const west = entryRegion({ ...chicago, longitudeDeg: -92 }, 1000)
    const east = entryRegion(chicago, 1000)
    expect(within(within(global, west), east).length).toBeGreaterThan(0)
    const north = entryRegion({ ...chicago, latitudeDeg: 90 }, 1000)
    const south = entryRegion({ ...chicago, latitudeDeg: -90 }, 1000)
    // Wide flight searches can have their centers displaced from the
    // surface. Test clipped corners against the unpruned global query.
    const wide = entryRegion(chicago, 3800)
    const offset = {
      centerEcefKm: { ...wide.centerEcefKm, z: wide.centerEcefKm.z + 600 },
      radiusKm: wide.radiusKm,
    }
    expect(within(global, north).length).toBeGreaterThan(0)
    expect(within(global, south)).toEqual([])
    for (const region of [east, west, north, south, offset]) {
      expect(sky.between(from, to, region)).toEqual(within(global, region))
    }
  })

  it('finds the grazing particle when the mean radiant is below the horizon', () => {
    const site = { latitudeDeg: 0, longitudeDeg: -123, elevationM: 0 }
    const region = entryRegion(site, 150)
    const t = start + 33_344
    const sky = createArrivals(6, perseids)
    const global = sky.between(t - 500, t + 500)
    const found = sky.between(t - 500, t + 500, region)
    expect(found).toEqual(within(global, region))
    expect(found).toHaveLength(1)
    const e = found[0]!
    expect(e.id).toBe('PER.1.v1.6.stream.2ydbk3.-66.-1.0')
    expect(e.utcMs).toBe(t)
    expect(e.entryAngleDeg).toBeCloseTo(0.94713013, 6)
    const frame = ephemerisAt(t)
    const mean = meanStream(motion, frame.solarLongitudeJ2000Deg)
    expect(ecefDirectionToEnu(eciToEcef(mean.radiant, frame), site).z).toBeLessThan(0)
    expect(ecefDirectionToEnu(eciToEcef(e.radiantEci, frame), site).z).toBeGreaterThan(0)
  })

  it('keeps a nearly 8° halo grazer inside both global and regional plane bounds', () => {
    const frame = ephemerisAt(start)
    const mean = meanStream(motion, frame.solarLongitudeJ2000Deg)
    const plane = streamPlane(mean.radiant, motion.maxOffsetDeg)
    // Force the outer component, near its cutoff and pointing east along the plane's u axis.
    const draws = [0.1, 1 - 1e-9, 1e-9]
    const sample = sampleStream(
      motion,
      mean,
      () => draws.shift()!,
      () => 0.5,
    )
    expect(sample.offsetDeg).toBeGreaterThan(7.999)
    expect(sample.offsetDeg).toBeLessThanOrEqual(8)
    const u = 7402 // km, over 900 km beyond the untilted shell radius
    const hit = intersectEntry(plane, frame, 9.999, sample.radiant, sample.geocentricKmS, u, 0)!
    expect(hit.entryAngleDeg).toBeLessThan(1)
    const region = { centerEcefKm: hit.positionEcefKm, radiusKm: 0.1 }
    for (const bounds of [planeBounds(plane, frame, 10), planeBounds(plane, frame, 10, region)]) {
      expect(u).toBeLessThanOrEqual(bounds.limit)
      expect(Math.hypot(u - bounds.u, bounds.v)).toBeLessThanOrEqual(bounds.margin)
      expect(Math.abs(u - bounds.u)).toBeLessThanOrEqual(bounds.margin)
      expect(Math.abs(bounds.v)).toBeLessThanOrEqual(bounds.margin)
    }
  })
})
