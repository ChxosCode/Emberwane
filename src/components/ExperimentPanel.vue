<script setup lang="ts">
import { draftHint, retentionHint, useFeedback, useProtection } from '../observer/workProtection'
import { decimal } from '../observer/measurements'
import { quantity, unitName } from '../observer/controlSemantics'
import { trackEditorFocus } from '../observer/keyboardViewport'
import { sameSettings } from '../observer/sameSettings'
import { obstructionFor, type Terrain } from '../observer/terrain'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { List, RotateCcw, Repeat } from '@lucide/vue'
import type { Entry } from '../simulation/arrivals'
import type { FlightObserver } from '../simulation/flights/observer'
import type { Experiment, FlightSolution, Model } from '../simulation/solutions'
import { experimentLimits } from '../simulation/solutions/experiment'
import type { Environment } from '../simulation/visibility/environment'
import {
  assessSolution,
  environmentAtPeak,
  type Sighting,
} from '../simulation/visibility/sightings'
import { initialExperiment } from '../observer/useSolutions'
import type { FlightInspection } from '../observer/useFlightInspection'
import ExperimentImpact from './ExperimentImpact.vue'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{
  inspection: FlightInspection
  entry: Entry
  readAssessment: () => Omit<Sighting, 'flight'> | null
  observer: FlightObserver
  optics: Environment
  terrain: Terrain
}>()
const emit = defineEmits<{ replay: []; peak: [model: Model] }>()
// Flight can change extinction locally. The Apply review deliberately uses
// the parked observation, so its magnitude would disagree with Flight here.
const site = computed(() => props.optics.sky.site)
const conditions = computed<Environment['conditions']>((previous) => {
  const current = props.optics.conditions
  return previous && sameSettings(previous, current) ? previous : current
})
const readMagnitude = computed(() => {
  const location = site.value
  const settings = conditions.value
  const observer = props.observer
  const shower = props.inspection.observationShower
  const blocked = obstructionFor(props.terrain)
  // Reuse Flight's whole-event assessment. Repeated mass edits can keep the
  // same reference solution even as the active trial changes.
  const cache = new WeakMap<FlightSolution, number>()
  return (solution: FlightSolution) => {
    if (!solution.light.peak) return null
    let value = cache.get(solution)
    if (value === undefined) {
      const assessment = solution === props.inspection.active ? props.readAssessment() : null
      value =
        assessment?.receivedMag ??
        assessSolution(
          solution,
          observer,
          environmentAtPeak(solution, location, settings, shower),
          blocked,
        ).receivedMag
      cache.set(solution, value)
    }
    return Number.isFinite(value) ? value : null
  }
})
const controls = [
  ['massMg', 'Mass', 'mg', ...experimentLimits.massMg, null],
  ['densityKgM3', 'Bulk density', 'kg/m³', ...experimentLimits.densityKgM3, 1],
  ['speedKmS', 'Air-relative speed at entry', 'km/s', ...experimentLimits.speedKmS, 0.01],
  ['heatMJkg', 'Heat of ablation', 'MJ/kg', ...experimentLimits.heatMJkg, 0.1],
  ['efficiencyPercent', 'Efficiency', '%', ...experimentLimits.efficiencyPercent, 0.01],
] as const
const original = computed(() => initialExperiment(props.entry, props.inspection.resolvedProfile))
const values = computed(() => props.inspection.trial ?? original.value)
const applied = computed(() => props.inspection.lastSuccessfulTrial ?? original.value)
const drafts = ref(new Set<keyof Experiment>())
defineExpose({ hasDraft: computed(() => drafts.value.size > 0) })
const resetVersion = ref(0)
const massVersion = ref(0)
// Use the entry's full precision, or the applied mass when editing an
// authored meteor. A preset changes just this field, including after a draft.
const presets = computed(() => {
  const source = props.inspection.applied?.definition.experiment.massMg ?? original.value.massMg
  return [50, null, 316, 1000]
    .filter((mass) => mass !== source)
    .map((mass) => ({
      value: mass ?? source,
      label: mass === null ? 'Original' : decimal(mass),
    }))
})
function setMass(mass: number) {
  if (drafts.value.delete('massMg')) massVersion.value++
  if (mass !== values.value.massMg) update('massMg', mass)
}
const panel = useTemplateRef('panel')

// The keyboard can resize the drawer while the inline error wraps.
// Recheck on focus and layout changes, leaving manually scrolled content alone.
watch(panel, (root, _, onCleanup) => {
  const drawer = root?.closest<HTMLElement>('.ui-drawer')
  if (!root || !drawer) return
  const reveal = () => {
    const focus = document.activeElement
    const row = focus?.closest('.number-field')
    const remedy = row?.querySelector('.correction')
    if (!focus || !row || !remedy || !root.contains(row)) return
    const { top, bottom } = drawer.getBoundingClientRect()
    const start = row.getBoundingClientRect().top
    const end = remedy.getBoundingClientRect().bottom
    const gap = 8
    const target =
      end - start <= bottom - top ? { top: start, bottom: end } : focus.getBoundingClientRect()
    const inset = Math.min(gap, Math.max(0, (bottom - top - (target.bottom - target.top)) / 2))
    if (target.top < top + inset) drawer.scrollTop += target.top - top - inset
    else if (target.bottom > bottom - inset) drawer.scrollTop += target.bottom - bottom + inset
  }
  onCleanup(trackEditorFocus(root, reveal, drawer))
})

function setDraft(key: keyof Experiment, editing: boolean) {
  if (editing) drafts.value.add(key)
  else drafts.value.delete(key)
}
function clearDrafts() {
  drafts.value.clear()
  resetVersion.value++
}
function restorePrevious() {
  clearDrafts()
  props.inspection.restorePreviousTrial()
}
const { resetExperiment } = useProtection()
const { notify, feedback } = useFeedback()
function resetTrial() {
  resetExperiment(!!drafts.value.size, () => {
    clearDrafts()
    props.inspection.resetTrial()
    notify(
      props.inspection.applied
        ? 'Experiment reset to the applied meteor'
        : 'Experiment reset to the original meteor',
    )
  })
}
function level(key: keyof Experiment, lo: number, hi: number) {
  const v = values.value[key]
  return key === 'massMg' ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo)
}
function sliderText([key, , unit]: (typeof controls)[number]) {
  const value = values.value[key]
  const displayed = value === original.value[key] ? Number(value.toPrecision(7)) : value
  return quantity(displayed, unit)
}
function update(key: keyof Experiment, value: number) {
  props.inspection.experiment({ ...values.value, [key]: value })
}
function sliding(e: Event, field: (typeof controls)[number]) {
  const [key, , , lo, hi, step] = field
  const x = (e.target as HTMLInputElement).valueAsNumber / 1000
  // A fixed mass increment would round adjacent logarithmic ticks together near 0.01 mg.
  const value = step === null ? lo * (hi / lo) ** x : Math.round((lo + x * (hi - lo)) / step) * step
  update(key, Math.min(hi, Math.max(lo, Number(value.toPrecision(7)))))
}
</script>

<template>
  <div ref="panel" class="experiment">
    <template v-if="inspection.experimentReason">
      <p>
        {{ inspection.experimentReason }}
        <span v-if="inspection.thermalReason">Physical trials and breakup require Thermal.</span>
      </p>
      <p class="experiment-status" role="status">{{ feedback }}</p>
    </template>
    <template v-else>
      <template v-for="field in controls" :key="field[0]">
        <div class="field" :class="{ mass: field[0] === 'massMg' }">
          <ValidatedNumber
            draft-scope="investigation"
            draft-editor="experiment"
            :draft-field="field[0]"
            :key="resetVersion + (field[0] === 'massMg' ? massVersion : 0)"
            compact-range
            :name="field[1]"
            :unit="field[2]"
            :min="field[3]"
            :max="field[4]"
            :value="values[field[0]]"
            :exact="values[field[0]] !== original[field[0]]"
            :applied="applied[field[0]]"
            @commit="update(field[0], $event)"
            @draft="setDraft(field[0], $event)"
          />
          <input
            type="range"
            min="0"
            max="1000"
            step="1"
            :aria-label="field[1] + ' slider'"
            :aria-valuetext="sliderText(field)"
            :value="level(field[0], field[3], field[4]) * 1000"
            :style="{ '--level': level(field[0], field[3], field[4]) * 100 + '%' }"
            @input="sliding($event, field)"
          />
        </div>

        <template v-if="field[0] === 'massMg'">
          <div class="presets" role="group" aria-label="Mass presets in milligrams">
            <button
              v-for="preset in presets"
              :key="preset.value"
              type="button"
              :aria-pressed="!drafts.has('massMg') && values.massMg === preset.value"
              :aria-description="quantity(Number(preset.value.toPrecision(7)), 'mg')"
              :title="quantity(Number(preset.value.toPrecision(7)), 'mg')"
              @click="setMass(preset.value)"
            >
              {{ preset.label }}
            </button>
          </div>
          <div class="result-area">
            <ExperimentImpact
              v-if="inspection.panel === 'experiment'"
              v-show="!drafts.size"
              :ui="inspection"
              :read-magnitude="readMagnitude"
              @peak="emit('peak', $event)"
            />
            <div v-if="drafts.size" class="experiment-status draft">{{ draftHint }}</div>
            <div v-else-if="inspection.trialStatus === 'failed'" class="experiment-status failed">
              Calculation failed. {{ inspection.errors.experiment }}
            </div>
            <div v-else-if="inspection.trialStatus === 'calculating'" class="experiment-status">
              Calculating…
            </div>
            <div v-if="inspection.trialStatus === 'failed'" class="actions">
              <button
                v-if="!inspection.atSolverLimit('experiment')"
                :disabled="!!drafts.size"
                @click="inspection.retryTrial()"
              >
                Retry
              </button>
              <button
                v-else-if="inspection.trialBreakup"
                :disabled="!!drafts.size"
                @click="inspection.panel = 'breakup'"
              >
                Edit breakup
              </button>
              <button @click="restorePrevious">Restore previous settings</button>
            </div>
          </div>
          <div class="primary-actions">
            <button
              aria-label="Reset entire experiment"
              title="Reset entire experiment"
              @click="resetTrial"
            >
              <RotateCcw :size="15" aria-hidden="true" /><span>Reset</span>
            </button>
            <button @click="inspection.panel = 'summary'">
              <List :size="16" aria-hidden="true" />Readings
            </button>
            <slot />
          </div>
          <div v-if="!drafts.size && inspection.trialStatus === 'ready'" class="experiment-status">
            Experiment ready · 1,210 W zero point
          </div>
          <div
            v-else-if="!drafts.size && inspection.trialStatus === 'idle'"
            class="experiment-status"
            :role="feedback ? 'status' : undefined"
          >
            {{ feedback || 'Adjust a value to compare with the original.' }}
          </div>
        </template>
      </template>
      <button
        class="material"
        aria-label="Breakup settings"
        :aria-description="inspection.breakup ? 'Enabled' : 'Intact'"
        @click="inspection.panel = 'breakup'"
      >
        Breakup settings <span>{{ inspection.breakup ? 'Enabled' : 'Intact' }}</span>
      </button>
      <p v-if="inspection.applied">
        Authored {{ inspection.shower.singular }} · Reset returns to the applied version. New edits
        stay private until you update the meteor.
      </p>
      <p v-else>Thermal trial · Changes are private until applied. {{ retentionHint }}</p>
      <button
        v-if="inspection.material"
        type="button"
        class="material"
        :aria-label="inspection.material.familyName + ' · Show original material'"
        :aria-description="
          'Original density ' + decimal(original.densityKgM3, 1) + ' ' + unitName('kg/m³')
        "
        @click="inspection.panel = 'material'"
      >
        <span>{{ inspection.material.familyName }}</span>
        <span>Original {{ decimal(original.densityKgM3, 1) }} kg/m³</span>
      </button>
      <button
        class="loop"
        :disabled="!!drafts.size || inspection.trialStatus !== 'ready'"
        @click="emit('replay')"
      >
        <Repeat :size="15" />Loop experiment
      </button>
    </template>
    <button v-if="inspection.experimentReason" class="ui-danger" @click="resetTrial">
      <RotateCcw :size="15" aria-hidden="true" />Reset entire experiment
    </button>
  </div>
</template>

<style scoped>
.experiment {
  container-type: inline-size;
  font-size: var(--size-body);
}
p,
.experiment-status {
  font-size: var(--size-note);
  color: var(--secondary);
  margin: var(--space-2) 0;
}
.failed,
.draft {
  color: var(--error);
}
/* Keep the controls below the comparison in place as a trial is recalculated.
   A draft hides the old impact instead of presenting it as the new result. */
.result-area {
  display: grid;
  align-content: center;
  min-height: 108px;
}
.mass:has([aria-invalid='true']) ~ .result-area {
  min-height: 0;
}
.field {
  margin-block: 5px;
}
.field.mass {
  margin-top: 0;
}
.presets {
  display: flex;
  gap: 4px;
  margin-bottom: var(--space-2);
}
.presets button {
  flex: 1 1 auto;
  padding-inline: 4px;
  font-size: var(--size-note);
  font-weight: 600;
}
.presets button[aria-pressed='true']::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  forced-color-adjust: none;
}
.field :deep(.number-field.inline) {
  grid-template-columns: minmax(0, 1fr) max(116px, 47%);
}
.field :deep(.number-field.inline input) {
  color: var(--text);
  font-family: var(--font-mono);
  padding-inline: 8px;
}
.mass :deep(label) {
  font-weight: 600;
}
.mass :deep(small) {
  margin-left: 4px;
  font-weight: 400;
}
input[type='range'] {
  width: 100%;
  display: block;
  height: 30px;
}
/* Keep the logarithmic slider between the label and precise value.
   The number field still owns the full-width correction below that row. */
@supports (grid-template-columns: subgrid) {
  @container (min-width: 240px) {
    .field.mass {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) max(116px, 42%);
      column-gap: 8px;
    }
    .mass :deep(.number-field.inline) {
      grid-column: 1 / -1;
      grid-row: 1;
      grid-template-columns: subgrid;
    }
    .mass :deep(.number-field.inline input) {
      grid-column: 3;
      grid-row: 1;
    }
    .mass input[type='range'] {
      grid-column: 2;
      grid-row: 1;
      align-self: start;
      height: var(--control-height);
    }
  }
}
.material {
  flex-wrap: wrap;
  width: 100%;
  justify-content: space-between;
  gap: 2px var(--space-2);
  margin-bottom: var(--space-2);
}
.material span:last-child {
  font-size: var(--size-note);
  color: var(--secondary);
}
.primary-actions,
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 6px;
  margin-block: var(--space-2);
}
.primary-actions {
  padding-bottom: 10px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
.primary-actions :slotted(.author) {
  --target: var(--control-height);
  flex: 1 1 114px;
  margin: 0;
  padding: 0;
  border: 0;
}
.primary-actions :slotted(.author:has(> :nth-child(2))) {
  flex-basis: 100%;
}
.actions button {
  flex: 1;
}
.loop {
  width: 100%;
}
@container (max-width: 338px) {
  .primary-actions > button:first-child {
    min-width: var(--control-height);
  }
  .primary-actions > button:first-child span {
    display: none;
  }
}
@media (pointer: coarse) {
  input[type='range'] {
    height: var(--control-height);
  }
}
@media (max-height: 420px) {
  .field :deep(.correction) {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    margin-bottom: 0;
    font-size: var(--size-axis);
    line-height: 1.24;
  }
  .field :deep(.correction button) {
    width: 70px;
    padding-inline: 3px;
    white-space: normal;
    font-size: var(--size-note);
  }
}
</style>
