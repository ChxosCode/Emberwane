<script setup lang="ts">
import { Pin } from '@lucide/vue'
import { research } from '../exploration/research'

defineProps<{ name: string; disabled?: boolean }>()
defineEmits<{ pin: [] }>()
</script>

<template>
  <slot v-if="research || !name" />
  <div v-else class="pin-range">
    <slot />
    <button
      type="button"
      class="carbon-icon"
      :aria-label="'Pin ' + name"
      :title="'Pin ' + name"
      :disabled="disabled"
      @click="$emit('pin')"
    >
      <Pin :size="15" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.pin-range {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.pin-range :slotted(label) {
  flex: 1;
  min-width: 0;
}
.pin-range button {
  flex: none;
  background: var(--carbon-field);
}
</style>
