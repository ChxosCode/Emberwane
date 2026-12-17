import { describe, it, expect } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { compileComposition, compositionProfiles } from '../simulation/composition'
import { compileMaterialEmission } from '../simulation/emission/composition'
import { breakupDefaults } from '../simulation/fragmentation'
import {
  componentSolution,
  numericalSolution,
  previousUtc,
  solveTrace,
} from '../simulation/solutions'
import {
  elementMetrics,
  elementValues,
  plotElements,
  type ElementGraph,
  type ElementMetric,
} from './elementPlot'
import { valueScale } from './plot'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const solution = numericalSolution(
  solveTrace(entry, 'thermal', undefined, {
    breakup: { ...breakupDefaults('split'), trigger: 'time', threshold: 1.15 },
  }),
)
const inventory = compileComposition(solution, {
  ...compositionProfiles.ci,
  preferences: { sodium: 4, magnesium: 1, iron: 1, other: 1 },
})
const light = compileMaterialEmission(solution, inventory, { lines: 0.5, evolution: false })
const graph: ElementGraph = { solution, inventory, light, branchId: '', metric: 'fraction' }
const split = start + 1150

describe('Element graph', () => {
  it('preserves both sides of jumps even when wider than a chart pixel', () => {
    const curves = plotElements({ ...graph, metric: 'rate' }, start, solution.endMs, 4)
    for (const line of curves) {
      const before = line.points.find((p) => p.utcMs === previousUtc(split))!.value!
      const after = line.points.find((p) => p.utcMs === split)!.value!
      expect(after / before).toBeCloseTo(2, 4)
    }
    const event = elementValues(graph, split)!
    expect(event.sodium).toBeCloseTo(7.458, 2)
    expect(event.magnesium).toBeCloseTo(event.iron!, 10)
    const id = inventory.branches[1]!.id
    const fragment = { ...graph, solution: componentSolution(solution, id)!, branchId: id }
    expect(elementValues(fragment, previousUtc(split))).toBeNull()
    expect(elementValues(fragment, split)!.sodium).toBeCloseTo(100, 10)
    expect(elementValues({ ...fragment, metric: 'released' }, split)!.iron).toBe(0)
  })

  it('matches cursor values at the same fractional peak for every quantity', () => {
    for (const metric of Object.keys(elementMetrics) as ElementMetric[]) {
      const g = { ...graph, metric }
      const series = plotElements(g, start, solution.endMs, 90)
      expect(series.length).toBe(metric === 'ratios' ? 2 : 3)
      const axis = valueScale(series, metric === 'fraction' ? 'percent' : 'elements', false, 4)
      expect(axis.empty).toBe(false)
      for (const curve of series) {
        const v = curve.points.find((p) => p.utcMs === solution.peakMs)!.value
        expect(v).toBe(elementValues(g, solution.peakMs)![curve.model])
        expect(Number.isFinite(axis.fraction(v!))).toBe(true)
      }
    }
  })

  it('represents an absent element with a gap in fraction and ratio curves', () => {
    const inventory = compileComposition(solution, {
      fractions: { sodium: 0.01, magnesium: 0, iron: 0.1, other: 0.89 },
      preferences: compositionProfiles.ci.preferences,
    })
    const light = compileMaterialEmission(solution, inventory, { lines: 0.5, evolution: false })
    const g = { ...graph, inventory, light }
    expect(elementValues(g, split)?.magnesium).toBeNull()
    expect(elementValues({ ...g, metric: 'solid' }, split)?.magnesium).toBe(0)
    const curves = plotElements({ ...g, metric: 'ratios' }, start, solution.endMs, 120)
    expect(valueScale(curves, 'elements', false, 4).empty).toBe(true)
  })
})
