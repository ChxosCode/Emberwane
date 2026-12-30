import { observingConditions } from '../simulation/visibility/environment'
import { resolveClouds } from '../simulation/clouds/config'
import type { ObserverSite } from '../astronomy/earth'
import { streamForWindow } from '../exploration/seasons'
import { observeAt } from '../astronomy/observation'
import { landscapes } from '../landscapes/registry'
import { resolveTime, type ScenarioValues } from '../scenarios'
import { resolveMeteorSet } from '../scenarios/meteors'
import { meteorSummary, meteorFacts } from './meteorSummary'
import { isScenarioStart } from '../scenarios/time'
import { auroraPresets, auroraScience, type AuroraConfig } from '../simulation/aurora/config'
import { showerRegistry, streamMetrics } from '../simulation/showers'
import { environment } from '../simulation/visibility/environment'
import { streamSky } from './entries'
import { assess, setupDate } from './setupDraft'

export function scenarioStamp(utc: number) {
  const ms = Math.floor(utc)
  const iso = new Date(ms).toISOString().replace(/(\.000)?Z$/, '')
  if (!isScenarioStart(ms)) return iso.replace('T', ' ') + ' UTC'
  return setupDate(ms) + ' · ' + iso.slice(11) + ' UTC'
}

// The opening can be on another day, even just outside the editor's years.
// Match the opening frame's sampling grid. Reviewing a file never requests
// trajectories, changes the live observer or allocates a new landscape.
function conditionsAtOpening({ sky, presentation, aurora, clouds }: ScenarioValues, utc: number) {
  const unavailable = ['Viewing conditions unavailable for this date']
  if (!isScenarioStart(Math.floor(utc))) return unavailable
  try {
    const shower =
      sky.exploration?.activity === 'seasonal'
        ? streamForWindow(utc)
        : showerRegistry.get(sky.shower.id, sky.shower.version)
    const tick = Math.floor((utc - sky.epochUtcMs) / 1000)
    const calendar = observeAt(sky, tick, shower)
    const frame = presentation.flights || presentation.entries ? streamSky(calendar) : calendar
    const { activity } = streamMetrics(shower, frame.solarLongitudeJ2000Deg, sky.minimumMg)
    const light = aurora && auroraScience(aurora)
    const conditions = observingConditions(
      sky,
      light,
      resolveClouds(clouds, sky.epochUtcMs, sky.site.elevationM),
    )
    return assess(environment(frame, conditions, utc), activity, presentation).warnings
  } catch {
    // The advisory estimate is independent of the activation checks.
    return unavailable
  }
}

function coordinates({ latitudeDeg: lat, longitudeDeg: lon, elevationM }: ObserverSite) {
  return {
    latitude: Math.abs(lat) + '° ' + (lat < 0 ? 'S' : 'N'),
    longitude: Math.abs(lon) + '° ' + (lon < 0 ? 'W' : 'E'),
    elevation: elevationM + ' m',
  }
}

/** Disabled creative displays still include the full anchor when shared. */
function auroraReview(config: AuroraConfig) {
  const { placement } = config
  return {
    preset: auroraPresets[config.preset],
    placement:
      placement.kind === 'oval' ? 'Auroral oval · Simulated Kp ' + config.kp : 'Creative placement',
    anchor: placement.kind === 'creative' ? coordinates(placement.anchor) : null,
  }
}

/** Only called for a resolved file. Coordinates use the same precision as JSON. */
export function scenarioFileReview(values: ScenarioValues) {
  const { sky, opening, presentation } = values
  const utc = resolveTime(sky.epochUtcMs, opening.time)
  const collection = values.meteors && resolveMeteorSet(values.meteors, sky.epochUtcMs)
  if (collection && !collection.ok) throw new Error('The saved meteors could not be reviewed.')
  const events = collection?.value.events ?? []
  return {
    aurora: values.aurora ? auroraReview(values.aurora) : null,
    authored: events.length
      ? {
          summary: meteorSummary(events),
          relocated: events.filter((e) => e.definition.placement).length,
          events: events.map((event) => meteorFacts(event, events)),
          fast: presentation.flights && opening.rate > 1,
        }
      : null,
    landscape: landscapes[sky.landscapeId].name,
    ...coordinates(sky.site),
    opening: scenarioStamp(utc),
    start: scenarioStamp(sky.epochUtcMs),
    warnings: conditionsAtOpening(values, utc),
    fast: presentation.flights && sky.model !== 'empirical' && opening.rate > 1,
  }
}
