import type { CompositionModel, Inventory } from '../simulation/composition'
import type { MaterialEmission } from '../simulation/emission/composition'
import type { FlightSolution } from '../simulation/solutions'
import { plotTimes, type PlotSeries } from './plot'
import { significant } from './measurements'

export const metals = ['sodium', 'magnesium', 'iron'] as const
export type Metal = (typeof metals)[number]
export const elementNames = {
  sodium: 'Sodium',
  magnesium: 'Magnesium',
  iron: 'Iron',
  other: 'Other',
}
export const symbols = { sodium: 'Na', magnesium: 'Mg', iron: 'Fe', other: 'Other' }
export const elementColors = { sodium: '#ffc16e', magnesium: '#7be5a8', iron: '#9cbaff' }
export const elementDashes = { sodium: 'none', magnesium: '7 4', iron: '2 4' }

// Three element traces for one physical history. The ratios have only two
// traces, with a gap when the reference line has no measurable signal.
export const elementMetrics = {
  fraction: ['Fraction remaining', '%', 'Left'],
  solid: ['Solid inventory', 'mg', 'Solid'],
  released: ['Cumulative release', 'mg', 'Vapor'],
  rate: ['Release rate', 'mg/s', 'Rate'],
  signal: ['Line emission', 'relative', 'Lines'],
  ratios: ['Line ratios', 'to Mg', 'Ratios'],
} as const
export type ElementMetric = keyof typeof elementMetrics
export interface ElementGraph {
  metric: ElementMetric
  solution: FlightSolution
  inventory: CompositionModel
  light: MaterialEmission
  branchId: string
}
export function elementLabel(key: Metal, metric: ElementMetric) {
  return symbols[key] + (metric === 'ratios' ? '/Mg' : '')
}
export function graphMetals(metric: ElementMetric) {
  return metric === 'ratios' ? (['sodium', 'iron'] as const) : metals
}
export function ratio(n: number, d: number) {
  return d > 0 && Number.isFinite(n / d) ? n / d : null
}
export function showValue(v: number | null) {
  return significant(v)
}

export function birthInventory(model: CompositionModel, branchId: string): Inventory {
  return branchId ? model.branches.find((b) => b.id === branchId)!.initialMg : model.initialMg
}

export function elementValues(
  { inventory, light, metric, branchId }: ElementGraph,
  utcMs: number,
): Record<Metal, number | null> | null {
  const sample = inventory.sample(utcMs, branchId)
  if (!sample) return null
  switch (metric) {
    case 'fraction': {
      const birth = birthInventory(inventory, branchId)
      const left = (key: Metal) =>
        birth[key] > 0 ? Math.min(100, (100 * sample.solidMg[key]) / birth[key]) : null
      return { sodium: left('sodium'), magnesium: left('magnesium'), iron: left('iron') }
    }
    case 'solid':
      return sample.solidMg
    case 'released':
      return sample.releasedMg
    case 'rate':
      return sample.rateMgS
    case 'signal':
      return light.signals(utcMs, branchId)
    case 'ratios': {
      const s = light.signals(utcMs, branchId)
      return {
        sodium: ratio(s.sodium, s.magnesium),
        iron: ratio(s.iron, s.magnesium),
        magnesium: null,
      }
    }
  }
}

export function plotElements(graph: ElementGraph, fromMs: number, toMs: number, columns: number) {
  const times = plotTimes(graph.solution, fromMs, toMs, columns)
  const curves = graphMetals(graph.metric).map((model): PlotSeries<Metal> => ({
    model,
    points: [],
  }))
  for (const utcMs of times) {
    const v = elementValues(graph, utcMs)
    for (const line of curves) line.points.push({ utcMs, value: v?.[line.model] ?? null })
  }
  return curves
}
