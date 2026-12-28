import { describe, expect, test } from 'vitest'
import { observeAt } from '../../../src/astronomy/observation'
import { dot } from '../../../src/astronomy/vector'
import { ids, plate } from './geometry'
import { cometAt, motionRange } from './motion'
import { references } from './reference'

describe('Short comet study windows', () => {
  test.each(ids)('%s returns the bookmarked body and stops at the observation window', (id) => {
    const { startUtcMs, anchorUtcMs, endUtcMs } = motionRange(id)
    const ref = references[id]
    const body = cometAt(id, anchorUtcMs)!
    expect(body.utcMs).toBe(Date.parse(ref.utc))
    expect(body.ra).toBeCloseTo(ref.ra, 7)
    expect(body.dec).toBeCloseTo(ref.dec, 7)
    expect(body.antiSunPA).toBe(ref.antiSunPA)
    expect(Math.abs(body.az - ref.az)).toBeLessThan(0.001)
    expect(Math.abs(body.alt - ref.alt)).toBeLessThan(0.001)
    expect(Math.abs(body.away - plate(id, 32).away)).toBeLessThan(0.001)
    expect(dot(body.head.axis, body.head.right)).toBeCloseTo(0, 12)
    expect(dot(body.head.axis, body.head.up)).toBeCloseTo(0, 12)
    expect(cometAt(id, startUtcMs)?.utcMs).toBe(startUtcMs)
    expect(cometAt(id, endUtcMs)?.utcMs).toBe(endUtcMs)
    for (const utc of [startUtcMs - 1, endUtcMs + 1, NaN, Infinity])
      expect(cometAt(id, utc)).toBeNull()
  })

  // One Horizons row per track withheld from motionSamples.ts. Azimuth and
  // altitude are checked independently of the interpolated RA and Dec.
  test.each([
    [
      'N1',
      '2020-07-07T10:00Z',
      93.977304,
      36.363589,
      51.12295,
      13.958446,
      0.31721,
      1.020495,
      17.9145,
      316.942,
    ],
    [
      'N2',
      '2020-07-13T04:15Z',
      108.437261,
      44.71726,
      342.286183,
      4.17098,
      0.413828,
      0.833393,
      23.2584,
      349.18,
    ],
    [
      'N3',
      '2020-07-15T03:45Z',
      116.429161,
      46.738834,
      334.17631,
      9.499976,
      0.455188,
      0.783625,
      25.3137,
      3.061,
    ],
    [
      'H1',
      '1997-03-30T03:43Z',
      22.5095,
      45.124611,
      315.218769,
      14.74723,
      0.914864,
      1.33859,
      43.1005,
      20.392,
    ],
    [
      'H2',
      '1997-04-06T04:03Z',
      37.862359,
      42.165199,
      311.351266,
      14.687384,
      0.91861,
      1.3975,
      41.0117,
      35.863,
    ],
    [
      'M1',
      '2007-01-18T10:20Z',
      307.179539,
      -34.554037,
      227.334277,
      0.104333,
      0.279947,
      0.84572,
      15.3394,
      153.877,
    ],
    [
      'M2',
      '2007-01-19T10:40Z',
      308.236617,
      -37.037576,
      222.780326,
      -1.117108,
      0.30939,
      0.863934,
      17.7924,
      157.642,
    ],
    [
      'M3',
      '2007-01-18T00:25Z',
      306.720616,
      -33.449641,
      233.272822,
      1.058509,
      0.268161,
      0.839131,
      14.2733,
      151.897,
    ],
  ] as const)(
    '%s agrees with a separate sample at %s',
    (id, at, ra, dec, az, alt, r, delta, elongation, pa) => {
      const body = cometAt(id, Date.parse(at))!
      expect(body.ra).toBeCloseTo(ra, 4)
      expect(body.dec).toBeCloseTo(dec, 4)
      expect(Math.abs(body.az - az)).toBeLessThan(0.001)
      expect(Math.abs(body.alt - alt)).toBeLessThan(0.001)
      expect(body.r).toBeCloseTo(r, 5)
      expect(body.delta).toBeCloseTo(delta, 5)
      expect(body.elongation).toBeCloseTo(elongation, 3)
      expect(body.antiSunPA).toBeCloseTo(pa, 2)
    },
  )

  test.each([
    ['N3', 'N4'],
    ['M3', 'M4'],
  ] as const)('%s and %s share geometry, including on a backward seek', (first, last) => {
    const { startUtcMs, anchorUtcMs, endUtcMs } = motionRange(first)
    expect(motionRange(last)).toMatchObject({ startUtcMs, endUtcMs })
    const utcMs = anchorUtcMs + 54176.125
    const sky = observeAt({ site: references[first].site, epochUtcMs: utcMs }, 0)
    const initial = cometAt(first, utcMs, sky)
    expect(initial).not.toBeNull()
    expect(cometAt(first, endUtcMs)).toEqual(cometAt(last, endUtcMs))
    expect(cometAt(last, utcMs)).toEqual(initial)
  })

  test('Paranal retains the body below the horizon and does not snap at setting', () => {
    const utc = Date.parse('2007-01-18T00:30:52Z')
    const before = cometAt('M3', utc - 1000)!
    const after = cometAt('M4', utc + 1000)!
    expect(before.alt).toBeGreaterThan(0)
    expect(after.alt).toBeLessThan(0)
    expect(dot(before.head.up, after.head.up)).toBeGreaterThan(0.99999)
    expect(Math.abs(after.away - before.away)).toBeLessThan(0.05)
  })
})
