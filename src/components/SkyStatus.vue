<script setup lang="ts">
import { computed } from 'vue'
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
}>()
const emit = defineEmits<{ retry: []; work: [] }>()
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
    v-if="interrupted || (!hidden && (navigating || waiting || message || workIssue))"
    class="sky-status ui-panel"
    :class="{ interrupted, inspecting }"
  >
    <template v-if="interrupted">
      <span role="alert">{{ reason }} Time is held.</span>
      <button
        v-if="!issue || !solverLimit(issue)"
        type="button"
        class="ui-button"
        @click="emit('retry')"
      >
        {{ preparation === 'failed' ? 'Retry sky' : 'Restart sky' }}
      </button>
    </template>
    <template v-else-if="workIssue">
      <span role="alert">{{ workIssue }}</span>
      <button
        v-if="workAction"
        class="ui-button"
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
    <span v-else role="status">{{ message }}</span>
  </div>
</template>
<style scoped>
.sky-status {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  top: calc(var(--top) + var(--icon-size) + 20px);
  width: max-content;
  max-width: min(400px, 90vw);
  padding: var(--space-2) var(--space-3);
  font-size: var(--size-body);
  line-height: 1.35;
  pointer-events: none;
  z-index: 8;
  background: var(--panel);
}
.interrupted {
  pointer-events: auto;
  border-color: var(--selection-line);
}
.sky-status button {
  pointer-events: auto;
  flex: none;
  min-height: var(--target);
  color: var(--action);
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
@media (max-width: 760px), (max-height: 600px) {
  .sky-status {
    top: calc(116px + env(safe-area-inset-top));
    font-size: var(--size-note);
  }
  .sky-status.inspecting {
    top: calc(60px + env(safe-area-inset-top));
  }
}
</style>
