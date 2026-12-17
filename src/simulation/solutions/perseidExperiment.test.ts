import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { breakupDefaults } from '../fragmentation/settings'
import type { FragmentSettings } from '../fragmentation/types'
import { perseids } from '../showers/perseids'
import { supportsExperiment } from './experiment'
import { numericalSolution, solveTrace, type Experiment } from './index'

const start = Date.UTC(2026, 7, 13, 8)
const chicago = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const first = createArrivals(837294, perseids).between(start, start + 3000, chicago)[0]!
const small = { massMg: 0.01, densityKgM3: 100, speedKmS: 75, heatMJkg: 2, efficiencyPercent: 5 }

function check(settings: Experiment, breakup?: FragmentSettings) {
  const trace = solveTrace(first, 'experiment', settings, breakup ? { breakup } : {})
  expect(trace.knots.every(Number.isFinite)).toBe(true)
  expect(['time-limit', 'step-limit']).not.toContain(trace.termination)
  const solution = numericalSolution(trace)
  expect(solution.experiment).toEqual(settings)
  expect(solution.entry.id).toBe(first.id)
  expect(solution.entry.massMg).toBe(settings.massMg)
  expect(solution.sample(first.utcMs)!.speedKmS).toBeCloseTo(settings.speedKmS, 8)
  expect(solution.light.peak === null).toBe(settings.efficiencyPercent === 0)
  const kineticJ = 0.5 * settings.massMg * settings.speedKmS ** 2
  expect(solution.light.opticalJ / kineticJ).toBeLessThanOrEqual(
    settings.efficiencyPercent / 100 + 1e-9,
  )
  return trace
}

describe('Small-particle thermal trials', () => {
  it('preserves sub-0.2 mg originals and enforces the expanded limits in the worker solver', () => {
    const original = structuredClone(first)
    expect(first.massMg).toBeLessThan(0.2)
    for (const invalid of [{ massMg: 0.00999 }, { densityKgM3: 99.99 }]) {
      const values = { ...small, ...invalid }
      expect(supportsExperiment(values)).toBe(false)
      expect(() => solveTrace(first, 'experiment', values)).toThrow(RangeError)
    }
    for (const massMg of [0.01, 0.022])
      for (const densityKgM3 of [100, 365, 8000])
        for (const speedKmS of [11, 75])
          for (const heatMJkg of [2, 30])
            check({
              massMg,
              densityKgM3,
              speedKmS,
              heatMJkg,
              efficiencyPercent: speedKmS === 75 ? 5 : 0,
            })
    expect(first).toEqual(original)
  })

  it.each(['split', 'dust', 'erosion', 'combined'] as const)(
    'balances mass and light with a forced or unreachable %s at the lower limits',
    (mode) => {
      for (const heatMJkg of [2, 30])
        for (const efficiencyPercent of [0, 5])
          for (const trigger of ['altitude', 'time'] as const) {
            const settings = { ...small, heatMJkg, efficiencyPercent }
            const trace = check(settings, {
              ...breakupDefaults(mode),
              trigger,
              threshold: trigger === 'altitude' ? 119 : 1000,
            })
            const { budget, events } = trace.layout!
            expect(events.length > 0).toBe(trigger === 'altitude')
            expect((budget.vaporizedKg + budget.residualKg) / budget.initialKg).toBeCloseTo(1, 10)
            expect(Math.abs(budget.thermalResidualJ) / budget.initialJ).toBeLessThan(1e-6)
            expect(budget.opticalJ / budget.initialJ).toBeCloseTo(
              (efficiencyPercent / 100) * (1 - budget.residualJ / budget.initialJ),
              8,
            )
          }
    },
  )
})
