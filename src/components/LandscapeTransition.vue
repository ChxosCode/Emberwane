<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useLandscape } from '../observer/useLandscape'
import { landscapes } from '../landscapes/registry'
import LandscapeStatus from './LandscapeStatus.vue'

const props = defineProps<{ hidden: boolean; graphicsReady: boolean }>()
const scene = useLandscape()
const dialog = useTemplateRef('dialog')
const requested = computed(() => scene.failure ?? scene.pending)
const visible = computed(
  () =>
    !!requested.value &&
    props.graphicsReady &&
    scene.intent !== 'setup' &&
    (scene.intent === 'navigation' || props.hidden || !scene.selectorVisible),
)
const pageChange = computed(() => scene.intent === 'navigation')
const name = computed(() => (requested.value ? landscapes[requested.value].name : ''))
const retry = computed(() => scene.failure || scene.phase === 'stalled')
// A pending return/bookmark must be cancelled before other actions can
// supersede it. In-panel edits instead keep the panorama interactive.
watch(
  [visible, pageChange, dialog],
  ([show, modal, element]) => {
    if (show && modal) {
      if (!element?.open) element?.showModal()
    } else element?.close()
  },
  { flush: 'post' },
)
</script>
<template>
  <dialog
    v-if="pageChange"
    ref="dialog"
    class="landscape-loading ui-controls"
    aria-label="Landscape change"
    @cancel.prevent="scene.cancel"
  >
    <template v-if="visible">
      <h2 class="ui-heading">
        {{ scene.failure ? 'Could not load ' + name : 'Opening ' + name + '…' }}
      </h2>
      <p v-if="scene.failure" role="alert">
        {{ scene.failureHint }} Your previous landscape and observation are still available.
      </p>
      <p v-else role="status">
        {{
          scene.phase === 'stalled'
            ? 'No progress for 30 seconds. You can retry or keep waiting.'
            : scene.phase === 'slow'
              ? 'This landscape is taking longer than usual.'
              : 'Preparing the panorama and checking the horizon.'
        }}
      </p>
      <div class="actions">
        <button autofocus aria-label="Cancel landscape change" @click="scene.cancel">Cancel</button>
        <button v-if="retry" class="ui-primary" aria-label="Retry landscape" @click="scene.retry">
          Retry
        </button>
      </div>
    </template>
  </dialog>
  <div
    v-else-if="visible && scene.phase !== 'pending'"
    class="landscape-notice ui-panel ui-controls"
  >
    <LandscapeStatus @retry="scene.retry" @cancel="scene.cancel" />
  </div>
</template>
<style scoped>
.landscape-loading {
  width: min(94vw, 380px);
  padding: var(--space-5);
}
.landscape-loading h2 {
  margin: 0;
}
.landscape-loading p {
  color: var(--secondary);
  line-height: 1.45;
  font-size: var(--size-body);
  margin: var(--space-3) 0 var(--space-4);
}
.actions,
.landscape-notice {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  justify-content: flex-end;
}
.landscape-notice {
  position: fixed;
  top: calc(var(--top) + var(--icon-size) + 14px);
  left: 50%;
  transform: translateX(-50%);
  padding: var(--space-2) var(--space-3);
  width: max-content;
  max-width: min(94vw, 425px);
  font-size: var(--size-body);
  z-index: 9;
}
.landscape-loading button,
.landscape-notice button {
  min-height: var(--target);
}
</style>
