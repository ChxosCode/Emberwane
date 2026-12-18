<script setup lang="ts">
import { computed } from 'vue'
import { spokenMeasurement } from '../observer/readingSummary'

const props = defineProps<{ text: string }>()
const spoken = computed(() => spokenMeasurement(props.text))
</script>
<template>
  <template v-if="spoken === text">{{ text }}</template>
  <template v-else>
    <span aria-hidden="true">{{ text }}</span>
    <span class="ui-sr-only">{{ spoken }}</span>
  </template>
</template>
