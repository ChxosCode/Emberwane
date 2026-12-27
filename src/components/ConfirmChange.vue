<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { TriangleAlert } from '@lucide/vue'
import type { Confirmation } from '../observer/workProtection'
const props = defineProps<{ prompt: Confirmation | null }>()
const emit = defineEmits<{ resolve: [accept: boolean] }>()
const dialog = useTemplateRef('dialog')
watch(
  () => props.prompt,
  (prompt) => {
    if (prompt) dialog.value?.showModal()
    else dialog.value?.close()
  },
  { flush: 'post' },
)
function choose(accept: boolean) {
  // Restore native focus before the action can replace the workspace.
  dialog.value?.close()
  emit('resolve', accept)
}
</script>
<template>
  <dialog
    ref="dialog"
    class="confirmation carbon-surface carbon-prompt ui-controls"
    aria-labelledby="confirm-title"
    aria-describedby="confirm-detail"
    @cancel.prevent="choose(false)"
    @click.self="choose(false)"
  >
    <div v-if="prompt">
      <div class="warning ui-scroll" role="group" aria-labelledby="confirm-title" tabindex="0">
        <h2 id="confirm-title" class="ui-heading">
          <TriangleAlert :size="17" aria-hidden="true" />{{ prompt.title }}
        </h2>
        <p id="confirm-detail">{{ prompt.detail }}</p>
      </div>
      <footer>
        <button class="ui-primary" autofocus @click="choose(false)">
          {{ prompt.cancel ?? 'Cancel' }}
        </button>
        <button @click="choose(true)">{{ prompt.action }}</button>
      </footer>
    </div>
  </dialog>
</template>
<style scoped>
.confirmation {
  width: min(94vw, 390px);
  padding: 0;
}
.confirmation > div {
  padding: var(--space-5);
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: var(--space-5);
  max-height: calc(var(--dialog-limit) - 2px);
}
/* Autofocusing Cancel must not scroll the warning past its heading. */
.warning {
  overflow: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  padding-inline: var(--space-1);
  margin-inline: calc(-1 * var(--space-1));
}
p {
  color: var(--secondary);
  font-size: var(--size-body);
  line-height: 1.5;
  margin-block: var(--space-3) 0;
}
.confirmation footer {
  position: static;
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  flex-wrap: wrap;
}
@media (max-height: 360px) and (max-width: 450px) {
  .confirmation > div {
    padding: var(--space-3);
    gap: var(--space-2);
  }
  .confirmation footer {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
  }
}
</style>
