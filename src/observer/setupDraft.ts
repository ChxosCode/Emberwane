import { observingConditions } from '../simulation/visibility/environment'
import type { AuroraSettings } from '../simulation/aurora/types'
import { shallowReactive } from 'vue'
import type { CometId } from '../astronomy/comets/catalog'
import { observeAt, type Observation } from '../astronomy/observation'
import { parseUtc } from '../astronomy/time'
import { initialChoices, modelReason, showerRegistry, streamMetrics } from '../simulation/showers'
import { environment, type Environment } from '../simulation/visibility/environment'
import { streamSky } from './entries'
import type { VisitOrigin } from './navigation'
import type { ObservationSetup } from './observationSetup'
import { resolveClouds, type CloudConfig } from '../simulation/clouds/config'

export function locationFields({ epochUtcMs, site }: Observation) {
  const iso = new Date(epochUtcMs).toISOString()
  return { ...site, date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/** One dialog visit. Share observing conditions, but keep the physical choices
 * for each shower separate. A fixture may supply a definition outside the catalog. */
export function setupDraft(setup: ObservationSetup, openingComet?: CometId) {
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
    // The search target and the choice to point the camera are independent.
    // Neither belongs to the portable observation or its scientific options.
    requestedComet: openingComet,
    centerComet: openingComet,
    skipOpening: false,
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

export function previewSetup(
  { location, current, options }: SetupDraft,
  aurora?: AuroraSettings,
  clouds?: CloudConfig,
) {
  const { date, time, ...site } = location
  if (
    date < '1900-01-01' ||
    date > '2100-12-31' ||
    !/^\d\d:\d\d(:\d\d)?$/.test(time) ||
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
    const optics = environment(
      sky,
      observingConditions(
        options,
        aurora,
        resolveClouds(clouds, observation.epochUtcMs, site.elevationM),
      ),
    )
    return {
      observation,
      radiant: sky.radiant,
      activity,
      optics,
      assessment: assess(optics, activity, options),
    }
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}

export type SetupPreview = NonNullable<ReturnType<typeof previewSetup>>

/** The physical shower rate is independent of viewing conditions and layer choices. */
export interface ObservationAssessment {
  season: 'active' | 'inactive'
  illumination: 'daylight' | 'twilight' | 'night' | 'sunlight-off'
  radiant: 'below' | 'low' | 'high' | 'unavailable'
  /** Moonlight accounts for at least half the modeled zenith brightness. */
  moonlight: boolean
  layers: 'flights' | 'markers' | 'sky'
  warnings: readonly string[]
  label: string
  advice: string
  favorable: boolean
}

export function assess(
  { sky, conditions, zenith }: Environment,
  activity: number,
  { flights, entries }: Pick<SetupDraft['options'], 'flights' | 'entries'>,
): ObservationAssessment {
  const season = activity > 0 ? 'active' : 'inactive'
  const layers = flights ? 'flights' : entries ? 'markers' : 'sky'
  const sun = sky.sun.altitudeDeg
  const illumination = !conditions.sunlight
    ? 'sunlight-off'
    : sun >= 0
      ? 'daylight'
      : sun > -18
        ? 'twilight'
        : 'night'
  const altitude = sky.radiant?.altitudeDeg
  const radiant =
    altitude == null ? 'unavailable' : altitude < 0 ? 'below' : altitude < 20 ? 'low' : 'high'
  const moonlight = zenith.moonFraction >= 0.5

  // Preserve simultaneous limitations. Only the highest priority one needs
  // a full explanation in the compact preview.
  const warnings: string[] = []
  let advice = ''
  function warn(label: string, guidance: string) {
    if (!warnings.length) advice = guidance
    warnings.push(label)
  }
  if (layers === 'sky') warn('Meteor flights off', 'Enable flights to see meteor streaks.')
  if (layers === 'markers')
    warn('Entry markers only', 'Enable flights to see streaks alongside entry markers.')
  if (season === 'inactive') warn('Out of season', 'Try the peak date for this shower.')
  if (illumination === 'daylight') warn('Daylight', 'Choose a darker time to see more meteors.')
  if (illumination === 'twilight') warn('Twilight', 'Try a darker time for faint meteors.')
  if (radiant === 'below')
    warn('Radiant below horizon', 'Few meteors are likely. Try another time or site.')
  if (radiant === 'low') warn('Low radiant', 'Try a time when the radiant is higher.')
  if (moonlight) warn('Bright moonlight', 'Moonlight may hide faint meteors.')
  if (zenith.auroraFraction >= 0.5)
    warn('Bright aurora overhead', 'Auroral light can reduce contrast for faint meteors.')

  const favorable =
    !warnings.length && radiant === 'high' && activity >= 0.9 && zenith.skyMag >= 20.5
  return {
    season,
    illumination,
    radiant,
    moonlight,
    layers,
    warnings,
    label: warnings[0] ?? (favorable ? 'Near peak' : ''),
    advice: favorable ? 'Dark sky and a well-positioned radiant.' : advice,
    favorable,
  }
}

export interface SetupContext {
  hasObservation: boolean
  currentUtcMs?: number | undefined
  example: boolean
  origin: VisitOrigin | null
  playing: boolean
  hasSavedWork: boolean
  featured?: boolean
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function setupDate(ms: number) {
  return dateFormat.format(ms)
}

function utcStamp(ms: number) {
  return setupDate(ms) + ' · ' + new Date(ms).toISOString().slice(11, 19) + ' UTC'
}

/** Describe the same transaction as openMap, including an unchanged restart.
 * The visible example determines the draft. Its parked origin is only used
 * here to identify the observation the visitor would replace. */
export function setupConsequences(context: SetupContext, preview: SetupPreview | null) {
  const { example, origin, hasObservation, currentUtcMs, playing, hasSavedWork, featured } = context
  const action = example
    ? 'Start custom observation'
    : hasObservation
      ? 'Restart observation'
      : 'Start observation'
  let replacement = ''
  if (example) {
    if (origin?.demo) replacement = 'Ends example. You can return to the demo.'
    else if (origin)
      replacement = 'Ends example and replaces ' + origin.name + ' · ' + origin.time + '.'
    else replacement = 'Ends example.'
  }
  let view = ''
  if (preview) {
    view =
      preview.radiant && preview.radiant.altitudeDeg >= 0
        ? 'Centers the radiant.'
        : 'Keeps your direction.'
    if (featured) view += ' Clears featured replay.'
  }
  return {
    action,
    start: preview ? utcStamp(preview.observation.epochUtcMs) : '',
    current: hasObservation && currentUtcMs != null ? utcStamp(currentUtcMs) : '',
    playback: playing ? 'Playing · 1×' : 'Paused · 1×',
    view,
    replacement,
    warning: hasSavedWork ? 'Clears saved experiments' : '',
  }
}
