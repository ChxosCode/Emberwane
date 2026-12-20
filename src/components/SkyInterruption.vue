<script setup lang="ts">
import { computed, useId, useTemplateRef, watch } from 'vue'
import { LoaderCircle, RotateCcw, TriangleAlert } from '@lucide/vue'
import type { GraphicsStatus } from '../observer/useSkyLifecycle'
import type { GraphicsIssue } from '../renderer/skyAssets'
import type { CalculationPhase } from '../observer/calculationTiming'
import type { WorkspaceRequest } from '../observer/useWorkspaceModules'
import { interruptedDestination, type VisitOrigin } from '../observer/navigation'

const props = defineProps<{
  ready: boolean
  graphics: GraphicsStatus
  graphicsPhase: CalculationPhase
  terrainPending: boolean
  terrainFailed: boolean
  terrainPhase: CalculationPhase
  workspace: WorkspaceRequest | null
  origin: VisitOrigin | null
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
  'texture-limit': [
    'Landscape resolution unsupported',
    'This sky needs graphics hardware that supports textures at least 4,096 pixels wide. Try another device or browser.',
  ],
  allocation: [
    'Insufficient graphics memory',
    'Close other graphics-intensive tabs or reduce the window size, then retry.',
  ],
  shader: [
    'Sky shader failed',
    'This graphics device could not prepare the sky. Retry, or try another browser.',
  ],
  lost: ['Graphics interrupted', 'The graphics connection was lost. Try rebuilding the sky.'],
  horizon: [
    'Cannot read the horizon',
    'The landscape could not be verified for astronomical observation. Retry to check it again.',
  ],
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
const terrainActive = computed(() => props.terrainPending || props.terrainFailed)
const show = computed(
  () =>
    graphicsBusy.value ||
    terrainActive.value ||
    (props.workspace &&
      (props.workspace.failed ||
        props.workspacePhase === 'stalled' ||
        (!props.guided &&
          (props.workspacePhase === 'slow' || props.workspacePhase === 'working')))),
)
const phase = computed(() =>
  graphicsBusy.value
    ? props.graphicsPhase
    : terrainActive.value
      ? props.terrainPhase
      : props.workspacePhase,
)
const failure = computed(() =>
  graphicsBusy.value
    ? props.graphics.stage === 'failure'
    : terrainActive.value
      ? props.terrainFailed
      : props.workspace?.failed,
)
const repeated = computed(() => props.workspace?.failed && props.workspace.failures >= 2)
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
  if (props.terrainPending) return ['Preparing the horizon…']
  if (!props.workspace) return []
  return props.workspace.failed
    ? [
        'Could not open ' + props.workspace.name,
        repeated.value
          ? 'Your connection may be interrupted, or Emberwane may have been updated. Retry or return to your previous view.'
          : 'Check your connection, then retry or return to your previous view.',
      ]
    : ['Opening ' + props.workspace.name + '…']
})
const canRetry = computed(() => failure.value || phase.value === 'stalled')
const warnReload = computed(
  () =>
    props.ready && (graphicsBusy.value ? canRetry.value : !terrainActive.value && repeated.value),
)
const warning = useId()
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
  else if (terrainActive.value) emit('retryTerrain')
  else emit('retryWorkspace')
}
function back() {
  if (graphicsBusy.value) return
  if (terrainActive.value) emit('cancelTerrain')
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
      <button
        v-if="!graphicsBusy"
        @click="back"
        :aria-description="
          !terrainActive && workspace?.from === 'guided' ? origin?.summary : undefined
        "
      >
        {{
          terrainActive || !workspace ? 'Stay here' : interruptedDestination(workspace.from, origin)
        }}
      </button>
    </div>
    <div class="reload" v-if="warnReload">
      <p :id="warning">
        Reloading discards all experiments and unsaved changes from the active session. Saved skies
        and completed autosaves stay in My scenarios. Changes since the last autosave may be lost.
      </p>
      <button class="ui-danger" :aria-describedby="warning" @click="reload">
        Reload and discard work
      </button>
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
