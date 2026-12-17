<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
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
    class="confirmation ui-controls"
    aria-labelledby="confirm-title"
    aria-describedby="confirm-detail"
    @cancel.prevent="choose(false)"
    @click.self="choose(false)"
  >
    <div v-if="prompt">
      <h2 id="confirm-title" class="ui-heading">{{ prompt.title }}</h2>
      <p id="confirm-detail">{{ prompt.detail }}</p>
      <footer>
        <button autofocus @click="choose(false)">Cancel</button>
        <button class="ui-danger" @click="choose(true)">{{ prompt.action }}</button>
      </footer>
    </div>
  </dialog>
</template>
<style scoped>
.confirmation {
  width: min(94vw, 390px);
  max-height: min(94dvh, var(--available-height, 100dvh));
  padding: 0;
  pointer-events: auto;
  overscroll-behavior: contain;
}
.confirmation > div {
  padding: var(--space-5);
}
h2 {
  margin: 0;
}
p {
  color: var(--secondary);
  font-size: var(--size-body);
  line-height: 1.5;
  margin-block: var(--space-3) var(--space-5);
}
.confirmation footer {
  position: static;
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  flex-wrap: wrap;
}
button {
  min-height: var(--target);
  padding-inline: var(--space-3);
}
</style>
