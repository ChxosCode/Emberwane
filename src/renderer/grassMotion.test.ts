import { Vector4 } from 'three'
import { expect, it } from 'vitest'
import { sampleGrassMotion } from './grassMotion'

const peak = Date.UTC(2026, 11, 14, 8, 3, 48, 871) + 0.125
const sample = (at: number, rate = 1, fov = 72) =>
  sampleGrassMotion(new Vector4(), at, rate, fov, true)

it('replays fractional UTC without accumulating phase or scaling the clock twice', () => {
  const initial = sample(peak)
  const next = sample(peak + 0.25)
  expect(next.x).not.toBe(initial.x)
  expect(Math.fround(next.y)).not.toBe(Math.fround(initial.y))
  expect(sample(peak, 0)).toEqual(initial)
  expect(sample(peak, 10)).toEqual(initial)
  expect(sample(peak, -10)).toEqual(initial)
  expect(sample(peak + 1000)).not.toEqual(initial)
  expect(sample(peak)).toEqual(initial)
})
it('wraps each wave continuously across zero, including pre-epoch times', () => {
  for (const [period, axis] of [
    [6100, 'x'],
    [11300, 'y'],
    [2700, 'z'],
  ] as const) {
    expect(sample(peak + period)[axis]).toBe(sample(peak)[axis])
    expect(sample(-0.25)[axis]).toBeCloseTo(sample(period - 0.25)[axis], 12)
    expect(Math.sin(sample(-0.25)[axis])).toBeCloseTo(-Math.sin(sample(0.25)[axis]), 12)
  }
})
it('limits magnification and fast-forward, and clears all stale uniform values', () => {
  expect(sample(peak, 1, 1).w).toBeCloseTo(1 / 24)
  expect(sample(peak, 1, 108).w).toBe(1)
  expect(sample(peak, 20).w).toBe(0.5)
  expect(sample(peak, 20).x).toBe(sample(peak).x)
  for (const speed of [-60, 30, 60, 600, 3600])
    expect(sample(peak, speed).toArray()).toEqual([0, 0, 0, 0])
  const target = sample(peak)
  expect(sampleGrassMotion(target, peak, 1, 72, false)).toBe(target)
  expect(target.toArray()).toEqual([0, 0, 0, 0])
})
