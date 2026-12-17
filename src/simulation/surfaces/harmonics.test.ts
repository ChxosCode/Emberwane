import { describe, expect, it } from 'vitest'
import { DEG, horizontalToEnu } from '../../astronomy/frames'
import { dot } from '../../astronomy/vector'
import { createFlashField, defaultFlash, type FlashField } from '../illumination'
import { scale } from '../physics/path'
import { evaluateSky, integrateSky, projectSky, surfaceNormal } from './index'

const up = { x: 0, y: 0, z: 1 }
function field(width = 144, height = 73): FlashField {
  return { width, height, gain: 1, rgba: new Float32Array(width * height * 4) }
}
const normal = (tiltDeg: number, azimuthDeg: number) => surfaceNormal({ tiltDeg, azimuthDeg })

describe('Diffuse upper-hemisphere quadrature', () => {
  it('integrates a uniform sky analytically for a fully exposed tilted plane', () => {
    const uniform = field()
    uniform.rgba.fill(1)
    const coeffs = projectSky(uniform)
    expect(coeffs).toHaveLength(72)
    expect(integrateSky(uniform, up)[3]).toBeCloseTo(Math.PI, 10)
    for (const tilt of [0, 1, 30, 45, 63, 90]) {
      const expected = (Math.PI * (1 + Math.cos(tilt * DEG))) / 2
      for (const azimuth of [0, 29, 90, 142, 245, 359]) {
        const n = normal(tilt, azimuth)
        expect(Math.abs(integrateSky(uniform, n)[3] / expected - 1)).toBeLessThan(0.001)
        expect(Math.abs(evaluateSky(coeffs, n)[3] / expected - 1)).toBeLessThan(0.001)
      }
    }
  })
  it('distinguishes a zenith-weighted upper sky from an equal-area rectangle', () => {
    const sky = field()
    for (let j = 0; j < sky.height; j++) {
      const z = Math.sin((Math.PI / 2) * (j / (sky.height - 1)) ** 2)
      for (let i = 0; i < sky.width; i++) {
        sky.rgba.set([-0.4 * z, z, 2 * z, z], 4 * (j * sky.width + i))
      }
    }
    // 2π ∫₀¹ z² dz, normalized sky radius.
    const result = integrateSky(sky, up)
    expect(result[3]).toBeCloseTo((2 * Math.PI) / 3, 3)
    const sh = evaluateSky(projectSky(sky), up)
    for (let c = 0; c < 4; c++) expect(Math.abs(sh[c]! / result[c]! - 1)).toBeLessThan(0.005)
    expect(sh[0]).toBeLessThan(0)
    expect(sh[2]).toBeCloseTo(2 * sh[3], 7)
  })
  it('matches the degree-four kernel directly for individual sparse sky directions', () => {
    const sky = field(36, 19)
    const delta = (2 * Math.PI) / sky.width
    const z = (row: number) => Math.sin((Math.PI / 2) * (row / (sky.height - 1)) ** 2)
    for (const [row, col] of [
      [5, 6],
      [11, 22],
      [15, 29],
      [10, 1],
    ] as const) {
      sky.rgba.fill(0)
      const at = 4 * (row * sky.width + col)
      sky.rgba[at + 3] = 1
      const a = horizontalToEnu({
        azimuthDeg: (360 * col) / sky.width,
        altitudeDeg: 90 * (row / (sky.height - 1)) ** 2,
      })
      const area = (delta * (z(row + 1) - z(row - 1))) / 2
      const sh = projectSky(sky)
      for (let az = 0; az < 360; az += 13) {
        const n = normal(57, az)
        const t = dot(n, a)
        const p2 = (3 * t * t - 1) / 2
        const p4 = (35 * t ** 4 - 30 * t * t + 3) / 8
        const expected = Math.max(0, 0.25 + 0.5 * t + (5 * p2) / 16 - (3 * p4) / 32)
        expect(evaluateSky(sh, n)[3] / area).toBeCloseTo(expected, 6)
        expect(integrateSky(sky, n)[3] / area).toBeCloseTo(Math.max(0, t), 10)
      }
    }
  })
  it('preserves physical flux through seam crossings, field reuse and changes to display gain', () => {
    const draw = createFlashField()
    const sample = (azimuthDeg: number) =>
      draw(
        [
          {
            enu: scale(horizontalToEnu({ altitudeDeg: 33.78, azimuthDeg }), 104.85),
            lux100: 0.024,
            color: [0.5, 1, 1.5],
          },
        ],
        { ...defaultFlash, mode: 'physical' },
        0.2,
        180,
      )!
    const a = sample(350)
    const sh = projectSky(a)
    expect(projectSky({ ...a, gain: 10000 })).toEqual(sh)
    let max = 0
    for (const tilt of [0, 15, 30, 45, 60, 75, 90]) {
      for (let azimuth = 0; azimuth < 360; azimuth += 15) {
        const n = normal(tilt, azimuth)
        const reference = integrateSky(a, n)[3]
        const value = evaluateSky(sh, n)[3]
        max = Math.max(max, Math.abs(value / reference - 1))
      }
    }
    expect(max).toBeLessThan(0.025)
    const b = projectSky(sample(110))
    expect(evaluateSky(sh, normal(45, 350))[3]).toBeCloseTo(evaluateSky(b, normal(45, 110))[3], 8)
    expect(evaluateSky(sh, normal(45, -10))).toEqual(evaluateSky(sh, normal(45, 350)))
    expect(projectSky(sample(350))).toEqual(sh)
  })
  it('rejects broken textures and wrong-length lighting arrays', () => {
    expect(() => projectSky(field(3, 1))).toThrow(RangeError)
    expect(() => integrateSky({ ...field(), width: 42 }, up)).toThrow(RangeError)
    expect(() => evaluateSky(new Float32Array(18), up)).toThrow(RangeError)
  })
})
