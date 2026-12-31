import type { ObserverSite } from '../astronomy/earth'
import { observeAt } from '../astronomy/observation'
import { planetsAt, type PlanetReading } from '../astronomy/planets'
import {
  defaultConditions,
  environment,
  type ObservingConditions,
} from '../simulation/visibility/environment'
import type { Sample } from './types'

const legacyLight = { ...defaultConditions, atmosphere: 2 } as const
export const naturalLight = { ...legacyLight, lunarEclipses: 1 } as const
// Rank under clear conditions. A local itinerary keeps the source sky's
// scientific revision even while ignoring the observer's display choices.
export function discoveryLight(source?: ObservingConditions) {
  return source && !source.lunarEclipses ? legacyLight : naturalLight
}

export function sampleAt(site: ObserverSite, utcMs: number, source?: ObservingConditions): Sample {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  let planets: readonly PlanetReading[] | undefined
  let light: Sample['light'] | undefined
  return {
    sky,
    get planets() {
      return (planets ??= planetsAt(sky))
    },
    get light() {
      return (light ??= environment(sky, discoveryLight(source)))
    },
    get moon() {
      return this.light.moon
    },
  }
}
