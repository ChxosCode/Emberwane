import { describe, it, expect } from 'vitest'
import { airProfile } from '../optics/profile'
import {
  weather,
  editLayer,
  editRegion,
  shell,
  altitude,
  applyPattern,
  active,
  patterns,
  placeRegion,
  regionLimit,
  type Pattern,
  type Ray,
  type Weather,
} from './weather'
import { cloudFrame, densityAt, cloudTransmission, opticalDepth } from './field'

const air = airProfile(0.2, 180),
  at = Date.UTC(2024, 11, 14, 8, 6, 7, 991)
const build = (p: Pattern = 'clear', seed = 397) => weather(p, seed, at - 7991, air)
const zenith = { x: 0, y: 1, z: 0 }
const beam = (w: Weather, d: Ray = zenith, t = at) => cloudTransmission(cloudFrame(w, t), d)
const east = (a: number) => ({ x: Math.cos(a), y: Math.sin(a), z: 0 })
describe('Spherical cloud path', () => {
  it.each([0, 0.0001, 0.1, 0.5, 1])('uses the site radius at elevation sine %f', (up) => {
    const r = air.radius
    for (const h of [0.3, 1.5, 9, 12]) {
      const t = shell(r, h, up)
      expect(Math.sqrt(r * r + t * t + 2 * t * r * up) - r).toBeCloseTo(h, 9)
      expect(altitude(r, up, t)).toBeCloseTo(h, 10)
    }
  })
  it('clips uniform liquid and ice paths and stacks exponential loss', () => {
    const w = build('layered')
    const { low, high } = cloudFrame(w, at)
    const slab = (d: number) =>
      Math.exp(
        -opticalDepth(low, zenith, d, 32, () => 1) - opticalDepth(high, zenith, d, 32, () => 1),
      )
    for (const [d, tau] of [
      [0, 0],
      [1, 0],
      [w.low.base + w.low.thickness * 0.5, w.low.depth * 0.5],
      [7, w.low.depth],
      [w.high.base + w.high.thickness * 0.5, w.low.depth + 0.5 * w.high.depth],
      [Infinity, w.low.depth + w.high.depth],
    ] as const)
      expect(Math.abs(slab(d) - Math.exp(-tau))).toBeLessThan(0.001)
    expect(cloudTransmission({ low, high }, zenith, 0)).toBe(1)
    const below = cloudTransmission({ low, high }, zenith, 5)
    expect(below).toBeCloseTo(Math.exp(-opticalDepth(low, zenith)), 12)
    expect(cloudTransmission({ low, high }, zenith)).toBeCloseTo(
      below * Math.exp(-opticalDepth(high, zenith)),
      12,
    )
    expect(() => cloudTransmission({ low, high }, zenith, -1)).toThrow()
    expect(() => cloudTransmission({ low, high }, east(-0.1))).toThrow()
  })
  it('does not fade out geometry a fixed distance away', () => {
    const w = build('overcast')
    expect(shell(air.radius, w.low.base, 0)).toBeGreaterThan(90)
    expect(beam(w, east(0))).toBeLessThan(0.001)
  })
})
describe('Region composition', () => {
  it('allows a single cloud at zero coverage and respects zero depth', () => {
    const base = build(),
      single = placeRegion(base, 'low', 'cloud', zenith, at)
    expect(base.regions).toHaveLength(0)
    expect(beam(base)).toBe(1)
    expect(beam(single)).toBeLessThan(0.1)
    expect(beam(single, east(0.05))).toBe(1)
    const transparent = editLayer(single, 'low', { depth: 0 }, at)
    expect(active(transparent, 'low')).toBe(false)
    expect(beam(transparent)).toBe(1)
    expect(beam(editLayer(transparent, 'low', { depth: base.low.depth }, at))).toBe(beam(single))
  })
  it.each([0, Math.PI / 180, 0.47, Math.PI / 2])(
    'preserves an aimed cut through all heights at %f radians',
    (angle) => {
      const d = east(angle)
      const first = placeRegion(build('overcast'), 'low', 'clearing', d, at)
      const w = editLayer(
        editRegion(first, 1, { radius: 0.1 }, at),
        'low',
        { base: 2.5, thickness: 3 },
        at,
      )
      expect(beam(w, d)).toBe(1)
      const { low } = cloudFrame(w, at)
      for (const h of [0.05, 0.25, 0.5, 0.75, 0.95]) {
        const t = shell(w.radius, 2.5 + 3 * h, d.y)
        expect(densityAt(low, d.x * t, d.z * t, h)).toBe(0)
      }
      expect(beam(w, d, at + 60000)).toBeLessThan(1)
    },
  )
  it('applies gaps last regardless of placement order and leaves other layers intact', () => {
    for (const [a, b] of [
      ['cloud', 'clearing'],
      ['clearing', 'cloud'],
    ] as const) {
      const w = placeRegion(placeRegion(build(), 'low', a, zenith, at), 'low', b, zenith, at)
      expect(beam(w)).toBe(1)
      const partial = editRegion(w, a === 'cloud' ? 2 : 1, { strength: 0.5 }, at)
      expect(beam(partial)).toBeGreaterThan(beam(placeRegion(build(), 'low', 'cloud', zenith, at)))
      expect(beam(partial)).toBeLessThan(1)
      const high = placeRegion(w, 'high', 'cloud', zenith, at)
      expect(beam(high)).toBeLessThan(1)
      expect(beam(applyPattern({ ...high, seed: 79 }, 'overcast'))).toBeLessThan(1)
      expect(beam(applyPattern(applyPattern(high, 'front'), 'clear'))).toEqual(beam(high))
    }
  })
  it('retains the current pose through movement edits, including pin and release', () => {
    const w = placeRegion(build('broken'), 'low', 'clearing', east(0.25), at)
    const utc = at + 192421
    const before = cloudFrame(w, utc).low
    const after = editLayer(w, 'low', { heading: 105, speed: 12, evolution: 1.5 }, utc)
    expect(cloudFrame(after, utc).low.offsets).toEqual(before.offsets)
    expect(cloudFrame(after, utc).low.regions).toEqual(before.regions)
    const pinned = editRegion(after, 1, { drift: false }, utc)
    expect(cloudFrame(pinned, utc + 5000).low.regions).toEqual(before.regions)
    const freed = editRegion(pinned, 1, { drift: true }, utc + 5000)
    expect(cloudFrame(freed, utc + 5000).low.regions).toEqual(before.regions)
    expect(cloudFrame(freed, utc + 6000).low.regions).not.toEqual(before.regions)
  })
  it('moves a region at capacity without replacing its neighbors', () => {
    let w = build()
    for (let i = 0; i < regionLimit; i++) w = placeRegion(w, 'low', 'cloud', east(0.2), at)
    expect(placeRegion(w, 'low', 'cloud', zenith, at)).toBe(w)
    const moved = placeRegion(w, 'low', 'cloud', zenith, at, 1)
    expect(moved.regions.slice(1)).toEqual(w.regions.slice(1))
    expect(moved.regions[0]!.ray).toEqual(zenith)
    expect(placeRegion(w, 'low', 'cloud', east(-0.8), at, 1)).toBe(w)
  })
})
describe('Analytic weather', () => {
  it('replays all presets independent of direction order and elapsed frame count', () => {
    const signatures = new Set<string>()
    for (const id of Object.keys(patterns) as Pattern[]) {
      const w = build(id)
      const values = (time: number) =>
        Array.from({ length: 14 }, (_, i) => beam(w, east(i * 0.11), time))
      const first = values(at)
      const later = values(at + 86400000)
      expect(values(at)).toEqual(first)
      expect(values(at + 86400000)).toEqual(later)
      expect(first.every((n) => n >= 0 && n <= 1)).toBe(true)
      signatures.add(JSON.stringify([...first, ...later]))
    }
    expect(signatures.size).toBe(Object.keys(patterns).length)
    expect(() => build('broken', -1)).toThrow()
  })
  it('holds stopped decks through a long seek and samples smoothly through north', () => {
    const w = editLayer(build('fair'), 'low', { speed: 0, evolution: 0 }, at)
    expect(beam(w, zenith, at + 3e11)).toEqual(beam(w))
    expect(beam(w, { x: 1e-9, y: 0.6, z: -0.8 })).toBeCloseTo(
      beam(w, { x: -1e-9, y: 0.6, z: -0.8 }),
      5,
    )
    expect(cloudFrame(w, at).high.offsets).not.toEqual(cloudFrame(w, at).low.offsets)
  })
})
