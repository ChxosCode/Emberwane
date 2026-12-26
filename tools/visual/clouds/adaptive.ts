import type {
  Marcher,
  Pattern,
  SamplingDiagnostic,
  Traversal,
} from '../../../src/renderer/clouds/adaptive.ts'
import { display } from './lighting.ts'
import type { Method, Settings } from './weather.ts'

export const samplers = {
  fixed: 'Fixed',
  distance: 'Distance',
  adaptive: 'Adaptive',
  skip: 'Skip',
  combined: 'Combined',
} satisfies Record<Marcher, string>
export const patterns = {
  screen: 'Screen',
  midpoint: 'Midpoint',
  direction: 'Direction',
  world: 'World',
} satisfies Record<Pattern, string>
export const diagnostics = {
  final: 'Final',
  count: 'Sample count',
  spacing: 'Sample spacing',
  occupancy: 'Occupancy',
  skipped: 'Skipped distance',
  rendered: 'Rendered transmission',
  error: 'Transmission error',
  budget: 'Budget exhausted',
  lighting: 'Lighting evaluations',
} satisfies Record<SamplingDiagnostic, string>

export type AdaptiveSettings = Traversal

export function adaptiveSettings(previous?: AdaptiveSettings): AdaptiveSettings {
  return {
    marchLeft: previous?.marchLeft ?? 'fixed',
    marchRight: previous?.marchRight ?? 'combined',
    patternLeft: previous?.patternLeft ?? 'screen',
    patternRight: previous?.patternRight ?? 'screen',
    maxSamples: previous?.maxSamples ?? 64,
    spacingM: previous?.spacingM ?? 350,
    hierarchy: previous?.hierarchy ?? true,
    samplingDiagnostic: previous?.samplingDiagnostic ?? 'final',
  }
}

export function swapSampling(s: AdaptiveSettings) {
  const { marchLeft, patternLeft } = s
  s.marchLeft = s.marchRight
  s.patternLeft = s.patternRight
  s.marchRight = marchLeft
  s.patternRight = patternLeft
}

// The current sampling diagnostic uses the selected quality. Reference,
// Clear and direct Transmission are independent comparison controls.
export function showDisplay(s: Settings, method: Method) {
  s.samplingDiagnostic = 'final'
  display(s, method)
}

export function showDiagnostic(s: Settings, value: SamplingDiagnostic) {
  display(s, 'B')
  s.samplingDiagnostic = value
}

export const legend = {
  final: '',
  count: 'Sample count · 0–96',
  spacing: 'Spacing · 0–2 km',
  occupancy: 'Occupancy · 0–100%',
  skipped: 'Skipped · 0–100%',
  rendered: 'Rendered transmission · 0–100%',
  error: 'Transmission error · 0–25 pp',
  budget: 'Budget · white where capped',
  lighting: 'Low layer lighting evaluations',
} satisfies Record<SamplingDiagnostic, string>

export function samplerLabel(s: AdaptiveSettings, right = false) {
  return right
    ? samplers[s.marchRight] + ' · ' + patterns[s.patternRight]
    : samplers[s.marchLeft] + ' · ' + patterns[s.patternLeft]
}
