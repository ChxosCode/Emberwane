<script setup lang="ts">
import { ref } from 'vue'
import { civil } from '../../../src/exploration/civil'
import type { Destination } from '../../../src/exploration/places'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import { locations, coordinates } from './scenes'
import { inRange } from '../../../src/exploration/civil'

const props = defineProps<{ site: Destination; utc: number }>()
const emit = defineEmits<{ apply: [site: Destination, utc: number] }>()
const time = ref(new Date(props.utc).toISOString().slice(0, 19))
const location = ref({ ...props.site.site })
const error = ref('')
function apply() {
  const at = Date.parse(time.value + 'Z')
  if (!inRange(at)) {
    error.value = 'Choose a UTC date from 1900 through 2100.'
    return
  }
  try {
    const { latitudeDeg, longitudeDeg, elevationM } = location.value
    const dest = locations.find(
      (d) =>
        d.site.latitudeDeg === latitudeDeg &&
        d.site.longitudeDeg === longitudeDeg &&
        d.site.elevationM === elevationM,
    )
    emit('apply', dest ?? coordinates(latitudeDeg, longitudeDeg, elevationM), at)
  } catch {
    error.value = 'Check the coordinates and elevation.'
  }
}
function alt(d: Destination) {
  const lunar = lunarAt(observeAt({ site: d.site, epochUtcMs: props.utc }, 0))
  return lunar.altitudeDeg.toFixed(1) + '°'
}
</script>
<template>
  <p>Move to the same instant. Altitudes describe the Moon’s center above a level horizon.</p>
  <div class="site-grid">
    <button
      v-for="d in locations"
      :key="d.place.name"
      class="carbon-button"
      :aria-label="d.place.name"
      :aria-pressed="site.place.name === d.place.name"
      @click="emit('apply', d, utc)"
    >
      <b>{{ d.place.name }}</b><small
        >{{ civil(utc, d.place.zone).clock.slice(0, 5) }} · {{ alt(d) }}</small
      >
    </button>
  </div>
  <form @submit.prevent="apply">
    <h3>Custom observation</h3>
    <label
      >UTC date and time<input
        v-model="time"
        type="datetime-local"
        required
        step="1"
        min="1900-01-01T00:00:00"
        max="2100-12-31T23:59:59"
    /></label>
    <div class="coord">
      <label
        >Latitude °<input
          type="number"
          required
          step="any"
          min="-90"
          max="90"
          v-model.number="location.latitudeDeg"
      /></label>
      <label
        >Longitude °<input
          type="number"
          required
          step="any"
          min="-180"
          max="180"
          v-model.number="location.longitudeDeg"
      /></label>
    </div>
    <label
      >Elevation (m)<input
        type="number"
        step="any"
        required
        min="-500"
        max="10000"
        v-model.number="location.elevationM"
    /></label>
    <small>West and south are negative. A date outside an eclipse opens an ordinary sky.</small>
    <p class="warn" v-if="error" role="alert">{{ error }}</p>
    <button class="carbon-primary">Open observation</button>
  </form>
</template>
