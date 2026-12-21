<script setup lang="ts">
import { inject, shallowRef, ref, watch, useTemplateRef } from 'vue'
import { meteorActionsKey } from '../observer/meteorActions'
import type { FlightInspection } from '../observer/useFlightInspection'
defineProps<{ inspection: FlightInspection }>()
const actions = inject(meteorActionsKey)!
const dialog = useTemplateRef('dialog')
const review = shallowRef<(typeof import('./MeteorDialog.vue'))['default']>()
const failed = ref(false)
async function load() {
  failed.value = false
  try {
    const component = await import('./MeteorDialog.vue')
    if (!component.default) throw Error('Missing meteor dialog')
    review.value = component.default
  } catch {
    failed.value = true
  }
}
watch(
  () => actions.state.page,
  (page) => {
    if (!page) dialog.value?.close()
    else if (!dialog.value?.open) {
      dialog.value?.showModal()
      if (!review.value) void load()
    }
  },
  { flush: 'post' },
)
</script>
<template>
  <dialog
    ref="dialog"
    class="meteor-dialog ui-controls"
    aria-labelledby="meteor-title"
    @cancel.prevent="actions.cancel"
    @click.self="actions.close"
  >
    <component :is="review" v-if="review && actions.state.page" :inspection="inspection" />
    <div v-else-if="actions.state.page" class="load">
      <p id="meteor-title" role="status">
        {{
          failed
            ? 'The meteor controls could not load. Your sky is unchanged.'
            : 'Loading meteor controls…'
        }}
      </p>
      <button class="ui-button" @click="actions.close">Cancel</button>
      <button v-if="failed" class="ui-primary" @click="load">Retry</button>
    </div>
  </dialog>
</template>
<style scoped>
.meteor-dialog {
  width: min(94vw, 460px);
  padding: 0;
  pointer-events: auto;
}
.load {
  padding: var(--space-4);
}
.load button {
  padding-inline: var(--space-3);
  margin-right: var(--space-2);
}
</style>
