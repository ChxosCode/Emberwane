import type { CloudView } from './index'
import type { LightingStudy } from './shadow'
import type { Reconstruction } from './reconstruction'
import type { SpatialChoice } from './spatial'
import type { OptimizationChoice } from './optimization'

export type Profile = keyof typeof profileSettings
// The archived Smooth comparison is deliberately absent in the application.
export type CloudQuality = Exclude<Profile, 'smooth'>

export interface CloudQualityPreference {
  readonly value: CloudQuality
  recovered(failed: CloudQuality, replacement: CloudQuality): void
}
export type ProfileView = 'final' | 'rendered' | 'transmission' | 'samples' | 'sources' | 'raw'
export type ProfileVariant = 'integrated' | 'baseline' | 'prefilter'

const shared = {
  pattern: 'blue',
  jitter: 75,
  filter: 'linear',
  footprint: 'angular',
  strength: 70,
  sensitivity: 50,
  width: 384,
  glow: 'luminous',
} as const
// The observer's field and seed never depend on this choice.
// Keep the original C.5.4.5 data contract intact for archived reports.
export const benchmarkSettings = {
  detail: { ...shared, width: 512, footprint: 'texel' },
  smooth: { ...shared, filter: 'adaptive' },
  linear: shared,
  balanced: { ...shared, width: 448, filter: 'adaptive', strength: 40 },
} as const satisfies Record<string, SpatialChoice>
export const profileSettings = {
  ...benchmarkSettings,
  high: { ...benchmarkSettings.detail, width: 640 },
} as const satisfies Record<string, SpatialChoice>

// The timing probe is restricted to solo views. Every partial stage
// retains the same captured sky and terrain as the complete composite.
export const compositeStages = { copy: 1, blend: 2, detect: 3, beam: 4, complete: 5 } as const
export type CompositeStage = keyof typeof compositeStages
export interface Integration {
  stage: CompositeStage
  variant: ProfileVariant
  sources: boolean
}

const selected: OptimizationChoice = {
  light: 'optimized',
  air: 'contrast',
  highlight: 'source',
  sampler: 'combined',
  placement: 'screen',
}
interface Selection {
  profileLeft: Profile
  profileRight: Profile
  profileView: ProfileView
  profileVariant: ProfileVariant
  precision: Reconstruction['precision']
  tuning: LightingStudy['tuning']
}
// Resolve all profiles from the same optical and sampling contract.
// None of the older viewer's filter, light or sampler choices can leak in.
export function resolveProfiles(
  s: Selection,
  showProfiles: boolean,
  stage: CompositeStage = 'complete',
): Pick<
  CloudView,
  'optimization' | 'study' | 'traversal' | 'spatial' | 'reconstruction' | 'integration'
> {
  const view = showProfiles ? s.profileView : 'final'
  const light = { light: 'analytical', air: 'transport' } as const
  return {
    integration: { stage, variant: s.profileVariant, sources: view === 'sources' },
    study: { pair: [light, light], diagnostic: 'final', tuning: s.tuning },
    optimization: { pair: [selected, selected], view: 'final' },
    spatial: {
      pair: [profileSettings[s.profileLeft], profileSettings[s.profileRight]],
      view: view === 'raw' || view === 'rendered' ? view : 'final',
    },
    traversal: {
      marchLeft: 'combined',
      marchRight: 'combined',
      patternLeft: 'screen',
      patternRight: 'screen',
      maxSamples: 64,
      spacingM: 350,
      hierarchy: true,
      samplingDiagnostic: view === 'samples' ? 'count' : 'final',
    },
    reconstruction: { filters: ['linear', 'linear'], precision: s.precision },
  }
}
