<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ label: string }>()
const id = useId()
</script>

<template>
  <button
    type="button"
    class="restore ui-button"
    aria-label="Restore last experiment"
    :aria-describedby="id"
  >
    Restore last experiment
    <small :id="id">{{ label }}</small>
  </button>
</template>

<style scoped>
.restore {
  width: 100%;
  flex-direction: column;
  gap: 2px;
  min-height: var(--target);
  margin-bottom: var(--space-2);
  padding: var(--space-2);
  color: var(--mint);
  background: var(--selected);
  white-space: normal;
}
small {
  color: var(--secondary);
  font-size: var(--size-note);
  font-weight: 400;
  text-wrap: balance;
  font-variant-numeric: tabular-nums;
}
</style>
