import { expect, it } from 'vitest'
import { cloudExtinctionMag, createCloudOptics, cloudDirection } from './direct'
import { cloudFrame, cloudTransmission } from './field'
import { weather, placeRegion, editRegion } from './weather'
import { airProfile } from '../optics/profile'

const utc = Date.UTC(2026, 11, 14, 8) + 8000.125
const air = airProfile(0.2, 180)
const clear = weather('clear', 1, utc, air)
const up = { x: 0, y: 1, z: 0 }
const east = { x: 1, y: 0, z: 0 }
const west = { x: -1, y: 0, z: 0 }

it('keeps ENU range and north handedness when crossing a local cloud', () => {
  const enu = { x: 0, y: 8, z: 6 }
  const d = cloudDirection({ x: 0, y: 0.8, z: 0.6 })
  const bank = placeRegion(clear, 'low', 'cloud', d, utc)
  const opt = createCloudOptics(bank)
  expect(opt.beam(enu, utc)).toBe(cloudTransmission(cloudFrame(bank, utc), d, 10, 320))
  expect(opt.beam(enu, utc)).toBeLessThan(0.1)
  expect(opt.beam({ ...enu, y: -8 }, utc)).toBe(1)
  expect(opt.beam({ x: 0, y: 0.8, z: 0.6 }, utc)).toBe(1)
  expect(opt.beam({ x: 0, y: 1, z: -0.1 }, utc)).toBe(0)
})

it('samples finite chords within each layer and replays fractional UTC after cache eviction', () => {
  const layers = weather('layered', 17, utc, air)
  const sample = createCloudOptics(layers)
  const key = utc + 0.317
  const expected = cloudFrame(layers, key)
  for (const km of [0, 1.5, 2, 4, 8.2, 9, Infinity])
    expect(sample.ray(up, key, km)).toBe(cloudTransmission(expected, up, km, 320))
  for (let i = 0; i < 24; i++) sample.ray(east, utc + i * 48000)
  expect(sample.ray(up, key)).toBe(cloudTransmission(expected, up, Infinity, 320))
})

it('keeps cloud extinction finite well below rendered and scientific display thresholds', () => {
  const base = weather('overcast', 3, utc, air)
  const w = { ...base, low: { ...base.low, depth: 2000 } }
  const sample = createCloudOptics(w)
  expect(sample.ray(up, utc)).toBe(0)
  const tau = sample.depth(up, utc)
  expect(tau).toBeGreaterThan(800)
  expect(cloudExtinctionMag(tau)).toBeCloseTo(2.5 * Math.LOG10E * tau, 8)
  expect(Number.isFinite(sample.disk(up, utc, 0.0046).extinctionMag)).toBe(true)
  expect(cloudExtinctionMag(Math.log(10) * 9)).toBeCloseTo(22.5)
})

it('distinguishes horizon clipping, terrain, air and a lit crescent', () => {
  const sample = createCloudOptics(clear)
  const horizon = sample.disk(east, utc, 0.0046, { samples: 128, air: () => 0.25 })
  expect(horizon).toMatchObject({
    mean: 1,
    visibleFraction: 0.5,
    receivedFraction: 0.5,
    total: 0.125,
    partial: false,
  })
  const mask = { blocked: (d: typeof up) => d.x < 0, samples: 128 }
  const illuminated = sample.disk(up, utc, 0.0046, { ...mask, sun: east })
  const dark = sample.disk(up, utc, 0.0046, { ...mask, sun: west })
  expect(illuminated.visibleFraction).toBe(0.5)
  expect(dark.visibleFraction).toBe(0.5)
  expect(illuminated.receivedFraction).toBe(1)
  expect(dark.receivedFraction).toBe(0)
  expect(dark.hasLight).toBe(false)
  expect(sample.disk({ x: 0, y: -1, z: 0 }, utc, 0.0046).visibleFraction).toBe(0)
})

it('averages cloud loss across an opaque edge rather than using the central beam', () => {
  const w = weather('overcast', 1, utc, air)
  const field = editRegion(
    placeRegion(w, 'low', 'clearing', up, utc),
    1,
    { radius: 0.1, softness: 0.06 },
    utc,
  )
  const sample = createCloudOptics(field)
  const disk = sample.disk(up, utc, 0.15, { samples: 257 })
  expect(disk.center).toBe(1)
  expect(disk.partial).toBe(true)
  expect(disk.minimum).toBeLessThan(0.1)
  expect(disk.mean).toBeGreaterThan(0.15)
  expect(disk.mean).toBeLessThan(0.7)
  expect(disk.extinctionMag).toBeCloseTo(-2.5 * Math.log10(disk.mean), 10)
  expect(disk.mean).toBeCloseTo(sample.disk(up, utc, 0.15, { samples: 513 }).mean, 2)
})

it('rejects invalid measurements', () => {
  const sample = createCloudOptics(clear)
  expect(() => sample.disk(up, utc, 0.006, { illumination: () => 1 })).toThrow(RangeError)
  expect(() => sample.disk(up, utc, 0.006, { sun: east, illumination: () => NaN })).toThrow(
    RangeError,
  )
  expect(() => sample.beam({ x: 0, y: 0, z: 0 }, utc)).toThrow(RangeError)
  expect(() => sample.ray(east, utc, -1)).toThrow(RangeError)
  expect(() => sample.disk(up, utc, 0.006, { air: () => 2 })).toThrow(RangeError)
  expect(() => sample.disk(up, utc, 0)).toThrow(RangeError)
  expect(() => sample.depth(east, NaN)).toThrow(RangeError)
})
