import { expect, it } from 'vitest'
import { defaults, enhancedDisplay, pixelDensity } from './calibration'
import {
  angularFactor,
  matchedFov,
  physicalDiameter,
  projectedDiameter,
  scaleFactor,
} from './scale'

const phone = [844, 844 / 140, 600] as const

it('reproduces the arm’s-length phone example at a 72° vertical field', () => {
  const [height, pxPerMm, distance] = phone
  const natural = projectedDiameter(0.5, 1, 72, height)
  const gain = scaleFactor('adaptive', 72, ...phone)
  expect(natural / pxPerMm).toBeCloseTo(0.84, 2)
  expect(physicalDiameter(0.5, distance)).toBeCloseTo(5.236, 3)
  expect(matchedFov(...phone)).toBeCloseTo(13.31, 2)
  expect(gain).toBeCloseTo(6.2275, 4)
  expect(projectedDiameter(0.5, gain, 72, height) / pxPerMm).toBeCloseTo(5.236, 3)
})

it('matches each physical diameter with a calibrated lens or a wider adaptive view', () => {
  for (const [height, pxPerMm, distance] of [
    phone,
    [786.5, 4.2, 475],
    [1040, 3.75, 700],
  ] as const) {
    const lens = matchedFov(height, pxPerMm, distance)
    for (const angle of [0.49, 0.53, 0.56]) {
      const expected = physicalDiameter(angle, distance)
      expect(projectedDiameter(angle, 1, lens, height) / pxPerMm).toBeCloseTo(expected, 10)
      const gain = scaleFactor('adaptive', 72, height, pxPerMm, distance)
      expect(projectedDiameter(angle, gain, 72, height) / pxPerMm).toBeCloseTo(expected, 10)
      expect(scaleFactor('adaptive', 72, height * 2, pxPerMm * 2, distance)).toBe(gain)
    }
  }
})

it('converts linear diameter gain to angular radius gain without altering the reference', () => {
  for (const angle of [0.49, 0.53, 0.56]) {
    expect(angularFactor(angle, 1)).toBe(1)
    for (const scale of [1.25, 3, 6, 8]) {
      const adjusted = angle * angularFactor(angle, scale)
      expect(projectedDiameter(adjusted, 1, 60, 900)).toBeCloseTo(
        scale * projectedDiameter(angle, 1, 60, 900),
        10,
      )
    }
  }
})

it('keeps both original references, including the Adaptive plateau', () => {
  for (const field of [2, 10, 32, 72, 108])
    expect(scaleFactor('astronomical', field, ...phone)).toBe(1)
  expect(scaleFactor('adaptive', 2, ...phone)).toBe(1)
  expect(scaleFactor('adaptive', 108, ...phone)).toBe(8)
  const width = (fov: number) =>
    projectedDiameter(0.5387, scaleFactor('adaptive', fov, ...phone), fov, phone[0])
  expect(width(32)).toBeCloseTo(width(72), 10)
})

it('estimates a handheld opening size, independent of orientation and the study ruler', () => {
  const portrait = enhancedDisplay(390, 844)
  expect(enhancedDisplay(844, 390)).toEqual(portrait)
  expect(portrait.distance).toBe(40)
  const size = (height: number, fov: number) =>
    projectedDiameter(
      0.5387,
      scaleFactor('enhanced', fov, height, portrait.density, portrait.distance * 10),
      fov,
      height,
    )
  expect(size(844, 72)).toBeCloseTo(22.6, 1)
  expect(size(390, 72)).toBeCloseTo(15.1, 1)
  const d = defaults('phone')
  const adaptive = (height: number) =>
    projectedDiameter(
      0.5387,
      scaleFactor('adaptive', 72, height, pixelDensity(d, 390, 844), d.distance * 10),
      72,
      height,
    )
  expect(size(390, 72) / size(844, 72)).toBeGreaterThan(adaptive(390) / adaptive(844))
  expect(size(844, 32)).toBeGreaterThan(1.25 * size(844, 72))
})

it('grows strictly at every zoom step, including the ceiling and both ends of the taper', () => {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [810, 1080],
    [1440, 900],
    [1920, 1080],
    [3840, 2160],
  ] as const) {
    const { density, distance } = enhancedDisplay(w, h)
    const scale = (fov: number) => scaleFactor('enhanced', fov, h, density, distance * 10)
    expect(scale(10)).toBe(1)
    expect(scale(108)).toBe(scale(72))
    let previous = Infinity
    let previousGain = 1
    for (let step = 20; step <= 1080; step++) {
      const fov = step / 10
      const gain = scale(fov)
      const diameter = projectedDiameter(0.53, gain, fov, h)
      if (!Number.isFinite(diameter) || diameter >= previous || gain < previousGain || gain > 6) {
        throw Error('Unexpected Enhanced zoom at ' + fov + '° on ' + w + '×' + h)
      }
      previous = diameter
      previousGain = gain
    }
  }
})

it('rolls off the wide-field gain before the 6× ceiling', () => {
  const at = (gain: number) =>
    scaleFactor('enhanced', 72, (2 * Math.tan(Math.PI / 5) * 400) / gain, 1, 400)
  expect(at(5)).toBeCloseTo(5, 10)
  expect(at(6)).toBeLessThan(6)
  expect(at(6)).toBeGreaterThan(5.5)
  expect(at(7)).toBe(6)
  expect(at(1e3)).toBe(6)
})

it.each([0, -1, Infinity, NaN])('rejects invalid measurements such as %s', (value) => {
  expect(() => scaleFactor('adaptive', 72, value, 4, 600)).toThrow(RangeError)
  expect(() => scaleFactor('adaptive', 72, 844, value, 600)).toThrow(RangeError)
  expect(() => scaleFactor('adaptive', 72, 844, 4, value)).toThrow(RangeError)
  expect(() => matchedFov(844, 4, value)).toThrow(RangeError)
  expect(() => physicalDiameter(0.5, value)).toThrow(RangeError)
  expect(() => angularFactor(0.5, value)).toThrow(RangeError)
  expect(() => projectedDiameter(0.5, 1, value, 844)).toThrow(RangeError)
})

it('requires a finite perspective projection and a physically meaningful angle', () => {
  expect(() => scaleFactor('astronomical', 180, ...phone)).toThrow(RangeError)
  expect(() => physicalDiameter(181, 600)).toThrow(RangeError)
  expect(() => angularFactor(180, 1)).toThrow(RangeError)
})
