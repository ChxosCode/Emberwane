<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { quantity } from '../observer/controlSemantics'
import { trackEditorFocus } from '../observer/keyboardViewport'
import type { FlightInspection } from '../observer/useFlightInspection'
import { useTrialDrafts } from '../observer/workspaceDrafts'
import { experimentLimits } from '../simulation/solutions/experiment'
import ValidatedNumber from './ValidatedNumber.vue'

const { ui, compact } = defineProps<{ ui: FlightInspection; compact?: boolean }>()
const drafts = useTrialDrafts()
const [lo, hi] = experimentLimits.massMg
const settings = computed(() => ui.trial ?? ui.originalTrial)
const mass = computed(() => settings.value?.massMg ?? lo)
const applied = computed(() => ui.lastSuccessfulTrial?.massMg ?? ui.originalTrial?.massMg)
const exact = computed(() => mass.value !== ui.originalTrial?.massMg)
const level = computed(() => Math.log(mass.value / lo) / Math.log(hi / lo))
const sliderText = computed(() =>
  quantity(exact.value ? mass.value : Number(mass.value.toPrecision(7)), 'mg'),
)

// At extreme zoom the field and correction may need to take turns in
// the adjustment's own scroll area, including after a keyboard pan.
const root = useTemplateRef('root')
watch(root, (el, _, onCleanup) => {
  const area = compact && el?.closest<HTMLElement>('.graph-adjustment')
  if (!el || !area) return
  const reveal = () => {
    const focus = document.activeElement
    if (focus && el.contains(focus) && area.scrollHeight > area.clientHeight)
      focus.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  onCleanup(trackEditorFocus(el, reveal, area))
})

function update(value: number) {
  if (!settings.value || ui.experimentReason || (compact && !ui.trial)) return
  drafts.clear('experiment', 'massMg')
  if (value !== mass.value) ui.experiment({ ...settings.value, massMg: value })
}
function slide(e: Event) {
  const x = (e.target as HTMLInputElement).valueAsNumber / 1000
  // Fixed increments would round adjacent logarithmic ticks together near 0.01 mg.
  const value = lo * (hi / lo) ** x
  update(Math.min(hi, Math.max(lo, Number(value.toPrecision(7)))))
}
</script>
<template>
  <div ref="root" class="flight-mass" :class="{ compact }">
    <p v-if="ui.experimentReason">{{ ui.experimentReason }}</p>
    <p v-else-if="!settings || (compact && !ui.trial)">
      Open Experiment to start a Thermal trial before adjusting mass here.
    </p>
    <template v-else>
      <div class="field mass">
        <ValidatedNumber
          draft-scope="investigation"
          draft-editor="experiment"
          draft-field="massMg"
          compact-range
          name="Mass"
          unit="mg"
          :min="lo"
          :max="hi"
          :value="mass"
          :exact="exact"
          :applied="applied ?? mass"
          @commit="update"
        />
        <input
          type="range"
          min="0"
          max="1000"
          step="1"
          aria-label="Mass slider"
          :aria-valuetext="sliderText"
          :value="level * 1000"
          :style="{ '--level': level * 100 + '%' }"
          @input="slide"
        />
      </div>
      <template v-if="compact">
        <p v-if="ui.trialStatus === 'failed'" class="failed">
          Calculation failed. Open Experiment to retry or restore previous settings.
        </p>
        <p v-else-if="ui.trialStatus === 'calculating'">Calculating trial…</p>
        <p v-else-if="drafts.any && !drafts.mass" class="failed">
          Finish the {{ drafts.breakup ? 'Breakup' : 'Physical' }} edit in Experiment.
        </p>
      </template>
    </template>
  </div>
</template>
<style scoped>
.flight-mass {
  container-type: inline-size;
  min-width: 0;
  width: 100%;
  font-size: var(--size-body);
}
p {
  margin: var(--space-1) 0;
  font-size: var(--size-note);
  color: var(--secondary);
}
.failed {
  color: var(--error);
}
.field :deep(.number-field.inline) {
  grid-template-columns: minmax(0, 1fr) max(108px, 47%);
}
.field :deep(.number-field.inline input) {
  min-width: 0;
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
@media (pointer: coarse) {
  input[type='range'] {
    height: var(--control-height);
  }
}
/* The number field owns its correction. Place the same log slider between
   its label and value in both the Experiment editor and the temporary graph. */
@supports (grid-template-columns: subgrid) {
  @container (min-width: 232px) {
    .field.mass {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) max(108px, 42%);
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
.compact :deep(.correction) {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  margin-bottom: 0;
  line-height: 1.24;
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
.compact :deep(.correction button) {
  min-width: 70px;
  width: min-content;
  overflow-wrap: normal;
  padding-inline: 3px;
  white-space: normal;
  font-size: var(--size-note);
}
</style>
