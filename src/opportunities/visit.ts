import { massForStream, streamForWindow } from '../exploration/seasons'
import { newObservation, type ObservationBookmark } from '../observer/examples'
import type { SkyPosition } from '../observer/observationTime'
import { ENTRY_SEED } from '../observer/entries'
import type { ObservationSetup } from '../observer/observationSetup'
import type { StarAppearance, StarPreferences } from '../observer/useStars'
import { withMeteorControls } from '../simulation/arrivals/controls'
import type { DiscoveryRequest, Opportunity } from './types'

/** Frozen context of the guide, including weather's original time reference.
 * Only request is serialized across the search worker boundary. */
export interface GuideSource {
  request: Omit<DiscoveryRequest, 'horizon'>
  setup: ObservationSetup
  environment: Pick<ObservationBookmark, 'aurora' | 'clouds' | 'authored'>
  display: {
    appearance: StarAppearance
    planets: boolean
    milkyWay: boolean
    twinkling: boolean | null
    grassMotion: boolean | null
  }
}

/** Never assign creator suggestions to the personal motion setters. */
export function applyVisitDisplay(
  stars: StarPreferences,
  origin: Opportunity['origin'],
  display: GuideSource['display'],
) {
  const local = origin === 'local'
  stars.appearance = local ? display.appearance : 'natural'
  stars.milkyWay = local ? display.milkyWay : true
  stars.planets = local ? display.planets : true
}

export function visitSky(
  item: Opportunity,
  source: GuideSource,
): ObservationBookmark & SkyPosition {
  const { site, place, utcMs, view, landscapeId } = item
  const local = item.origin === 'local'
  const base = source.setup
  const observation = {
    site,
    epochUtcMs: local ? base.observation.epochUtcMs : Math.floor(utcMs),
    exploration: { ...place, activity: 'seasonal' as const },
  }
  const stream = streamForWindow(utcMs)
  const defaults = newObservation({
    observation,
    shower: stream,
    seed: ENTRY_SEED,
    view,
    originalAtmosphere: local && !base.atmosphere,
  })
  if (!local)
    return { ...defaults, observation, landscapeId, utcMs, earliestUtcMs: observation.epochUtcMs }
  // Older skies preserve their original lighting when traveling. Only
  // a deliberate eclipse visit borrows the new calculation temporarily.
  if (!base.lunarEclipses && !item.eclipse) delete defaults.lunarEclipses
  return {
    ...defaults,
    ...base,
    ...source.environment,
    ...(item.eclipse && { lunarEclipses: 1 as const, playing: base.conditions.moonlight }),
    observation,
    utcMs,
    view,
    landscapeId,
    earliestUtcMs: Math.min(observation.epochUtcMs, utcMs),
    shower: withMeteorControls(stream, base.shower.meteorControls),
    minimumMg: massForStream(base.shower, stream, base.minimumMg),
  }
}
