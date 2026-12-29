import { expect, it } from 'vitest'
import { airProfile, tauPerMag } from '../../../src/simulation/optics/profile'
import { transmission } from '../../../src/simulation/visibility/atmosphere'
import { extinctionBands, renderTime, outsideField } from './renderPolicy'

it('uses a single measured V loss and relative Phase B band depths, including the transparent limit', () => {
  for (const k of [0.05, 0.12, 0.2, 0.45, 0.8]) {
    const profile = airProfile(k, 2635)
    const bands = extinctionBands(profile)
    expect(bands).toEqual(extinctionBands(airProfile(k, 0)))
    expect(bands[1]).toBe(1)
    expect(bands[0]).toBeLessThan(bands[1])
    expect(bands[2]).toBeGreaterThan(bands[1])
    for (const j of [0, 1, 2] as const) {
      const column =
        8 * profile.molecularRGB[j] +
        profile.aerosolHeight * profile.aerosolRGB[j] +
        15 * profile.ozoneRGB[j]
      expect(transmission(3 * k * bands[j])).toBeCloseTo(Math.exp(-3 * column), 10)
      expect(k * tauPerMag * bands[j]).toBeCloseTo(column, 10)
    }
  }
  expect(extinctionBands(airProfile(0, 0))).toEqual([1, 1, 1])
})

it('keeps the entire support in play at the horizon and outside the view', () => {
  const cosine = (a: number) => Math.cos((a * Math.PI) / 180)
  expect(outsideField(cosine(20), 2, 1.6, 56)).toBe(false)
  expect(outsideField(cosine(125), 2, 0.5, 126)).toBe(false)
  expect(outsideField(cosine(179), 72, 2, 126)).toBe(false)
  expect(outsideField(cosine(175), 32, 1.6, 126)).toBe(true)
  expect(outsideField(cosine(178), 2, 1.6, 56)).toBe(true)
})

it('schedules motion from absolute UTC, keeps settled instants exact and limits angular drift', () => {
  const time = Date.parse('1997-03-30T03:28Z') + 0.375
  for (const focal of [500, 1395, 4300, 24000, 48000]) {
    for (const offset of [999.25, 120, 355.75, 0, 999.25]) {
      const utc = time + offset
      const at = renderTime(utc, true, focal)
      expect(at).toBeLessThanOrEqual(utc)
      expect(((utc - at) / 1000) * 0.00009 * focal).toBeLessThan(0.181)
      expect(renderTime(utc, false, focal)).toBe(utc)
    }
  }
  expect(renderTime(time + 100, true, 1395)).toBe(renderTime(time + 700, true, 1395))
  expect(renderTime(time + 100, true, 24000)).not.toBe(renderTime(time + 700, true, 24000))
})
