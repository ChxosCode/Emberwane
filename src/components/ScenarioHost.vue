<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Scenario, ScenarioOpening } from '../scenarios'
import type { CompositionRequest } from '../observer/compositionAccess'
import type { ScenarioLibraryController } from '../observer/libraryTypes'
import type { Observer } from '../observer/scenarioPreview'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import type { OpeningSession } from '../observer/openingSession'
import type ScenarioPanel from './ScenarioPanel.vue'
const { app, library } = defineProps<{ app: Observer; library: ScenarioLibraryController }>()
defineEmits<{ settings: []; aurora: [] }>()
const dialog = useTemplateRef('dialog')
const panel = useTemplateRef<InstanceType<typeof ScenarioPanel>>('panel')
const module = shallowRef<typeof ScenarioPanel>()
const issue = ref('')
const rail = useCarbonWorkspace()
const parked = shallowRef<OpeningSession | null>(null)
function saveDraft(draft: OpeningSession | null) {
  parked.value = draft
  rail.drafts.edit = !!draft
  rail.dirty.edit = !!draft?.changed
}
watch(
  () => rail.resetToken,
  () => saveDraft(null),
)
const active = shallowRef<{
  sky: Scenario
  current: ScenarioOpening
  request: CompositionRequest
}>()
let request: CompositionRequest = {}
function close() {
  if (!dialog.value?.open) return
  panel.value?.stop()
  dialog.value.close()
  active.value = undefined
  if ('file' in request) app.thumbnails.clear()
  request = {}
  app.holdComposition(false)
}
async function load() {
  issue.value = ''
  const source = app.captureScenario()
  const live = app.captureScenario(null)
  if (!source.ok || !live.ok || app.scenery.pending || !app.terrain.value) {
    issue.value = 'Finish the sky change before composing.'
    return
  }
  active.value = {
    sky: 'file' in request ? request.file : source.scenario,
    current: live.scenario.opening,
    request,
  }
  if (!module.value) {
    try {
      module.value = (await import('./ScenarioPanel.vue')).default
    } catch {
      issue.value = 'The scenario controls could not load. Your sky is unchanged.'
    }
  }
}
function show(next: CompositionRequest = {}) {
  if (!dialog.value || dialog.value.open || app.inspection.inspecting) return
  if ('file' in next) app.thumbnails.clear()
  request = next
  app.holdComposition(true)
  dialog.value.showModal()
  void load()
}
watch(
  () => app.graphics.value.stage,
  (stage) => {
    if (stage !== 'ready') {
      panel.value?.captureDraft()
      close()
    }
  },
  { flush: 'sync' },
)
watch(app.observationRevision, close, { flush: 'sync' })
onBeforeUnmount(close)
defineExpose({ show })
</script>
<template>
  <dialog
    ref="dialog"
    class="compose-host carbon-surface carbon-dialog"
    :aria-label="active && 'file' in active.request ? 'Preview shared observation' : 'Scenario'"
    :class="{ loaded: active && module }"
    @cancel.prevent="panel ? panel.escape() : rail.protectDrafts(close)"
  >
    <component
      v-if="active && module"
      :is="module"
      ref="panel"
      :app="app"
      :library="library"
      v-bind="active"
      :parked="parked"
      @draft="saveDraft"
      @close="close"
      @settings="$emit('settings')"
      @aurora="$emit('aurora')"
    />
    <div v-else class="fallback">
      <p v-if="issue" role="alert">{{ issue }}</p>
      <p v-else role="status">Preparing scenario…</p>
      <button class="ui-button" @click="rail.protectDrafts(close)">Cancel</button>
      <button v-if="issue" class="ui-button" @click="load">Retry</button>
    </div>
  </dialog>
</template>
<style scoped>
.compose-host.loaded {
  --enter-offset: 0 0;
  inset: var(--visible-top) 0 auto;
  width: 100%;
  height: var(--available-height);
  max-width: none;
  max-height: none;
  background: transparent;
  border: 0;
  border-radius: 0;
  margin: 0;
  overflow: hidden;
  box-shadow: none;
}
.compose-host.loaded::backdrop {
  background: transparent;
  backdrop-filter: none;
}
.fallback {
  padding: var(--space-4);
}
.fallback button {
  padding-inline: var(--space-3);
}
/* The review dialog stays mounted below the preview to retain every field. */
:global(main:has(.compose-host.loaded[open]) > :not(canvas, .compose-host, .confirmation)) {
  visibility: hidden;
}
:global(main:has(.compose-host.loaded[open]) .hud dialog[open]) {
  opacity: 0;
  pointer-events: none;
}
:global(main:has(.compose-host.loaded[open]) .hud dialog::backdrop) {
  background: transparent;
  backdrop-filter: none;
}
</style>
