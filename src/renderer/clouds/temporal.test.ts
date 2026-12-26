import { expect, it } from 'vitest'
import { Matrix4, Quaternion, Texture, Vector3 } from 'three'
import { bindHistory, historyDecision, temporalUniforms, windStep, type Sample } from './temporal'
import { weather, placeRegion } from '../../simulation/clouds/weather'
import { airProfile } from '../../simulation/optics/profile'

const first: Sample = {
  profile: 'camera',
  mode: 'live',
  key: 'CL24',
  utc: 1000,
  step: 0,
  transient: false,
  strength: 65,
  fov: 50,
  projection: new Matrix4(),
  rotation: new Quaternion(),
}
const next = { ...first, utc: 1016 }

it('blocks discontinuities before attempting to project a history texture', () => {
  expect(historyDecision(undefined, first).weight).toBe(0)
  expect(historyDecision({ ...first, transient: true }, next).weight).toBe(0)
  expect(historyDecision(first, next).weight).toBe(0.65)
  for (const change of [
    { profile: 'smooth' },
    { profile: 'detail' },
    { profile: 'linear' },
    { profile: 'wind' },
    { mode: 'paused' },
    { mode: 'fast' },
    { mode: 'track' },
    { key: 'another sky' },
    { utc: 999 },
    { utc: 1081 },
    { transient: true },
    { fov: 57 },
    { fov: 44 },
    { strength: 0 },
    { strength: 70 },
    { rotation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.2) },
  ] as const)
    expect(historyDecision(first, { ...next, ...change }).weight).toBe(0)
  expect(historyDecision(first, { ...next, utc: 1050 }).weight).toBeLessThan(0.65)
  expect(() => historyDecision(first, { ...next, strength: NaN })).toThrow()
})

it('a frozen clock requires a new camera pose, and repeated scripted draws never accumulate twice', () => {
  const track: Sample = { ...first, mode: 'track', step: 1 }
  expect(historyDecision(track, track)).toMatchObject({ duplicate: true, weight: 0 })
  expect(historyDecision(track, { ...track, step: 2 })).toMatchObject({
    duplicate: false,
    weight: 0,
  })
  const turn = historyDecision(track, {
    ...track,
    step: 2,
    projection: new Matrix4().makeRotationY(0.01),
  })
  expect(turn).toMatchObject({ dt: 0, weight: 0.65 })
  expect(historyDecision(first, first).duplicate).toBe(false)
})

it('wind uses east and south in km and does not move a pinned deck', () => {
  const w = weather('layered', 12, 0, airProfile(0.2, 0))
  const east = { ...w.low, speed: 10, heading: 90 }
  expect(windStep(east, 0.05)[0]).toBeCloseTo(0.0005)
  expect(windStep({ ...east, heading: 0 }, 0.05)[1]).toBeCloseTo(-0.0005)
  const a = { ...first, profile: 'wind' as const },
    b = { ...next, profile: 'wind' as const }
  const pinned = placeRegion(w, 'low', 'clearing', { x: 0, y: 1, z: 0 }, 0)
  pinned.regions[0]!.drift = false
  const u = temporalUniforms(),
    t = new Texture()
  bindHistory(u, a, b, historyDecision(a, b), t, pinned, 0, 384)
  expect(u.temporalWind.value.toArray().slice(0, 2)).toEqual([0, 0])
  expect(u.temporalWind.value.toArray().slice(2)).toEqual(windStep(w.high, 0.016))
  expect(u.temporalOffset.value.length()).toBe(0)
  expect(u.previousCloud.value).toBe(t)
  bindHistory(u, undefined, b, historyDecision(undefined, b), t, w, 0, 384)
  expect(u.previousCloud.value).toBeNull()
  expect(u.temporalWind.value.length()).toBe(0)
})

it('complementary phase follows UTC independently of frame rate, with no change at rest', () => {
  const u = temporalUniforms(),
    t = new Texture()
  const w = weather('fair', 12, 0, airProfile(0.2, 0))
  const b = { ...next, profile: 'sequence' as const }
  const phase = (dt: number) => {
    const a = { ...b, utc: b.utc - dt }
    bindHistory(u, a, b, historyDecision(a, b), t, w, 0, 384)
    return u.temporalOffset.value.clone()
  }
  expect(phase(8)).toEqual(phase(33))
  expect(phase(8).length()).toBeCloseTo(1)
  expect(phase(0).length()).toBe(0)
  w.low.speed = w.low.evolution = 0
  expect(phase(16).length()).toBe(0)
})
