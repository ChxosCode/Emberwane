import { describe, expect, it } from 'vitest'
import { fluxAt, geminidFlux, validateFlux, type FluxProfile } from './flux'

describe('Geminid stream flux', () => {
  it('matches the published peak in km⁻² h⁻¹ at the 0.2 mg reference mass', () => {
    validateFlux(geminidFlux)
    expect(fluxAt(geminidFlux, 261.98)).toBe(0.02004)
    expect(fluxAt(geminidFlux, -98.02)).toBeCloseTo(0.02004, 12)
    expect(Math.max(...geminidFlux.nodes.map(([, flux]) => flux))).toBe(0.02004)
  })

  it('preserves the asymmetric shoulders of the two annual profiles', () => {
    expect(fluxAt(geminidFlux, 261)).toBeCloseTo(0.00881474, 8)
    expect(fluxAt(geminidFlux, 263)).toBeCloseTo(0.00358675, 8)
    expect(fluxAt(geminidFlux, 262.375)).toBeCloseTo((0.01756395 + 0.0121369) / 2, 10)
  })

  it('tapers at both seasonal boundaries without extrapolating into other seasons', () => {
    for (const longitude of [0, 251, 251.46, 268.74, 269, 359]) {
      expect(fluxAt(geminidFlux, longitude)).toBe(0)
    }
    expect(fluxAt(geminidFlux, 254)).toBeGreaterThan(0)
    expect(fluxAt(geminidFlux, 267)).toBeGreaterThan(0)
  })
})

describe('custom activity curves', () => {
  it('handles profiles that cross zero longitude, including signed and multi-orbit queries', () => {
    const profile: FluxProfile = {
      nodes: [
        [350, 0],
        [360, 2],
        [365, 0],
      ],
    }
    validateFlux(profile)
    expect(fluxAt(profile, -5)).toBe(1)
    expect(fluxAt(profile, 0)).toBe(2)
    expect(fluxAt(profile, 722.5)).toBe(1)
    expect(fluxAt(profile, 6)).toBe(0)
    expect(() => fluxAt(profile, NaN)).toThrow(RangeError)
  })

  it('supports a constant year-round profile', () => {
    const annual: FluxProfile = {
      nodes: [
        [0, 3],
        [360, 3],
      ],
    }
    validateFlux(annual)
    expect(fluxAt(annual, 720)).toBe(3)
  })

  it('rejects ambiguous, underspecified and nonphysical profiles', () => {
    const invalid: FluxProfile['nodes'][] = [
      [],
      [[0, 2]],
      [
        [1, 0],
        [1, 3],
      ],
      [
        [2, 0],
        [1, 2],
      ],
      [
        [0, 1],
        [361, 1],
      ],
      [
        [0, 1],
        [360, 2],
      ],
      [
        [0, -1],
        [1, 0],
      ],
      [
        [NaN, 1],
        [1, 0],
      ],
      [
        [0, 1],
        [1, Infinity],
      ],
    ]
    for (const nodes of invalid) expect(() => validateFlux({ nodes })).toThrow(RangeError)
  })
})
