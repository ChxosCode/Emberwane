import type { ProfileChoice, StructureChoice, ShowerDefinition } from '../simulation/showers'
import type { ObserverSite } from '../astronomy/earth'
import type { Entry } from '../simulation/arrivals'
import type { ExposureWindow } from '../simulation/flights/numericalSky'
import type { SkyModel, SkyRequest, SkyReport } from './skyReport'
import type { Terrain } from './terrain'

export type Configuration = {
  shower?: ShowerDefinition
  site: ObserverSite
  seed: number
  model: SkyModel
  profile: ProfileChoice
  structure: StructureChoice
  terrain: Terrain
}
export type Job =
  | { kind: 'exposure'; startMs: number; endMs: number; minimumMg: number; known: string[] }
  | { kind: 'local'; entries: readonly Entry[] }
  | { kind: 'report'; request: SkyRequest }

export type Response =
  | { kind: 'exposure'; window: ExposureWindow }
  | { kind: 'local'; entry: Entry | null }
  | { kind: 'report'; report: SkyReport }
export type Command =
  | { init: Configuration }
  | { terrain: Terrain; revision: number }
  | { cancel: number }
  | { id: number; job: Job }
export type Reply = { id: number } & (Response | { error: string } | { progress: number })
