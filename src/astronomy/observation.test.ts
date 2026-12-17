import { describe, expect, it } from 'vitest'
import { ecefToEci, eciToEcef } from './ephemeris'
import {
  eciToEquatorial,
  enuToHorizontal,
  equatorialToEci,
  horizontalToEnu,
  rotate,
  unrotate,
} from './frames'
import { equatorialToHorizontal, observeAt } from './observation'
import { parseUtc, ttMinusUtcSeconds, utcAt } from './time'
import { dot, magnitude, subtract } from './vector'
import reference from './reference.json'

const fixed = { raDeg: 112, decDeg: 33 }
const example = {
  epochUtcMs: parseUtc('2026-12-14', '08:00:00'),
  site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
}

describe('UTC and sky orientation', () => {
  it('parses UTC explicitly and handles leap days and fractional time across midnight', () => {
    const epoch = parseUtc('2024-02-29', '23:59:59')
    expect(utcAt(epoch, 1.25)).toBe(Date.UTC(2024, 2, 1, 0, 0, 0, 250))
    expect(utcAt(epoch, -59)).toBe(parseUtc('2024-02-29', '23:59'))
    expect(() => parseUtc('2025-02-29', '00:00')).toThrow(RangeError)
    expect(() => parseUtc('2024-02-29', '24:00')).toThrow(RangeError)
    expect(() => observeAt(example, NaN)).toThrow(RangeError)
  })

  // Independent IAU 2006/2000A and ERFA epv00, see docs/reference-astronomy.py.
  it.each(reference)('agrees with ERFA at $utc', (row) => {
    const sky = observeAt({ epochUtcMs: Date.parse(row.utc), site: row.site }, 0)
    expect(sky.jdUtc).toBeCloseTo(row.jdUtc, 8)
    expect(Math.abs(sky.gastDeg - row.gastDeg)).toBeLessThan(0.0002)
    expect(Math.abs(sky.solarLongitudeJ2000Deg - row.solarLongitudeJ2000Deg)).toBeLessThan(0.001)
    expect(Math.abs(sky.solarLongitudeApparentDeg - row.solarLongitudeApparentDeg)).toBeLessThan(
      0.001,
    )
    const horizontal = equatorialToHorizontal(fixed, sky.eciToEnu)
    expect(Math.abs(horizontal.azimuthDeg - row.azimuthDeg)).toBeLessThan(0.002)
    expect(Math.abs(horizontal.altitudeDeg - row.altitudeDeg)).toBeLessThan(0.001)
  })

  it('keeps J2000 UTC noon distinct from the TT epoch', () => {
    const instant = observeAt({ ...example, epochUtcMs: parseUtc('2000-01-01', '12:00') }, 0)
    expect(instant.jdUtc).toBe(2451545)
    expect((instant.jdTt - instant.jdUtc) * 86400).toBeCloseTo(64.184, 3)
    // USNO J2000.0 corresponds to 11:58:55.816 UTC.
    expect(
      observeAt(example, (Date.parse('2000-01-01T11:58:55.816Z') - example.epochUtcMs) / 1000).jdTt,
    ).toBe(2451545)
  })

  it('selects the IERS offset at UTC midnight, independent of the machine time zone', () => {
    expect(ttMinusUtcSeconds(Date.UTC(1971, 11, 31))).toBeNull()
    expect(ttMinusUtcSeconds(Date.UTC(1972, 0, 1))).toBeCloseTo(42.184)
    expect(ttMinusUtcSeconds(Date.UTC(2017, 0, 1) - 1)).toBeCloseTo(68.184)
    expect(ttMinusUtcSeconds(Date.UTC(2017, 0, 1))).toBeCloseTo(69.184)
    expect(ttMinusUtcSeconds(example.epochUtcMs)).toBeCloseTo(69.184)
  })

  it('maps the same UTC to the same sky irrespective of playback and epoch', () => {
    const start = observeAt(example, 0)
    const later = observeAt(example, 3600)
    expect(later.gastDeg - start.gastDeg).toBeCloseTo(15.041, 3)
    expect(observeAt({ ...example, epochUtcMs: example.epochUtcMs - 3600_000 }, 3600)).toEqual(
      start,
    )
    expect(start.sun.altitudeDeg).toBeLessThan(0)
    expect(start.geminids?.altitudeDeg).toBeGreaterThan(80)
    expect(start.geminids?.raDeg).toBeCloseTo(111.76, 2)
    expect(observeAt(example, 30 * 86400).geminids).toBeNull()
  })

  it('rotates J2000 positions without translation and inverts both local and global frames', () => {
    const sky = observeAt(example, 123.456)
    const point = { x: 6500, y: -371, z: 1200 }
    expect(magnitude(subtract(ecefToEci(eciToEcef(point, sky), sky), point))).toBeLessThan(1e-8)
    for (const frame of [sky.eciToEnu, sky.galacticToEnu]) {
      expect(dot(frame[0], frame[2])).toBeCloseTo(0, 9)
      expect(magnitude(subtract(unrotate(rotate(point, frame), frame), point))).toBeLessThan(1e-6)
    }
    const east = observeAt({ ...example, site: { ...example.site, longitudeDeg: 15 } }, 123.456)
    expect(east.localSiderealDeg).toBeCloseTo(sky.gastDeg + 15, 8)
    expect(east.solarLongitudeJ2000Deg).toEqual(sky.solarLongitudeJ2000Deg)
    expect(east.geminids?.altitudeDeg).not.toEqual(sky.geminids?.altitudeDeg)
  })

  it('converts directions through north, east and zenith without losing the angle quadrant', () => {
    expect(enuToHorizontal({ x: 0, y: 3, z: 0 })).toEqual({ azimuthDeg: 0, altitudeDeg: 0 })
    expect(enuToHorizontal({ x: 2, y: 0, z: 0 })).toEqual({ azimuthDeg: 90, altitudeDeg: 0 })
    expect(enuToHorizontal({ x: 0, y: 0, z: 1 })).toEqual({ azimuthDeg: 0, altitudeDeg: 90 })
    const local = enuToHorizontal(horizontalToEnu({ azimuthDeg: 312, altitudeDeg: -7 }))
    expect(local.azimuthDeg).toBeCloseTo(312)
    expect(local.altitudeDeg).toBeCloseTo(-7)
    const sky = eciToEquatorial(equatorialToEci(fixed))
    expect(sky.raDeg).toBeCloseTo(fixed.raDeg)
    expect(sky.decDeg).toBeCloseTo(fixed.decDeg)
    expect(() => eciToEquatorial({ x: 0, y: 0, z: 0 })).toThrow(RangeError)
    expect(() => equatorialToEci({ raDeg: 0, decDeg: 91 })).toThrow(RangeError)
  })
})
