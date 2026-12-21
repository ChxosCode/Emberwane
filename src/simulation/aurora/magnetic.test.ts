import { describe, expect, it } from 'vitest'
import { ecefToGeodetic } from '../../astronomy/earth'
import { eciToEcef, ephemerisAt } from '../../astronomy/ephemeris'
import { DEG } from '../../astronomy/frames'
import { dot, magnitude } from '../../astronomy/vector'
import {
  equatorwardLatitude,
  magneticCoordinates,
  magneticMidnight,
  magneticPosition,
  magneticUp,
} from './magnetic'

describe('centered dipole placement', () => {
  it('recovers both WMM2025 geodetic poles and the Chicago magnetic latitude', () => {
    for (const sign of [-1, 1]) {
      const pole = ecefToGeodetic(magneticPosition(sign * 90, 120, 0))
      expect(pole.latitudeDeg).toBeCloseTo(sign * 80.85, 2)
      expect(pole.longitudeDeg).toBeCloseTo(sign > 0 ? -72.76 : 107.24, 8)
      expect(magneticCoordinates(pole).longitudeDeg).toBe(0)
      expect(
        magneticCoordinates({ latitudeDeg: 90 * sign, longitudeDeg: 0, elevationM: 0 }).latitudeDeg,
      ).toBeCloseTo(sign * 80.79, 8)
    }
    const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
    expect(magneticCoordinates(chicago).latitudeDeg).toBeCloseTo(50.535, 3)
  })

  it.each([-78, -51, 0, 66, 89])('round trips across the longitude seam at %d°', (latitudeDeg) => {
    for (const longitudeDeg of [-0.02, 90, 360.02]) {
      const site = ecefToGeodetic(magneticPosition(latitudeDeg, longitudeDeg, 400))
      expect(Math.abs(site.elevationM - 400000)).toBeLessThan(1)
      const magnetic = magneticCoordinates(site)
      expect(magnetic.latitudeDeg).toBeCloseTo(latitudeDeg, 9)
      expect(magnetic.longitudeDeg).toBeCloseTo((longitudeDeg + 360) % 360, 9)
    }
  })

  it('points outward along field lines with dip inclination in both hemispheres', () => {
    for (const latitude of [-90, -65, 0, 65, 90]) {
      const point = magneticPosition(latitude, 10, 100)
      const up = magneticUp(point)
      const inclination = Math.atan(2 * Math.tan(Math.abs(latitude) * DEG))
      expect(magnitude(up)).toBeCloseTo(1, 12)
      expect(dot(point, up) / magnitude(point)).toBeCloseTo(Math.sin(inclination), 12)
      if (Math.abs(latitude) === 65) {
        const higher = { x: point.x + up.x, y: point.y + up.y, z: point.z + up.z }
        expect(Math.abs(magneticCoordinates(ecefToGeodetic(higher)).latitudeDeg)).toBeLessThan(65)
      }
    }
  })

  it('tracks the dark magnetic meridian across dates and direct seeks', () => {
    const instant = Date.UTC(2026, 11, 14, 8) + 0.125
    const initial = magneticMidnight(instant)
    for (const utc of [Date.UTC(1900, 0), Date.UTC(2100, 5), instant]) {
      const sky = ephemerisAt(utc)
      const sun = eciToEcef(sky.sunEciKm, sky)
      const midnight = magneticMidnight(utc)
      const dark = magneticPosition(0, midnight, 0)
      const side = magneticPosition(0, midnight + 90, 0)
      expect(dot(sun, dark)).toBeLessThan(0)
      expect(dot(sun, side) / (magnitude(sun) * magnitude(side))).toBeCloseTo(0, 12)
    }
    expect(magneticMidnight(instant)).toBe(initial)
  })

  it('widens the oval with activity and rejects invalid inputs', () => {
    expect([0, 4.5, 9].map(equatorwardLatitude)).toEqual([66, 57, 48])
    expect(() => equatorwardLatitude(10)).toThrow(RangeError)
    expect(() => magneticUp({ x: 0, y: 0, z: 0 })).toThrow(RangeError)
    expect(() => magneticPosition(91, 0, 100)).toThrow(RangeError)
    expect(() => magneticPosition(90, Infinity, 100)).toThrow(RangeError)
    expect(() => magneticPosition(60, 0, -1)).toThrow(RangeError)
  })
})
