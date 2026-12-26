// Study-only settings. The scientific field, high sheet and direct ray do
// not depend on these controls.
export const marchIds = { fixed: 0, distance: 1, adaptive: 2, skip: 3, combined: 4 } as const
export const patternIds = { screen: 0, midpoint: 1, direction: 2, world: 3 } as const
export const samplingIds = {
  final: 0,
  count: 1,
  spacing: 2,
  occupancy: 3,
  skipped: 4,
  rendered: 5,
  error: 6,
  budget: 7,
  lighting: 8,
} as const
export type Marcher = keyof typeof marchIds
export type Pattern = keyof typeof patternIds
export type SamplingDiagnostic = keyof typeof samplingIds
export interface Traversal {
  marchLeft: Marcher
  marchRight: Marcher
  patternLeft: Pattern
  patternRight: Pattern
  maxSamples: number
  spacingM: number
  hierarchy: boolean
  samplingDiagnostic: SamplingDiagnostic
}

export function bindTraversal() {
  const uniforms = {
    marcher: { value: 0 },
    phasePattern: { value: 0 },
    marchCap: { value: 64 },
    targetKm: { value: 0.35 },
    useHierarchy: { value: false },
    sampleView: { value: 0 },
  }
  function load(settings: Traversal, right = false, reference = false) {
    const m = right ? settings.marchRight : settings.marchLeft
    const p = right ? settings.patternRight : settings.patternLeft
    if (
      !(
        Object.hasOwn(marchIds, m) &&
        Object.hasOwn(patternIds, p) &&
        Object.hasOwn(samplingIds, settings.samplingDiagnostic)
      ) ||
      !Number.isInteger(settings.maxSamples) ||
      settings.maxSamples < 18 ||
      settings.maxSamples > 96 ||
      !(settings.spacingM >= 100 && settings.spacingM <= 1200)
    )
      throw RangeError('Invalid sampling settings')
    uniforms.marcher.value = reference ? 0 : marchIds[m]
    uniforms.phasePattern.value = reference ? 0 : patternIds[p]
    uniforms.marchCap.value = settings.maxSamples
    uniforms.targetKm.value = 0.001 * settings.spacingM
    uniforms.useHierarchy.value = settings.hierarchy
    uniforms.sampleView.value = reference ? 0 : samplingIds[settings.samplingDiagnostic]
  }
  return { uniforms, load }
}
