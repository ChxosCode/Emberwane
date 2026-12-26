<script setup lang="ts">
import type { ScenarioOpening, Scenario } from '../scenarios'
import { weatherLabel } from '../observer/observationWeather'
import { resolveOpeningTime } from '../scenarios/time'
import { setupDrafts, useStagedSetup, useWorkspaceDrafts } from '../observer/workspaceDrafts'
import { computed, nextTick, provide, shallowRef, useTemplateRef, watch } from 'vue'
import { ChevronRight, Telescope } from '@lucide/vue'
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

const props = defineProps<
  SetupContext & {
    clouds?: Scenario['clouds']
    preparation: { error: string; progress?: string } | null
    meteorCount: number
  }
>()
const emit = defineEmits<{
  apply: [setup: ObservationSetup, keepOpening: boolean]
  dismiss: []
  cancelPreparation: []
  retryPreparation: []
}>()
const dialog = useTemplateRef('dialog')
const fields = useTemplateRef('fields')
const start = useTemplateRef('start')
const showScrollHint = shallowRef(false)
const footer = useTemplateRef('footer')
const locationEditor = useTemplateRef('locationEditor')
const flightToggle = useTemplateRef('flightToggle')
const observerInvalid = shallowRef(false)
const simulationInvalid = shallowRef(false)
const selector = useTemplateRef('selector')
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

// The wide layout can fill the entire scroll window with the starting
// conditions. Retire its cue when the visitor reaches the lower sections.
watch([fields, start], ([root, group], _, cleanup) => {
  if (!root || !group) return
  const observer = new IntersectionObserver(
    ([entry]) => {
      showScrollHint.value = !!entry?.isIntersecting && root.scrollHeight > root.clientHeight
    },
    { root },
  )
  observer.observe(group)
  cleanup(() => observer.disconnect())

  // A cutout change can move scrolling from the fields to the whole form
  // without a window or visual viewport resize.
  cleanup(
    trackEditorFocus(root, () => {
      const field = document.activeElement
      if (
        field instanceof HTMLInputElement &&
        root.contains(field) &&
        document.documentElement.dataset.keyboard
      )
        revealEditor(field)
    }),
  )
})

const aurora = useAurora()
const preview = computed(() =>
  draft.value ? previewSetup(draft.value, aurora.science, props.clouds) : null,
)
const guide = computed(() => shower.value.guide)
const year = computed(() => Number(draft.value?.location.date.slice(0, 4)))
const peakDate = computed(() =>
  year.value >= 1900 && year.value <= 2100 ? peakDateUtc(shower.value, year.value) : null,
)
const consequences = computed(() => setupConsequences(props, preview.value))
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
const keepOpening = shallowRef(false)
const nextOpening = computed(() => {
  if (!preview.value || !opening.value) return ''
  try {
    const at = resolveOpeningTime(preview.value.observation.epochUtcMs, opening.value.time)
    return new Date(at).toISOString().replace('T', ' ').replace('Z', ' UTC')
  } catch {
    return ''
  }
})
function show(setup: ObservationSetup, chosen: ScenarioOpening | null = null) {
  opening.value = chosen
  keepOpening.value = !!chosen
  observerInvalid.value = simulationInvalid.value = false
  draft.value = takeSetup?.() ?? setupDraft(setup)
  dialog.value?.showModal()
  void nextTick(() => {
    fields.value?.scrollTo(0, 0)
    fields.value?.closest('form')?.scrollTo(0, 0)
    selector.value?.focus({ preventScroll: true })
  })
}
function cancelLandscape() {
  if (!activating.value) return
  if (props.preparation) emit('cancelPreparation')
  else landscape.cancel()
  void nextTick(() => footer.value?.focus())
}
function dismiss() {
  if (!draft.value) return
  if (props.preparation) emit('cancelPreparation')
  else if (activating.value) landscape.cancel()
  dialog.value?.close()
  draft.value = undefined
  emit('dismiss')
}
function choose(event: Event) {
  const choice = draft.value?.choices.find(
    (c) => c.shower.id === (event.target as HTMLSelectElement).value,
  )
  if (draft.value && choice) draft.value.current = choice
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
    const section = field?.closest('details')
    if (section) section.open = true
    void nextTick(() => {
      field?.focus()
      field?.scrollIntoView({ block: 'nearest' })
    })
    return
  }
  if (preview.value && !seedError.value)
    emit(
      'apply',
      snapshotSetup(draft.value, preview.value.observation),
      keepOpening.value && !!nextOpening.value,
    )
}

defineExpose({ show, dismiss, isOpen: () => !!dialog.value?.open })
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="map-title"
    @cancel.prevent="activating ? cancelLandscape() : dismiss()"
    @close="!dialog?.open && dismiss()"
    @click.self="dismiss"
  >
    <form novalidate @submit.prevent="apply">
      <div class="title-row">
        <PanelClose class="close" label="Close observation settings" @click="dismiss" />
        <h2 id="map-title"><Telescope :size="23" />Observation settings</h2>
        <small v-if="showScrollHint && !activating" class="scroll-hint"
          >Scroll for meteor activity and display</small
        >
      </div>
      <div
        v-if="draft"
        ref="fields"
        class="settings-body"
        :inert="activating"
        @focusin="footer?.collapse()"
      >
        <div ref="start" class="start-settings">
          <div>
            <label class="picker">
              Meteor shower
              <select
                class="ui-field"
                ref="selector"
                aria-label="Meteor shower"
                aria-describedby="season"
                :value="shower.id"
                @change="choose"
              >
                <option
                  v-for="choice in draft.choices"
                  :key="choice.shower.id"
                  :value="choice.shower.id"
                >
                  {{ choice.shower.name }}
                </option>
              </select>
            </label>
            <details class="about">
              <summary aria-label="About this shower">
                <span>{{ shower.parentBody ?? shower.source.label }}</span>
                <span>About this shower <ChevronRight :size="15" /></span>
              </summary>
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
                <template v-for="model in models" :key="model"
                  ><dt>{{ modelLabels[model] }}</dt>
                  <dd class="confidence">{{ confidence(model) }}</dd></template
                >
              </dl>
              <p v-if="shower.nominalZhr">
                Activity compares the incoming stream with its modeled peak. ZHR is the hourly rate
                under ideal conditions with the radiant overhead. Local sightings depend on the sky
                and observer.
              </p>
            </details>
            <p class="season" id="season">
              <template v-if="guide.seasonLabel"
                >{{ guide.seasonLabel }}
                <span>Typical peak {{ guide.peakDatesLabel }}</span></template
              >
              <template v-else>{{
                shower.classification === 'synthetic' ? 'Synthetic shower' : 'Annual shower'
              }}</template>
            </p>
            <div class="shortcut" :class="{ inactive: preview?.assessment.season === 'inactive' }">
              <button
                type="button"
                class="ui-button"
                aria-label="Use peak date"
                aria-describedby="peak-help"
                :disabled="!peakDate"
                @click="usePeakDate"
              >
                Use peak date
              </button>
              <small id="peak-help">
                <template v-if="peakDate">
                  <b v-if="preview?.assessment.season === 'inactive'">Out of season · </b>
                  <strong>Peak {{ setupDate(Date.parse(peakDate)) }}</strong>
                  <span>Keeps your UTC time and location.</span>
                </template>
                <template v-else
                  >Choose a valid date from 1900 through 2100 to find the peak.</template
                >
              </small>
            </div>
          </div>
          <ObservationFields ref="locationEditor" :location="draft.location" />
          <label v-if="opening" class="entries">
            <input
              type="checkbox"
              aria-label="Keep scenario opening"
              v-model="keepOpening"
              :disabled="!nextOpening"
            />
            <span
              >Keep scenario opening
              <small v-if="nextOpening"
                >{{ opening.time.kind === 'relative' ? 'From the new start' : 'Fixed time' }} ·
                {{ nextOpening }}. Restart creates a separate sky. Replay opening uses this camera
                and time.</small
              >
              <small v-else>Check the new start. This opening cannot be used here.</small>
            </span>
          </label>
          <div class="shortcut" v-if="guide.chicagoUtcMs !== undefined">
            <button
              class="ui-button"
              type="button"
              aria-describedby="chicago-help"
              @click="useChicago"
            >
              Use Chicago preset
            </button>
            <small id="chicago-help">
              <strong
                >{{ setupDate(guide.chicagoUtcMs) }} ·
                {{ new Date(guide.chicagoUtcMs).toISOString().slice(11, 16) }} UTC</strong
              >
              <span>Replaces location, date and time.</span>
            </small>
          </div>
        </div>
        <h3 class="section-heading">Meteor activity</h3>
        <p v-if="meteorCount" class="season">
          Authored meteors keep their locations and fixed UTCs. Relative times follow the new start.
          The sky model and mass threshold apply to the generated shower only.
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
                ? 'Watch and inspect meteors.'
                : 'Turn on to see meteors in the sky.'
            }}</small></span
          >
        </label>
        <SkyModelSelect
          v-if="draft.options.flights"
          v-model="draft.current.model"
          v-model:profile="draft.current.profile"
          v-model:structure="draft.current.structure"
          explain
        />
        <label class="entries">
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
          Edit in Sky map after applying.
        </p>
        <div class="options">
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
          <details>
            <summary>
              <span>Advanced shower settings</span>
              <small :class="{ error: simulationInvalid }">{{
                simulationInvalid
                  ? 'Check simulation seed'
                  : draft.current.minimumMg + ' mg · Seed ' + draft.options.seed
              }}</small>
            </summary>
            <div class="fields">
              <label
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
          <details>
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
        </div>
      </div>
      <div v-if="draft" class="submit-area">
        <div class="reschedule" v-if="preparation">
          <span v-if="preparation.error" role="alert"
            >{{ preparation.error }} Your sky is unchanged.</span
          >
          <span v-else role="status"
            >Rescheduling meteors… <span aria-hidden="true">{{ preparation.progress }}</span></span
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
        <ObservationPreview
          v-else
          ref="footer"
          :preview="preview"
          :result="consequences"
          :seed-error="seedError"
          :radiant-label="
            draft.options.entries || draft.options.flights ? guide.streamLabel : guide.calendarLabel
          "
          :calendar-unavailable="
            !draft.options.entries && !draft.options.flights && !guide.calendar
          "
          :busy="activating"
          @enable="enableFlights"
        />
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.reschedule {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: var(--space-3) var(--inset);
}
.reschedule span {
  flex: 1 1 13rem;
}
.reschedule button {
  min-height: var(--target);
  padding-inline: var(--space-3);
}

dialog {
  --dialog-width: 496px;
  width: min(var(--dialog-width), 94vw);
  height: var(--dialog-limit);
  container: settings / size;
  overflow: hidden;
}
/* Borrow the vertical margins when one touch field and the pinned
   confirmation would otherwise compete for the last few pixels. */
:root[data-short-keyboard] dialog {
  --dialog-limit: var(--available-height);
}
form {
  --inset: var(--space-6);
  display: grid;
  grid-template-rows: auto minmax(var(--target), 1fr) auto;
  height: 100%;
}
.title-row {
  padding: var(--inset) var(--inset) var(--space-3);
}
.scroll-hint {
  display: none;
}
.settings-body {
  min-width: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding-inline: var(--inset);
  scroll-padding-block: var(--space-2);
  scrollbar-width: thin;
  /* The local cover hides the shadow when the last setting scrolls into view. */
  background:
    linear-gradient(var(--panel), var(--panel)) bottom / 100% 22px no-repeat local,
    linear-gradient(transparent, #030612bf) bottom / 100% 16px no-repeat scroll;
}
.settings-body summary {
  min-height: var(--control-height);
}
h2,
.picker,
.about summary,
.about summary span:last-child,
.entries {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
h2 {
  margin: 0;
}
h2 svg {
  color: var(--action);
}
h3,
.picker {
  margin: 0;
  font-size: var(--size-section);
  font-weight: 550;
}
.picker,
.about summary {
  justify-content: space-between;
  flex-wrap: wrap;
}
.picker select {
  min-width: 0;
  width: min(178px, 100% - 112px);
}
.about {
  border: 0;
}
.about summary {
  color: var(--secondary);
  font-size: var(--size-note);
  list-style: none;
  padding-block: var(--space-1);
  font-weight: 400;
}
.about summary::-webkit-details-marker {
  display: none;
}
.about summary span:last-child {
  color: var(--mint);
  gap: 2px;
}
.about[open] summary svg {
  transform: rotate(90deg);
}
.about dl {
  padding: var(--space-2) 0;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
}
.about dd {
  overflow-wrap: anywhere;
}
.confidence {
  text-transform: capitalize;
}
.about p,
.season {
  margin: 0;
  font-size: var(--size-note);
  line-height: 1.4;
  color: var(--secondary);
}
.about p {
  padding-bottom: var(--space-3);
}
.season span {
  display: inline-block;
  color: var(--text);
}
.season span::before {
  content: '·';
  margin-inline: var(--space-1) var(--space-2);
}
.shortcut {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(118px, 38%) 1fr;
  gap: var(--space-2);
  margin-block: var(--space-2) var(--space-3);
}
.shortcut button {
  color: var(--mint);
  border-color: var(--line);
  min-height: var(--target);
  font-size: var(--size-note);
  padding-inline: var(--space-1);
}
.shortcut.inactive button {
  border-color: var(--action);
  color: var(--action);
  background: #ffa3490d;
}
.shortcut strong {
  display: inline-block;
  font-weight: 500;
  color: var(--text);
}
.shortcut b {
  color: var(--action);
  font-weight: 500;
}
.shortcut span {
  display: block;
}
.section-heading {
  padding-top: var(--space-3);
  padding-bottom: var(--space-1);
  border-top: 1px solid var(--line);
}
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-3);
  margin: var(--space-1) 0 var(--space-4);
  align-items: center;
}
.fields label {
  display: grid;
  gap: 6px;
  color: var(--text);
  min-width: 0;
  font-size: var(--size-body);
}
small {
  color: var(--muted);
  font-size: var(--size-note);
  line-height: 1.35;
}
.entries {
  gap: var(--space-3);
  margin-block: var(--space-2);
  cursor: pointer;
  min-height: var(--target);
}
.entries input {
  width: 18px;
  height: 18px;
  accent-color: var(--action);
  margin: 0;
}
.entries small {
  display: block;
}
details {
  border-top: 1px solid var(--line);
}
summary {
  cursor: pointer;
  padding-block: var(--space-2);
  font-weight: 500;
}
summary:hover,
details[open] summary {
  color: var(--mint);
}
.options .fields {
  align-items: start;
}
.options {
  padding-bottom: var(--space-4);
}
.options details:first-child {
  border-top: 0;
}
.options summary small {
  display: block;
  margin: 2px 0 0 15px;
  font-weight: 400;
}
.error {
  color: var(--error);
}
.submit-area {
  overflow: auto;
  scrollbar-width: thin;
  background: var(--panel);
  border-top: 1px solid var(--line);
  padding: var(--space-3) var(--inset) var(--space-4);
}
@container settings (max-height:800px) or (max-width:440px) {
  form {
    --inset: var(--space-4);
  }
  .close {
    top: var(--space-2);
    right: var(--space-2);
  }
  .entries {
    margin-block: var(--space-1);
  }
  .submit-area {
    padding-block: var(--space-2) var(--space-3);
  }
}
@container settings (max-width:360px) {
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
  .shortcut {
    grid-template-columns: minmax(98px, 38%) 1fr;
  }
}
@media (pointer: coarse) {
  form {
    --control-height: var(--target);
  }
  .settings-body :deep(.number-field input) {
    font-size: 16px;
  }
}
@container settings (max-height:540px) {
  .title-row {
    padding-block: 10px;
  }
  .close {
    top: 0;
  }
  .submit-area {
    padding-block: var(--space-1);
  }
  .settings-body {
    scroll-padding-block: var(--space-1);
  }
}
/* At narrow, short zoom levels the preview alone can be taller than the
   dialog. Let fields and preview share one scroll area beneath the title. */
@container settings (max-width: 450px) and (max-height: 380px) {
  form {
    display: block;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scroll-padding-top: calc(var(--target) + var(--space-1));
  }
  .title-row {
    position: sticky;
    top: 0;
    z-index: 1;
    min-height: var(--target);
    background: var(--panel);
  }
  .settings-body {
    overflow: visible;
    background: none;
  }
  .submit-area {
    overflow: visible;
    padding-block: var(--space-3);
  }
}
@media (orientation: landscape) and (min-width: 760px) and (max-height: 540px) {
  dialog {
    --dialog-width: 792px;
  }
}
/* The container includes the safe area and keyboard deductions. Keep the
   same inputs and tab order as the single column when the device rotates. */
@container settings (min-width: 700px) and (min-height: 280px) {
  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-inline-end: calc(var(--inset) + var(--target));
  }
  .scroll-hint {
    display: block;
    color: var(--secondary);
  }
  .start-settings {
    display: grid;
    grid-template-columns: 292px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    column-gap: var(--space-4);
    padding-block: var(--space-1) 18px;
  }
  .start-settings > .shortcut {
    align-self: start;
  }
  .picker select {
    width: 152px;
  }
  .season {
    margin-top: 6px;
  }
  .shortcut {
    grid-template-columns: 124px minmax(0, 1fr);
    gap: 10px;
    margin: 14px 0 0;
  }
  .section-heading {
    padding-top: var(--space-4);
  }
}
</style>
