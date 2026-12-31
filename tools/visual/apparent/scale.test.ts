import { expect, it } from 'vitest'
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

it('holds the benchmark gains at wide fields and returns to astronomical at high zoom', () => {
  for (const [mode, max] of [
    ['astronomical', 1],
    ['moderate', 3],
    ['strong', 6],
  ] as const) {
    expect(scaleFactor(mode, 2, ...phone)).toBe(1)
    expect(scaleFactor(mode, 10, ...phone)).toBe(1)
    expect(scaleFactor(mode, 72, ...phone)).toBe(max)
    expect(scaleFactor(mode, 108, ...phone)).toBe(max)
  }
  expect(scaleFactor('adaptive', 2, ...phone)).toBe(1)
  expect(scaleFactor('adaptive', 108, ...phone)).toBe(8)
})

it('never reverses the visible zoom direction, even across the smoothed limits', () => {
  for (const mode of ['astronomical', 'moderate', 'strong', 'adaptive'] as const) {
    let previous = Infinity
    let previousGain = 1
    for (let step = 20; step <= 1080; step++) {
      const fov = step / 10
      const gain = scaleFactor(mode, fov, ...phone)
      const diameter = projectedDiameter(0.53, gain, fov, phone[0])
      if (
        !Number.isFinite(diameter) ||
        diameter > previous + 1e-10 ||
        gain < previousGain ||
        gain > 8
      ) {
        throw Error('Unexpected ' + mode + ' zoom at ' + fov + '°')
      }
      previous = diameter
      previousGain = gain
    }
  }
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
