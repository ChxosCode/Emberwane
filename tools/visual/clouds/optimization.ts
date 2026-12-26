import {
  baseline as control,
  type OptimizationChoice,
  type OptimizationView,
} from '../../../src/renderer/clouds/optimization.ts'
import type { Method, Settings } from './weather.ts'
import { defaultTuning } from './lighting.ts'
import { showDisplay } from './adaptive.ts'

export { control }
export const candidate: OptimizationChoice = {
  ...control,
  light: 'optimized',
  air: 'contrast',
  highlight: 'source',
}
export const modes = {
  combined: 'Combined',
  illumination: 'Illumination',
  atmosphere: 'Atmosphere',
  highlights: 'Highlights',
  sampling: 'Sampling',
}
export type Axis = keyof OptimizationChoice
export interface OptimizationSettings {
  optMode: keyof typeof modes
  optLeft: OptimizationChoice
  optRight: OptimizationChoice
  optView: OptimizationView
}
export const fields = {
  light: 'illumination',
  air: 'atmosphere',
  highlight: 'highlights',
  sampler: 'sampler',
  placement: 'placement',
} satisfies Record<Axis, string>
export const names = {
  light: {
    analytical: 'Analytical',
    optimized: 'Optimized',
    adaptive: 'Adaptive',
    hybrid: 'Hybrid',
    refined: 'Refined',
  },
  air: {
    transport: 'Phase B',
    shared: 'Shared',
    incremental: 'Incremental',
    contrast: 'Contrast',
    distance: 'Distance',
  },
  highlight: { existing: 'Existing', shoulder: 'Shoulder', source: 'Source' },
  sampler: { combined: 'Combined', geometry: 'Geometry', adaptive: 'Adaptive', fixed: 'Fixed' },
  placement: { screen: 'Screen', midpoint: 'Midpoint' },
} satisfies { [K in Axis]: Record<OptimizationChoice[K], string> }

export const views = {
  final: 'Final',
  incident: 'Incident light',
  direct: 'Direct light',
  indirect: 'Indirect light',
  depth: 'Optical depth',
  shadow: 'Shadow',
  pass: 'Foreground transmission',
  air: 'Foreground scattering',
  distance: 'Cloud distance',
  background: 'Captured sky',
  halo: 'Disk and glow',
  brightness: 'Pre-compression brightness',
  saturation: 'Highlight saturation',
  lighting: 'Lighting evaluations',
  steps: 'Atmospheric evaluations',
  transmission: 'Direct transmission',
} satisfies Record<OptimizationView, string>

export function optimizationSettings(previous?: OptimizationSettings): OptimizationSettings {
  return {
    optMode: previous?.optMode ?? 'combined',
    optLeft: { ...(previous?.optLeft ?? control) },
    optRight: { ...(previous?.optRight ?? candidate) },
    optView: previous?.optView ?? 'final',
  }
}

const axes = Object.keys(fields) as Axis[]
export const independent: Record<OptimizationSettings['optMode'], Axis[]> = {
  combined: axes,
  illumination: ['light'],
  atmosphere: ['air'],
  highlights: ['highlight'],
  sampling: ['sampler', 'placement'],
}

// Share the left choices only at render time. Keep the right-hand selections
// for a return to Combined, even when swapping a single axis.
function overlay(
  base: OptimizationChoice,
  other: OptimizationChoice,
  mode: OptimizationSettings['optMode'],
) {
  if (mode === 'combined') return other
  const result = { ...base }
  for (const key of independent[mode]) Object.assign(result, { [key]: other[key] })
  return result
}
export function optimizationPair(
  s: OptimizationSettings,
): [OptimizationChoice, OptimizationChoice] {
  return [s.optLeft, overlay(s.optLeft, s.optRight, s.optMode)]
}
export function swapOptimization(s: OptimizationSettings) {
  const [left, right] = optimizationPair(s)
  s.optLeft = right
  s.optRight = overlay(s.optRight, left, s.optMode)
}
export function optimizationLabel(view: OptimizationChoice) {
  return [
    names.light[view.light],
    names.air[view.air],
    names.highlight[view.highlight],
    names.sampler[view.sampler],
    names.placement[view.placement],
  ].join(' · ')
}
export function optimizationDisplay(s: Settings, method: Method) {
  showDisplay(s, method)
  s.optView = method === 'A' ? 'transmission' : 'final'
}
export function optimizationDiagnostic(s: Settings, view: OptimizationView) {
  optimizationDisplay(s, view === 'transmission' ? 'A' : 'B')
  s.optView = view
}
export function cleanComparison(s: Settings) {
  Object.assign(s, optimizationSettings(), {
    quality: 'standard',
    precision: 'auto',
    maxSamples: 64,
    spacingM: 350,
    tuning: defaultTuning(),
    split: true,
    divide: 50,
  })
  optimizationDisplay(s, 'B')
}
