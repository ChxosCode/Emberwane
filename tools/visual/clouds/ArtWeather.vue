<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { Cloud, Crosshair, Dices, RotateCcw, Trash2, Undo2 } from '@lucide/vue'
import {
  editRegion,
  regionLimit,
  type Deck,
  type Region,
} from '../../../src/simulation/clouds/weather'
import type { useCloudStudy } from './study'
import {
  artPresets,
  artPreset,
  artRanges,
  artValues,
  regenerateArtWeather,
  setArtWeather,
  type ArtInput,
  type ArtPreset,
} from './artWeather'

const { study, tab = 'Weather' } = defineProps<{
  study: ReturnType<typeof useCloudStudy>
  tab?: 'Weather' | 'Regions' | 'Readings' | 'Lab' | null
}>()
const emit = defineEmits<{ place: [Deck, Region['kind'], number?] }>()
const s = study.settings
const config = computed(() => s.field!)
const values = computed(() => artValues(s))
const inputs = Object.keys(artRanges) as ArtInput[]
const inRange = computed(() =>
  inputs.every((k) => {
    const [, min, max] = artRanges[k]
    return values.value[k] >= min && values.value[k] <= max
  }),
)
const selected = ref(config.value.regions.at(-1)?.id)
const region = computed(() => config.value.regions.find((r) => r.id === selected.value))
const count = computed(() => config.value.regions.length)
const undo = shallowRef<readonly Region[]>()

watch(config, (w, prior) => {
  if (w.nextId > prior.nextId || !region.value) selected.value = w.regions.at(-1)?.id
  if (w.regions.length || w.low !== prior.low) undo.value = undefined
})

function description(key: ArtInput) {
  const n = values.value[key]
  if (key === 'coverage')
    return n === 0
      ? 'Clear'
      : n < 25
        ? 'Sparse'
        : n < 42
          ? 'Scattered'
          : n < 60
            ? 'Broken'
            : 'Heavy'
  return n + artRanges[key][4]
}

function changePreset(e: Event) {
  const key = (e.target as HTMLSelectElement).value as ArtPreset
  setArtWeather(s, artPresets[key], study.utcMs)
}
function change(key: ArtInput, e: Event) {
  setArtWeather(s, { [key]: (e.target as HTMLInputElement).valueAsNumber }, study.utcMs)
}
function alter(patch: Parameters<typeof editRegion>[2]) {
  if (region.value) s.field = editRegion(config.value, region.value.id, patch, study.utcMs)
}
function remove() {
  const w = config.value
  s.field = { ...w, regions: w.regions.filter((r) => r.id !== selected.value) }
}
function reset() {
  undo.value = config.value.regions
  s.field = { ...config.value, regions: [] }
}
function restore() {
  if (undo.value) s.field = { ...config.value, regions: undo.value }
  undo.value = undefined
}
</script>

<template>
  <template v-if="tab === 'Weather'">
    <label
      >Weather preset<select
        class="ui-field"
        aria-label="Weather preset"
        :value="artPreset(s)"
        @change="changePreset"
      >
        <option value="" disabled>{{ inRange ? 'Custom' : 'Diagnostic' }}</option>
        <option v-for="(p, key) in artPresets" :key="key" :value="key">{{ p.name }}</option>
      </select></label
    >
    <p v-if="!inRange">
      This test uses weather outside the everyday range. Choose a preset to adjust it.
    </p>
    <template v-else>
      <label v-for="key in inputs" :key="key" class="study-range">
        {{ artRanges[key][0] }}<span>{{ description(key) }}</span>
        <input
          type="range"
          :min="artRanges[key][1]"
          :max="artRanges[key][2]"
          :step="artRanges[key][3]"
          :value="values[key]"
          :aria-label="artRanges[key][0]"
          :aria-valuetext="
            key === 'coverage'
              ? description(key) + ' · ' + values[key] + ' of ' + artRanges[key][2]
              : description(key)
          "
          :style="{
            '--level':
              (100 * (values[key] - artRanges[key][1])) / (artRanges[key][2] - artRanges[key][1]) +
              '%',
          }"
          @input="change(key, $event)"
        />
      </label>
      <p>Wind travels toward the chosen heading. 0° is north and 90° is east.</p>
      <button
        type="button"
        class="ui-button"
        aria-label="Regenerate weather"
        @click="regenerateArtWeather(s)"
      >
        <Dices />Regenerate weather
      </button>
      <p role="status">
        Seed {{ config.seed
        }}<template v-if="count">
          · {{ count }} local {{ count === 1 ? 'edit stays' : 'edits stay' }} in place across seeds
          and presets.</template
        >
      </p>
    </template>
  </template>
  <template v-else-if="tab === 'Regions'">
    <div class="aim-row">
      <button
        class="carbon-button"
        :disabled="count >= regionLimit"
        @click="emit('place', 'low', 'cloud')"
      >
        <Cloud />Add cloud
      </button>
      <button
        class="carbon-button"
        :disabled="count >= regionLimit"
        @click="emit('place', 'low', 'clearing')"
      >
        <Crosshair />Clear a gap
      </button>
    </div>
    <p v-if="count >= regionLimit" role="status">
      All eight regions are in use. Remove one to place another.
    </p>
    <p v-else>
      Placed clouds stay visible in clear weather. Clearings take priority wherever they overlap
      clouds.
    </p>
    <label v-if="count"
      >Region · {{ count }} / {{ regionLimit }}
      <select class="ui-field" v-model="selected" aria-label="Selected region">
        <option v-for="r in config.regions" :key="r.id" :value="r.id">
          {{ r.kind === 'cloud' ? 'Cloud' : 'Clearing' }} {{ r.id }}
        </option>
      </select></label
    >
    <template v-if="region">
      <label class="study-range"
        >Radius<span>{{ region.radius.toFixed(2) }} km</span>
        <input
          type="range"
          aria-label="Radius"
          min="0.01"
          max="12"
          step="0.01"
          :value="region.radius"
          :aria-valuetext="region.radius.toFixed(2) + ' km'"
          :style="{ '--level': (100 * (region.radius - 0.01)) / 11.99 + '%' }"
          @input="alter({ radius: ($event.target as HTMLInputElement).valueAsNumber })"
        />
      </label>
      <label class="study-range"
        >Strength<span>{{ Math.round(region.strength * 100) }}%</span>
        <input
          type="range"
          aria-label="Strength"
          min="0"
          max="1"
          step="0.01"
          :value="region.strength"
          :aria-valuetext="Math.round(region.strength * 100) + '%'"
          :style="{ '--level': region.strength * 100 + '%' }"
          @input="alter({ strength: ($event.target as HTMLInputElement).valueAsNumber })"
        />
      </label>
      <label
        >Follow wind<input
          type="checkbox"
          :checked="region.drift"
          @change="alter({ drift: !region.drift })"
      /></label>
      <div class="aim-row">
        <button class="carbon-button" @click="emit('place', 'low', region.kind, region.id)">
          <Crosshair />Move region
        </button>
        <button class="carbon-button" @click="remove"><Trash2 />Remove</button>
      </div>
      <button class="ui-button" @click="reset"><RotateCcw /> Reset local edits</button>
    </template>
    <button class="ui-button" v-if="undo" @click="restore"><Undo2 />Undo reset</button>
  </template>
</template>
