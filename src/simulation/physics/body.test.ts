import { describe, expect, it } from 'vitest'
import {
  ablationFromS2Km2,
  classicalRates,
  equivalentDiameterM,
  referenceBody,
  SPHERE_SHAPE,
} from './index'

describe('Single-body geometry and classical rates in SI units', () => {
  it('reconstructs the mass and projected area of a sphere', () => {
    expect(SPHERE_SHAPE).toBeCloseTo(1.209, 3)
    for (const mass of [2e-7, 1e-6, 1e-4, 1]) {
      for (const bulkDensityKgM3 of [1400, 2000, 2800]) {
        const radius = equivalentDiameterM(mass, bulkDensityKgM3) / 2
        expect((4 * Math.PI * radius ** 3 * bulkDensityKgM3) / (3 * mass)).toBeCloseTo(1, 13)
        const { crossSectionM2 } = classicalRates(
          { ...referenceBody, bulkDensityKgM3 },
          mass,
          35600,
          1e-6,
        )
        expect(crossSectionM2 / (Math.PI * radius ** 2)).toBeCloseTo(1, 13)
      }
    }
  })

  it('uses the meteor drag convention and converts σ from s²/km² exactly once', () => {
    const ablationS2M2 = ablationFromS2Km2(0.01)
    expect(ablationS2M2).toBe(1e-8)
    // 1 g with a volume of 1 cm³, shape factor 1, so S = 1 cm².
    const body = { bulkDensityKgM3: 1000, shapeFactor: 1, dragCoefficient: 0.75, ablationS2M2 }
    const r = classicalRates(body, 0.001, 30000, 1e-5)
    expect(r.crossSectionM2).toBeCloseTo(1e-4, 15)
    expect(r.dragN).toBeCloseTo(0.675, 13)
    expect(r.decelerationMS2).toBeCloseTo(675, 10)
    expect(r.massLossKgS).toBeCloseTo(2.025e-4, 15)
    expect(r.dissipationW).toBeCloseTo(111375, 8)
  })

  it('reproduces speed, density, shape and mass scaling', () => {
    const rates = (mass = 1e-6, speed = 35000, body = referenceBody) =>
      classicalRates(body, mass, speed, 1e-6)
    const base = rates()
    const fast = rates(1e-6, 70000)
    expect(fast.decelerationMS2 / base.decelerationMS2).toBeCloseTo(4, 13)
    expect(fast.massLossKgS / base.massLossKgS).toBeCloseTo(8, 13)
    expect(rates(8e-6).decelerationMS2 / base.decelerationMS2).toBeCloseTo(0.5, 13)
    const dense = rates(1e-6, 35000, {
      ...referenceBody,
      bulkDensityKgM3: 8 * referenceBody.bulkDensityKgM3,
    })
    expect(dense.decelerationMS2 / base.decelerationMS2).toBeCloseTo(0.25, 13)
    const flat = rates(1e-6, 35000, { ...referenceBody, shapeFactor: 2 * SPHERE_SHAPE })
    expect(flat.dragN / base.dragN).toBeCloseTo(2, 13)
    expect(classicalRates(referenceBody, 1e-6, 35000, 0).dissipationW).toBe(0)
    expect(rates(1e-6, 0).massLossKgS).toBe(0)
  })

  it('rejects nonphysical and non-finite parameters', () => {
    for (const bad of [-1, NaN, Infinity]) {
      expect(() => ablationFromS2Km2(bad)).toThrow(RangeError)
      expect(() => equivalentDiameterM(bad, 1000)).toThrow(RangeError)
      expect(() => equivalentDiameterM(1, bad)).toThrow(RangeError)
      expect(() => classicalRates(referenceBody, bad, 1, 1)).toThrow(RangeError)
      expect(() => classicalRates(referenceBody, 1, bad, 1)).toThrow(RangeError)
      expect(() => classicalRates(referenceBody, 1, 1, bad)).toThrow(RangeError)
      for (const key of Object.keys(referenceBody)) {
        expect(() => classicalRates({ ...referenceBody, [key]: bad }, 1, 1, 1)).toThrow(RangeError)
      }
    }
    expect(() => classicalRates({ ...referenceBody, shapeFactor: 0 }, 1, 1, 1)).toThrow(RangeError)
    expect(() => classicalRates({ ...referenceBody, bulkDensityKgM3: 0 }, 1, 1, 1)).toThrow(
      RangeError,
    )
    expect(() => classicalRates(referenceBody, 0, 1, 1)).toThrow(RangeError)
    expect(() => classicalRates(referenceBody, 1, 1e200, 1)).toThrow(RangeError)
  })
})
