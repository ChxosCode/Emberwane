import type { ObserverSite } from '../astronomy/earth'
import { observeAt } from '../astronomy/observation'
import { planetsAt, type PlanetReading } from '../astronomy/planets'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import type { Sample } from './types'

export const naturalLight = { ...defaultConditions, atmosphere: 2 } as const

export function sampleAt(site: ObserverSite, utcMs: number): Sample {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  let planets: readonly PlanetReading[] | undefined
  let light: Sample['light'] | undefined
  return {
    sky,
    get planets() {
      return (planets ??= planetsAt(sky))
    },
    get light() {
      return (light ??= environment(sky, naturalLight))
    },
    get moon() {
      return this.light.moon
    },
  }
}
