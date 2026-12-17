<script setup lang="ts">
import { X } from '@lucide/vue'

defineProps<{ label: string }>()
</script>

<template>
  <button type="button" class="ui-icon" :aria-label="label">
    <X :size="16" aria-hidden="true" />
  </button>
</template>
