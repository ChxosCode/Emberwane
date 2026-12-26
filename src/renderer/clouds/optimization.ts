import type { Traversal } from './adaptive'
import type { Treatment } from './shadow'

// Per-side study choices. The public sky and scientific observer have no
// dependency on these display treatments. Keep C.5.4.2 IDs unchanged.
export const lightingTrials = { analytical: 0, optimized: 1, adaptive: 2, hybrid: 3, refined: 4 }
export const airTrials = { transport: 0, shared: 1, incremental: 2, contrast: 3, distance: 4 }
export const highlightTrials = { existing: 0, shoulder: 1, source: 2 }
export const optViews = {
  final: 0,
  direct: 1,
  indirect: 2,
  shadow: 3,
  air: 4,
  distance: 5,
  transmission: 6,
  incident: 7,
  depth: 8,
  pass: 9,
  saturation: 10,
  brightness: 11,
  lighting: 12,
  steps: 13,
  background: 14,
  halo: 15,
}
export type OptimizationView = keyof typeof optViews
export interface OptimizationChoice {
  light: keyof typeof lightingTrials
  air: keyof typeof airTrials
  highlight: keyof typeof highlightTrials
  sampler: 'combined' | 'geometry' | 'adaptive' | 'fixed'
  placement: 'screen' | 'midpoint'
}
export interface OptimizationStudy {
  pair: readonly [OptimizationChoice, OptimizationChoice]
  view: OptimizationView
}

export const baseline: OptimizationChoice = {
  light: 'analytical',
  air: 'transport',
  highlight: 'existing',
  sampler: 'combined',
  placement: 'screen',
}

export function treatment(c: OptimizationChoice): Treatment {
  return {
    light: c.light === 'refined' || c.light === 'hybrid' ? 'hybrid' : 'analytical',
    air: c.air === 'distance' ? 'distance' : 'transport',
  }
}

// Geometry-only shares Combined's distribution. Only the selected side
// may read the hierarchy, even when its neighbor requires the texture.
export function traversalFor(settings: Traversal, c: OptimizationChoice): Traversal {
  const method = c.sampler === 'geometry' ? 'combined' : c.sampler
  return {
    marchLeft: method,
    marchRight: method,
    patternLeft: c.placement,
    patternRight: c.placement,
    spacingM: settings.spacingM,
    maxSamples: settings.maxSamples,
    hierarchy: c.sampler === 'combined',
    samplingDiagnostic: 'final',
  }
}
