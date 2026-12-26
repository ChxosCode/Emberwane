import { describe, it, expect } from 'vitest'
import { cloudFrame, densityAt, generatedFootprint, cloudTransmission } from './field'
import { defaultStructure, type Morphology, type Structure } from './morphology'
import {
  weather,
  editLayer,
  editRegion,
  placeRegion,
  applyWeatherPreset,
  shell,
  movement,
  type Weather,
  type Pattern,
  type Ray,
} from './weather'

const sky = (pattern: Pattern, generator: Morphology['generator'] = 'specialized'): Weather => ({
  ...weather(pattern, 153, 0, { radius: 6371.18 }),
  morphology: { version: 1, generator, low: defaultStructure(), high: defaultStructure() },
})
const up = { x: 0, y: 1, z: 0 }
const at = 8000
const ray = (y: number): Ray => ({ x: Math.sqrt(1 - y * y), y, z: 0 })
const sample = (w: Weather, t: number) =>
  Array.from({ length: 18 }, (_, i) => cloudTransmission(cloudFrame(w, t), ray(0.015 + i * 0.052)))

describe('Morphology field', () => {
  it('tapers the two upright CL02 wisps without simply thinning the whole bank', () => {
    const original = weather('fair', 153, 0, { radius: 6371.18 })
    const baseline = cloudFrame(original, at).low
    const wisps = [
      [8.91150569, 2.66437954],
      [8.08773469, 3.20915955],
    ] as const
    const occupied = (layer: typeof baseline, x: number, z: number) =>
      Array.from({ length: 115 }, (_, i) => densityAt(layer, x, z, (i + 0.5) / 115)).filter(
        (d) => d > 0.1,
      ).length
    for (const generator of ['sculpted', 'cellular', 'specialized'] as const) {
      const layer = cloudFrame(sky('fair', generator), at).low
      for (const [x, z] of wisps)
        expect(occupied(layer, x, z)).toBeLessThan(0.8 * occupied(baseline, x, z))
      let before = 0,
        after = 0
      for (let i = 0; i < 1024; i++) {
        const x = ((i % 32) - 16) * 0.914,
          z = ((i >> 5) - 16) * 1.32
        expect(generatedFootprint(layer, x, z)).toEqual(generatedFootprint(baseline, x, z))
        for (let j = 0; j < 16; j++) {
          before += densityAt(baseline, x, z, (j + 0.5) / 16)
          after += densityAt(layer, x, z, (j + 0.5) / 16)
        }
      }
      expect(after / before).toBeGreaterThan(0.8)
      expect(after / before).toBeLessThan(1.2)
    }
  })
  it('replays family-specific layers and freezes both motion components independently', () => {
    for (const p of ['fair', 'banks', 'overcast', 'wisps', 'veil', 'broken'] as const) {
      const w = sky(p)
      const initial = sample(w, at)
      expect(sample(w, at + 180000)).not.toEqual(initial)
      expect(sample(w, at)).toEqual(initial)
      const stopped = editLayer(
        editLayer(w, 'low', { speed: 0, evolution: 0 }, at),
        'high',
        { speed: 0, evolution: 0 },
        at,
      )
      expect(sample(stopped, at + 3e11)).toEqual(initial)
      const drifts = editLayer(
        editLayer(w, 'low', { evolution: 0 }, at),
        'high',
        { evolution: 0 },
        at,
      )
      const later = at + 7200000
      for (const deck of ['low', 'high'] as const) {
        const old = cloudFrame(drifts, at)[deck],
          next = cloudFrame(drifts, later)[deck]
        const start = movement(old.layer, at / 1000).offset,
          end = movement(old.layer, later / 1000).offset
        for (let i = 0; i < 20; i++)
          expect(densityAt(next, i + end.x - start.x, i * 0.6 + end.z - start.z, 0.32)).toBeCloseTo(
            densityAt(old, i, i * 0.6, 0.32),
            8,
          )
      }
      const still = editLayer(editLayer(w, 'low', { speed: 0 }, at), 'high', { speed: 0 }, at)
      expect(sample(still, at + 180000)).not.toEqual(initial)
    }
  })
  it('keeps cell boundaries and phase wraps continuous at high development', () => {
    const w = sky('storm')
    Object.assign(w.morphology!.low, { clustering: 1, development: 1, variation: 1, shear: 0 })
    const layer = cloudFrame(w, at).low
    const { cells, cellScale } = layer.shape!
    for (let i = 0; i < 100; i++) {
      const x = ((i - cells[0]) * w.low.scale) / cellScale
      for (const h of [0.2, 0.4, 0.7])
        expect(densityAt(layer, x - 1e-7, i, h)).toBeCloseTo(densityAt(layer, x + 1e-7, i, h), 4)
    }
    const ice = sky('wisps')
    const nextWrap = (1 / (0.086 * 0.01 * ice.high.evolution)) * 1000
    const first = sample(ice, nextWrap - 0.01),
      second = sample(ice, nextWrap + 0.01)
    expect(Math.max(...first.map((a, i) => Math.abs(a - second[i]!)))).toBeLessThan(0.001)
  })
  it('responds to the low and high controls without crossing deck boundaries', () => {
    const config = sky('layered')
    for (const deck of ['low', 'high'] as const) {
      const keys: (keyof Structure)[] =
        deck === 'low'
          ? ['development', 'clustering', 'variation', 'billow', 'erosion', 'shear', 'lifecycle']
          : ['length', 'curvature', 'definition', 'variation', 'shear', 'lifecycle']
      for (const key of keys) {
        const a = structuredClone(config),
          b = structuredClone(config)
        a.morphology![deck][key] = 0
        b.morphology![deck][key] = 1
        const one = cloudFrame(a, at),
          two = cloudFrame(b, at)
        const other = deck === 'low' ? 'high' : 'low'
        expect(one[other]).toEqual(two[other])
        let change = 0
        for (let i = 0; i < 1000; i++) {
          const x = Math.sin(i) * 18,
            z = i * 0.076,
            h = ((i % 17) + 0.5) / 17
          const d = densityAt(one[deck], x, z, h),
            e = densityAt(two[deck], x, z, h)
          change += Math.abs(e - d)
        }
        expect(change, key).toBeGreaterThan(0.1)
      }
    }
  })
})

describe('Authored formations', () => {
  it('retains local density through moving, pinning, release and regeneration', () => {
    for (const deck of ['low', 'high'] as const) {
      const w = placeRegion(sky('clear'), deck, 'cloud', up, at)
      function body(w: Weather) {
        const frame = cloudFrame(w, at + 240000)[deck],
          r = frame.regions[0]!,
          l = frame.layer
        const anchor = shell(frame.radius, l.base + l.thickness * 0.5, r.ray.y)
        return Array.from({ length: 32 }, (_, i) =>
          densityAt(
            frame,
            r.shift.x + r.ray.x * anchor + (r.radius * (i - 16)) / 16,
            r.shift.z + r.ray.z * anchor,
            0.25,
          ),
        )
      }
      const expected = body(w)
      expect(Math.max(...expected)).toBeGreaterThan(0.05)
      const moved = placeRegion(w, deck, 'cloud', ray(0.62), at + 40000, 1)
      const pinned = editRegion(moved, 1, { drift: false }, at + 80000)
      const released = editRegion(pinned, 1, { drift: true }, at + 180000)
      for (const pose of [moved, pinned, released, { ...w, seed: 903 }])
        expect(body(pose)).toEqual(expected.map((x) => expect.closeTo(x, 8)))
      const next = placeRegion({ ...w, regions: [] }, deck, 'cloud', up, at)
      expect(body(next)).not.toEqual(expected)
    }
  })
  it('preserves the visible position of drifting and pinned regions when wind and height change', () => {
    const time = at + 600000
    const w = editRegion(
      placeRegion(
        placeRegion(sky('fair'), 'low', 'cloud', up, at),
        'low',
        'clearing',
        ray(0.3),
        at,
      ),
      2,
      { drift: false },
      at + 100000,
    )
    const changed = applyWeatherPreset(w, 'front', time)
    const before = cloudFrame(w, time).low,
      now = cloudFrame(changed, time).low
    const later = cloudFrame(changed, time + 60000).low
    const bearing = (frame: typeof before) =>
      frame.regions.map((r) => {
        const h = frame.layer.base + frame.layer.thickness / 2
        const t = shell(frame.radius, h, r.ray.y)
        const x = t * r.ray.x + r.shift.x,
          z = t * r.ray.z + r.shift.z
        const y = Math.sqrt((frame.radius + h) ** 2 - x * x - z * z) - frame.radius
        const d = Math.hypot(x, y, z)
        return [x / d, y / d, z / d]
      })
    const original = bearing(before)
    bearing(now).forEach((ray, i) =>
      ray.forEach((x, j) => expect(x).toBeCloseTo(original[i]![j]!, 8)),
    )
    expect(now.shape!.age).toEqual(before.shape!.age)
    expect(later.regions[0]!.shift.x - now.regions[0]!.shift.x).toBeCloseTo(1.2)
    expect(later.regions[1]).toEqual(now.regions[1])
  })
  it('cuts an unsheared sightline through deformed banks and local additions', () => {
    const d = ray(0.018)
    for (const model of ['sculpted', 'cellular', 'specialized'] as const) {
      const w = sky('overcast', model)
      w.morphology!.low.shear = 1
      const placed = placeRegion(w, 'low', 'cloud', d, at)
      const gap = placeRegion(placed, 'low', 'clearing', d, at)
      const tall = editLayer(
        editRegion(gap, 2, { radius: 0.1 }, at),
        'low',
        { base: 2.5, thickness: 3 },
        at,
      )
      expect(cloudTransmission(cloudFrame(tall, at), d)).toBe(1)
      expect(
        cloudTransmission(cloudFrame(placeRegion(tall, 'high', 'cloud', d, at), at), d),
      ).toBeLessThan(1)
    }
  })
})
