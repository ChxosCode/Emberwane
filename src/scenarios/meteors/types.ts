import type { AppearanceSettings } from '../../simulation/appearance'
import type { Entry } from '../../simulation/arrivals'
import type { CompositionSettings } from '../../simulation/composition/types'
import type { EmissionSettings } from '../../simulation/emission'
import type { FragmentSettings } from '../../simulation/fragmentation/types'
import type { MaterialProfileId } from '../../simulation/materials'
import type { ShowerDefinition } from '../../simulation/showers'
import type { Experiment } from '../../simulation/solutions/types'
import type { ScenarioTime } from '../time'
import type { ScenarioIssue } from '../types'

/** This revision belongs to the event, independently of the sky or file wrapper. */
export const meteorVersion = 2
export interface EntryLocation {
  readonly latitudeDeg: number
  readonly longitudeDeg: number
}
export type AuthoredId = `authored:${string}`

/** Original generator cell and crossing, even after a time or shower change. */
export interface MeteorSource extends Pick<
  Entry,
  'id' | 'utcMs' | 'showerId' | 'showerVersion' | 'populationId'
> {
  readonly seed: number
}

export type MeteorAppearance = Pick<AppearanceSettings, 'optics' | 'corePx' | 'envelope' | 'glare'>

export type MeteorSpectrum =
  | { readonly kind: 'lines'; readonly settings: EmissionSettings }
  | {
      readonly kind: 'material'
      readonly settings: Pick<EmissionSettings, 'lines' | 'evolution'>
      readonly composition: CompositionSettings
    }

export interface MeteorValues {
  readonly id: AuthoredId
  readonly role: 'replacement' | 'addition'
  readonly source: MeteorSource
  /** Atmospheric entry in whole milliseconds. The solver determines peak time. */
  readonly time: ScenarioTime
  /** Omitted for the exact original ray (event v1). Fixed coordinates in v2. */
  readonly placement?: EntryLocation
  readonly profile: MaterialProfileId
  /** A complete, uniform Thermal trial with explicit luminous efficiency. */
  readonly experiment: Experiment
  readonly breakup: FragmentSettings | null
  /** Null means broadband. Only the active spectral recipe is carried. */
  readonly spectrum: MeteorSpectrum | null
  /** Null inherits the sky optics. Exposure and diagnostics stay with the viewer. */
  readonly appearance: MeteorAppearance | null
}

export interface MeteorCompatibility {
  readonly generator: string
  readonly calibrationVersion: number
  readonly sharedScience: number
  readonly thermal: number
  readonly material: string
  readonly breakup: string | null
  readonly composition: number | null
  readonly emission: number | null
  readonly appearance: number | null
}

export interface AuthoredMeteor extends MeteorValues {
  readonly version: 1 | typeof meteorVersion
  readonly compatibility: MeteorCompatibility
}

/** Only definition is portable. The remaining fields can always be rebuilt. */
export interface ResolvedMeteor {
  readonly definition: AuthoredMeteor
  readonly shower: ShowerDefinition
  readonly original: Entry
  /** Pre-trial particle with scheduled time and event identity for the worker. */
  readonly incident: Entry
  /** Actual mass and air-relative velocity after applying the trial. */
  readonly entry: Entry
}

export type MeteorResult<T = ResolvedMeteor> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly ScenarioIssue[] }
