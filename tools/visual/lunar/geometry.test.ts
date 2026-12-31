import { expect, it } from 'vitest'
import { horizontalToEnu, rotate, unrotate } from '../../../src/astronomy/frames'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import { J2000_JD, J2000_NOON_UTC_MS, MS_PER_DAY } from '../../../src/astronomy/time'
import { dot, magnitude } from '../../../src/astronomy/vector'
import { eclipseAt, eventAt, moonKm, shadowFor, ttAt } from './geometry'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const tokyo = { latitudeDeg: 35.6762, longitudeDeg: 139.6503, elevationM: 40 }
const march = eventAt(Date.parse('2025-03-14T06:59:00Z'))

it('uses the sky clock through historical, modern and future dates', () => {
  for (const year of [1900, 1963, 1972, 2025, 2100]) {
    const epochUtcMs = Date.UTC(year, 0, 1, 12)
    const sky = observeAt({ site: chicago, epochUtcMs }, 0)
    const skyTime = J2000_NOON_UTC_MS + (sky.jdTt - J2000_JD) * MS_PER_DAY
    expect(Math.abs(ttAt(epochUtcMs) - skyTime)).toBeLessThan(0.1)
  }
  expect(() => eclipseAt(NaN)).toThrow(RangeError)
})

it('rejects a near-axis new Moon and keeps ordinary full Moon light unchanged', () => {
  for (const time of ['2024-04-08T18:17:00Z', '2026-02-02T01:00:00Z']) {
    const at = Date.parse(time)
    expect(eclipseAt(at)).toMatchObject({ phase: 'clear', coverage: 0, light: 1 })
    expect(() => eventAt(at)).toThrow(RangeError)
  }
})

it('solves each contact separately and tracks exactly the same boundaries as live playback', () => {
  const steps = [
    [march.p1, 'clear', 'penumbral'],
    [march.u1, 'penumbral', 'partial'],
    [march.u2, 'partial', 'total'],
    [march.u3, 'total', 'partial'],
    [march.u4, 'partial', 'penumbral'],
    [march.p4, 'penumbral', 'clear'],
  ] as const
  for (const [at, before, after] of steps) {
    expect(eclipseAt(at! - 1).phase).toBe(before)
    expect(eclipseAt(at!).phase).toBe(after)
    expect(Math.abs(eclipseAt(at! - 1).light - eclipseAt(at!).light)).toBeLessThan(0.000001)
  }
  expect(march.u2! + march.u3!).not.toBe(2 * march.peak)
  expect(eclipseAt(march.peak)).toMatchObject({ phase: 'total', coverage: 1 })
  expect(eclipseAt(march.peak).light).toBeGreaterThan(0)
  expect(eclipseAt(march.peak).light).toBeLessThan(0.001)
  expect(eclipseAt(march.peak).light).toBeLessThan(eclipseAt(march.u2!).light)
  // NASA Five Millennium Catalog, dynamical time of greatest eclipse.
  expect(Math.abs(ttAt(march.peak) - Date.UTC(2025, 2, 14, 6, 59, 56))).toBeLessThan(30000)
})

it('separates penumbral dimming, partial disk area and the remaining lunar light', () => {
  const n = eventAt(Date.parse('2024-03-25T07:12Z'))
  expect(n).toMatchObject({
    kind: 'penumbral',
    u1: null,
    u2: null,
    u3: null,
    u4: null,
    coverage: 0,
  })
  expect(eclipseAt(n.peak).light).toBeGreaterThan(0.55)
  expect(eclipseAt(n.peak).light).toBeLessThan(0.75)
  const p = eventAt(Date.parse('2026-08-28T04:13Z'))
  expect(p).toMatchObject({ kind: 'partial', u2: null, u3: null })
  expect(p.coverage).toBeCloseTo(0.963, 2)
  expect(eclipseAt(p.peak).light).toBeLessThan(1 - p.coverage)
  const grazing = eventAt(Date.parse('2027-07-18T16:03Z'))
  expect(eclipseAt(grazing.peak).light).toBeLessThan(1)
  expect(eclipseAt(grazing.peak).light).toBeGreaterThan(0.9999)
})

it('reproduces the three grazing penumbral classifications and the unusually short 2015 totality', () => {
  // https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html (Table 1-5)
  for (const t of ['1900-06-13T03:27Z', '1988-03-03T16:13Z', '2042-09-29T10:44Z']) {
    expect(eventAt(Date.parse(t)).kind).toBe('penumbral')
  }
  // https://eclipse.gsfc.nasa.gov/LEplot/LEplot2001/LE2015Apr04T.pdf
  const short = eventAt(Date.parse('2015-04-04T12:00Z'))
  expect(short.kind).toBe('total')
  expect(Math.abs((short.u3! - short.u2!) / 1000 - 283)).toBeLessThan(20)
  const state = eclipseAt(short.peak)
  expect(state.umbraKm - state.separationKm - moonKm).toBeGreaterThan(0)
  expect(state.umbraKm - state.separationKm - moonKm).toBeLessThan(5)
})

it('rotates a single geocentric shadow into each observer frame without applying site parallax twice', () => {
  const state = eclipseAt(march.u1! + 30 * 60000)
  for (const site of [chicago, tokyo]) {
    const sky = observeAt({ site, epochUtcMs: state.utcMs }, 0)
    const moon = lunarAt(sky)
    const { offset, axis } = shadowFor(sky, state)
    expect(magnitude(axis)).toBeCloseTo(1, 10)
    expect(magnitude(offset)).toBeCloseTo(state.separationKm, 8)
    expect(dot(axis, offset)).toBeCloseTo(0, 7)
    const rotated = rotate(state.offset, sky.eciToEnu)
    expect(offset).toEqual({ x: rotated.x, y: rotated.z, z: -rotated.y })
    const geocentric = unrotate(horizontalToEnu(moon), sky.eciToEnu)
    expect(dot(geocentric, state.axis)).toBeGreaterThan(0.99)
    expect(moon.fraction).toBeGreaterThan(0.999)
  }
})
