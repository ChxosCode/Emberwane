import { expect, it } from 'vitest'
import { bindSpatial, blueTile, spatialRadius, type SpatialChoice } from './spatial'

const control: SpatialChoice = {
  pattern: 'screen',
  jitter: 100,
  filter: 'linear',
  width: 512,
  footprint: 'texel',
  strength: 70,
  sensitivity: 50,
  glow: 'source',
}
const blue: SpatialChoice = { ...control, pattern: 'blue', width: 384, footprint: 'angular' }

it('generates a repeatable balanced tile with low neighboring correlation across its wrap', () => {
  const data = blueTile()
  expect(data).toEqual(blueTile())
  const counts = new Uint16Array(256)
  let total = 0,
    energy = 0
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const k = 64 * y + x,
        byte = data[k]!
      counts[byte] = counts[byte]! + 1
      const center = byte - 127.5
      total += center * (data[64 * y + ((x + 1) & 63)]! + data[64 * ((y + 1) & 63) + x]! - 255)
      energy += 2 * center * center
    }
  expect(counts.every((n) => n === 16)).toBe(true)
  expect(total / energy).toBeLessThan(-0.15)
})
it('keeps angular footprints in control-grid units including an actual cap smaller than requested', () => {
  expect(spatialRadius(control, 384, 0.73)).toBe(0.73)
  expect(spatialRadius(blue, 384, 0.73)).toBeCloseTo(0.5475)
  expect(spatialRadius(blue, 256, 0.73)).toBeCloseTo(0.365)
})
it('shares and drops a single tile only for active blue-noise views, and resets every dense setting', () => {
  const state = bindSpatial(),
    u = state.uniforms
  const right = { ...blue, glow: 'radiant' as const, filter: 'refine' as const }
  state.prepare({ pair: [control, right], view: 'edges' }, false)
  expect(state.bytes).toBe(0)
  state.prepare({ pair: [control, right], view: 'edges' }, true)
  expect(state.bytes).toBe(4096)
  const t = u.blueRanks.value
  expect(u.solarProfiles.value.toArray()).toEqual([0, 2])
  expect(u.spatialRight.value.x).toBe(3)
  state.prepare({ pair: [right, blue], view: 'raw' }, true)
  expect(u.blueRanks.value).toBe(t)
  state.select({ ...blue, pattern: 'midpoint' })
  expect(u.jitterScale.value).toBe(0)
  state.prepare({ pair: [{ ...blue, jitter: 0 }, control], view: 'pattern' }, true)
  expect(state.bytes).toBe(0)
  state.prepare(undefined, false)
  state.select()
  expect(u.spatialView.value).toBe(0)
  expect(u.jitterScale.value).toBe(1)
  expect(u.solarProfiles.value.toArray()).toEqual([0, 0])
  expect(u.spatialLeft.value.x).toBe(0)
  expect(u.spatialRight.value.x).toBe(0)
  expect(() =>
    state.prepare({ pair: [{ ...control, jitter: NaN }, control], view: 'final' }, true),
  ).toThrow()
})
