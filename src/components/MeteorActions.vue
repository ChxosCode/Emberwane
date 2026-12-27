<script setup lang="ts">
import MeteorApply from './MeteorApply.vue'
import { inject } from 'vue'
import { Telescope, Undo2 } from '@lucide/vue'
import { meteorActionsKey } from '../observer/meteorActions'
import type { FlightInspection } from '../observer/useFlightInspection'

defineProps<{ ui: FlightInspection; draft: boolean; secondary?: boolean }>()
const actions = inject(meteorActionsKey)!
const { state, appliedVisibility } = actions
</script>
<template>
  <section
    v-if="!ui.experimentReason && (!secondary || ui.applied || state.notice || state.undo)"
    class="author"
    aria-label="Meteor in observation"
  >
    <p v-if="ui.applied" class="applied">
      <bdi v-if="ui.applied.definition.name">{{ ui.applied.definition.name }} · </bdi
      >{{ ui.applied.definition.role === 'replacement' ? 'Replacement' : 'Independent meteor' }} ·
      <span :class="{ pending: !ui.appliedMatch }">{{
        ui.appliedMatch ? 'In sky' : 'Unapplied changes'
      }}</span>
    </p>
    <p
      v-if="state.notice && (!state.undo || state.undo.id === ui.applied?.definition.id)"
      role="status"
    >
      {{ state.notice }}
    </p>
    <MeteorApply v-if="!secondary" :ui="ui" :draft="draft" />
    <template v-if="ui.applied">
      <button
        v-if="!ui.appliedMatch"
        class="ui-button"
        aria-haspopup="dialog"
        @click="actions.viewApplied(ui.applied)"
      >
        View applied version
      </button>
      <button
        :class="ui.appliedMatch ? 'ui-primary' : 'ui-button'"
        :disabled="draft || !!appliedVisibility?.reason"
        @click="actions.play(ui.applied)"
      >
        <Telescope :size="16" aria-hidden="true" />{{
          !actions.flights()
            ? 'Enable flights and watch'
            : ui.appliedMatch
              ? 'Watch in sky'
              : 'Watch applied meteor'
        }}
      </button>
      <p v-if="appliedVisibility?.reason || appliedVisibility?.warning">
        {{ appliedVisibility.reason || appliedVisibility.warning }}
      </p>
      <button
        class="ui-button ui-danger"
        aria-haspopup="dialog"
        @click="actions.remove(ui.applied)"
      >
        {{
          ui.applied.definition.role === 'replacement' ? 'Restore original meteor' : 'Remove meteor'
        }}
      </button>
    </template>
    <button
      v-if="state.undo && (!ui.applied || state.undo.id === ui.applied.definition.id)"
      class="ui-button"
      aria-haspopup="dialog"
      @click="actions.undo"
    >
      <Undo2 :size="16" aria-hidden="true" />Undo meteor change
    </button>
  </section>
</template>
<style scoped>
.author {
  display: grid;
  gap: var(--space-2);
  margin-top: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
}
.author p {
  font-size: var(--size-body);
  color: var(--secondary);
  margin: 0;
}
.author .applied {
  overflow-wrap: anywhere;
  color: var(--action);
  font-weight: 600;
}
.pending {
  color: var(--carbon-warning);
}
.author button {
  min-height: var(--carbon-row);
  white-space: normal;
  line-height: 1.3;
  justify-content: center;
}
</style>
