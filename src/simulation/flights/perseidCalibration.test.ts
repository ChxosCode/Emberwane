import { describe, expect, it } from 'vitest'
import { createArrivals } from '../arrivals'
import { prepareShower, type EmpiricalCalibration } from '../showers'
import { perseidDefinition as per } from '../showers/perseidDefinition'
import { lightProfile, magnitudeProxy } from './calibration'
import { perseidCalibration as fit } from './perseidCalibration'

function withModel(changes: Partial<EmpiricalCalibration>) {
  return prepareShower({ ...per, models: { ...per.models, empirical: { ...fit, ...changes } } })
}

describe('empirical calibration extensions', () => {
  it('rejects unequal scatter tables, invalid widths, correlations and onset ranges', () => {
    const scatter = fit.anchorScatter!
    expect(() => withModel({ anchorScatter: scatter.slice(1) })).toThrow(/scatter/)
    const sparse = [...scatter]
    delete sparse[1]
    expect(() => withModel({ anchorScatter: sparse })).toThrow(/scatter/)
    for (const row of [
      [-1, 0, 0],
      [1, -1, 0],
      [1, 1, 1.1],
      [NaN, 0, 0],
      [1, Infinity, 0],
    ] as const)
      expect(() => withModel({ anchorScatter: [row, ...scatter.slice(1)] })).toThrow(/scatter/)
    for (const width of [0, -1, 30, Infinity, NaN])
      expect(() => withModel({ onsetRolloffKm: width })).toThrow(/rolloff/)
  })

  it('interpolates each scatter coefficient using the same weight as the heights', () => {
    const t = Date.UTC(2026, 7, 13, 8)
    const entry = createArrivals(2, per).between(t, t + 100)[0]!
    const { anchorScatter, ...pooled } = fit
    const left = fit.anchors[4]![0],
      right = fit.anchors[5]![0]
    const speed = 60
    for (const weight of [0, 0.25, 1]) {
      const mag = left + weight * (right - left)
      const massMg = 10 ** ((magnitudeProxy(1, speed, fit) - mag) / fit.massCoefficient)
      const ray = { ...entry, entryAngleDeg: 50, relativeKmS: speed, massMg }
      const a = anchorScatter![4]!,
        b = anchorScatter![5]!
      const lerp = (i: number) => a[i]! * (1 - weight) + b[i]! * weight
      const fixed = lightProfile(
        ray,
        {
          ...pooled,
          magnitudeSigma: 0,
          beginSigmaKm: lerp(0),
          peakSigma: lerp(1),
          endCorrelation: lerp(2),
        },
        1.8,
      )
      const measured = lightProfile(ray, { ...fit, magnitudeSigma: 0 }, 1.8)
      for (const key of ['begin', 'peak', 'end'] as const)
        expect(measured[key]).toBeCloseTo(fixed[key], 10)
    }
  })
})
