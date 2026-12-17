<script setup lang="ts">
import { computed, nextTick, provide, shallowRef, useTemplateRef } from 'vue'
import { ChevronRight, Telescope } from '@lucide/vue'
import { useLandscape } from '../observer/useLandscape'
import { showerContext, useShower } from '../observer/shower'
import { exampleObservation } from '../observer/examples'
import {
  locationFields,
  previewSetup,
  setupDraft,
  snapshotSetup,
  type SetupDraft,
} from '../observer/setupDraft'
import type { ObservationSetup } from '../observer/observationSetup'
import { modelReason, peakDateUtc, type ShowerModel } from '../simulation/showers'
import { modelLabels } from '../observer/plot'
import LandscapeSelect from './LandscapeSelect.vue'
import LandscapeStatus from './LandscapeStatus.vue'
import PanelClose from './PanelClose.vue'
import SkyModelSelect from './SkyModelSelect.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import SkyDisplay from './SkyDisplay.vue'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{
  hasObservation: boolean
  currentUtcMs?: number | undefined
  example: boolean
  hasSavedWork: boolean
}>()
const emit = defineEmits<{
  apply: [setup: ObservationSetup]
  dismiss: []
}>()
const dialog = useTemplateRef('dialog')
const fields = useTemplateRef('fields')
const submit = useTemplateRef('submit')
const selector = useTemplateRef('selector')
const landscape = useLandscape()
const activating = computed(
  () => landscape.intent === 'setup' && !!(landscape.pending || landscape.failure),
)
const draft = shallowRef<SetupDraft>()
const active = useShower()
const shower = computed(() => draft.value?.current.shower ?? active.value)
provide(showerContext, shower)

const preview = computed(() => draft.value && previewSetup(draft.value))
const guide = computed(() => shower.value.guide)
const year = computed(() => Number(draft.value?.location.date.slice(0, 4)))
const percent = computed(() => {
  const fraction = preview.value?.activity ?? 0
  return fraction > 0 && fraction < 0.0005 ? '<0.1' : (100 * fraction).toFixed(1)
})
const models: ShowerModel[] = ['empirical', 'classical', 'thermal']
function confidence(model: ShowerModel) {
  const s = shower.value
  if (modelReason(s, model)) return 'Unavailable'
  const levels = new Set(
    s.populations.map((p) => (p.models?.[model] ?? s.models[model])!.confidence),
  )
  return [...levels].join(' / ')
}
function utc(ms: number) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ')
}

function show(setup: ObservationSetup) {
  draft.value = setupDraft(setup)
  dialog.value?.showModal()
  void nextTick(() => {
    fields.value?.scrollTo(0, 0)
    selector.value?.focus({ preventScroll: true })
  })
}
function cancelLandscape() {
  if (!activating.value) return
  landscape.cancel()
  void nextTick(() => submit.value?.focus())
}
function dismiss() {
  if (!draft.value) return
  if (activating.value) landscape.cancel()
  dialog.value?.close()
  draft.value = undefined
  emit('dismiss')
}
function revealInvalid(event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  const section = event.target.closest('details')
  if (section) section.open = true
}
function choose(event: Event) {
  const choice = draft.value?.choices.find(
    (c) => c.shower.id === (event.target as HTMLSelectElement).value,
  )
  if (draft.value && choice) draft.value.current = choice
}
function usePeakDate() {
  if (draft.value) draft.value.location.date = peakDateUtc(shower.value, year.value)
}
function useChicago() {
  const epochUtcMs = guide.value.chicagoUtcMs
  if (draft.value && epochUtcMs !== undefined)
    Object.assign(
      draft.value.location,
      locationFields({ site: exampleObservation('watch').site, epochUtcMs }),
    )
}
function apply() {
  if (!draft.value || !preview.value || !dialog.value?.open || activating.value) return
  emit('apply', snapshotSetup(draft.value, preview.value.observation))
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
    <form @invalid.capture="revealInvalid" @submit.prevent="apply">
      <div class="title-row">
        <PanelClose class="close" label="Close observation settings" @click="dismiss" />
        <h2 id="map-title"><Telescope :size="23" />Observation settings</h2>
      </div>
      <div v-if="draft" ref="fields" class="settings-body" :inert="activating">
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
            ZHR is the hourly rate under ideal conditions with the radiant overhead. Local sightings
            depend on the sky and observer.
          </p>
        </details>
        <p class="season" id="season">
          <template v-if="guide.seasonLabel"
            >{{ guide.seasonLabel }} <span>Typical peak {{ guide.peakDatesLabel }}</span></template
          >
          <template v-else>{{
            shower.classification === 'synthetic' ? 'Synthetic shower' : 'Annual shower'
          }}</template>
        </p>
        <div class="shortcuts">
          <button
            class="ui-button"
            type="button"
            :disabled="!(year >= 1900 && year <= 2100)"
            title="Set the peak date in the selected year and keep your UTC time and location"
            @click="usePeakDate"
          >
            Use peak date
          </button>
          <button
            v-if="guide.chicagoUtcMs !== undefined"
            class="ui-button"
            type="button"
            title="Use Chicago at 08:00 UTC on the 2026 observation date"
            @click="useChicago"
          >
            Chicago example
          </button>
        </div>
        <h3 class="section-heading">Location &amp; time</h3>
        <div class="fields">
          <label
            >Start date (UTC)<input
              class="ui-field"
              v-model="draft.location.date"
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              required
          /></label>
          <label
            >Start time (UTC)<input
              class="ui-field"
              v-model="draft.location.time"
              type="time"
              step="1"
              required
          /></label>
          <label
            >Latitude (°)<input
              class="ui-field"
              v-model.number="draft.location.latitudeDeg"
              type="number"
              step="any"
              min="-90"
              max="90"
              required
          /></label>
          <label
            >Longitude (°)<input
              class="ui-field"
              v-model.number="draft.location.longitudeDeg"
              type="number"
              step="any"
              min="-180"
              max="180"
              required
          /></label>
          <label
            >Elevation (m)<input
              class="ui-field"
              v-model.number="draft.location.elevationM"
              type="number"
              step="any"
              min="-500"
              max="10000"
              required
          /></label>
          <small>Use negative coordinates for south and west.</small>
        </div>
        <LandscapeSelect v-model="draft.options.landscapeId" />
        <h3>Meteor activity</h3>
        <label class="entries">
          <input
            v-model="draft.options.flights"
            type="checkbox"
            :aria-label="'Show ' + shower.singular + ' flights'"
          />
          <span
            >Show {{ shower.singular }} flights<small>{{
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
            :aria-label="'Show ' + shower.singular + ' entries'"
          />
          <span>Show entry markers<small>Diagnostic crossings at 120 km altitude.</small></span>
        </label>
        <div class="options">
          <details>
            <summary>Advanced shower settings</summary>
            <div class="fields">
              <label
                >Min. mass<select
                  class="ui-field"
                  aria-label="Minimum entry mass"
                  v-model.number="draft.current.minimumMg"
                >
                  <option v-for="mg in shower.massThresholds" :key="mg" :value="mg">
                    {{ mg }} mg
                  </option>
                </select>
              </label>
              <ValidatedNumber
                name="Simulation seed"
                label="Seed"
                integer
                :min="0"
                :max="4294967295"
                :value="draft.options.seed"
                @commit="draft.options.seed = $event"
              />
            </div>
          </details>
          <details>
            <summary>Sky conditions</summary>
            <ConditionsPanel
              v-if="preview"
              v-model="draft.options.conditions"
              :optics="preview.optics"
              staged
            />
            <p v-else>Enter a valid site and start time to preview conditions.</p>
          </details>
          <details>
            <summary>Display</summary>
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
        <p
          v-if="(hasObservation || example) && preview"
          id="map-restart"
          class="restart"
          :class="{ warning: hasSavedWork }"
        >
          <template v-if="hasObservation && currentUtcMs != null"
            >Now {{ utc(currentUtcMs) }} UTC.
          </template>
          Opening the map restarts at {{ utc(preview.observation.epochUtcMs) }} UTC.
          <template v-if="example">
            This ends the example and replaces your previous observation.</template
          >
          <template v-if="hasSavedWork"> This clears saved experimental work.</template>
        </p>
      </div>
      <div v-if="draft" class="submit-area">
        <LandscapeStatus
          v-if="activating && landscape.phase !== 'pending'"
          @cancel="cancelLandscape"
          @retry="landscape.retry"
        />
        <template v-else>
          <div
            role="region"
            aria-label="Observation preview"
            class="preview"
            aria-live="polite"
            aria-atomic="true"
          >
            <template v-if="preview">
              <div class="radiant">
                <span
                  >{{
                    draft.options.entries || draft.options.flights
                      ? guide.streamLabel
                      : guide.calendarLabel
                  }}
                  radiant</span
                >
                <strong v-if="!draft.options.entries && !draft.options.flights && !guide.calendar"
                  >Calendar guide unavailable</strong
                >
                <strong v-else-if="!preview.radiant">{{
                  preview.activity ? 'Calendar guide unavailable' : '—'
                }}</strong>
                <strong v-else-if="preview.radiant.altitudeDeg < 0"
                  >Below horizon · {{ preview.radiant.altitudeDeg.toFixed(1) }}° ALT</strong
                >
                <strong v-else
                  >{{ preview.radiant.azimuthDeg.toFixed(1) }}° AZ ·
                  {{ preview.radiant.altitudeDeg.toFixed(1) }}° ALT</strong
                >
              </div>
              <div class="readings">
                <span
                  ><span class="activity-label">Activity </span
                  ><strong>{{ percent }}% of peak</strong></span
                >
                <span
                  >Sun <strong>{{ preview.optics.sky.sun.altitudeDeg.toFixed(1) }}°</strong></span
                >
                <span
                  >Moon <strong>{{ preview.optics.moon.altitudeDeg.toFixed(1) }}°</strong></span
                >
              </div>
              <small v-if="preview.advice" class="advice" :class="{ warning: preview.caution }">{{
                preview.advice
              }}</small>
            </template>
            <span v-else>Check your inputs</span>
          </div>
          <button
            ref="submit"
            class="apply ui-primary"
            :disabled="activating"
            type="submit"
            :aria-describedby="(hasObservation || example) && preview ? 'map-restart' : undefined"
          >
            Open sky map
          </button>
        </template>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  --dialog-height: min(
    94dvh,
    var(--available-height, 100dvh) - max(8px, env(safe-area-inset-top)) -
      max(8px, env(safe-area-inset-bottom))
  );
  inset-inline: env(safe-area-inset-left) env(safe-area-inset-right);
  inset-block: env(safe-area-inset-top) max(var(--keyboard-inset, 0px), env(safe-area-inset-bottom));
  width: min(464px, 94vw, 100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 16px);
  max-height: var(--dialog-height);
  overflow: hidden;
}
form {
  --inset: var(--space-6);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  max-height: calc(var(--dialog-height) - 2px);
}
.title-row {
  padding: var(--inset) var(--inset) var(--space-3);
}
.settings-body {
  min-width: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding-inline: var(--inset);
  scroll-padding-block: var(--space-2);
  scrollbar-width: thin;
}
.settings-body summary {
  min-height: var(--control-height);
}
h2,
.picker,
.about summary,
.about summary span:last-child,
.radiant,
.readings,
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
.about summary,
.radiant,
.readings {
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
.shortcuts {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: var(--space-2);
  margin-block: var(--space-2) var(--space-3);
}
.shortcuts button {
  border-color: var(--line);
  color: var(--action);
  min-height: var(--control-height);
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
.fields input {
  width: 100%;
  height: var(--target);
}
small,
.restart {
  color: var(--muted);
  font-size: var(--size-note);
  line-height: 1.4;
}
.preview {
  display: grid;
  gap: var(--space-1);
  font-size: var(--size-note);
  color: var(--secondary);
  padding-bottom: var(--space-2);
}
.radiant {
  font-size: var(--size-body);
}
.readings {
  gap: var(--space-1) var(--space-2);
}
.preview strong {
  color: var(--text);
  font-variant-numeric: tabular-nums;
  font-weight: 500;
}
.advice {
  color: var(--mint);
}
.warning {
  color: var(--action);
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
.submit-area {
  background: var(--panel);
  border-top: 1px solid var(--line);
  padding: var(--space-3) var(--inset) var(--space-4);
}
.restart {
  margin-top: 0;
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
  margin-bottom: var(--space-2);
}
.apply {
  width: 100%;
  min-height: var(--target);
}
@media (max-height: 840px), (max-width: 440px) {
  form {
    --inset: var(--space-4);
  }
  .fields {
    margin-bottom: var(--space-3);
    column-gap: var(--space-2);
  }
  .fields input {
    padding-inline: 6px;
    height: 40px;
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
@media (max-width: 360px) {
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
  .activity-label {
    display: none;
  }
  .shortcuts button {
    font-size: var(--size-note);
    padding-inline: 4px;
  }
}
@media (pointer: coarse) {
  form {
    --control-height: var(--target);
  }
  .fields input,
  .picker select,
  .settings-body :deep(.ui-segments button) {
    min-height: var(--target);
  }
  .fields input[type='number'],
  .settings-body :deep(.number-field input) {
    font-size: 16px;
  }
}
@media (max-height: 540px) {
  .title-row {
    padding-block: 10px;
  }
  .close {
    top: 0;
  }
  .submit-area {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding-block: var(--space-1);
  }
  .settings-body {
    scroll-padding-block: var(--space-1);
  }
  .preview {
    padding-bottom: 0;
    flex: 1;
    gap: 0;
    font-size: var(--size-note);
  }
  .radiant {
    font-size: var(--size-note);
  }
  .apply {
    width: auto;
  }
}
</style>
