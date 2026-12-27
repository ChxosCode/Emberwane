<script setup lang="ts">
import { Check } from '@lucide/vue'
defineProps<{ message: string }>()
</script>

<template>
  <!-- The active workspace owns one flyout. Keep the confirmation beside its
       chart, outside long or folded forms, without moving keyboard focus. -->
  <Teleport defer to="#study-feedback">
    <div v-if="message" role="status" class="study-feedback">
      <Check aria-hidden="true" :size="15" />{{ message }}
    </div>
  </Teleport>
</template>

<style scoped>
.study-feedback {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--carbon-text);
  padding: 6px 12px;
  border-top: 1px solid var(--carbon-line);
  font-size: var(--size-note);
  line-height: 1.35;
}
svg {
  color: var(--mint);
  flex: none;
}
</style>
