import { describe, expect, it } from 'vitest'
import {
  atmosphereIntervals,
  earthOccludes,
  ecefDirectionToEnu,
  ecefToEnu,
  ecefToGeodetic,
  enuDirectionToEcef,
  enuToEcef,
  geodeticToEcef,
  isBelowHorizon,
  rayEllipsoidInterval,
  WGS84,
} from './earth'
import type { Vec3 } from './vector'

function expectVector(actual: Vec3, expected: Vec3, toleranceKm = 1e-9) {
  for (const axis of ['x', 'y', 'z'] as const) {
    expect(Math.abs(actual[axis] - expected[axis])).toBeLessThan(toleranceKm)
  }
}

const zero = { x: 0, y: 0, z: 0 }
const equator = { latitudeDeg: 0, longitudeDeg: 0, elevationM: 0 }

describe('WGS 84 and local coordinates', () => {
  // https://epsg.io/9602-method and https://epsg.io/9836-method
  // The same North Sea point is printed to millimetre precision in EPSG:9836.
  const northSea = {
    latitudeDeg: 53 + 48 / 60 + 33.82 / 3600,
    longitudeDeg: 2 + 7 / 60 + 46.38 / 3600,
    elevationM: 73,
  }
  const northSeaEcef = { x: 3771.793968, y: 140.253342, z: 5124.304349 }
  const site = { latitudeDeg: 55, longitudeDeg: 5, elevationM: 200 }

  it('matches the EPSG:9602 geodetic example in both directions', () => {
    expectVector(geodeticToEcef(northSea), northSeaEcef, 1e-6)
    const point = ecefToGeodetic(northSeaEcef)
    expect(point.latitudeDeg).toBeCloseTo(northSea.latitudeDeg, 7)
    expect(point.longitudeDeg).toBeCloseTo(northSea.longitudeDeg, 7)
    expect(point.elevationM).toBeCloseTo(73, 3)
  })

  it('matches the EPSG:9836 local frame to one millimetre', () => {
    const enu = { x: -189.013869, y: -128.64204, z: -4.220171 }
    expectVector(ecefToEnu(northSeaEcef, site), enu, 1e-6)
    expectVector(enuToEcef(enu, site), northSeaEcef, 1e-6)
    expectVector(ecefToEnu(geodeticToEcef(site), site), zero)
  })

  it('rotates directions without translating them', () => {
    const v = { x: 1, y: 2, z: 3 }
    expectVector(ecefDirectionToEnu(v, equator), { x: 2, y: 3, z: 1 })
    expectVector(enuDirectionToEcef(ecefDirectionToEnu(v, site), site), v)
    expectVector(
      enuDirectionToEcef(v, { ...site, elevationM: 400000 }),
      enuDirectionToEcef(v, site),
    )
  })

  it.each([-90, 90])('handles the pole at %d° without division by zero', (latitudeDeg) => {
    const point = geodeticToEcef({ latitudeDeg, longitudeDeg: 70, elevationM: 0 })
    expectVector(point, { x: 0, y: 0, z: Math.sign(latitudeDeg) * 6356.752314245 }, 1e-8)
    expect(ecefToGeodetic(point)).toEqual({
      latitudeDeg,
      longitudeDeg: 0,
      elevationM: expect.closeTo(0, 5),
    })
  })

  it.each([
    { latitudeDeg: -88.9, longitudeDeg: -180, elevationM: -430 },
    { latitudeDeg: -31, longitudeDeg: 180, elevationM: 400000 },
    { latitudeDeg: 41.87, longitudeDeg: -87.63, elevationM: 35786000 },
  ])('round-trips heights above and below the ellipsoid at $latitudeDeg°', (source) => {
    const inverse = ecefToGeodetic(geodeticToEcef(source))
    expect(inverse.latitudeDeg).toBeCloseTo(source.latitudeDeg, 10)
    expect(inverse.longitudeDeg).toBeCloseTo(source.longitudeDeg, 10)
    expect(inverse.elevationM).toBeCloseTo(source.elevationM, 5)
  })

  it('rejects invalid observer sites and undefined coordinates', () => {
    for (const invalid of [{ latitudeDeg: 91 }, { longitudeDeg: -181 }, { elevationM: NaN }]) {
      expect(() => geodeticToEcef({ ...site, ...invalid })).toThrow(RangeError)
    }
    expect(() => ecefToGeodetic(zero)).toThrow(RangeError)
    expect(() => ecefDirectionToEnu({ ...zero, x: Infinity }, site)).toThrow(RangeError)
  })
})

describe('forward ray intervals and Earth occlusion', () => {
  const radius = WGS84.equatorialRadiusKm
  const surface = { x: radius, y: 0, z: 0 }
  const orbit = { x: radius + 400, y: 0, z: 0 }
  const up = { x: 1, y: 0, z: 0 }
  const down = { x: -3, y: 0, z: 0 }

  it('handles exterior, interior, tangent and outward rays', () => {
    expect(rayEllipsoidInterval(orbit, up)).toBeNull()
    expect(rayEllipsoidInterval(orbit, { x: 0, y: 1, z: 0 })).toBeNull()
    expect(rayEllipsoidInterval(zero, up)).toEqual({ nearKm: 0, farKm: radius })
    expect(rayEllipsoidInterval({ x: radius, y: -20, z: 0 }, { x: 0, y: 2, z: 0 })).toEqual({
      nearKm: 20,
      farKm: 20,
    })
    expect(rayEllipsoidInterval(zero, { x: 0, y: 0, z: 2 })?.farKm).toBeCloseTo(
      WGS84.polarRadiusKm,
      9,
    )
  })

  it('distinguishes horizon rays from finite sight lines, including contact', () => {
    expect(isBelowHorizon(surface, up)).toBe(false)
    expect(isBelowHorizon(surface, down)).toBe(true)
    expect(isBelowHorizon(surface, { x: 0, y: 1, z: 0 })).toBe(false)
    expect(isBelowHorizon(orbit, down)).toBe(true)
    expect(earthOccludes(orbit, { x: radius + 100, y: 0, z: 0 })).toBe(false)
    expect(earthOccludes(orbit, surface)).toBe(false)
    expect(earthOccludes(orbit, orbit)).toBe(false)
    expect(earthOccludes(surface, { x: -radius, y: 0, z: 0 })).toBe(true)
  })

  it('accounts for horizon dip at elevated sites', () => {
    const dip = Math.acos(radius / orbit.x)
    const ray = (angle: number) => ({ x: -Math.sin(angle), y: Math.cos(angle), z: 0 })
    expect(isBelowHorizon(orbit, ray(dip - 0.001))).toBe(false)
    expect(isBelowHorizon(orbit, ray(dip))).toBe(false)
    expect(isBelowHorizon(orbit, ray(dip + 0.001))).toBe(true)
  })

  it('resolves grazing rays at a mid-latitude surface site', () => {
    const site = { latitudeDeg: 42, longitudeDeg: -88, elevationM: 0 }
    const origin = geodeticToEcef(site)
    const north = (z: number) => enuDirectionToEcef({ x: 0, y: 1, z }, site)
    expect(isBelowHorizon(origin, north(1e-8))).toBe(false)
    expect(isBelowHorizon(origin, north(0))).toBe(false)
    expect(isBelowHorizon(origin, north(-1e-8))).toBe(true)
  })

  it('uses configurable atmospheric boundaries and physical ray distances in km', () => {
    expect(atmosphereIntervals(surface, up)).toEqual([{ nearKm: 0, farKm: 120 }])
    expect(atmosphereIntervals(surface, up, { bottomKm: 70, topKm: 130 })).toEqual([
      { nearKm: 70, farKm: 130 },
    ])
    expect(atmosphereIntervals(orbit, up)).toEqual([])
    expect(atmosphereIntervals(orbit, down)).toEqual([
      { nearKm: 280, farKm: 400 },
      { nearKm: 400 + 2 * radius, farKm: 520 + 2 * radius },
    ])
  })

  it('rejects degenerate rays and shells', () => {
    expect(() => rayEllipsoidInterval(orbit, zero)).toThrow(RangeError)
    expect(() => atmosphereIntervals(surface, up, { bottomKm: 70, topKm: 70 })).toThrow(RangeError)
    expect(() => atmosphereIntervals(surface, up, { bottomKm: -1, topKm: 120 })).toThrow(RangeError)
  })
})
