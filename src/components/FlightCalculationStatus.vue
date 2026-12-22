<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useCalculationNotice } from '../observer/calculationNotice'
import { modelLabels } from '../observer/plot'
import type { FlightInspection } from '../observer/useFlightInspection'
import { thermalLabel, type Numerical } from '../observer/useSolutions'

const {
  inspection: ui,
  editing,
  trialEditor,
  modelFeedback,
  draft,
} = defineProps<{
  inspection: FlightInspection
  editing: boolean
  trialEditor: boolean
  modelFeedback: HTMLElement | null
  draft: boolean
}>()
const emit = defineEmits<{ openExperiment: [] }>()
const models: Numerical[] = ['thermal', 'classical', 'experiment']
const outcomes = computed(() =>
  models.filter((model) => {
    // Physical and Breakup already report trial progress and errors in
    // the editor. Keep slow and stalled notices with their recovery actions.
    const localTrial = model === 'experiment' && trialEditor
    if (
      (model === ui.calculationModel || (model === 'thermal' && ui.canRevertThermal)) &&
      ['working', 'slow', 'stalled'].includes(ui.calculationPhase)
    )
      return !localTrial || ui.calculationPhase !== 'working'
    return ui.errors[model] && !localTrial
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

// Flight, Experiment and Breakup may show the same result in several places.
// Announce only changes to the calculation, never a panel switch or clock tick.
const { notice, announce, clear } = useCalculationNotice()
watch(
  () => ({
    entry: ui.selected,
    pending: ui.pending,
    errors: ui.errors,
    model: ui.calculationModel,
    phase: ui.calculationPhase,
    thermal: ui.appliedThermal,
    revert: ui.canRevertThermal,
    trial: ui.trial,
    draft,
  }),
  (next, before) => {
    const { model, phase, pending, errors, thermal } = next
    const failed = models.find((m) => errors[m] && errors[m] !== before.errors[m])
    if (failed) {
      const previous = failed === 'thermal' && next.revert ? ' ' + detail.value : ''
      const action = ui.atSolverLimit(failed)
        ? ''
        : failed === 'experiment'
          ? ' Retry or restore previous settings in Experiment.'
          : ' Retry ' + modelLabels[failed] + '.'
      return announce(feedback(failed) + previous + action, 'now')
    }
    if (next.entry !== before.entry || (before.trial && !next.trial)) return clear()
    if (
      model &&
      (phase !== before.phase || model !== before.model) &&
      (phase === 'working' || phase === 'slow' || phase === 'stalled')
    ) {
      const previous = model === 'thermal' && next.revert ? ' ' + detail.value : ''
      const action = phase === 'stalled' ? ' Retry calculation available.' : ''
      return announce(feedback(model) + previous + action, 'now')
    }
    // A draft can outlive an earlier calculation. Its result does not
    // describe the value being typed, even after a successful reply.
    if (next.draft || pending.includes('experiment')) return clear()
    if (before.pending.includes('experiment') && ui.trialStatus === 'ready')
      return announce('Experiment results available.', 'settled')
    // Compare models also load in the background. Skip quick initial results
    // for other models, but always follow an announced wait with its outcome.
    const waited = ['working', 'slow', 'stalled'].includes(before.phase)
    const thermalUpdated =
      thermal !== before.thermal && (before.thermal || ui.current === 'thermal' || waited)
    if (thermal && !next.revert && (before.revert || thermalUpdated))
      return announce('Thermal results available. ' + thermalLabel(thermal), 'settled')
    if (
      before.pending.includes('classical') &&
      !pending.includes('classical') &&
      !errors.classical &&
      (ui.current === 'classical' || waited)
    )
      return announce('Classical results available.', 'settled')
    if (pending.length || before.pending.includes('experiment') || before.errors.experiment) clear()
  },
)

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
    editing || modelFeedback
      ? '.drawer'
      : '.ui-deck .play:enabled, .model .choice:enabled[aria-pressed=true]',
  )
  const target = buttons && Array.from(buttons).find((el) => el.getClientRects().length)
  ;(target ?? document.querySelector<HTMLElement>('.hud header'))?.focus({ preventScroll: true })
}
</script>

<template>
  <span class="ui-sr-only" aria-live="polite" aria-atomic="true" data-testid="flight-notice">{{
    notice
  }}</span>
  <Teleport :to="modelFeedback" :disabled="!modelFeedback">
    <section v-if="outcomes.length" class="calculation-panel" aria-label="Flight calculations">
      <div class="outcome" v-for="model in outcomes" :key="model">
        <div>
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
            <button v-if="model === 'experiment'" @click="emit('openExperiment')">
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
  </Teleport>
</template>

<style scoped>
/* A long Models page can be scrolled well past the table. Keep recovery
   controls visible from the photometry switches and the table alike. */
:global(.model-calculation:has(> .calculation-panel)) {
  position: sticky;
  bottom: 0;
  z-index: 1;
}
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
    max-width: 47%;
  }
  .outcome button {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
@media (max-height: 420px) {
  .compact-flight:not(.editor-open) .calculation-panel {
    max-height: 56px;
  }
}
.failure {
  color: var(--error);
}
.outcome button {
  padding: var(--space-1) var(--space-2);
  font-size: inherit;
  background: var(--carbon-selected);
  color: var(--text);
}
@media (pointer: coarse) {
  .outcome button {
    min-height: var(--target);
  }
}

/* A 320px landscape screen can have just 110px of editor left above
   the plot. Let the explanation scroll while keeping both actions in reach. */
@media (max-height: 430px) {
  .side-editor .calculation-panel {
    max-height: 66px;
    padding: 2px 4px;
    margin: 0;
    font-size: 12px;
  }
  .side-editor .outcome > div:first-child {
    overflow-y: auto;
    max-height: 62px;
    scrollbar-width: thin;
  }
  .side-editor .actions {
    flex-direction: column;
    gap: 2px;
    max-width: 48%;
  }
  .side-editor .actions button {
    padding: 1px 4px;
    min-height: 30px;
    line-height: 1.12;
  }
}
</style>
