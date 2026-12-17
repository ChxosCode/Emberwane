<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { LoaderCircle, RotateCcw, TriangleAlert } from '@lucide/vue'
import type { GraphicsStatus } from '../observer/useSkyLifecycle'
import type { GraphicsIssue } from '../renderer/skyAssets'
import type { CalculationPhase } from '../observer/calculationTiming'

const props = defineProps<{
  ready: boolean
  graphics: GraphicsStatus
  graphicsPhase: CalculationPhase
  terrainFailed: boolean
  workspace: 'Flight' | 'Train' | 'Recovery' | null
  workspaceFailed: boolean
  workspacePhase: CalculationPhase
  guided: boolean
}>()
const emit = defineEmits<{
  retryGraphics: []
  retryTerrain: []
  cancelTerrain: []
  retryWorkspace: []
  leaveWorkspace: []
}>()
const diagnoses: Record<GraphicsIssue, readonly [string, string]> = {
  catalog: [
    'Star catalog unavailable',
    'The star catalog could not be loaded or read. Check your connection and try again.',
  ],
  landscape: [
    'Landscape unavailable',
    'The landscape panorama could not be loaded. Check your connection and try again.',
  ],
  webgl: [
    'WebGL 2 unavailable',
    'This sky needs a browser and graphics hardware that support WebGL 2. Check hardware acceleration or try another browser.',
  ],
  renderer: [
    'Graphics initialization failed',
    'The sky renderer could not start. Close other graphics-intensive tabs and try again.',
  ],
  draw: ['The sky could not be drawn', 'Graphics rendering stopped. Try rebuilding the sky.'],
}
const stages = {
  assets: 'Loading stars and landscape…',
  renderer: 'Preparing graphics…',
  drawing: 'Drawing the sky…',
  lost: 'Graphics interrupted',
}
const graphicsBusy = computed(() => props.graphics.stage !== 'ready')
const show = computed(
  () =>
    graphicsBusy.value ||
    props.terrainFailed ||
    (props.workspace &&
      (props.workspaceFailed ||
        props.workspacePhase === 'stalled' ||
        (!props.guided &&
          (props.workspacePhase === 'slow' || props.workspacePhase === 'working')))),
)
const phase = computed(() => (graphicsBusy.value ? props.graphicsPhase : props.workspacePhase))
const failure = computed(() =>
  graphicsBusy.value
    ? props.graphics.stage === 'failure'
    : props.terrainFailed || props.workspaceFailed,
)
const message = computed(() => {
  const status = props.graphics
  if (status.stage === 'failure') return diagnoses[status.issue]
  if (status.stage === 'lost')
    return [stages.lost, 'Your sky is paused. We’ll redraw it when graphics are available again.']
  if (status.stage !== 'ready') return [stages[status.stage]]
  if (props.terrainFailed)
    return [
      'Cannot read the horizon',
      'The landscape could not be checked for blocked views. Your current sky is unchanged.',
    ]
  return props.workspaceFailed
    ? [
        'Could not open ' + props.workspace,
        'Check your connection, then retry or return to your previous view.',
      ]
    : ['Opening ' + props.workspace + '…']
})
const canRetry = computed(() => failure.value || phase.value === 'stalled')
const modal = useTemplateRef('modal')
watch(
  [show, modal],
  ([visible, element]) => {
    if (visible && !element?.open) element?.showModal()
    else if (!visible) element?.close()
  },
  { flush: 'post' },
)
function retry() {
  if (graphicsBusy.value) emit('retryGraphics')
  else if (props.terrainFailed) emit('retryTerrain')
  else emit('retryWorkspace')
}
function back() {
  if (graphicsBusy.value) return
  if (props.terrainFailed) emit('cancelTerrain')
  else emit('leaveWorkspace')
}
function reload() {
  window.location.reload()
}
</script>

<template>
  <dialog
    ref="modal"
    aria-labelledby="interruption-title"
    data-interruption
    :class="{ graphics: graphicsBusy }"
    class="ui-controls"
    @cancel.prevent="back"
  >
    <div :role="failure || graphics.stage === 'lost' ? 'alert' : 'status'">
      <h2 class="ui-heading" id="interruption-title">
        <TriangleAlert v-if="failure" class="warn" :size="20" />
        <LoaderCircle v-else-if="phase !== 'pending'" class="busy" :size="20" />
        {{ message[0] }}
      </h2>
      <p v-if="message[1]">{{ message[1] }}</p>
      <p v-if="phase === 'slow'">This is taking longer than usual.</p>
      <p v-if="phase === 'stalled'">Still waiting for a response. You can keep waiting or retry.</p>
    </div>
    <div class="actions" v-if="canRetry || !graphicsBusy">
      <button class="ui-primary" v-if="canRetry" @click="retry">
        <RotateCcw :size="16" />Retry
      </button>
      <button v-if="!graphicsBusy" @click="back">
        {{
          terrainFailed
            ? 'Stay here'
            : workspace === 'Flight'
              ? 'Return to observation'
              : 'Back to flight'
        }}
      </button>
    </div>
    <div class="reload" v-if="ready && graphicsBusy && canRetry">
      <p>Reloading the page discards all experiments, settings and saved work in this session.</p>
      <button class="ui-danger" @click="reload">Reload and discard work</button>
    </div>
  </dialog>
</template>

<style scoped>
/* The lost WebGL canvas can turn bright white until restoration. */
dialog.graphics::backdrop {
  background: var(--background);
  backdrop-filter: none;
}
dialog {
  width: min(390px, 94vw);
  max-height: var(--available-height, 94dvh);
  overflow: auto;
  padding: var(--space-5);
  pointer-events: auto;
}
h2 {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
}
h2 svg {
  flex: none;
}
.warn {
  color: var(--action);
}
.busy {
  color: var(--mint);
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .busy {
    animation: none;
  }
}
p {
  margin: var(--space-2) 0 0;
}
.actions,
.reload {
  margin-top: var(--space-4);
  display: flex;
  gap: var(--space-2);
  flex-wrap: wrap;
}
button {
  flex: 1 0 auto;
  min-height: var(--target);
}
.reload {
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
.reload p {
  font-size: var(--size-note);
}
</style>
