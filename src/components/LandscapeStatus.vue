<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { landscapes } from '../landscapes/registry'
import { useLandscape } from '../observer/useLandscape'

const landscape = useLandscape()
const cancel = useTemplateRef('cancel')
onMounted(() => {
  // The pinned submit button has been replaced in the dialog.
  if (landscape.intent === 'setup' && document.activeElement === document.body)
    cancel.value?.focus({ preventScroll: true })
})
const target = computed(() => landscape.pending ?? landscape.failure)
defineEmits<{ cancel: []; retry: [] }>()
</script>

<template>
  <div class="change" v-if="target">
    <p v-if="landscape.failure" role="alert">
      <template v-if="landscape.qualityChange"
        >Could not change image quality. Kept the current panorama.</template
      >
      <template v-else
        >Could not load {{ landscapes[target].name }}. {{ landscapes[landscape.id].name }} is still
        active.</template
      >
      {{ landscape.failureHint }}
    </p>
    <p v-else role="status">
      {{
        landscape.qualityChange
          ? 'Changing image quality…'
          : 'Loading ' + landscapes[target].name + '…'
      }}<template v-if="landscape.phase === 'stalled'"> Retry now or keep waiting.</template
      ><template v-else-if="landscape.phase === 'slow'">
        This is taking longer than usual.</template
      >
    </p>
    <div class="options">
      <button
        v-if="landscape.failure || landscape.phase === 'stalled'"
        type="button"
        class="ui-button ui-primary"
        :aria-label="landscape.qualityChange ? 'Retry quality change' : 'Retry landscape'"
        @click="$emit('retry')"
      >
        Retry
      </button>
      <button
        type="button"
        class="ui-button"
        ref="cancel"
        :aria-label="landscape.qualityChange ? 'Cancel quality change' : 'Cancel landscape change'"
        @click="$emit('cancel')"
      >
        Cancel
      </button>
    </div>
  </div>
</template>
<style scoped>
.options {
  display: flex;
  gap: var(--space-2);
  margin-inline-start: auto;
}
.change {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}
p {
  flex: 1 1 145px;
  margin: 0;
  color: var(--secondary);
  line-height: 1.4;
  font-size: var(--size-note);
}
p[role='alert'] {
  color: var(--error);
}
button {
  min-height: var(--target);
}
</style>
