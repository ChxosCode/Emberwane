import type { Horizontal } from '../astronomy/frames'
import type { SkySnapshot } from '../astronomy/observation'
import type { PlanetReading } from '../astronomy/planets'
import type { Travel } from '../exploration/places'
import type { Terrain } from '../landscapes/obstruction'
import type { LandscapeId } from '../landscapes/registry'
import type { View } from '../observer/view'
import type { Environment, ObservingConditions } from '../simulation/visibility/environment'

export const families = [
  'moon-planet',
  'planets',
  'dark',
  'milky-way',
  'meteors',
  'comets',
  'twilight',
  'moonlight',
  'geography',
  'stars',
] as const
export type Family = (typeof families)[number]
export const horizons = ['night', 'recent', 'upcoming', 'year', 'world', 'highlights'] as const
export type Horizon = (typeof horizons)[number]
export interface Viewport {
  width: number
  height: number
  /** Screen pixels reserved for UI inside the viewport. */
  insets?: Partial<Record<'left' | 'right' | 'top' | 'bottom', number>>
}
export interface DiscoveryRequest extends Travel {
  horizon: Horizon
  viewport?: Viewport
  conditions?: ObservingConditions
  terrain?: Terrain | null
  landscapeId?: LandscapeId
  limit?: number
  family?: Family
  /** Session snapshot of deliberately visited subject keys, oldest first. */
  recentSubjects?: readonly string[]
  layers?: Partial<Record<'planets' | 'milkyWay' | 'meteors', boolean>>
}
export interface Sample {
  readonly sky: SkySnapshot
  readonly moon: Environment['moon']
  readonly planets: readonly PlanetReading[]
  readonly light: Environment
}
export interface Target extends Horizontal {
  name: string
  radiusDeg?: number
  magnitude?: number
}
/** One proposed composition at one instant, under natural reference conditions. */
export interface Candidate {
  family: Family
  key: string
  title: string
  cue: string
  /** Internal visual ranking heuristic, never a probability. */
  quality: number
  targets: readonly Target[]
  /** Equally spaced sightlines after the opening, up to and including the replay end. */
  framingTargets?: readonly Target[]
  fov: number
  aim?: Horizontal
  metrics?: Readonly<Record<string, number>>
}
export type Visibility = 'clear' | 'limited' | 'blocked'
export interface OpportunityOpening extends Candidate, Travel {
  /** Same subject, site and local observing night, independent of the chosen minute. */
  id: string
  kind: 'moment' | 'window' | 'transition'
  origin: 'local' | 'world' | 'historical'
  landscapeId: LandscapeId
  startUtcMs: number
  endUtcMs: number
  view: View
  warnings: readonly string[]
  visibility: Visibility
  playback?: { endUtcMs: number; speed: number }
}
export interface Opportunity extends OpportunityOpening {
  /** Present only when a clearer opening leads. Includes the original visibility report. */
  original?: OpportunityOpening
}
export interface DiscoveryResult {
  items: readonly Opportunity[]
  horizon: Horizon
  /** Half-open UTC search bounds for the requested local dates. */
  startUtcMs: number
  endUtcMs: number
}
