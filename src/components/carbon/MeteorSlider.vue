<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Observer } from '../../observer/scenarioPreview'
import { activityLevels, brightnessLevels, fireballLevels } from '../../simulation/arrivals/streams'
import { labels, meteorAdjustment, sliderReading, type MeteorKey } from './adjustments'
const { app, field } = defineProps<{ app: Observer; field: MeteorKey }>()
const limits = computed(() =>
  field === 'activity'
    ? ([activityLevels[0], activityLevels.at(-1)!, 25] as const)
    : ([0, (field === 'brightness' ? brightnessLevels : fireballLevels).length - 1, 1] as const),
)
const applied = computed(() =>
  field === 'brightness'
    ? brightnessLevels.indexOf(app.adjustments.value.brightness)
    : app.adjustments.value[field],
)
const draft = ref<number>()
const value = computed(() => draft.value ?? applied.value)
const name = computed(() => (field === 'fireballs' ? 'Fireball frequency' : labels[field]))
watch(
  () => field,
  () => (draft.value = undefined),
)
function move(event: Event) {
  const n = (event.target as HTMLInputElement).valueAsNumber
  // Keep population changes atomic across a drag. Display gain is cheap and
  // leaves the population unchanged, so it can follow the pointer immediately.
  if (field === 'brightness') app.adjustMeteors(meteorAdjustment(field, n))
  else draft.value = n
}
function commit() {
  const n = draft.value
  draft.value = undefined
  if (n !== undefined && n !== applied.value) app.adjustMeteors(meteorAdjustment(field, n))
}
</script>
<template>
  <label class="meteor-range">
    <span>{{ name }}</span>
    <strong>{{ sliderReading(field, value) }}</strong>
    <input
      type="range"
      :aria-label="name"
      :min="limits[0]"
      :max="limits[1]"
      :step="limits[2]"
      :value="value"
      :aria-valuetext="sliderReading(field, value)"
      :style="{ '--level': ((value - limits[0]) / (limits[1] - limits[0])) * 100 + '%' }"
      @input="move"
      @change="commit"
      @blur="commit"
      @pointercancel="draft = undefined"
      @keydown.esc="draft = undefined"
    />
  </label>
</template>
<style scoped>
.meteor-range {
  display: grid;
  flex: 1;
  min-width: 0;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 3px 8px;
  font-size: 13px;
  font-weight: 530;
}
.meteor-range strong {
  font-weight: 570;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
input[type='range'] {
  width: 100%;
  min-width: 0;
  margin: 0;
  grid-column: 1/-1;
  height: 30px;
}
@media (pointer: coarse) {
  input[type='range'] {
    height: 38px;
  }
}
</style>
