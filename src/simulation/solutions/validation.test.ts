import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { breakupDefaults } from '../fragmentation/settings'
import { geminidShower, perseidShower } from '../showers'
import { solveMotion, solveTrace, numericalSolution, motionSolution } from './index'
import { validateMotionTrace, validateDiagnosticTrace, validateTimeline } from './validation'

const region = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
function selected(shower: typeof geminidShower, utc: number) {
  return createArrivals(837294, shower).between(utc, utc + 1, region)[0]!
}
const first = selected(geminidShower, Date.UTC(2026, 11, 14, 8, 1, 26, 533))
const second = selected(perseidShower, Date.UTC(2026, 7, 13, 8, 18, 21, 488))

it.each([first, second])(
  'accepts intact, one-knot transfer, unreachable and fragmented branches for $id',
  (entry) => {
    for (const model of ['classical', 'thermal'] as const) {
      const trace = solveTrace(entry, model)
      const compact = solveMotion(entry, model)
      validateDiagnosticTrace(trace)
      validateTimeline(numericalSolution(trace))
      validateMotionTrace(compact)
      validateTimeline(motionSolution(compact))
    }
    for (const mode of ['split', 'dust', 'erosion', 'combined'] as const) {
      for (const threshold of [0, 900]) {
        const breakup = { ...breakupDefaults(mode), trigger: 'time' as const, threshold }
        const trace = solveTrace(entry, 'thermal', undefined, { breakup })
        const compact = solveMotion(entry, 'thermal', 'reference', 0, breakup)
        validateDiagnosticTrace(trace)
        validateTimeline(numericalSolution(trace))
        validateMotionTrace(compact)
        validateTimeline(motionSolution(compact))
      }
    }
  },
)

it('accepts dark experiments and real two-zone and CAMO diagnostics', () => {
  const dark = solveTrace(first, 'experiment', {
    massMg: 0.01,
    densityKgM3: 100,
    heatMJkg: 6,
    efficiencyPercent: 0,
    speedKmS: 11,
  })
  expect(dark.light.peak).toBeNull()
  validateDiagnosticTrace(dark)
  validateTimeline(numericalSolution(dark))
  const camo = solveTrace(second, 'thermal', undefined, { surfaceMassFraction: 0.25, camo: true })
  validateDiagnosticTrace(camo)
  validateTimeline(numericalSolution(camo))
})

it('rejects corrupted branches, summary, nonfinite or reversed times and invalid terminal mass', () => {
  const trace = solveMotion(first, 'thermal', 'reference', 0, {
    ...breakupDefaults('split'),
    trigger: 'time',
    threshold: 0,
  })
  const layout = trace.layout!
  const [root, child] = layout.branches
  expect(root!.length).toBe(4)
  for (const b of [
    { ...child!, offset: 0 },
    { ...child!, length: 3 },
    { ...child!, parentId: 'missing' },
    { ...child!, multiplicity: NaN },
    { ...child!, termination: 'time-limit' as const },
  ]) {
    const branches = [root!, b, ...layout.branches.slice(2)]
    expect(() => validateMotionTrace({ ...trace, layout: { ...layout, branches } })).toThrow()
  }
  expect(() => validateMotionTrace({ ...trace, terminalMassKg: Infinity })).toThrow()
  expect(() => validateMotionTrace({ ...trace, layout: { ...layout, events: [] } })).toThrow()
  expect(() =>
    validateMotionTrace({ ...trace, light: { ...trace.light, opticalJ: NaN } }),
  ).toThrow()
  trace.knots[child!.offset + 4] = 0
  expect(() => validateMotionTrace(trace)).toThrow()
})

it('rejects invalid compact columns and incomplete or stale physical traces', () => {
  const trace = solveMotion(first, 'thermal')
  const trimmed = trace.knots.subarray(0, trace.knots.length - 4)
  expect(() => validateMotionTrace({ ...trace, knots: trimmed })).toThrow()
  expect(() => validateMotionTrace({ ...trace, termination: 'step-limit' })).toThrow()
  for (const [index, value] of [
    [10, Infinity],
    [11, -1],
    [1, 50],
    [2, 1],
    [8, 0],
  ] as const) {
    const knots = trace.knots.slice()
    knots[index] = value
    expect(() => validateMotionTrace({ ...trace, knots })).toThrow()
  }
})
