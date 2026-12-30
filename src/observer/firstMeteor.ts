import { computed, inject, provide, type InjectionKey } from 'vue'
import type { Entry } from '../simulation/arrivals'
import {
  modelReason,
  resolveDefaults,
  type ProfileChoice,
  type ShowerDefinition,
} from '../simulation/showers'
import { supportsExperiment } from '../simulation/solutions/experiment'
import type { Observer } from './scenarioPreview'
import { initialExperiment } from './useSolutions'

// Match the actual Flight editor, including population-specific support and
// the selected material. Opening a list must never generate or solve a flight.
export function editableEntry(entry: Entry, shower: ShowerDefinition, profile: ProfileChoice) {
  if (entry.draws || modelReason(shower, 'thermal', entry.populationId)) return false
  const material = resolveDefaults(shower, entry.populationId, profile)
  return supportsExperiment(initialExperiment(entry, material.profile))
}

interface Destinations {
  practice: (accept: () => void) => void
  activity: () => void
}
const key: InjectionKey<ReturnType<typeof provideFirstMeteor>> = Symbol('First authored meteor')

export function provideFirstMeteor(app: Observer, destinations: Destinations) {
  const ui = app.inspection
  // The sampled window updates with the clock. These identities are stable
  // across frames, so the live composition only checks a changed minute.
  const entries = computed(() => app.entryWindow.value?.timeline)
  const brightest = computed(() => app.entryWindow.value?.brightest)
  const shower = computed(() => app.snapshot.value?.shower)
  const active = computed(() => !!app.entryWindow.value?.activity)
  const example = computed(() => !!app.example.value)
  const route = computed(() => {
    const stream = shower.value
    if (!ui.flightsEnabled)
      return { reason: 'Meteor flights are off. Turn them on in Sky → Meteors to edit here.' }
    if (!stream || !entries.value) return { reason: 'Wait for the observation to finish loading.' }
    if (!active.value)
      return {
        reason:
          app.snapshot.value?.exploration?.activity === 'seasonal'
            ? 'No supported showers are active. Try an August or December peak in Explore.'
            : stream.name + ' are out of season. Choose a peak date in Observation.',
      }

    if (stream.populations.every((p) => modelReason(stream, 'thermal', p.id)))
      return { reason: 'This shower has no Thermal model for experiments.' }

    const eligible = (entry: Entry) => editableEntry(entry, stream, ui.profile)
    const pinned = app.featured.value
    if (pinned && eligible(pinned.entry))
      return { label: 'Inspect featured meteor', inspect: () => app.inspectFeatured(pinned) }

    const best = brightest.value
    const local = best && eligible(best) ? best : entries.value.find(eligible)
    if (local)
      return { label: 'Inspect local meteor', inspect: () => app.inspectEntry(local, true) }

    return {
      reason: entries.value.length
        ? 'No local entry supports a trial this minute.'
        : 'No local entries this minute.',
      search: true,
    }
  })

  const actions = {
    example,
    route,
    practice: destinations.practice,
    activity() {
      // Restore the existing Find action, even if a selected entry or the
      // all-sky report previously occupied the activity panel. Never auto-run it.
      if (ui.selected) ui.dismiss()
      app.allSky.value = false
      destinations.activity()
    },
  }
  provide(key, actions)
  return actions
}
export const useFirstMeteor = () => inject(key)!
