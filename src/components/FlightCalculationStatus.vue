<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { modelLabels } from '../observer/plot'
import type { FlightInspection } from '../observer/useFlightInspection'
import { thermalLabel, type Numerical } from '../observer/useSolutions'

const { inspection: ui, editing } = defineProps<{
  inspection: FlightInspection
  editing: boolean
}>()
const models: Numerical[] = ['thermal', 'classical', 'experiment']
const outcomes = computed(() =>
  models.filter((model) => {
    if (
      (model === ui.calculationModel || (model === 'thermal' && ui.canRevertThermal)) &&
      ['working', 'slow', 'stalled'].includes(ui.calculationPhase)
    )
      return true
    return (
      ui.errors[model] &&
      (model !== 'experiment' || !['experiment', 'breakup'].includes(ui.panel ?? ''))
    )
  }),
)
const detail = computed(() => {
  const last = ui.successfulInputs().thermal
  if (!last) return ''
  const previous = ui.thermalPreview || 'Previous Thermal settings · ' + thermalLabel(last)
  return previous + '. Unapplied change · ' + thermalLabel(ui)
})
function feedback(model: Numerical) {
  const error = ui.errors[model]
  if (error)
    return error.startsWith(modelLabels[model]) ? error : modelLabels[model] + ' · ' + error
  if (model !== ui.calculationModel) return modelLabels[model] + ' waiting'
  return (
    modelLabels[model] +
    (ui.calculationPhase === 'stalled'
      ? ' · No progress for 30 seconds.'
      : ui.calculationPhase === 'slow'
        ? ' is taking longer than usual.'
        : ' calculation in progress…')
  )
}

// After a retry, the button may disappear immediately. Return keyboard users
// to the same workspace, unless they have already moved elsewhere.
async function act(event: MouseEvent, action: () => void) {
  const source = event.currentTarget as HTMLElement
  const page = source.closest('.workspace')
  const focused = source === document.activeElement
  action()
  await nextTick()
  if (!focused || document.activeElement !== document.body) return
  const buttons = page?.querySelectorAll<HTMLElement>(
    editing
      ? '.drawer'
      : '.ui-deck .play:enabled, .sheet .grip, .model .choice:enabled[aria-pressed=true]',
  )
  const target = buttons && Array.from(buttons).find((el) => el.getClientRects().length)
  ;(target ?? document.querySelector<HTMLElement>('.hud header'))?.focus({ preventScroll: true })
}
</script>

<template>
  <section v-if="outcomes.length" class="calculation-panel" aria-label="Flight calculations">
    <div class="outcome" v-for="model in outcomes" :key="model">
      <div role="status">
        <span :class="{ failure: ui.errors[model] }">{{ feedback(model) }}</span>
        <span v-if="model === 'thermal' && ui.canRevertThermal">{{ detail }}</span>
      </div>
      <div
        class="actions"
        v-if="
          ui.errors[model] ||
          (model === 'thermal' && ui.canRevertThermal) ||
          ui.calculationPhase === 'stalled'
        "
      >
        <template v-if="ui.errors[model]">
          <button v-if="model === 'experiment'" @click="ui.panel = 'experiment'">
            Open experiment
          </button>
          <button
            v-else-if="!ui.atSolverLimit(model)"
            @click="act($event, () => ui.request(model))"
          >
            Retry {{ modelLabels[model] }}
          </button>
        </template>
        <template v-if="ui.calculationPhase === 'stalled' && model === ui.calculationModel">
          <button @click="act($event, ui.restartCalculation)">Retry calculation</button>
          <button
            v-if="model !== 'thermal' || !ui.canRevertThermal"
            @click="act($event, ui.cancelCalculation)"
          >
            Cancel calculation
          </button>
        </template>
        <button
          v-if="model === 'thermal' && ui.canRevertThermal"
          @click="act($event, ui.revertThermal)"
        >
          Revert settings
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.calculation-panel {
  padding: var(--space-1) var(--space-2);
  margin-bottom: var(--space-1);
  background: var(--control);
  color: var(--secondary);
  border-radius: var(--radius-control);
  font-size: var(--size-note);
  max-height: min(35dvh, 146px);
  container-type: inline-size;
  overflow: auto;
  overscroll-behavior: contain;
  text-shadow: none;
  scrollbar-width: thin;
}
.outcome {
  display: flex;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  justify-content: space-between;
  min-height: 24px;
}
.outcome + .outcome {
  margin-top: var(--space-1);
}
span {
  display: block;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.actions {
  display: flex;
  gap: var(--space-1);
  flex-shrink: 0;
}
@container (max-width:440px) {
  .actions {
    flex-direction: column;
  }
}
@media (max-height: 420px) {
  .compact-inspector:not(.editor-open) .calculation-panel {
    max-height: 56px;
  }
}
.failure {
  color: var(--error);
}
.outcome button {
  padding: var(--space-1) var(--space-2);
  font-size: inherit;
  border-color: var(--line-strong);
  color: var(--mint);
  white-space: nowrap;
}
@media (pointer: coarse) {
  .outcome button {
    min-height: var(--target);
  }
}
</style>
