<script setup lang="ts">
import { computed } from 'vue'
import { TriangleAlert } from '@lucide/vue'
import { solverLimit, type CalculationFailure } from '../observer/calculationFailure'
import type { SkyModel } from '../observer/skyReport'
import type { CalculationPhase } from '../observer/calculationTiming'

const props = defineProps<{
  model: SkyModel
  issue: CalculationFailure | null
  preparation: 'ready' | 'waiting' | 'failed'
  timing: CalculationPhase
  navigating: boolean
  hidden: boolean
  message: string
  workIssue: string
  workAction: string
  inspecting: boolean
  showWaiting: boolean
  cometFailed?: boolean
}>()
const emit = defineEmits<{ retry: []; work: []; retryComet: [] }>()
// A short-lived command result must never replace the only recovery action.
const interrupted = computed(
  () =>
    props.preparation === 'failed' ||
    (props.preparation === 'waiting' && props.timing === 'stalled'),
)
const reason = computed(() => {
  if (props.preparation !== 'failed') return 'No sky calculation progress for 30 seconds.'
  if (props.issue && solverLimit(props.issue))
    return 'A flight reached its calculation limit. Try a different sky model or breakup setting.'
  if (props.issue === 'resources')
    return 'Insufficient memory for this interval. Close other tabs and retry.'
  if (props.issue === 'invalid') return 'Could not verify this interval.'
  if (props.issue === 'unavailable') return 'The sky worker could not start.'
  return 'Sky calculation interrupted.'
})
const waiting = computed(
  () =>
    props.preparation === 'waiting' &&
    (props.showWaiting || props.timing === 'slow') &&
    (props.timing === 'slow' || props.timing === 'working'),
)
</script>
<template>
  <div
    v-if="
      interrupted || (!hidden && (navigating || waiting || message || workIssue || cometFailed))
    "
    class="sky-status carbon-surface carbon-notice ui-panel"
    :class="{ interrupted, inspecting }"
  >
    <template v-if="interrupted">
      <div role="alert">
        <strong><TriangleAlert aria-hidden="true" :size="15" />{{ reason }}</strong>
        Time is held.
      </div>
      <button
        v-if="!issue || !solverLimit(issue)"
        type="button"
        class="ui-primary"
        @click="emit('retry')"
      >
        {{ preparation === 'failed' ? 'Retry sky' : 'Restart sky' }}
      </button>
    </template>
    <template v-else-if="workIssue">
      <span role="alert">{{ workIssue }}</span>
      <button
        v-if="workAction"
        class="ui-primary"
        type="button"
        :aria-description="workIssue"
        @click="emit('work')"
      >
        {{ workAction }}
      </button>
    </template>
    <span v-else-if="navigating" role="status">Time navigation · Pause for meteors</span>
    <template v-else-if="waiting">
      <span class="spinner" aria-hidden="true"></span>
      <span role="status">{{
        timing === 'slow'
          ? 'The sky is taking longer than usual. Time is held.'
          : 'Preparing ' + model + ' sky…'
      }}</span>
    </template>
    <span v-else-if="message" role="status">{{ message }}</span>
    <template v-else-if="cometFailed">
      <span role="alert">Comet dust could not load. The rest of the sky is available.</span>
      <button type="button" class="ui-primary" @click="emit('retryComet')">Retry tail</button>
    </template>
  </div>
</template>
<style scoped>
.sky-status:has([role='alert']) {
  pointer-events: auto;
}
strong {
  display: flex;
  align-items: flex-start;
  gap: var(--space-1);
  font-weight: 600;
  color: var(--carbon-warning);
}
strong svg {
  margin-top: 1px;
  flex: none;
}
button {
  flex: none;
  max-width: 45%;
}
.spinner {
  border: 2px solid #ffffff26;
  border-top-color: var(--mint);
  border-radius: 50%;
  width: 14px;
  height: 14px;
  flex: none;
  animation: turn 1s linear infinite;
}
@keyframes turn {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: none;
  }
}
</style>
