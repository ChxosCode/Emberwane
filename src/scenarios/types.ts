import type { ObserverSite } from '../astronomy/earth'
import type { LandscapeDefinition, LandscapeId } from '../landscapes/registry'
import type { View } from '../observer/view'
import type { AppearanceSettings } from '../simulation/appearance'
import type { AuroraConfig } from '../simulation/aurora/config'
import type { CloudConfig } from '../simulation/clouds/config'
import type {
  ProfileChoice,
  ShowerDefinition,
  ShowerModel,
  StructureChoice,
} from '../simulation/showers'
import type { Conditions } from '../simulation/visibility/environment'
import type { ScenarioTime } from './time'

import type { AuthoredMeteor } from './meteors/types'

// The serialized scenario has its own version, independent of the file envelope.
export const scenarioFormatVersion = 1
export const authoredScenarioVersion = 2
export const auroraScenarioVersion = 3
export const atmosphereScenarioVersion = 4
export const cloudScenarioVersion = 5
export const explorationScenarioVersion = 6
export const meteorScenarioVersion = 7
export const eclipseScenarioVersion = 8

/** Inputs for the committed observation. Never store a registry object or an editor draft. */
export interface ScenarioSky {
  /** Older observations keep their original moonlight even when traveling to a new date. */
  readonly lunarEclipses?: 1
  readonly meteorControls?: import('../simulation/arrivals/controls').MeteorControls
  readonly exploration?: import('../exploration/seasons').Exploration
  /** Absent in original skies. The atmosphere travels independently of appearance and shower. */
  readonly atmosphere?: 2
  readonly epochUtcMs: number
  readonly site: ObserverSite
  readonly landscapeId: LandscapeId
  readonly shower: Pick<ShowerDefinition, 'id' | 'version'>
  readonly seed: number
  readonly model: ShowerModel
  readonly profile: ProfileChoice
  readonly structure: StructureChoice
  readonly minimumMg: number
  readonly conditions: Readonly<Conditions>
}

export interface ScenarioPresentation {
  readonly entries: boolean
  readonly flights: boolean
  readonly paths: boolean
  readonly enhanced: boolean
  readonly spectral: boolean
  readonly optics: AppearanceSettings['optics']
  readonly appearance: 'natural' | 'detailed'
  readonly milkyWay: boolean
  readonly planets: boolean
  /** null leaves the choice to the viewer. A boolean is a suggestion, never a device override. */
  readonly twinkling: boolean | null
  readonly grassMotion: boolean | null
}

export interface ScenarioOpening {
  readonly time: ScenarioTime
  readonly view: Readonly<View>
  readonly rate: number
  readonly autoplay: boolean
}

export interface ScenarioValues {
  readonly meteors?: readonly AuthoredMeteor[]
  readonly aurora?: AuroraConfig
  readonly clouds?: CloudConfig
  readonly sky: ScenarioSky
  readonly presentation: ScenarioPresentation
  readonly opening: ScenarioOpening
}

/** Only the selected model contributes a solver revision. Null dependencies are inactive. */
export interface ScenarioCompatibility {
  readonly generator: string
  readonly calibrationVersion: number
  readonly obstructionRevision: number
  readonly sharedScience: number
  readonly flightModel: string
  readonly material: string | null
  readonly breakup: string | null
  readonly emission: number | null
}

export interface Scenario extends ScenarioValues {
  readonly formatVersion:
    | typeof scenarioFormatVersion
    | typeof authoredScenarioVersion
    | typeof auroraScenarioVersion
    | typeof atmosphereScenarioVersion
    | typeof cloudScenarioVersion
    | typeof explorationScenarioVersion
    | typeof meteorScenarioVersion
    | typeof eclipseScenarioVersion
  readonly compatibility: ScenarioCompatibility
}

export interface ScenarioIssue {
  readonly path: string
  readonly code:
    | 'missing'
    | 'unexpected'
    | 'invalid'
    | 'unsupported-format'
    | 'unknown-resource'
    | 'unsupported-choice'
    | 'incompatible-revision'
  readonly message: string
}

export type ScenarioResult =
  | {
      readonly ok: true
      readonly scenario: Scenario
      /** Borrowed resources and a derived instant, outside the portable value. */
      readonly resolved: {
        readonly shower: ShowerDefinition
        readonly landscape: LandscapeDefinition
        readonly openingUtcMs: number
      }
    }
  | { readonly ok: false; readonly issues: readonly ScenarioIssue[] }
