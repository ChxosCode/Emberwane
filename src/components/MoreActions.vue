<script setup lang="ts">
import { ref } from 'vue'
import PanelClose from './PanelClose.vue'

const dialog = ref<HTMLDialogElement | null>(null)

function close() {
  dialog.value?.close()
}

// Close before dispatching an action so native dialog focus returns to More
// before an action opens another dialog, starts a study or hides the interface.
function activate(event: MouseEvent) {
  const button = event.target instanceof Element && event.target.closest('button')
  if (
    button &&
    !button.matches(':disabled') &&
    (button.closest('.jumps') ||
      !button.matches('[aria-pressed], [aria-expanded], #more-camera .ui-icon'))
  )
    close()
}

defineExpose({ show: () => dialog.value?.showModal(), close })
</script>
<template>
  <dialog ref="dialog" aria-labelledby="more-title" @click.self="close" @click.capture="activate">
    <div class="heading">
      <h2 id="more-title">More actions</h2>
      <PanelClose label="Close more actions" @click="close" />
    </div>
    <div class="actions ui-controls">
      <div id="more-playback" class="ui-controls"></div>
      <div id="more-camera" class="ui-controls"></div>
      <div id="more-exits"></div>
      <div id="more-display"></div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(380px, 94vw);
  padding-inline: var(--space-4);
  overflow: auto;
  overscroll-behavior: contain;
  max-height: 94dvh;
  scroll-padding-top: 64px;
  pointer-events: auto;
}
.heading {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) 0;
  background: var(--panel);
}
h2 {
  margin-bottom: 0;
}
.heading button,
.actions :deep(button),
.actions :deep(select) {
  min-height: var(--target);
}
.heading button {
  width: var(--target);
}
.actions {
  display: grid;
  gap: var(--space-3);
  padding-bottom: var(--space-4);
}
#more-playback:not(:has(button, select, input)),
#more-camera:not(:has(button, select, input)),
#more-exits:not(:has(button)) {
  display: none;
}
.actions > div {
  display: grid;
  gap: var(--space-1);
}
:is(#more-display, #more-exits) :deep(button) {
  gap: var(--space-3);
  padding-inline: var(--space-3);
  justify-content: flex-start;
}
:is(#more-display, #more-exits) :deep(svg) {
  width: 18px;
  height: 18px;
  color: var(--mint);
}
#more-exits :deep([aria-label='Leave example'] svg) {
  color: var(--action-hover);
}
</style>
