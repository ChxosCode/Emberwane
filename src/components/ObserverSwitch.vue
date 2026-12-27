<script setup lang="ts">
import type { RecoverySlot } from '../observer/useRecovery'
defineProps<{ slotId: RecoverySlot }>()
const emit = defineEmits<{ switch: [slot: RecoverySlot] }>()
const slots = ['A', 'B'] as const
</script>

<template>
  <div class="observer-switch" role="group" aria-label="Observer comparison">
    <button
      v-for="slot in slots"
      :key="slot"
      type="button"
      :aria-label="'Observer ' + slot"
      :aria-pressed="slotId === slot"
      @click="emit('switch', slot)"
    >
      {{ slot }}
    </button>
  </div>
</template>

<style scoped>
.observer-switch {
  display: flex;
  gap: 3px;
  padding: 3px;
  background: var(--carbon-deep);
  border-radius: 5px;
}
.observer-switch button {
  pointer-events: auto;
  border-radius: var(--carbon-control);
  width: 33px;
  min-height: 32px;
  font-weight: 600;
}
.observer-switch button:enabled:hover {
  background: var(--carbon-selected);
}
.carbon-study .observer-switch button:enabled[aria-pressed='true'] {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
@media (max-width: 760px), (max-height: 600px) {
  .observer-switch button {
    width: 36px;
    min-height: 34px;
  }
}
</style>
