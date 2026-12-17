import { describe, expect, it } from 'vitest'
import { perceptionProbability } from './perception'

describe('experienced observer perception', () => {
  it('reproduces IMO table 7.4 knots and interpolates between brightness classes', () => {
    expect(perceptionProbability(-0.4)).toBe(0.00046)
    expect(perceptionProbability(0)).toBe(0.0023)
    expect(perceptionProbability(2)).toBe(0.08511)
    expect(perceptionProbability(3.9)).toBeCloseTo(0.49, 12)
    expect(perceptionProbability(4)).toBe(0.52)
    expect(perceptionProbability(6)).toBe(0.85)
    expect(perceptionProbability(7.6)).toBe(1)
  })

  it('is bounded and monotone including darkness, saturation and the faint taper', () => {
    let previous = perceptionProbability(-Infinity)
    expect(previous).toBe(0)
    for (let i = -100; i <= 100; i++) {
      const p = perceptionProbability(i / 10)
      expect(p >= previous && p <= 1).toBe(true)
      previous = p
    }
    expect(perceptionProbability(Infinity)).toBe(1)
    expect(() => perceptionProbability(NaN)).toThrow(RangeError)
  })
})
