import { describe, expect, it } from 'vitest'
import { add, magnitude, subtract, type Vec3 } from '../vector'
import { grainAt } from './grain'
import { orbitAt } from './orbits'

const gm = 132_712_440_000
const day = 86400
const scale = (v: Vec3, k: number): Vec3 => ({ x: v.x * k, y: v.y * k, z: v.z * k })
const separation = (a: Vec3, b: Vec3) => magnitude(subtract(a, b))

// Independent time-domain integration of acceleration in km/s². Halving
// the step checks that the reference resolves the short perihelion passage.
function rk4(p: Vec3, v: Vec3, beta: number, ageSeconds: number, steps: number) {
  const h = ageSeconds / steps
  const acceleration = (r: Vec3) => scale(r, (gm * (beta - 1)) / magnitude(r) ** 3)
  const step = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) =>
    scale(add(add(a, d), scale(add(b, c), 2)), h / 6)
  for (let i = 0; i < steps; i++) {
    const a = acceleration(p)
    const v2 = add(v, scale(a, h / 2))
    const a2 = acceleration(add(p, scale(v, h / 2)))
    const v3 = add(v, scale(a2, h / 2))
    const a3 = acceleration(add(p, scale(v2, h / 2)))
    const v4 = add(v, scale(a3, h))
    const a4 = acceleration(add(p, scale(v3, h)))
    p = add(p, step(v, v2, v3, v4))
    v = add(v, step(a, a2, a3, a4))
  }
  return p
}

describe('Solar gravity and radiation pressure after dust release', () => {
  const position = { x: 149597870.7, y: 0, z: 0 }
  const circularSpeed = Math.sqrt(gm / position.x)
  const velocity = { x: 0, y: circularSpeed, z: 0 }
  const duration = 120 * day

  it('matches a circular orbit and a zero energy parabola at beta zero', () => {
    const quarter = (Math.PI * position.x) / (2 * circularSpeed)
    expect(
      separation(grainAt(position, velocity, 0, quarter), { x: 0, y: position.x, z: 0 }),
    ).toBeLessThan(1e-5)
    // Barker's equation at 90° true anomaly, from perihelion.
    const age = (Math.SQRT2 * (4 / 3) * position.x) / circularSpeed
    const p = grainAt(position, scale(velocity, Math.SQRT2), 0, age)
    expect(separation(p, { x: 0, y: 2 * position.x, z: 0 })).toBeLessThan(1e-5)
  })

  it('preserves release and inertial motion, continuous across beta one', () => {
    const { position: p, velocity: v } = orbitAt('mcnaught', Date.parse('2007-01-12'))!
    const inertial = add(p, scale(v, duration))
    expect(grainAt(p, v, 1.3, 0)).toEqual(p)
    expect(grainAt(p, v, 1, duration)).toEqual(inertial)
    for (const beta of [1 - 1e-12, 1 + 1e-12])
      expect(separation(grainAt(p, v, beta, duration), inertial)).toBeLessThan(0.002)
  })

  it.each([
    ['hale-bopp', '1997-02-11', 0],
    ['neowise', '2020-06-08', 0.015],
    ['mcnaught', '2006-11-19', 0],
    ['mcnaught', '2007-01-07', 0.3],
    ['mcnaught', '2007-01-12', 1.8],
  ] as const)(
    'agrees with independent integration over 120 days for %s, %s, beta %f',
    (id, date, beta) => {
      const { position: p, velocity: v } = orbitAt(id, Date.parse(date))!
      const coarse = rk4(p, v, beta, duration, 8192)
      const fine = rk4(p, v, beta, duration, 16384)
      const result = grainAt(p, v, beta, duration)
      expect(separation(coarse, fine)).toBeLessThan(0.005)
      expect(separation(fine, result)).toBeLessThan(0.001)
      grainAt(p, v, beta, day)
      expect(grainAt(p, v, beta, duration)).toEqual(result)
    },
  )

  it('rejects invalid states before they reach the sky map', () => {
    for (const bad of [-1, Infinity, NaN]) {
      expect(() => grainAt(position, velocity, bad, 1)).toThrow(RangeError)
      expect(() => grainAt(position, velocity, 1, bad)).toThrow(RangeError)
    }
    expect(() => grainAt(scale(position, 0), velocity, 1, day)).toThrow(RangeError)
    expect(() => grainAt(position, { ...velocity, z: NaN }, 0, day)).toThrow(RangeError)
  })
})
