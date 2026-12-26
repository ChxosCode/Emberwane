import { expect, it } from 'vitest'
import { horizontalToEnu } from '../../astronomy/frames'
import { cloudDirection } from '../clouds/direct'
import { defaultStructure } from '../clouds/morphology'
import { editRegion, placeRegion, weather, type Weather } from '../clouds/weather'
import { integrateSky } from '../surfaces/harmonics'
import { cloudFlashLux, cloudFlashScatter, createCloudFlashField } from './cloudFlash'
import type { FlashSource } from './types'

const sources: FlashSource[] = [
  { enu: { x: 0, y: 110, z: 90 }, color: [1, 0.8, 0.7], lux100: 0.04 },
]
const up = { x: 0, y: 0, z: 1 }
const air = { width: 4, height: 3, gain: 1, rgba: new Float32Array(48).fill(0.01) }
const plain = weather('clear', 426, 0, { radius: 6371.18 })
const base: Weather = {
  ...plain,
  low: { ...plain.low, base: 1.5, thickness: 0.35, depth: 8, speed: 25, heading: 90, evolution: 0 },
  artistic: 'evolved',
  morphology: {
    version: 1,
    generator: 'sculpted',
    low: defaultStructure(),
    high: defaultStructure(),
  },
}
const target = cloudDirection(horizontalToEnu({ azimuthDeg: 357.924, altitudeDeg: 16.837 }))
const placed = editRegion(
  placeRegion(base, 'low', 'cloud', target, 20000),
  1,
  { radius: 0.28 },
  20000,
)
const sample = createCloudFlashField()
const ground = (w: Weather, t = 0) => integrateSky(sample(sources, w, t, 0.2, air).emergent, up)[3]

it('resolves a small drifting bank between illumination rays and conserves horizontal flux', () => {
  // Independent midpoint integration in an angular window enclosing the
  // cloud at the flash. The direct sky ray does not use the patch grid.
  let reference = 0
  const step = 0.25
  const rad = (step * Math.PI) / 180
  for (let az = 340 + step / 2; az < 360; az += step) {
    for (let alt = 11 + step / 2; alt < 23; alt += step) {
      const dir = { azimuthDeg: az, altitudeDeg: alt }
      const h = (alt * Math.PI) / 180
      reference +=
        cloudFlashScatter(sources, placed, 0, dir, 0.2).extraCdM2 *
        Math.sin(h) *
        Math.cos(h) *
        rad *
        rad
    }
  }
  expect(reference).toBeGreaterThan(0)
  const initial = ground(placed)
  expect(Math.abs(initial / reference - 1)).toBeLessThan(0.1)
  const eye = cloudFlashLux(sources, placed, 0, up, 0.2)
  expect(eye.extraLux).toBeCloseTo(initial, 10)
  expect(eye.airPass).toBeLessThan(1)
  expect(ground(placed, 30000)).not.toBe(initial)
  expect(ground(placed)).toBe(initial)
  expect(ground(editRegion(placed, 1, { drift: false }, 0), 30000)).toBe(initial)
})

it('keeps scattered light and atmospheric loss separate across the north seam', () => {
  const map = sample(sources, placed, 30000, 0.2, air)
  const { width, height, rgba } = map.emergent
  for (const column of [0, 1, width - 1]) {
    const lit = Array.from({ length: height }, (_, i) => rgba[4 * (width * i + column) + 3]!)
    expect(Math.max(...lit)).toBeGreaterThan(0)
  }
  const incoming = integrateSky(air, up)[3]
  const scattered = integrateSky(map.emergent, up)[3]
  const transmitted = integrateSky(map.combined, up)[3] - scattered
  const clear = integrateSky(sample(sources, base, 30000, 0.2, air).combined, up)[3]
  expect(transmitted).toBeLessThan(clear)
  expect(transmitted).toBeGreaterThan(0.2 * incoming)
})

it('keeps the angular integral continuous across the zenith and its footprint boundaries', () => {
  const zenith = placeRegion(base, 'low', 'cloud', { x: 0, y: 1, z: 0 }, 0)
  const small = editRegion(zenith, 1, { radius: 0.12 }, 0)
  // At 25 m/s the edge of the 180 m support crosses zenith at ±7.2 s.
  for (const instant of [-7200, 0, 7200]) {
    const value = ground(small, instant)
    expect(value).toBeGreaterThan(0)
    for (const dt of [-1, 1]) {
      expect(Math.abs(ground(small, instant + dt) / value - 1)).toBeLessThan(0.005)
    }
  }
})

it('counts overlapping cloud mass once, respects clearings, and resets borrowed fields', () => {
  const duplicate = { ...placed, regions: [...placed.regions, { ...placed.regions[0]!, id: 2 }] }
  expect(ground(duplicate)).toBe(ground(placed))
  const overlapping = placeRegion(placed, 'low', 'cloud', target, 20000)
  expect(ground(overlapping)).toBe(
    ground({ ...overlapping, regions: [...overlapping.regions].reverse() }),
  )
  const cleared = editRegion(
    placeRegion(placed, 'low', 'clearing', target, 20000),
    2,
    { radius: 3 },
    20000,
  )
  expect(ground(cleared)).toBe(0)
  expect(cloudFlashLux(sources, cleared, 0, up, 0.2)).toEqual({ extraLux: 0, airPass: 1 })
  expect(ground(base)).toBe(0)
})
