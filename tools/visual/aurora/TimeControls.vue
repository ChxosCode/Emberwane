<script setup lang="ts">
import { SkipBack } from '@lucide/vue'
import { speeds } from './transport'

defineProps<{ rate: number; replaying: boolean }>()
defineEmits<{ rate: [number]; start: []; ahead: [] }>()
</script>

<template>
  <div class="study-time-controls">
    <button title="Return to start (Home)" aria-label="Return to start" @click="$emit('start')">
      <SkipBack />
    </button>
    <select
      class="ui-field"
      title="Playback speed"
      aria-label="Playback speed"
      :value="rate"
      :disabled="replaying"
      @change="$emit('rate', Number(($event.target as HTMLSelectElement).value))"
    >
      <option v-for="speed in speeds" :key="speed" :value="speed">{{ speed }}×</option>
    </select>
    <button
      title="Forward 10 minutes (Shift + L)"
      aria-label="Forward 10 minutes"
      @click="$emit('ahead')"
    >
      +10 min
    </button>
  </div>
</template>
