import { describe, expect, it } from 'vitest'
import { perseidShower } from '../simulation/showers'
import { ephemerisAt } from './ephemeris'
import { calendarRadiant, geminidRadiant } from './radiant'

it('wraps calendar longitudes and interpolates right ascension across north', () => {
  const knots = [
    [354, 356, -45],
    [362, 4, -43],
  ] as const
  expect(calendarRadiant(354, knots)).toEqual({ raDeg: 356, decDeg: -45 })
  expect(calendarRadiant(-2, knots)).toEqual({ raDeg: 0, decDeg: -44 })
  expect(calendarRadiant(0, knots)).toEqual({ raDeg: 2, decDeg: -43.5 })
  expect(calendarRadiant(2, knots)).toBeNull()
  expect(calendarRadiant(353.999, knots)).toBeNull()
  expect(calendarRadiant(0, undefined)).toBeNull()
})

describe('Perseid calendar', () => {
  const calendar = perseidShower.guide.calendar
  const longitude = (month: number, day: number) =>
    ephemerisAt(Date.UTC(2026, month - 1, day)).solarLongitudeJ2000Deg

  // IMO 2026 Table 6. The July 17 boundary interpolates the July 15–20 pair.
  it.each([
    [7, 17, 8, 50.8],
    [7, 20, 11, 52],
    [7, 25, 22, 53],
    [7, 30, 29, 54],
    [8, 5, 37, 56],
    [8, 10, 45, 57],
    [8, 15, 51, 58],
    [8, 20, 57, 58],
  ])('follows the published guide on %i/%i UTC', (month, day, ra, dec) => {
    const x = longitude(month, day)
    const guide = calendarRadiant(x, calendar)!
    expect(guide.raDeg).toBeCloseTo(ra, 7)
    expect(guide.decDeg).toBeCloseTo(dec, 7)
  })

  it('spans the active interval with an exclusive final guide knot', () => {
    expect(calendarRadiant(longitude(7, 17) - 1e-6, calendar)).toBeNull()
    const end = longitude(8, 25)
    expect(calendarRadiant(end - 1e-6, calendar)!.raDeg).toBeCloseTo(63, 4)
    expect(calendarRadiant(end, calendar)).toBeNull()
    expect(calendarRadiant(longitude(12, 14), calendar)).toBeNull()
  })
})

describe('Geminid mean radiant', () => {
  it('reproduces the IMO peak in degrees, including equivalent signed longitudes', () => {
    expect(geminidRadiant(262.2)).toEqual({ raDeg: 112, decDeg: 33 })
    expect(geminidRadiant(-97.8)).toEqual(geminidRadiant(262.2))
  })

  // Independent J2000 solar longitudes for December 2026 at 14 UT, calculated
  // with ERFA epv00 (TT) and eqec06 (J2000). Compare with IMO 2026, Table 6.
  it.each([
    [5, 253.067157, 103, 33],
    [10, 258.145966, 108, 33],
    [15, 263.230536, 113, 33],
    [20, 268.318451, 118, 32],
  ])('matches the rounded coordinates for December %i', (_, longitude, ra, dec) => {
    const radiant = geminidRadiant(longitude)!
    expect(radiant.raDeg).toBeCloseTo(ra, 1)
    expect(radiant.decDeg).toBeCloseTo(dec, 1)
  })

  it('interpolates both components between the last two tabulated positions', () => {
    const radiant = geminidRadiant((263.230536 + 268.318451) / 2)!
    expect(radiant.raDeg).toBeCloseTo(115.5, 1)
    expect(radiant.decDeg).toBeCloseTo(32.5, 1)
  })

  it('reports a direction only in the solar-longitude window and rejects invalid inputs', () => {
    expect(geminidRadiant(251.45)).toBeNull()
    expect(geminidRadiant(251.46)).not.toBeNull()
    expect(geminidRadiant(268.73)).not.toBeNull()
    expect(geminidRadiant(268.74)).toBeNull()
    expect(geminidRadiant(0)).toBeNull()
    expect(() => geminidRadiant(NaN)).toThrow(RangeError)
    expect(() => geminidRadiant(Infinity)).toThrow(RangeError)
  })
})
