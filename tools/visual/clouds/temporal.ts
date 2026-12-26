import type { SpatialChoice } from '../../../src/renderer/clouds/spatial.ts'
import type { TemporalProfile, TemporalView } from '../../../src/renderer/clouds/temporal.ts'
import { candidate, cleanSpatial, control, spatialDisplay } from './spatial.ts'
import type { Method, Settings } from './weather.ts'

export interface TemporalSettings {
  temporalLeft: TemporalProfile
  temporalRight: TemporalProfile
  temporalView: TemporalView
  historyStrength: number
  historyReset: number
}

export const labels = {
  detail: 'Detail',
  smooth: 'Smooth',
  linear: 'Linear',
  camera: 'Camera',
  sequence: 'Sequence',
  wind: 'Wind',
} satisfies Record<TemporalProfile, string>
export const views = {
  final: 'Final',
  weight: 'History weight',
  rejected: 'Rejected history',
  difference: 'Change from fresh cloud',
  rendered: 'Rendered transmission',
  transmission: 'Direct transmission',
} satisfies Record<TemporalView, string>

// Temporal profiles always have the same independent 384 px fallback.
// Only the two deterministic alternatives use a different spatial path.
export function spatialFor(profile: TemporalProfile): SpatialChoice {
  if (profile === 'detail') return { ...control, pattern: 'blue', jitter: 75, glow: 'luminous' }
  return { ...candidate, filter: profile === 'smooth' ? 'adaptive' : 'linear', glow: 'luminous' }
}
export function temporalSettings(previous?: TemporalSettings): TemporalSettings {
  return {
    temporalLeft: previous?.temporalLeft ?? 'linear',
    temporalRight: previous?.temporalRight ?? 'camera',
    temporalView: previous?.temporalView ?? 'final',
    historyStrength: previous?.historyStrength ?? 65,
    historyReset: previous?.historyReset ?? 0,
  }
}
export function swapTemporal(s: TemporalSettings) {
  const previous = s.temporalLeft
  s.temporalLeft = s.temporalRight
  s.temporalRight = previous
}
export function temporalDisplay(s: Settings, method: Method) {
  spatialDisplay(s, method)
  s.temporalView = method === 'A' ? 'transmission' : 'final'
}
export function temporalDiagnostic(s: Settings, view: TemporalView) {
  temporalDisplay(s, view === 'transmission' ? 'A' : 'B')
  s.temporalView = view
}
export function cleanTemporal(s: Settings) {
  const restart = s.historyReset + 1
  cleanSpatial(s)
  Object.assign(s, temporalSettings(), { historyReset: restart })
}
