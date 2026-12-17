import { describe, expect, it } from 'vitest'
import { defaultAppearance } from '../simulation/appearance'
import {
  opticalProfile,
  peakLevel,
  referenceArea,
  sweptKernel,
  type OpticalProfile,
} from '../simulation/appearance/optics'
import { displayPower } from './catalog'

// An independent quadrature of the moving point source without the support
// cutoff. All evaluation sites here lie inside the smallest untapered lobe.
function quadrature(p: OpticalProfile, x: number, y: number, length: number) {
  let sum = 0
  const n = 8192
  for (let j = 0; j < n; j++) {
    const offset = x - ((j + 0.5) / n - 0.5) * length
    for (const i of [0, 1, 2] as const) {
      const variance = p.sigma[i] ** 2
      sum +=
        (p.weight[i] * Math.exp((-0.5 * (offset ** 2 + y ** 2)) / variance)) /
        (2 * Math.PI * variance)
    }
  }
  return sum / n
}

describe('Refined normalized optics', () => {
  it('agrees with fine quadrature at rest, across the short-sweep switch and far along a fast trail', () => {
    const p = opticalProfile(defaultAppearance)
    for (const length of [0, 0.000001, 0.34 * p.sigma[0], 0.36 * p.sigma[0], 0.9, 3, 18, 100]) {
      for (const x of [0, length / 2, length / 2 + 1.2]) {
        const value = sweptKernel(p, x, 0.3, length)
        const expected = quadrature(p, x, 0.3, length)
        expect(Math.abs(value / expected - 1)).toBeLessThan(0.0002)
        expect(sweptKernel(p, -x, -0.3, length)).toBe(value)
      }
    }
  })
  it('preserves detector energy across subpixel phases, DPR caps and optical settings', () => {
    for (const lens of [
      { corePx: 0.45, envelope: 0, glare: 0 },
      defaultAppearance,
      { corePx: 2, envelope: 0.45, glare: 0.25 },
    ]) {
      for (const dpr of [0.6, 1, 1.5, 2]) {
        const p = opticalProfile(lens, dpr)
        expect(p.weight.reduce((x, y) => x + y)).toBeCloseTo(1, 14)
        const extent = Math.ceil(p.radius + 1)
        for (const phase of [0, 0.5]) {
          let total = 0
          for (let x = -extent; x <= extent; x++)
            for (let y = -extent; y <= extent; y++) total += sweptKernel(p, x + phase, y + phase)
          expect(Math.abs(1 - total)).toBeLessThan(0.0007)
        }
      }
    }
  })
  it('redistributes light into smooth wings and fades all the way out before the edge of the quad', () => {
    const wide = opticalProfile({ ...defaultAppearance, glare: 0.25 })
    const narrow = opticalProfile({ ...defaultAppearance, glare: 0 })
    expect(sweptKernel(wide, 0, 0)).toBeLessThan(sweptKernel(narrow, 0, 0))
    expect(sweptKernel(wide, 14, 0)).toBeGreaterThan(0)
    expect(sweptKernel(narrow, 14, 0)).toBe(0)
    expect(sweptKernel(wide, wide.radius * 0.8, wide.radius * 0.8)).toBe(0)
    expect(sweptKernel(wide, 0, wide.radius)).toBe(0)
    expect(sweptKernel(wide, 0, wide.radius - 0.001)).toBeLessThan(1e-12)
    expect(sweptKernel(wide, 10, wide.radius, 20)).toBe(0)
  })
  it('keeps display calibration separate and validates the light budget', () => {
    for (const intensity of [0, 0.0001, 0.1, 1, 40]) {
      expect(peakLevel(intensity)).toBeCloseTo(1.48 * displayPower(intensity * referenceArea), 12)
    }
    for (const patch of [{ glare: -0.1 }, { corePx: NaN }, { envelope: 1 }, { corePx: 0 }]) {
      expect(() => opticalProfile({ ...defaultAppearance, ...patch })).toThrow(RangeError)
    }
    expect(() => opticalProfile(defaultAppearance, 0)).toThrow(RangeError)
  })
})
