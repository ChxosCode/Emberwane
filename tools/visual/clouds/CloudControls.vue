<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import {
  adaptiveStudy,
  diagnostics,
  integratedStudy,
  lightingStudy,
  morphologyStudy,
  optimizationStudy,
  spatialStudy,
  temporalStudy,
  selectMethod,
} from './weather'
import { useProfileReview } from './profileReview'
import ProfileControls from './ProfileControls.vue'
import SpatialControls from './SpatialControls.vue'
import TemporalControls from './TemporalControls.vue'
import OptimizationControls from './OptimizationControls.vue'
import SamplingControls from './SamplingControls.vue'
import LightControls from './LightControls.vue'
import ShapeControls from './ShapeControls.vue'
import LabControls from './LabControls.vue'
import { Cloud, Crosshair, Dices, RotateCcw, Trash2, Undo2 } from '@lucide/vue'
import {
  applyPattern,
  applyWeatherPreset,
  editLayer,
  editRegion,
  families,
  patterns,
  regionLimit,
  type Deck,
  type Family,
  type Parameter,
  type Pattern,
  type Region,
  type Weather,
} from '../../../src/simulation/clouds/weather'
import { scenePattern } from './scenes'
import type { useCloudStudy } from './study'
import AirControls from './AirControls.vue'
import Readings from './Readings.vue'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const emit = defineEmits<{ place: [Deck, Region['kind'], number?] }>()
const review = integratedStudy ? useProfileReview() : undefined
const config = computed(() => study.settings.field!)
const pages = [
  'Compare',
  'Sampling',
  'Light',
  'Weather',
  'Shape',
  'Regions',
  'Air',
  'Readings',
  'Lab',
] as const
const visiblePages = pages.filter((name) => {
  if (name === 'Compare') return optimizationStudy
  if (name === 'Sampling') return adaptiveStudy && !optimizationStudy
  if (name === 'Light') return lightingStudy
  if (name === 'Shape') return morphologyStudy
  return name !== 'Lab' || diagnostics
})
const tab = ref<(typeof pages)[number]>(
  optimizationStudy
    ? 'Compare'
    : adaptiveStudy
      ? 'Sampling'
      : lightingStudy
        ? 'Light'
        : morphologyStudy
          ? 'Shape'
          : diagnostics
            ? 'Lab'
            : 'Weather',
)
const selected = ref<number>()
const undo = shallowRef<readonly Region[]>()
const preset = ref<Pattern | ''>(scenePattern(study.scene))
const deck = ref<Deck>('low')
const seed = ref('')
const invalid = computed(() => !/^\d{1,6}$/.test(seed.value))
const layer = computed(() => config.value[deck.value])
const region = computed(() => config.value.regions.find((r) => r.id === selected.value))
function revert() {
  seed.value = String(config.value.seed)
}
function set(w: Weather) {
  study.settings.field = w
}
function applySeed() {
  if (invalid.value) return
  const seedValue = Number(seed.value)
  if (seedValue !== config.value.seed) set({ ...config.value, seed: seedValue })
  revert()
}
function randomize() {
  const n = (config.value.seed + 1 + Math.floor(Math.random() * 999999)) % 1000000
  seed.value = String(n)
  applySeed()
}
function initial() {
  preset.value = scenePattern(study.scene)
  deck.value = !config.value.low.coverage && config.value.high.coverage ? 'high' : 'low'
  selected.value = config.value.regions.at(-1)?.id
  undo.value = undefined
  revert()
}
initial()
watch(config, (w, prior) => {
  if (w.nextId > prior.nextId) selected.value = w.nextId - 1
  if (!region.value) selected.value = w.regions.at(-1)?.id
  if (w.regions.length) undo.value = undefined
})
function changePreset(event: Event) {
  preset.value = (event.target as HTMLSelectElement).value as Pattern
  set(
    morphologyStudy
      ? applyWeatherPreset(config.value, preset.value, study.utcMs)
      : applyPattern(config.value, preset.value),
  )
  deck.value = config.value.high.coverage && !config.value.low.coverage ? 'high' : 'low'
}
function change(values: Parameters<typeof editLayer>[2]) {
  preset.value = ''
  set(editLayer(config.value, deck.value, values, study.utcMs))
}
function alter(values: Parameters<typeof editRegion>[2]) {
  if (region.value) set(editRegion(config.value, region.value.id, values, study.utcMs))
}
function remove() {
  set({ ...config.value, regions: config.value.regions.filter((r) => r !== region.value) })
}
function reset() {
  undo.value = config.value.regions
  set({ ...config.value, regions: [] })
}
function restore() {
  if (undo.value) set({ ...config.value, regions: undo.value })
  undo.value = undefined
}
type Slider<T> = [T, string, number, number, number, string]
const params = computed<Slider<Parameter>[]>(() => {
  const high = deck.value === 'high'
  return [
    ['coverage', 'Generated coverage', 0, 100, 1, '%'],
    ['depth', 'Optical depth', 0, high ? 6 : 24, high ? 0.01 : 0.1, ''],
    ['base', 'Base above site', high ? 6 : 0.3, high ? 12 : 2.5, 0.05, ' km'],
    ['thickness', 'Thickness', 0.2, high ? 2 : 3, 0.05, ' km'],
    ['scale', 'Formation scale', 0.5, 10, 0.1, ' km'],
    ['speed', 'Wind speed', 0, 60, 1, ' m/s'],
    ['heading', 'Drift toward', 0, 359, 1, '°'],
    ['evolution', 'Evolution', 0, 3, 0.05, '×'],
  ]
})
const local: Slider<'radius' | 'strength' | 'softness'>[] = [
  ['radius', 'Radius', 0.1, 12, 0.05, ' km'],
  ['strength', 'Strength', 0, 1, 0.01, ''],
  ['softness', 'Feathering', 0.01, 1, 0.01, ''],
]
const names = { low: 'Low', high: 'High' }
const label = (r: Region) => names[r.deck] + ' ' + r.kind + ' ' + r.id
const count = computed(() => config.value.regions.length)
</script>
<template>
  <div class="deck-types phase-tabs" role="group" aria-label="Study controls">
    <button
      v-for="name in visiblePages"
      :key="name"
      class="carbon-button"
      :aria-pressed="tab === name"
      :disabled="name === 'Lab' && !!review?.session.blind"
      @click="tab = name"
    >
      {{ name }}
    </button>
  </div>
  <p
    v-if="
      study.settings.method === 'off' &&
      (!study.settings.split || study.settings.axis === 'shape' || lightingStudy) &&
      tab !== 'Air'
    "
    class="seed-warning"
  >
    Clear hides all clouds.
    <button class="phase-link" @click="selectMethod(study.settings, 'B')">Show clouds</button>
  </p>
  <KeepAlive v-if="integratedStudy">
    <ProfileControls v-if="tab === 'Compare'" :study="study" />
  </KeepAlive>
  <template v-else-if="temporalStudy">
    <TemporalControls v-if="tab === 'Compare'" :study="study" />
  </template>
  <KeepAlive v-else-if="spatialStudy">
    <SpatialControls v-if="tab === 'Compare'" :study="study" />
  </KeepAlive>
  <OptimizationControls v-else-if="tab === 'Compare'" :study="study" />
  <SamplingControls v-if="tab === 'Sampling'" :settings="study.settings" />
  <LightControls v-if="tab === 'Light'" :settings="study.settings" />
  <template v-if="tab === 'Weather'">
    <label
      >Weather preset<select
        class="ui-field"
        aria-label="Weather preset"
        :value="preset"
        @change="changePreset"
      >
        <option disabled value="">Custom</option>
        <option v-for="(name, id) in patterns" :key="id" :value="id">{{ name }}</option>
      </select></label
    >
    <label
      >Weather seed<span class="phase-seed">
        <input
          type="text"
          inputmode="numeric"
          class="ui-field"
          aria-label="Weather seed"
          v-model="seed"
          :aria-invalid="invalid"
          :aria-describedby="invalid ? 'seed-error' : undefined"
          @blur="applySeed"
          @keydown.enter.prevent="applySeed"
          @keydown.esc="seed !== String(config.seed) && ($event.stopPropagation(), revert())"
        />
        <button
          class="carbon-icon"
          title="Regenerate weather"
          aria-label="Regenerate weather"
          @click="randomize"
        >
          <Dices />
        </button> </span
    ></label>
    <p id="seed-error" role="alert" v-if="invalid" class="seed-warning">
      Use a whole number from 0 to 999999. Applied seed {{ config.seed }}.
    </p>
    <p v-if="count">
      {{ count }} local {{ count === 1 ? 'edit stays' : 'edits stay' }} in place across presets and
      seeds.
    </p>
  </template>
  <div
    class="deck-types"
    v-if="tab === 'Weather' || tab === 'Regions' || tab === 'Shape'"
    role="group"
    aria-label="Cloud layer"
  >
    <button
      v-for="(name, id) in names"
      class="carbon-button"
      :key="id"
      :aria-pressed="deck === id"
      @click="deck = id"
    >
      {{ name }} · {{ config[id].coverage }}%
    </button>
  </div>
  <ShapeControls v-if="tab === 'Shape'" :settings="study.settings" :deck="deck" />
  <p
    v-if="
      morphologyStudy &&
      (tab === 'Weather' || tab === 'Regions') &&
      study.settings.isolation !== 'both' &&
      study.settings.isolation !== deck
    "
    class="seed-warning"
  >
    The {{ deck }} layer is hidden.
    <button class="phase-link" @click="study.settings.isolation = 'both'">Show both layers</button>
  </p>
  <template v-if="tab === 'Weather'">
    <label
      >Formation<select
        class="ui-field"
        :value="layer.family"
        @change="change({ family: ($event.target as HTMLSelectElement).value as Family })"
      >
        <option
          v-for="name in deck === 'low' ? families.slice(0, 3) : families.slice(3)"
          :key="name"
        >
          {{ name }}
        </option>
      </select></label
    >
    <label v-if="deck === 'low'"
      >Moving front<input
        type="checkbox"
        :checked="layer.front"
        @change="change({ front: !layer.front })"
    /></label>
    <p v-if="!layer.depth" class="seed-warning">
      Zero depth makes the entire {{ deck }} layer transparent, including local clouds.
    </p>
    <label v-for="[key, name, min, max, step, unit] in params" class="study-range" :key="key">
      {{ name }}<span>{{ layer[key] }}{{ unit }}</span>
      <input
        type="range"
        :aria-label="name"
        :min="min"
        :max="max"
        :step="step"
        :value="layer[key]"
        :aria-valuetext="layer[key] + unit"
        :style="{ '--level': (100 * (layer[key] - min)) / (max - min) + '%' }"
        @input="change({ [key]: ($event.target as HTMLInputElement).valueAsNumber })"
      />
    </label>
  </template>
  <template v-else-if="tab === 'Regions'">
    <div class="aim-row">
      <button
        class="carbon-button"
        :disabled="count >= regionLimit"
        @click="emit('place', deck, 'cloud')"
      >
        <Cloud />Add cloud
      </button>
      <button
        class="carbon-button"
        :disabled="count >= regionLimit"
        @click="emit('place', deck, 'clearing')"
      >
        <Crosshair />Clear a gap
      </button>
    </div>
    <p v-if="count >= regionLimit" role="status">
      All eight regions are in use. Remove a region to place another.
    </p>
    <p v-else>
      Place a {{ deck }} cloud even at 0% coverage. Clearings cut through every cloud in their
      layer.
    </p>
    <label v-if="count"
      >Region · {{ count }} / {{ regionLimit
      }}<select aria-label="Selected region" class="ui-field" v-model="selected">
        <option v-for="item in config.regions" :value="item.id" :key="item.id">
          {{ label(item) }}
        </option>
      </select></label
    >
    <template v-if="region">
      <p role="status">
        {{ label(region) }} ·
        {{
          config[region.deck].depth === 0
            ? 'Transparent at zero depth'
            : region.drift
              ? 'Drifting with the wind'
              : 'Fixed above the ground'
        }}
      </p>
      <label v-for="[key, name, min, max, step, unit] in local" :key="key" class="study-range">
        {{ name }}<span>{{ unit ? region[key] + unit : Math.round(100 * region[key]) + '%' }}</span>
        <input
          type="range"
          :aria-label="name"
          :min="min"
          :max="max"
          :step="step"
          :value="region[key]"
          :aria-valuetext="unit ? region[key] + unit : Math.round(100 * region[key]) + '%'"
          :style="{ '--level': (100 * (region[key] - min)) / (max - min) + '%' }"
          @input="alter({ [key]: ($event.target as HTMLInputElement).valueAsNumber })"
        />
      </label>
      <label
        >Follow layer wind<input
          type="checkbox"
          :checked="region.drift"
          @change="alter({ drift: !region.drift })"
      /></label>
      <div class="aim-row">
        <button class="carbon-button" @click="emit('place', region.deck, region.kind, region.id)">
          <Crosshair />Move region
        </button>
        <button class="carbon-button" @click="remove"><Trash2 />Remove</button>
      </div>
      <button class="ui-button" @click="reset"><RotateCcw />Reset local edits</button>
    </template>
    <button class="ui-button" v-if="undo" @click="restore"><Undo2 />Undo reset</button>
  </template>
  <LabControls v-else-if="tab === 'Lab' && !review?.session.blind" :study="study" />
  <AirControls v-else-if="tab === 'Air'" :study="study" />
  <div v-if="morphologyStudy" v-show="tab === 'Readings'" class="model-readings">
    <Readings :study="study" />
  </div>
  <Readings v-else-if="tab === 'Readings'" :study="study" />
</template>
