<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw } from '@lucide/vue'
import { normalAir, airProfile, type AirControls } from '../../../src/simulation/optics/profile'
import { site } from './scenes'
import type { useCloudStudy } from './study'
import { lightingStudy, reconstructionStudy } from './weather'
const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const settings = study.settings
const fields: readonly [keyof AirControls, string, number, number, number, string][] = [
  ['molecules', 'Molecular scattering', 0, 2, 0.05, '×'],
  ['aerosols', 'Aerosol amount', 0, 3, 0.05, '×'],
  ['directionality', 'Forward scattering', 0, 0.85, 0.01, ''],
  ['aerosolHeight', 'Aerosol height', 0.5, 3, 0.05, ' km'],
  ['albedo', 'Aerosol absorption', 0, 1, 0.01, ''],
  ['ozone', 'Ozone absorption', 0, 3, 0.05, '×'],
  ['ground', 'Ground reflectance', 0, 0.85, 0.01, ''],
]
const k = computed(() => airProfile(0.2, site(study.scene).elevationM, settings.air).extinction)
function value(key: keyof AirControls) {
  return key === 'albedo' ? Number((1 - settings.air.albedo).toFixed(2)) : settings.air[key]
}
function edit(key: keyof AirControls, event: Event) {
  const x = (event.target as HTMLInputElement).valueAsNumber
  settings.air = { ...settings.air, [key]: key === 'albedo' ? 1 - x : x }
}
</script>
<template>
  <p v-if="reconstructionStudy">
    Both views use the same air. Choose how it appears in front of clouds under Light. Meteor
    readings keep 0.20 mag per air mass.
  </p>
  <p v-else-if="lightingStudy">
    Both views use the same clear sky. Change how the air in front of the clouds is drawn in
    Atmosphere or Combined. Meteor readings keep 0.20 mag per air mass.
  </p>
  <p v-else-if="settings.field">
    These settings affect the Phase B atmosphere in all four views. Meteor readings use the original
    0.20 mag per air mass.
  </p>
  <p v-else>
    Compare Original, Phase A and Phase B without clouds. Only B uses the controls below. Your saved
    skies stay unchanged.
  </p>
  <p
    v-if="!settings.field && settings.method !== 'B' && !(settings.split && settings.other === 'B')"
    class="seed-warning"
  >
    Select B to see your edits.
  </p>
  <template v-if="settings.field">
    <label
      >Sunlight<input
        type="checkbox"
        :checked="study.sunlight"
        @change="study.setSource('sunlight', !study.sunlight)"
    /></label>
    <label
      >Moonlight<input
        type="checkbox"
        :checked="study.moonlight"
        @change="study.setSource('moonlight', !study.moonlight)"
    /></label>
  </template>
  <dl class="ui-readings">
    <dt>Phase B · effective extinction</dt>
    <dd>{{ k.toFixed(3) }} mag/airmass</dd>
  </dl>
  <label v-for="[key, name, min, max, step, unit] in fields" :key="key" class="study-range">
    {{ name }}<span>{{ value(key) }}{{ unit }}</span>
    <input
      type="range"
      :aria-label="name"
      :min="min"
      :max="max"
      :step="step"
      :value="value(key)"
      :aria-valuetext="value(key) + unit"
      :style="{ '--level': (100 * (value(key) - min)) / (max - min) + '%' }"
      @input="edit(key, $event)"
    />
  </label>
  <button class="ui-button" @click="settings.air = { ...normalAir }">
    <RotateCcw />Restore reference air
  </button>
</template>
