<script setup lang="ts">
import { computed } from 'vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import { useTrainWind, windNames, windProfileLabel } from '../observer/trainWind'
import { windProfiles } from '../simulation/trains'

const { inspection } = defineProps<{ inspection: FlightInspection }>()
const label = computed(() => windProfileLabel(inspection.trainSettings.wind))
const { replace } = useTrainWind()
function choose(key: keyof typeof windProfiles) {
  replace(() => inspection.editTrain({ wind: windProfiles[key] }))
}
</script>

<template>
  <div class="presets ui-segments" role="group" aria-label="Train wind profile">
    <button
      v-for="(name, key) in windNames"
      :key="key"
      :aria-pressed="label === name"
      @click="choose(key)"
    >
      {{ name }}
    </button>
  </div>
</template>
