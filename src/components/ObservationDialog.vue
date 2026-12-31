<script setup lang="ts">
import { research } from '../exploration/research'
import { withMeteorControls } from '../simulation/arrivals/controls'
import type { ScenarioOpening, Scenario } from '../scenarios'
import { placeForSite } from '../exploration/places'
import { streamForWindow, massForStream } from '../exploration/seasons'
import { weatherLabel } from '../observer/observationWeather'
import { resolveOpeningTime } from '../scenarios/time'
import { setupDrafts, useStagedSetup, useWorkspaceDrafts } from '../observer/workspaceDrafts'
import { computed, nextTick, provide, shallowRef, useTemplateRef, watch } from 'vue'
import { ChevronDown, SlidersHorizontal, Sparkles } from '@lucide/vue'
import CarbonWorkspace from './CarbonWorkspace.vue'
import WorkspaceFold from './WorkspaceFold.vue'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import { sameSettings } from '../observer/sameSettings'
import { useLandscape } from '../observer/useLandscape'
import { revealEditor, trackEditorFocus } from '../observer/keyboardViewport'
import { showerContext, useShower } from '../observer/shower'
import { exampleObservation } from '../observer/examples'
import {
  locationFields,
  previewSetup,
  setupConsequences,
  setupDate,
  type SetupContext,
  setupDraft,
  snapshotSetup,
  type SetupDraft,
} from '../observer/setupDraft'
import { useAurora } from '../observer/useAurora'
import { auroraPresets } from '../simulation/aurora/config'
import { conditionsSummary } from '../observer/conditionPresets'
import { simulationSeedHint } from '../observer/activityReadings'
import ObservationFields from './ObservationFields.vue'
import ObservationPreview from './ObservationPreview.vue'
import type { ObservationSetup } from '../observer/observationSetup'
import { peakDateUtc, type ShowerModel } from '../simulation/showers'
import { modelInfo } from '../observer/flightModelInfo'
import { modelLabels } from '../observer/plot'
import LandscapeSelect from './LandscapeSelect.vue'
import LandscapeStatus from './LandscapeStatus.vue'
import PanelClose from './PanelClose.vue'
import SkyModelSelect from './SkyModelSelect.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import SkyDisplay from './SkyDisplay.vue'
import ValidatedNumber from './ValidatedNumber.vue'
import { cometCatalog, cometPosition, covers, type CometId } from '../astronomy/comets'
import {
  suggestCometWindow,
  validCometSite,
  type CometAim,
  type CometWindow,
} from '../observer/cometSuggestion'
import { assessComet } from '../astronomy/comets/visibility'
import { terrainBlocks, type Terrain } from '../landscapes/obstruction'
import type { ObservingConditions } from '../simulation/visibility/environment'

const props = defineProps<
  SetupContext & {
    clouds?: Scenario['clouds']
    terrain: Terrain | null
    openingComet?: CometId | undefined
    exampleComet?: CometId | undefined
    preparation: { error: string; progress?: string } | null
    meteorCount: number
    savedName?: string | undefined
  }
>()
const emit = defineEmits<{
  apply: [setup: ObservationSetup, keepOpening: boolean, target?: CometAim]
  dismiss: []
  cancelPreparation: []
  retryPreparation: []
}>()
const dialog = useTemplateRef('dialog')
const workspace = useTemplateRef('workspace')
const fields = useTemplateRef('fields')
const rail = useCarbonWorkspace()
const summary = useTemplateRef('summary')
const submit = useTemplateRef('submit')
const tabs = { start: 'Start', meteors: 'Meteors', sky: 'Sky & display' } as const
type Section = keyof typeof tabs
const tab = shallowRef<Section>('start')
const parked = shallowRef(false)
let original: SetupDraft | undefined
const source = shallowRef<ObservationSetup>()
const seasonal = computed(
  () =>
    props.example ||
    !props.hasObservation ||
    source.value?.observation.exploration?.activity === 'seasonal',
)
const locationEditor = useTemplateRef('locationEditor')
const flightToggle = useTemplateRef('flightToggle')
const observerInvalid = shallowRef(false)
const simulationInvalid = shallowRef(false)
const selector = useTemplateRef('selector')
const retainedSeed = shallowRef(false)
const advanced = useTemplateRef('advanced')
const landscape = useLandscape()
const activating = computed(
  () =>
    !!props.preparation ||
    (landscape.intent === 'setup' && !!(landscape.pending || landscape.failure)),
)
const draft = shallowRef<SetupDraft>()
const takeSetup = useStagedSetup()
useWorkspaceDrafts('observation', () => (draft.value ? setupDrafts(draft.value) : []), true)
const active = useShower()
const shower = computed(() => draft.value?.current.shower ?? active.value)
provide(showerContext, shower)

// Keep all three editors mounted while switching sections. This lets the
// private checkpoint read unfinished fields even in an inactive section.
watch(fields, (root, _, cleanup) => {
  if (!root) return
  // Browser minimum fonts can wrap the header and the action at the same
  // viewport width. Measure what a pinned layout would leave for editing,
  // independently of which element currently scrolls.
  const form = root.closest('form')!
  const overview = form.querySelector<HTMLElement>('.preview')!
  const footer = form.querySelector<HTMLElement>('.submit-area')!
  const rows = [...root.querySelectorAll<HTMLElement>('.field')]
  const reveal = () => {
    const field = document.activeElement
    if (
      field instanceof HTMLElement &&
      root.contains(field) &&
      field.matches('input, :focus-visible')
    )
      revealEditor(field)
  }
  const measure = () => {
    if (!form.clientHeight || !root.getClientRects().length) return
    const available = form.clientHeight - footer.offsetHeight
    // Allow one labeled field on any tab, including the full inline
    // correction on Start, plus the scroll clearance on each side.
    const required = Math.max(64, ...rows.map((row) => row.offsetHeight)) + 8
    const action = available >= required
    const pinPreview = available - overview.offsetHeight >= required
    form.classList.toggle('scroll-form', available - root.offsetTop < required)
    form.classList.toggle('pinned-action', action)
    form.classList.toggle('pinned-preview', pinPreview)
    form.style.setProperty('--action-space', action ? footer.offsetHeight + 'px' : '0px')
    form.style.setProperty('--preview-space', pinPreview ? overview.offsetHeight + 'px' : '0px')
    reveal()
  }
  measure()
  // Changing the scroll container also resizes the editor focus observer.
  let frame = 0
  const fit = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  })
  for (const el of [form, ...form.children, ...rows]) if (el !== root) fit.observe(el)
  cleanup(() => {
    cancelAnimationFrame(frame)
    fit.disconnect()
  })
  cleanup(trackEditorFocus(root, reveal))
})
function selectTab(section: Section) {
  summary.value?.collapse()
  tab.value = section
  void nextTick(() => {
    fields.value?.scrollTo(0, 0)
    fields.value?.closest('form')?.scrollTo(0, 0)
  })
}

const aurora = useAurora()
const preview = computed(() =>
  draft.value ? previewSetup(draft.value, aurora.science, props.clouds) : null,
)
const guide = computed(() => shower.value.guide)
const year = computed(() => Number(draft.value?.location.date.slice(0, 4)))
const peakDate = computed(() =>
  year.value >= 1900 && year.value <= 2100 ? peakDateUtc(shower.value, year.value) : null,
)
const peakLabel = computed(() => peakDate.value && setupDate(Date.parse(peakDate.value)))
const inactive = computed(() => preview.value?.assessment.season === 'inactive')
const peakDescription = computed(() =>
  peakLabel.value
    ? (inactive.value ? 'Out of season · ' : '') +
      'Peak ' +
      peakLabel.value +
      ' · Keeps your UTC time and location.'
    : 'Choose a date from 1900 through 2100.',
)
const chicago = computed(() => {
  const ms = guide.value.chicagoUtcMs
  return ms === undefined
    ? null
    : { date: setupDate(ms), time: new Date(ms).toISOString().slice(11, 16) + ' UTC' }
})
const seedError = computed(() =>
  observerInvalid.value
    ? 'Check observer seed'
    : simulationInvalid.value
      ? 'Check simulation seed'
      : '',
)
const displaySummary = computed(() => {
  const options = draft.value?.options
  if (!options?.flights) return 'Flights off'
  return [
    options.enhanced ? 'Enhanced 40×' : 'Natural',
    options.spectral ? 'Spectral' : 'Classic',
    options.optics === 'refined' ? 'Refined' : 'Reference',
    options.paths && 'Paths on',
  ]
    .filter(Boolean)
    .join(' · ')
})
const models: ShowerModel[] = ['empirical', 'classical', 'thermal']
function confidence(model: ShowerModel) {
  return modelInfo(shower.value, model).confidence
}
const opening = shallowRef<ScenarioOpening | null>(null)
const keepViewLabel = research ? 'Keep scenario opening' : 'Keep opening time and view'
const keepOpening = computed({
  get: () => !!opening.value && !draft.value?.skipOpening,
  set: (keep: boolean) => {
    if (draft.value) draft.value.skipOpening = !!opening.value && !keep
  },
})
const nextOpening = computed(() => {
  if (!preview.value || !opening.value) return ''
  try {
    const at = resolveOpeningTime(preview.value.observation.epochUtcMs, opening.value.time)
    return new Date(at).toISOString().replace('T', ' ').replace('Z', ' UTC')
  } catch {
    return ''
  }
})
const requested = computed(() => draft.value?.requestedComet)
const cometPanel = useTemplateRef('cometPanel')
const currentTerrain = computed(() =>
  draft.value?.options.landscapeId === landscape.id ? props.terrain : null,
)
// Replacing an observer seed or sensitivity also replaces the conditions
// object. Neither affects a suggested observing night.
const searchConditions = computed<ObservingConditions | undefined>((last) => {
  const next = draft.value?.options.conditions
  const lunarEclipses = draft.value?.options.lunarEclipses
  if (
    last &&
    next &&
    last.extinction === next.extinction &&
    last.skyMag === next.skyMag &&
    last.lunarEclipses === lunarEclipses &&
    last.moonlight === next.moonlight &&
    last.sunlight === next.sunlight
  )
    return last
  return next && lunarEclipses ? { ...next, lunarEclipses } : next
})
const proposal = computed(() => {
  const form = draft.value
  const comet = cometCatalog.find((c) => c.id === requested.value)
  if (!form || !comet) return null
  const { latitudeDeg, longitudeDeg, elevationM } = form.location
  return {
    comet,
    site: { latitudeDeg, longitudeDeg, elevationM },
    conditions: searchConditions.value!,
    terrain: currentTerrain.value,
  }
})
// A fresh request fills the form synchronously. For subsequent site and
// condition edits, retire the previous suggestion before deferring the search.
const suggestion = shallowRef<CometWindow | null>()
watch(
  proposal,
  (input, _, cleanup) => {
    suggestion.value = undefined
    if (!input || !validCometSite(input.site)) return
    const update = () => {
      suggestion.value = suggestCometWindow(
        input.comet,
        input.site,
        input.conditions,
        input.terrain,
      )
    }
    if (!dialog.value?.open) return update()
    const timer = setTimeout(update, 160)
    cleanup(() => clearTimeout(timer))
  },
  { flush: 'sync' },
)
const matching = computed(() => {
  const sky = preview.value?.optics.sky
  if (!sky) return null
  const comet = cometCatalog.find((c) => covers(c, sky.utcMs))
  if (!comet) return null
  const head = cometPosition(comet, sky)!
  const status =
    head.altitudeDeg <= 0
      ? 'Below the horizon'
      : currentTerrain.value && terrainBlocks(currentTerrain.value, head)
        ? 'Behind terrain'
        : ''
  return { comet, head, status }
})
const aim = computed((): CometAim | undefined => {
  const target = matching.value
  if (
    !target ||
    target.comet.id !== draft.value?.centerComet ||
    target.head.altitudeDeg <= 0 ||
    (keepOpening.value && nextOpening.value)
  )
    return
  const { azimuthDeg, altitudeDeg } = target.head
  return { id: target.comet.id, azimuthDeg, altitudeDeg }
})
// The suggested time describes a clear sky. The preview always follows the
// staged UTC, including current weather and aurora when present.
const contrastLabels = {
  prominent: 'Prominent',
  faint: 'Faint',
  difficult: 'Difficult',
  obscured: 'Obscured',
}
const cometPreview = computed(() => {
  const target = matching.value
  const optics = preview.value?.optics
  if (!optics || (!requested.value && !aim.value)) return
  if (!target) {
    const name = proposal.value?.comet.name
    return name ? { name, status: 'Outside modeled dates' } : undefined
  }
  const { comet, head, status } = target
  const { site, utcMs } = optics.sky
  const assessment = assessComet({
    id: comet.id,
    site,
    skyUtcMs: utcMs,
    appearanceUtcMs: utcMs,
    conditions: optics.conditions,
    weather: optics.clouds?.weather ?? null,
    terrain: currentTerrain.value,
    probe: head,
  })
  return {
    name: comet.name,
    status,
    head: {
      altitude: head.altitudeDeg.toFixed(1) + '°',
      azimuth: head.azimuthDeg.toFixed(1) + '°',
      contrast: assessment ? contrastLabels[assessment.contrast] : '—',
    },
  }
})
const consequences = computed(() => {
  const result = setupConsequences(props, preview.value)
  if (aim.value)
    result.view =
      'Centers ' +
      matching.value!.comet.name +
      '.' +
      (props.featured ? ' Clears featured replay.' : '')
  return result
})

function useSuggestedTime() {
  const selection = suggestion.value
  if (!draft.value || !selection || !requested.value) return
  const iso = new Date(selection.instant).toISOString()
  draft.value.location.date = iso.slice(0, 10)
  draft.value.location.time = iso.slice(11, 19)
  locationEditor.value?.resetDraft('utc')
  keepOpening.value = false
  draft.value.centerComet = requested.value
}
function show(
  setup: ObservationSetup,
  chosen: ScenarioOpening | null = null,
  showerId?: string,
  destination?: 'seed' | CometId,
) {
  if (dialog.value?.open) return
  const continuing = parked.value && !!draft.value
  if (!continuing) retainedSeed.value = false
  const restored = continuing ? undefined : takeSetup?.()
  const comet = destination && destination !== 'seed' ? destination : undefined
  if (!continuing) {
    source.value = setup
    original = setupDraft(setup, props.openingComet)
    observerInvalid.value = simulationInvalid.value = false
    const form = restored ?? setupDraft(setup, props.openingComet)
    // Opening settings from a guided visit offers the same layout but keeps
    // its original time and framing until the observer chooses otherwise.
    if (!restored && props.exampleComet) form.requestedComet = props.exampleComet
    if (comet) form.requestedComet = comet
    draft.value = form
    tab.value = 'start'
  }
  // Find selects an existing row in the same draft as the radio buttons.
  // Preserve parked fields, including invalid text and per-shower choices.
  const choice = draft.value?.choices.find((c) => c.shower.id === showerId)
  if (choice && draft.value) {
    draft.value.requestedComet = undefined
    draft.value.current = choice
  }
  if (destination === 'seed') selectTab('meteors')
  else if (choice) selectTab('start')
  opening.value = chosen
  if (comet && draft.value) {
    draft.value.requestedComet = comet
    selectTab('start')
    // Resumed or parked UTC fields can contain raw, uncommitted text.
    // Let the user explicitly replace these with the proposed time.
    if (!continuing && !restored) useSuggestedTime()
  }
  parked.value = false
  rail.dirty.settings = rail.drafts.settings = false
  workspace.value?.unfold()
  dialog.value?.showModal()
  void nextTick(() => {
    if (!continuing) fields.value?.scrollTo(0, 0)
    if (cometPanel.value && tab.value === 'start' && (comet || !continuing)) {
      cometPanel.value.focus({ preventScroll: true })
      cometPanel.value.scrollIntoView({ block: 'nearest' })
      return
    }
    if (destination === 'seed' && advanced.value) {
      advanced.value.open = true
      const input = advanced.value.querySelector<HTMLInputElement>('input')
      if (input) {
        input.focus({ preventScroll: true })
        revealEditor(input)
      }
      return
    }
    const target =
      continuing && !choice
        ? dialog.value?.querySelector<HTMLElement>('.setup-tabs [aria-pressed=true]')
        : selector.value?.querySelector<HTMLElement>('input:checked')
    target?.focus({ preventScroll: true })
  })
}

function forget() {
  draft.value = undefined
  original = undefined
  parked.value = false
  rail.dirty.settings = rail.drafts.settings = false
}
watch(
  () => rail.resetToken,
  () => {
    if (parked.value) forget()
  },
)

const changed = computed(
  () =>
    !!draft.value &&
    (!original ||
      !!seedError.value ||
      !sameSettings(draft.value.location, original.location) ||
      !sameSettings(setupDrafts(draft.value, false), setupDrafts(original, false))),
)
function park() {
  if (!draft.value || activating.value) return
  // A title-only visit can be recreated from the active sky. Keep a distinct
  // Find request (even without a suitable time) without marking it as edited.
  const distinctSearch =
    requested.value && requested.value !== (props.exampleComet ?? props.openingComet)
  if (!changed.value && !distinctSearch) return dismiss()
  parked.value = true
  rail.drafts.settings = true
  rail.dirty.settings = changed.value
  dialog.value?.close()
  emit('dismiss')
}

function cancelLandscape() {
  if (!activating.value) return
  if (props.preparation) emit('cancelPreparation')
  else landscape.cancel()
  void nextTick(() => submit.value?.focus())
}
function requestClose() {
  // A pending start already passed the work checks. The close button
  // cancels that request immediately, while Escape returns to the form.
  const pending = props.preparation
    ? !props.preparation.error
    : landscape.intent === 'setup' && !!landscape.pending
  rail.protectDrafts(dismiss, {
    active: !pending && changed.value ? 'settings' : undefined,
  })
}
function dismiss() {
  if (!draft.value) return
  if (props.preparation) emit('cancelPreparation')
  else if (activating.value) landscape.cancel()
  dialog.value?.close()
  forget()
  emit('dismiss')
}
function usePeakDate() {
  if (!draft.value || !peakDate.value) return
  draft.value.location.date = peakDate.value
  locationEditor.value?.resetDraft('date')
}
function useChicago() {
  const epochUtcMs = guide.value.chicagoUtcMs
  if (!draft.value || epochUtcMs === undefined) return
  Object.assign(
    draft.value.location,
    locationFields({ site: exampleObservation('watch').site, epochUtcMs }),
  )
  locationEditor.value?.resetDraft('all')
}
function enableFlights() {
  if (!draft.value) return
  selectTab('meteors')
  draft.value.options.flights = true
  void nextTick(() => flightToggle.value?.focus())
}
function apply(event: SubmitEvent) {
  if (!draft.value || !dialog.value?.open || activating.value) return
  // Native constraints still apply inside closed disclosures. Reveal the
  // first invalid editor and keep our inline explanation above the keyboard.
  const form = event.currentTarget as HTMLFormElement
  if (!form.checkValidity()) {
    const field = form.querySelector<HTMLInputElement>('input:invalid')
    const page = field?.closest<HTMLElement>('[data-setup]')?.dataset.setup
    if (page === 'start' || page === 'meteors' || page === 'sky') selectTab(page)
    const section = field?.closest('details')
    if (section) section.open = true
    void nextTick(() => {
      field?.focus()
      if (field) revealEditor(field)
    })
    return
  }
  if (!preview.value || seedError.value) return
  const setup = snapshotSetup(draft.value, preview.value.observation)
  const { site, epochUtcMs } = setup.observation
  const previous = source.value?.observation
  if (seasonal.value || previous?.exploration) {
    const place =
      previous?.exploration && sameSettings(previous.site, site)
        ? previous.exploration
        : placeForSite(site)
    setup.observation = {
      site,
      epochUtcMs,
      exploration: {
        name: place.name,
        zone: place.zone,
        activity: seasonal.value ? 'seasonal' : 'fixed',
      },
    }
    if (seasonal.value) {
      const stream = streamForWindow(epochUtcMs)
      setup.minimumMg = massForStream(setup.shower, stream, setup.minimumMg)
      setup.shower = withMeteorControls(stream, source.value?.shower.meteorControls)
    }
  }
  emit('apply', setup, keepOpening.value && !!nextOpening.value, aim.value)
}

defineExpose({ show, dismiss, forget, isOpen: () => !!dialog.value?.open })
</script>

<template>
  <dialog
    ref="dialog"
    class="carbon-dialog carbon-surface"
    aria-labelledby="map-title"
    @cancel.prevent="activating ? cancelLandscape() : requestClose()"
    @close="!dialog?.open && !parked && dismiss()"
    @click.self="requestClose"
  >
    <CarbonWorkspace
      ref="workspace"
      page="settings"
      :dirty="changed ? 'settings' : undefined"
      :locked="activating"
      @leave="park"
    >
      <form v-if="draft" novalidate class="cw-fill setup-form" @submit.prevent="apply">
        <div class="cw-head">
          <h2 id="map-title"><SlidersHorizontal :size="16" />Observation settings</h2>
          <WorkspaceFold v-if="!activating" />
          <PanelClose label="Close observation settings" @click="requestClose" />
        </div>
        <ObservationPreview
          ref="summary"
          :peak-label="peakLabel"
          :preview="preview"
          :result="consequences"
          :radiant-label="
            draft.options.entries || draft.options.flights ? guide.streamLabel : guide.calendarLabel
          "
          :calendar-unavailable="
            !draft.options.entries && !draft.options.flights && !guide.calendar
          "
          :seed-error="seedError"
          :busy="activating"
          :comet="cometPreview"
          @enable="enableFlights"
        />
        <div
          class="setup-tabs ui-segments"
          role="group"
          aria-label="Observation sections"
          :inert="activating"
        >
          <button
            v-for="(label, key) in tabs"
            type="button"
            :key="key"
            :aria-pressed="tab === key"
            @click="selectTab(key)"
          >
            {{ label }}
            <span
              class="error"
              v-if="
                key === 'start' ? !preview : key === 'sky' ? observerInvalid : simulationInvalid
              "
              aria-hidden="true"
              >!</span
            >
          </button>
        </div>
        <div ref="fields" class="settings-body" :inert="activating" @focusin="summary?.collapse()">
          <section v-show="tab === 'start'" data-setup="start">
            <section
              v-if="proposal"
              class="comet-setup"
              ref="cometPanel"
              tabindex="-1"
              :aria-label="proposal.comet.name + ' observing time'"
            >
              <h3>{{ proposal.comet.name }} · {{ proposal.comet.designation }}</h3>
              <p v-if="!validCometSite(proposal.site)">
                Check the site coordinates for a suggested time.
              </p>
              <p v-else-if="suggestion === undefined">Checking observing times…</p>
              <template v-else-if="suggestion">
                <p>
                  Suggested for this site · {{ setupDate(suggestion.instant) }} ·
                  {{ new Date(suggestion.instant).toISOString().slice(11, 16) }} UTC
                </p>
                <small role="status" aria-atomic="true">
                  Clear-sky contrast · {{ contrastLabels[suggestion.contrast] }}
                  <span v-if="suggestion.shortWindow" class="error brief-window">
                    Brief window (under 10 min)</span
                  >
                </small>
                <small v-if="clouds || aurora.science"
                  >Clouds or aurora can reduce visibility.</small
                >
                <button
                  v-if="suggestion.instant !== preview?.observation.epochUtcMs"
                  type="button"
                  class="ui-button"
                  @click="useSuggestedTime"
                >
                  Use suggested time
                </button>
              </template>
              <p v-else>
                No favorable sampled time here. Try a different site or the temporary example.
              </p>
            </section>
            <ObservationFields
              ref="locationEditor"
              :location="draft.location"
              :site-first="!!proposal"
            >
              <template #showerSummary>
                Meteor shower
                <small
                  >{{ shower.name }} ·
                  {{
                    !draft.options.flights && !draft.options.entries
                      ? 'Off'
                      : inactive
                        ? 'Out of season'
                        : 'Settings and dates'
                  }}</small
                >
              </template>
              <template #shower>
                <div class="heading">
                  <h3><Sparkles :size="16" />{{ seasonal ? 'Shower dates' : 'Meteor shower' }}</h3>
                  <small>{{
                    guide.seasonLabel ??
                    (shower.classification === 'synthetic' ? 'Synthetic shower' : 'Annual shower')
                  }}</small>
                </div>
                <div class="showers" role="radiogroup" aria-label="Meteor shower" ref="selector">
                  <label v-for="choice in draft.choices" :key="choice.shower.id">
                    <input
                      name="meteor-shower"
                      type="radio"
                      :value="choice.shower.id"
                      :checked="choice === draft.current"
                      @change="draft.current = choice"
                      aria-describedby="season"
                    />
                    <span>{{ choice.shower.name }}</span>
                  </label>
                </div>
                <details class="about">
                  <summary aria-label="About this shower" id="season">
                    <span
                      ><template v-if="guide.peakDatesLabel"
                        >Peak {{ guide.peakDatesLabel }} · </template
                      ><template v-if="guide.speedKmS">{{ guide.speedKmS }} km/s · </template
                      >{{ shower.parentBody ?? shower.source.label }}</span
                    >
                    <ChevronDown :size="14" />
                  </summary>
                  <p v-if="seasonal">
                    Choose a shower to review its dates. Activity follows the date you start on.
                  </p>
                  <dl class="ui-readings">
                    <template v-if="shower.parentBody"
                      ><dt>Parent body</dt>
                      <dd>{{ shower.parentBody }}</dd></template
                    >
                    <dt>{{ shower.classification === 'annual' ? 'IAU code' : 'Code' }}</dt>
                    <dd>{{ shower.id }}</dd>
                    <template v-if="shower.nominalZhr !== undefined"
                      ><dt>Nominal peak ZHR</dt>
                      <dd>{{ shower.nominalZhr }}</dd></template
                    >
                    <template v-if="guide.speedKmS"
                      ><dt>Typical speed</dt>
                      <dd>{{ guide.speedKmS }} km/s</dd></template
                    >
                    <dt>Radiant region</dt>
                    <dd>{{ guide.radiantRegion ?? guide.constellation }}</dd>
                    <template v-for="model in research ? models : []" :key="model"
                      ><dt>{{ modelLabels[model] }}</dt>
                      <dd class="confidence">{{ confidence(model) }}</dd></template
                    >
                  </dl>
                  <p v-if="shower.nominalZhr">
                    Activity compares the incoming stream with its modeled peak. ZHR is the hourly
                    rate under ideal conditions with the radiant overhead. Local sightings depend on
                    the sky and observer.
                  </p>
                </details>
              </template>
              <template #center>
                <label v-if="matching" class="entries comet-center">
                  <input
                    type="checkbox"
                    :checked="!!aim"
                    @change="draft.centerComet = aim ? undefined : matching.comet.id"
                    :disabled="matching.head.altitudeDeg <= 0 || (keepOpening && !!nextOpening)"
                    :aria-label="'Center ' + matching.comet.name + ' at start'"
                  />
                  <span
                    >Center {{ matching.comet.name }} at start
                    <small v-if="keepOpening && nextOpening"
                      >Uncheck {{ keepViewLabel }} to use this direction.</small
                    >
                    <small v-else
                      >{{
                        matching.status ||
                        'Head altitude ' + matching.head.altitudeDeg.toFixed(1) + '°'
                      }}
                      · Keeps zoom</small
                    >
                  </span>
                </label>
              </template>
              <template #shortcuts>
                <div class="shortcuts">
                  <p v-if="inactive" class="season-remedy">
                    No generated {{ shower.name }} at this start.<template v-if="meteorCount">
                      Authored meteors keep their schedules.</template
                    >
                  </p>
                  <div>
                    <button
                      type="button"
                      :class="inactive && !proposal && !aim ? 'ui-primary' : 'ui-button'"
                      aria-label="Use peak date"
                      :aria-description="peakDescription"
                      :disabled="!peakDate"
                      @click="usePeakDate"
                    >
                      Use peak date
                      <small v-if="peakLabel">{{ peakLabel }}</small>
                    </button>
                    <small>{{ peakLabel ? 'Keeps site and UTC time' : peakDescription }}</small>
                  </div>
                  <div v-if="chicago">
                    <button
                      type="button"
                      class="ui-button"
                      aria-label="Use Chicago preset"
                      :aria-description="
                        chicago.date + ' · ' + chicago.time + '. Replaces location, date and time.'
                      "
                      @click="useChicago"
                    >
                      Use Chicago preset
                      <small>{{ chicago.date }} · {{ chicago.time }}</small>
                    </button>
                    <small>Replaces site and time</small>
                  </div>
                </div>
              </template>
              <template #opening>
                <label v-if="opening" class="entries">
                  <input
                    type="checkbox"
                    :aria-label="keepViewLabel"
                    aria-describedby="opening-note"
                    v-model="keepOpening"
                    :disabled="!nextOpening"
                  />
                  <span
                    >{{ keepViewLabel }}
                    <small id="opening-note" v-if="!nextOpening"
                      >Check the new start. This opening cannot be used here.</small
                    >
                    <small id="opening-note" v-else-if="keepOpening"
                      >{{ opening.time.kind === 'relative' ? 'Follows start' : 'Fixed time' }} ·
                      {{ nextOpening.replace('.000', '') }}</small
                    >
                    <small id="opening-note" v-else
                      >Starts a separate sky without this opening.</small
                    >
                  </span></label
                >
              </template>
            </ObservationFields>
          </section>
          <section v-show="tab === 'meteors'" data-setup="meteors">
            <h3 class="section-heading">Meteor activity</h3>
            <p v-if="meteorCount" class="season">
              Authored meteors keep their locations and fixed UTCs. Relative times follow the new
              start. Meteor frequency affects the generated shower only.
            </p>
            <label class="entries">
              <input
                ref="flightToggle"
                v-model="draft.options.flights"
                type="checkbox"
                :aria-label="'Show ' + (meteorCount ? 'meteor' : shower.singular) + ' flights'"
              />
              <span
                >Show {{ meteorCount ? 'meteor' : shower.singular }} flights<small>{{
                  draft.options.flights
                    ? 'Watch and replay meteors.'
                    : 'Turn on to see meteors in the sky.'
                }}</small></span
              >
            </label>
            <p v-if="!research">
              For live changes to activity, brightness and fireball frequency, use Sky → Meteors.
            </p>
            <SkyModelSelect
              v-if="research && draft.options.flights"
              v-model="draft.current.model"
              v-model:profile="draft.current.profile"
              v-model:structure="draft.current.structure"
              explain
            />
            <label v-if="research || draft.options.entries" class="entries">
              <input
                v-model="draft.options.entries"
                type="checkbox"
                aria-label="Show entry markers"
                :aria-description="
                  (meteorCount ? 'Generated and authored' : shower.singular) +
                  ' crossings at 120 kilometers altitude.'
                "
              />
              <span>Show entry markers<small>Diagnostic crossings at 120 km altitude.</small></span>
            </label>
            <details ref="advanced" v-show="research || retainedSeed">
              <summary>
                <span>{{ research ? 'Advanced shower settings' : 'Recovered seed draft' }}</span>
                <small :class="{ error: simulationInvalid }">{{
                  simulationInvalid
                    ? 'Check simulation seed'
                    : research
                      ? draft.current.minimumMg + ' mg · Seed ' + draft.options.seed
                      : 'Review the saved value'
                }}</small>
              </summary>
              <div class="fields">
                <label v-if="research"
                  >{{ meteorCount ? 'Generated min. mass' : 'Min. mass'
                  }}<select
                    class="ui-field"
                    :aria-label="meteorCount ? 'Generated min. mass' : 'Min. mass'"
                    :aria-description="
                      meteorCount
                        ? 'Minimum entry mass in milligrams for generated meteors only.'
                        : 'Minimum entry mass in milligrams.'
                    "
                    v-model.number="draft.current.minimumMg"
                  >
                    <option v-for="mg in shower.massThresholds" :key="mg" :value="mg">
                      {{ mg }} mg
                    </option>
                  </select>
                </label>
                <ValidatedNumber
                  draft-scope="observation"
                  draft-editor="setup"
                  draft-field="raw.seed"
                  @draft="retainedSeed ||= $event"
                  name="Simulation seed"
                  :hint="simulationSeedHint"
                  integer
                  :min="0"
                  :max="4294967295"
                  :value="draft.options.seed"
                  @invalid-change="simulationInvalid = $event"
                  @commit="draft.options.seed = $event"
                />
              </div>
            </details>
          </section>
          <section v-show="tab === 'sky'" data-setup="sky">
            <LandscapeSelect v-model="draft.options.landscapeId" />
            <p v-if="clouds">
              Clouds · {{ weatherLabel(clouds) }}. Weather follows the new site and keeps its timing
              relative to the start.
            </p>
            <p v-if="aurora.saved">
              Aurora · {{ auroraPresets[aurora.config.preset]
              }}{{ aurora.config.enabled ? '' : ' (off)' }}.
              {{
                aurora.config.placement.kind === 'creative'
                  ? 'Its creative anchor stays fixed when you change sites.'
                  : 'The oval follows magnetic geography at the selected site.'
              }}
              After applying, edit in
              {{ research ? 'Sky → Atmosphere' : 'Sky → View all → Aurora' }}.
            </p>
            <details>
              <summary>
                <span>Sky conditions</span>
                <small :class="{ error: observerInvalid }">{{
                  observerInvalid
                    ? 'Check observer seed'
                    : conditionsSummary(draft.options.conditions)
                }}</small>
              </summary>
              <ConditionsPanel
                v-model="draft.options.conditions"
                :optics="preview?.optics ?? null"
                staged
                @seed-invalid="observerInvalid = $event"
              />
            </details>
            <details v-if="research">
              <summary>
                <span>Display</span><small>{{ displaySummary }}</small>
              </summary>
              <SkyDisplay
                v-if="draft.options.flights"
                v-model:enhanced="draft.options.enhanced"
                v-model:spectral="draft.options.spectral"
                v-model:sky-optics="draft.options.optics"
                v-model:paths="draft.options.paths"
              />
              <p v-else>Enable flights to adjust meteor appearance.</p>
            </details>
          </section>
        </div>
        <div class="submit-area">
          <div class="reschedule" v-if="preparation">
            <span v-if="preparation.error" role="alert"
              >{{ preparation.error }} Your sky is unchanged.</span
            >
            <span v-else role="status"
              >Rescheduling meteors…
              <span aria-hidden="true">{{ preparation.progress }}</span></span
            >
            <button type="button" class="ui-button" @click="cancelLandscape">Cancel</button>
            <button
              type="button"
              class="ui-primary"
              v-if="preparation.error"
              @click="emit('retryPreparation')"
            >
              Retry
            </button>
          </div>
          <LandscapeStatus
            v-else-if="activating && landscape.phase !== 'pending'"
            @cancel="cancelLandscape"
            @retry="landscape.retry"
          />

          <template v-else>
            <div class="outcome" id="setup-start">
              <strong>{{ consequences.start || 'Check location and UTC' }}</strong>
              <small v-if="consequences.warning" class="error">{{ consequences.warning }}</small>
              <small v-else-if="consequences.replacement">{{ consequences.replacement }}</small>
              <small v-else-if="savedName"
                >New sky ·
                {{ research ? 'Saved scenario unchanged' : 'Saved observation unchanged' }}</small
              >
              <small v-else class="playback"
                >{{ consequences.playback
                }}{{ consequences.view ? ' · ' + consequences.view : '' }}</small
              >
            </div>
            <div class="actions">
              <button
                type="button"
                class="ui-button"
                aria-label="Cancel observation settings"
                @click="rail.protectDrafts(dismiss)"
              >
                Cancel
              </button>
              <button
                ref="submit"
                class="ui-primary"
                :disabled="activating"
                type="submit"
                aria-describedby="setup-issue setup-start setup-changes"
              >
                {{ consequences.action }}
              </button>
            </div>
          </template>
        </div>
      </form>
    </CarbonWorkspace>
  </dialog>
</template>

<style scoped>
.setup-form {
  --inset: 15px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  font-variant-numeric: tabular-nums;
}
.comet-setup {
  display: grid;
  gap: 5px;
  padding: 10px;
  background: var(--carbon-deep);
  border-radius: var(--carbon-control);
}
.comet-setup :is(h3, p, small) {
  margin: 0;
  line-height: 1.35;
  font-size: 13px;
}
.comet-setup small {
  color: var(--secondary);
}
.comet-setup button {
  justify-self: start;
  min-height: var(--carbon-row);
}
.brief-window {
  display: block;
}
.comet-center {
  margin-block: 4px;
}
.cw-head h2,
.heading,
.heading h3,
.entries,
.actions,
.reschedule {
  display: flex;
  align-items: center;
  gap: 8px;
}
.cw-head h2,
.heading h3,
.section-heading {
  margin: 0;
  font-weight: 550;
  font-size: 14px;
}
.cw-head h2 {
  flex: 1;
}
.heading {
  justify-content: space-between;
  flex-wrap: wrap;
}
.setup-tabs,
.showers {
  flex: none;
  display: flex;
  gap: 4px;
  padding: 3px;
  background: var(--carbon-deep);
  border-radius: 4px;
}
.setup-tabs {
  margin: 7px 9px;
}
.setup-tabs > button,
.showers span {
  min-height: var(--carbon-row);
  min-width: 0;
  flex: 1;
  font-size: 13px;
  font-weight: 550;
  gap: 6px;
  border-radius: var(--carbon-control);
  background: transparent;
  color: var(--secondary);
  white-space: normal;
  padding: 3px 4px;
  line-height: 1.2;
  border: 0;
}
.setup-tabs > button[aria-pressed='true'],
.showers input:checked + span {
  box-shadow: none;
  color: var(--text);
  background: var(--carbon-selected);
}
.showers label {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
}
.showers input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  height: 100%;
  width: 100%;
  cursor: pointer;
}
.showers span {
  display: flex;
  align-items: center;
  justify-content: center;
}
.setup-tabs > button[aria-pressed='true']::before,
.showers input:checked + span::before {
  content: '';
  width: 5px;
  height: 5px;
  flex: none;
  background: currentColor;
  border-radius: 50%;
}
.showers input:focus-visible + span,
.settings-body :deep(.ui-focus:has(> select:focus-visible)),
.settings-body :deep(input.ui-field:focus-visible),
.settings-body :deep(select.ui-field:focus-visible) {
  background: var(--carbon-focus);
  color: var(--carbon-focus-text);
  outline: none;
  box-shadow: none;
  color-scheme: light;
}
@media (hover: hover) {
  .showers input:not(:checked, :focus-visible):hover + span,
  .setup-tabs button[aria-pressed='false']:hover {
    background: var(--carbon-hover);
    color: var(--text);
  }
}
.settings-body {
  flex: 1 1 auto;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 12px var(--inset) 15px;
  scroll-padding-block: 8px;
  min-width: 0;
  min-height: 0;
  border-top: 1px solid var(--line);
  scrollbar-width: thin;
  container: settings / inline-size;
}
.settings-body > section {
  padding: 0;
  display: grid;
  gap: 10px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.settings-body > [data-setup='start'] {
  gap: 8px;
}
/* The section grid already separates the reused sky controls. */
.settings-body :deep(.landscape.staged),
.settings-body :deep(.sky-model) {
  margin-bottom: 0;
  padding-bottom: 0;
  border-bottom: none;
}
.settings-body :deep(.sky-model p:last-child) {
  margin-bottom: 0;
}
.settings-body small,
.setup-form p,
.outcome small {
  font-size: 12px;
  color: var(--secondary);
  margin: 0;
  line-height: 1.4;
}
.settings-body details {
  border-top: 1px solid var(--line);
}
.settings-body summary {
  cursor: pointer;
  font-weight: 550;
  padding: 9px 0;
  font-size: 14px;
}
.settings-body summary small,
.entries small {
  display: block;
  font-weight: 400;
  margin-top: 2px;
}
.settings-body .about {
  border: 0;
}
.about summary {
  font-weight: 400;
  color: var(--secondary);
  font-size: 12px;
  padding: 1px 0;
  min-height: 25px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  list-style: none;
}
.about summary::-webkit-details-marker {
  display: none;
}
.about summary svg {
  flex: none;
}
.about[open] summary svg {
  transform: rotate(180deg);
}
.about dl {
  padding: 6px 0;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
}
.about dd {
  overflow-wrap: anywhere;
}
.confidence {
  text-transform: capitalize;
}
.shortcuts,
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
  gap: 8px;
}
.shortcuts .season-remedy {
  grid-column: 1 / -1;
  color: var(--carbon-warning);
  font-size: 13px;
  font-weight: 550;
}
.shortcuts {
  row-gap: 4px;
}
.shortcuts > div {
  display: grid;
  grid-template-rows: 1fr auto;
  gap: 4px;
  text-align: center;
}
.shortcuts button {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-height: var(--carbon-row);
  gap: 1px;
  font-weight: 550;
  font-size: 13px;
  padding: 4px;
  white-space: normal;
  letter-spacing: -0.2px;
}
.shortcuts button small {
  color: inherit;
  font-weight: 450;
}
.fields label {
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
}
.entries {
  font-size: 13px;
  cursor: pointer;
  min-height: var(--carbon-row);
  font-weight: 500;
}
.entries input {
  margin: 0;
  accent-color: var(--carbon-main);
  width: 16px;
  height: 16px;
  flex: none;
}
.entries small {
  margin-top: 4px;
}
.setup-form .error {
  color: var(--carbon-warning);
}
.submit-area {
  flex: none;
  padding: 10px var(--inset) 12px;
  border-top: 1px solid var(--line);
  background: var(--carbon-deep);
}
.outcome {
  display: grid;
  gap: 2px;
  line-height: 1.35;
  font-size: 13px;
  margin-bottom: 9px;
}
.actions button,
.reschedule button {
  padding: 4px 12px;
  min-height: var(--carbon-row);
  font-size: 13px;
  font-weight: 550;
  white-space: normal;
}
.actions .ui-primary {
  flex: 1;
}
.reschedule {
  flex-wrap: wrap;
  font-size: 13px;
}
.reschedule span {
  flex: 1 1 100px;
}
@container settings (max-width:343px) {
  .shortcuts button {
    font-size: 12px;
  }
}
@container settings (max-width:300px) {
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-height: 600px), (max-width: 760px) {
  .setup-form {
    --inset: 12px;
  }
  .settings-body {
    padding-block: 8px;
  }
  .settings-body > section {
    gap: 8px;
  }
  .settings-body > [data-setup='start'] {
    gap: 6px;
  }
}
@media (max-height: 600px) {
  .playback {
    display: none;
  }
  .setup-tabs {
    margin: 6px 9px;
  }
  .submit-area {
    padding-block: 7px;
  }
  .outcome {
    display: flex;
    gap: 6px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 5px;
  }
  .outcome strong {
    font-size: 12px;
    flex-shrink: 0;
  }
  .outcome small {
    font-size: 11px;
    text-align: right;
  }
  .settings-body {
    padding-block: 9px;
  }
}
/* Share one scroll area when the full correction cannot fit between the
   fixed controls. Let the action scroll too if it would cover the row. */
:root:not([data-short-keyboard]) .setup-form.scroll-form {
  display: block;
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding-block: calc(4px + var(--preview-space)) calc(4px + var(--action-space));
}
:root:not([data-short-keyboard]) .scroll-form .settings-body {
  overflow: visible;
}
:root:not([data-short-keyboard]) .scroll-form.pinned-preview :deep(.preview) {
  position: sticky;
  top: 0;
  z-index: 1;
}
:root:not([data-short-keyboard]) .scroll-form.pinned-action .submit-area {
  position: sticky;
  bottom: 0;
  z-index: 1;
}
@media (max-height: 350px) {
  .setup-tabs {
    margin: 3px 6px;
    padding: 2px;
  }
  .setup-tabs > button {
    font-size: 12px;
    padding-inline: 2px;
  }
  .setup-tabs > button:last-child {
    flex: 1.4;
  }
  .setup-tabs > button,
  .actions button {
    min-height: 30px;
  }
  .outcome strong {
    flex-shrink: 1;
  }
  .submit-area {
    padding-block: 4px;
  }
  .settings-body {
    padding-block: 5px;
  }
}
/* When the keyboard leaves only a few rows, share the preview's heading
   with the original close button. In landscape, reclaim the space left
   by the rail so the error and restart action can fit on one line. */
:root[data-short-keyboard] .carbon-dialog :deep(.cw-side) {
  --cw-col: min(490px, 100vw - var(--cw-left) - var(--cw-right));
}
:root[data-short-keyboard] .setup-form :is(.cw-head h2, .cw-fold, .setup-tabs) {
  display: none;
}
:root[data-short-keyboard] .setup-form .cw-head {
  position: absolute;
  inset: 0 0 auto auto;
  z-index: 1;
  min-height: 30px;
  padding: 0;
  border: 0;
}
:root[data-short-keyboard] .setup-form .cw-head :deep(.ui-icon) {
  min-height: 30px;
  height: 30px;
  width: 36px;
}
:root[data-short-keyboard] .setup-form :deep(.preview) {
  margin-right: 36px;
}
:root[data-short-keyboard] .setup-form .settings-body {
  scroll-padding-block: 1px;
}
:root[data-short-keyboard] .submit-area {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  padding: 4px 7px;
}
:root[data-short-keyboard] .outcome {
  display: block;
  margin: 0;
  line-height: 1.2;
}
:root[data-short-keyboard] .outcome small {
  display: none;
}
:root[data-short-keyboard] .outcome .error {
  display: block;
  text-align: left;
}
:root[data-short-keyboard] .actions .ui-button {
  display: none;
}
:root[data-short-keyboard] .actions .ui-primary {
  min-height: 35px;
  padding: 2px 6px;
  font-size: 12px;
  max-width: clamp(130px, 40vw, 220px);
}
</style>
