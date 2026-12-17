import { shallowReactive } from 'vue'
import { observeAt, type Observation } from '../astronomy/observation'
import { parseUtc } from '../astronomy/time'
import { initialChoices, modelReason, showerRegistry, streamMetrics } from '../simulation/showers'
import { environment, type Environment } from '../simulation/visibility/environment'
import { streamSky } from './entries'
import type { ObservationSetup } from './observationSetup'

export function locationFields({ epochUtcMs, site }: Observation) {
  const iso = new Date(epochUtcMs).toISOString()
  return { ...site, date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/** One dialog visit. Share observing conditions, but keep the physical choices
 * for each shower separate. A fixture may supply a definition outside the catalog. */
export function setupDraft(setup: ObservationSetup) {
  const { shower, observation, conditions, model, profile, structure, minimumMg, ...shared } = setup
  const current = shallowReactive({
    shower,
    model: modelReason(shower, model) ? shower.defaults.model : model,
    profile,
    structure,
    minimumMg,
  })
  const choices = showerRegistry.list.map((item) =>
    item.id === shower.id
      ? current
      : shallowReactive({
          shower: item,
          model: item.defaults.model,
          ...initialChoices(item),
          minimumMg: item.defaults.minimumMg,
        }),
  )
  if (!choices.includes(current)) choices.push(current)
  return shallowReactive({
    choices,
    current,
    location: shallowReactive(locationFields(observation)),
    options: shallowReactive({ ...shared, conditions: { ...conditions } }),
  })
}

export type SetupDraft = ReturnType<typeof setupDraft>

/** A plain snapshot survives delayed confirmation, landscape loading and
 * structured cloning. The dialog's reactive draft never reaches a worker. */
export function snapshotSetup(draft: SetupDraft, observation: Observation): ObservationSetup {
  return {
    ...draft.options,
    conditions: { ...draft.options.conditions },
    ...draft.current,
    observation,
  }
}

export function previewSetup({ location, current, options }: SetupDraft) {
  const { date, time, ...site } = location
  if (
    date < '1900-01-01' ||
    date > '2100-12-31' ||
    site.elevationM < -500 ||
    site.elevationM > 10000
  )
    return null
  try {
    const observation = { site, epochUtcMs: parseUtc(date, time) }
    const calendar = observeAt(observation, 0, current.shower)
    const sky = options.entries || options.flights ? streamSky(calendar) : calendar
    const { activity } = streamMetrics(
      current.shower,
      sky.solarLongitudeJ2000Deg,
      current.minimumMg,
    )
    const optics = environment(sky, options.conditions)
    const warning = caution(optics, activity)
    const ideal = activity >= 0.9 && optics.zenith.skyMag >= 20.5
    return {
      observation,
      radiant: sky.radiant,
      activity,
      optics,
      caution: !!warning,
      advice: warning || (ideal ? 'Near peak activity in a dark sky.' : ''),
    }
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}

function caution({ sky, conditions, zenith }: Environment, activity: number) {
  if (!activity) return 'Out of season. Try the peak date.'
  if (conditions.sunlight && sky.sun.altitudeDeg >= 0) return 'Daylight will obscure most meteors.'
  if (conditions.sunlight && sky.sun.altitudeDeg > -18) return 'Twilight. Try a darker time.'
  if (sky.radiant && sky.radiant.altitudeDeg < 0) return 'Try a different time or observing site.'
  if (sky.radiant && sky.radiant.altitudeDeg < 20)
    return 'Low radiant. A higher radiant may improve visibility.'
  if (zenith.moonFraction >= 0.5) return 'Moonlight may hide faint meteors.'
  return ''
}
