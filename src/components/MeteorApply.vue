<script setup lang="ts">
import { inject } from 'vue'
import { meteorActionsKey } from '../observer/meteorActions'
import type { FlightInspection } from '../observer/useFlightInspection'

defineProps<{ ui: FlightInspection; draft: boolean }>()
const actions = inject(meteorActionsKey)!
const { canApply } = actions
</script>
<template>
  <button
    v-if="!ui.trial && ui.originalTrial"
    :disabled="draft"
    class="ui-button"
    @click="ui.experiment(ui.originalTrial)"
  >
    Start Thermal trial
  </button>
  <button
    v-else-if="ui.trialStatus === 'ready' && ui.current !== 'experiment'"
    class="ui-button"
    :disabled="draft"
    @click="ui.activate('experiment')"
  >
    View experiment
  </button>
  <button
    v-else
    :class="ui.appliedMatch ? 'ui-button' : 'ui-primary'"
    :disabled="!canApply || draft"
    :aria-description="
      ui.appliedMatch
        ? 'Review the meteor in this sky.'
        : 'Review this private trial before applying it. Save the scenario separately to keep the change.'
    "
    aria-haspopup="dialog"
    @click="actions.review"
  >
    {{
      ui.applied ? (ui.appliedMatch ? 'Review applied meteor' : 'Update meteor') : 'Apply to sky'
    }}
  </button>
</template>
<style scoped>
button {
  min-height: var(--carbon-row);
  white-space: normal;
  line-height: 1.3;
  justify-content: center;
}
</style>
