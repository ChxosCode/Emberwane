<script setup lang="ts">
import { draftHint, retentionHint, useFeedback, useProtection } from '../observer/workProtection'

import { decimal } from '../observer/measurements'
import { quantity, unitName } from '../observer/controlSemantics'
import { trackEditorFocus } from '../observer/keyboardViewport'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { RotateCcw, Repeat } from '@lucide/vue'
import type { Entry } from '../simulation/arrivals'
import type { Experiment } from '../simulation/solutions'
import { experimentLimits } from '../simulation/solutions/experiment'
import { initialExperiment } from '../observer/useSolutions'
import type { FlightInspection } from '../observer/useFlightInspection'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{ inspection: FlightInspection; entry: Entry }>()
const emit = defineEmits<{ replay: [] }>()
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
const panel = useTemplateRef('panel')
const scrollStatus = ref(false)

// The fixed scroll padding cannot account for wrapping in the sticky status
// or for a keyboard resizing the drawer. Recheck the focused correction only
// when focus or layout changes, and leave manually scrolled content alone.
watch(panel, (root, _, onCleanup) => {
  const drawer = root?.closest<HTMLElement>('.ui-drawer')
  if (!root || !drawer) return
  const reveal = () => {
    const focus = document.activeElement
    const row = focus?.closest('.number-field')
    const remedy = row?.querySelector('.correction')
    const handle = drawer.querySelector('.editor-handle')
    if (!focus || !row || !remedy || !handle || !root.contains(row)) {
      scrollStatus.value = false
      return
    }
    const status = root.querySelector('.experiment-status')
    const bounds = drawer.getBoundingClientRect()
    const top = Math.max(bounds.top, handle.getBoundingClientRect().bottom)
    const edge = bounds.bottom
    const start = row.getBoundingClientRect().top
    const end = remedy.getBoundingClientRect().bottom
    // Let the status scroll away before sacrificing space for an error.
    const gap = 8
    const statusHeight = status?.getBoundingClientRect().height ?? 0
    scrollStatus.value = end - start + statusHeight + 2 * gap > edge - top
    const bottom = scrollStatus.value ? edge : edge - statusHeight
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
      <div v-for="field in controls" :key="field[0]" class="field">
        <ValidatedNumber
          draft-scope="investigation"
          draft-editor="experiment"
          :draft-field="field[0]"
          :key="resetVersion"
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
      <button
        class="material"
        aria-label="Breakup settings"
        :aria-description="inspection.breakup ? 'Enabled' : 'Intact'"
        @click="inspection.panel = 'breakup'"
      >
        Breakup settings <span>{{ inspection.breakup ? 'Enabled' : 'Intact' }}</span>
      </button>
      <p
        class="experiment-status"
        :role="feedback && inspection.trialStatus === 'idle' && !drafts.size ? 'status' : undefined"
        :style="{ position: scrollStatus ? 'static' : undefined }"
        :class="{
          failed: inspection.trialStatus === 'failed',
          idle: !drafts.size && inspection.trialStatus === 'idle',
        }"
      >
        <template v-if="drafts.size">{{ draftHint }}</template>
        <template v-else-if="inspection.trialStatus === 'failed'"
          >Calculation failed. {{ inspection.errors.experiment }}</template
        >
        <template v-else-if="inspection.trialStatus === 'calculating'">Calculating…</template>
        <template v-else-if="inspection.trialStatus === 'ready'"
          >Experiment ready · 1,210 W zero point</template
        >
        <template v-else-if="feedback">{{ feedback }}</template>
        <template v-else>Adjust a value to compare with the original.</template>
      </p>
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
    </template>
    <div class="actions">
      <button class="ui-danger" @click="resetTrial">
        <RotateCcw :size="15" />Reset entire experiment
      </button>
      <button
        v-if="!inspection.experimentReason"
        :disabled="!!drafts.size || inspection.trialStatus !== 'ready'"
        @click="emit('replay')"
      >
        <Repeat :size="15" />Loop experiment
      </button>
    </div>
  </div>
</template>

<style scoped>
.experiment {
  font-size: var(--size-body);
}
p {
  font-size: var(--size-note);
  color: var(--secondary);
  margin: var(--space-1) 0 var(--space-3);
}
.failed {
  color: var(--error);
}
.field {
  margin: var(--space-1) 0 var(--space-2);
}
.compact-inspector .field :deep(.number-field.inline) {
  /* Keep eight significant characters and the native steppers visible
     when magnification restricts the editor to a side rail. */
  grid-template-columns: minmax(0, 1fr) 122px;
}
input[type='range'] {
  width: 100%;
  height: 28px;
  --accent: #7bbcff;
}
.material {
  flex-wrap: wrap;
  width: 100%;
  justify-content: space-between;
  gap: 2px var(--space-2);
  color: var(--mint);
  margin-bottom: var(--space-2);
}
.material span + span {
  font-size: var(--size-note);
  color: var(--secondary);
}
.actions {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
.actions button {
  flex: 1;
  padding: var(--space-2);
}
.actions svg {
  flex-shrink: 0;
}
@media (pointer: coarse) {
  .actions button,
  .material {
    min-height: var(--target);
  }
  input[type='range'] {
    height: var(--control-height);
  }
}
</style>
