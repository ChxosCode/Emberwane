import type { Observation } from '../astronomy/observation'
import type { LandscapeId } from '../landscapes/registry'
import type { AppearanceSettings } from '../simulation/appearance'
import type { Conditions } from '../simulation/visibility/environment'
import type { ShowerConfiguration } from './examples'

/** A complete setup can be staged independently of the playing observation. */
export interface ObservationSetup extends ShowerConfiguration {
  atmosphere?: 2
  lunarEclipses?: 1
  observation: Observation
  landscapeId: LandscapeId
  conditions: Conditions
  entries: boolean
  flights: boolean
  enhanced: boolean
  spectral: boolean
  optics: AppearanceSettings['optics']
  paths: boolean
}
