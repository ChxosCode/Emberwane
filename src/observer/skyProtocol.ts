import type { ProfileChoice, StructureChoice, ShowerDefinition } from '../simulation/showers'
import { geminidShower, showerKey } from '../simulation/showers'
import type { CalculationFailure } from './calculationFailure'
import type { ObserverSite } from '../astronomy/earth'
import type { Entry } from '../simulation/arrivals'
import type { ExposureWindow } from '../simulation/flights/numericalSky'
import type { SkyModel, SkyRequest, SkyReport } from './skyReport'
import type { Terrain } from './terrain'

export type Configuration = {
  excluded?: readonly string[]
  shower?: ShowerDefinition
  site: ObserverSite
  seed: number
  model: SkyModel
  profile: ProfileChoice
  structure: StructureChoice
  terrain: Terrain
}
export type ExposurePriority = 'current' | 'next' | 'speculative'
export type Job =
  | {
      kind: 'exposure'
      startMs: number
      endMs: number
      minimumMg: number
      known: string[]
      priority?: ExposurePriority
    }
  | { kind: 'local'; entries: readonly Entry[] }
  | { kind: 'report'; request: SkyRequest }

export type ComputedReport = SkyReport & { readonly source: string }
export type LocalRank = { entryId: null } | { entryId: string; intensity: number }
export type Response =
  | { kind: 'exposure'; window: ExposureWindow }
  | ({ kind: 'local' } & LocalRank)
  | { kind: 'report'; report: ComputedReport }
export type Command =
  | { init: Configuration; generation: number; revision: number }
  | { promote: number; priority: ExposurePriority }
  | { terrain: Terrain; revision: number }
  | { cancel: number }
  | { id: number; job: Job }
export type Reply = { id: number; stamp: string } & (
  Response | { error: string; issue: CalculationFailure } | { progress: number }
)

// Derive this on both sides of the worker boundary. Job ID and worker
// ownership distinguish attempts. Terrain affects only sighting reports.
export function skyStamp(
  config: Configuration,
  job: Job,
  generation: number,
  revision: number,
): string {
  const { site, shower = geminidShower, seed, model, profile, structure } = config
  const key = [
    generation,
    showerKey(shower),
    site.latitudeDeg,
    site.longitudeDeg,
    site.elevationM,
    seed,
    model,
    profile,
    structure,
    job.kind,
  ]
  if (job.kind === 'local') return JSON.stringify([...key, job.entries.map((e) => e.id)])
  if (job.kind === 'exposure')
    return JSON.stringify([...key, job.startMs, job.endMs, job.minimumMg])
  return JSON.stringify([...key, reportSource(job.request, revision)])
}

// Store provenance with the computed report, before it enters the cache.
// A current delivery stamp alone cannot disambiguate an old cached value.
export function reportSource(r: SkyRequest, revision: number) {
  const { latitudeDeg, longitudeDeg, elevationM } = r.site
  return JSON.stringify([
    r.showerKey ?? showerKey(geminidShower),
    r.seed,
    latitudeDeg,
    longitudeDeg,
    elevationM,
    r.model,
    r.profile,
    r.structure,
    revision,
    r.startMs,
    Math.max(r.startMs, r.earliestUtcMs ?? r.startMs),
    r.minimumMg,
    r.conditions,
  ])
}
