<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ArtPanel from './ArtPanel.vue'
import { artStudy } from './weather'
import CloudControls from './CloudControls.vue'
import type { Region } from '../../../src/simulation/clouds/weather'
import AirControls from './AirControls.vue'
import { Crosshair, RotateCcw, Trash2 } from '@lucide/vue'
import { minFov, maxFov } from '../../../src/observer/view'
import type { LandscapeId } from '../../../src/landscapes/registry'
import {
  type Deck,
  type Layer,
  type Preset,
  presets,
  decks,
  editLayer,
  selectMethod,
  spatialStudy,
} from './weather'
import type { useCloudStudy } from './study'
import TimeControls from '../aurora/TimeControls.vue'
const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const emit = defineEmits<{ aim: [Deck, number]; place: [Deck, Region['kind'], number?] }>()
const settings = study.settings
const deck = ref<Deck>('low')
const seed = ref('')
const preset = ref<Preset | ''>(study.scene.preset)
function restoreSeed() {
  seed.value = String(settings.seed)
}
const invalid = computed(() => !/^\d+$/.test(seed.value) || +seed.value > 999999)
function applySeed() {
  if (!invalid.value) {
    settings.seed = Number(seed.value)
    restoreSeed()
  }
}
watch(() => [study.scene, settings.seed], restoreSeed, { immediate: true })
function applyPreset(id: Preset) {
  Object.assign(settings, decks(id))
  preset.value = id
  deck.value = settings.high.amount && !settings.low.amount ? 'high' : 'low'
  if (settings.method === 'off' && !settings.split) selectMethod(settings, 'B')
}
const layer = computed(() => settings[deck.value])
type Key = keyof Omit<Layer, 'phase'>
interface Slider {
  key: Key
  name: string
  min: number
  max: number
  step: number
  unit: string
}
const sliders = computed<Slider[]>(() => {
  const high = deck.value === 'high'
  return [
    { key: 'amount', name: 'Coverage', min: 0, max: 100, step: 1, unit: '%' },
    {
      key: 'depth',
      name: 'Optical depth',
      min: 0,
      max: high ? 6 : 24,
      step: high ? 0.01 : 0.1,
      unit: '',
    },
    { key: 'speed', name: 'Wind speed', min: 0, max: 60, step: 1, unit: ' m/s' },
    { key: 'heading', name: 'Drift toward', min: 0, max: 359, step: 1, unit: '°' },
    {
      key: 'base',
      name: 'Base above site',
      min: high ? 6 : 0.3,
      max: high ? 12 : 2.5,
      step: 0.05,
      unit: ' km',
    },
    { key: 'extent', name: 'Thickness', min: 0.2, max: high ? 2 : 3, step: 0.05, unit: ' km' },
    { key: 'scale', name: 'Formation scale', min: 0.5, max: 10, step: 0.1, unit: ' km' },
    { key: 'evolution', name: 'Evolution', min: 0, max: 3, step: 0.05, unit: '×' },
  ]
})
watch(
  () => [study.scene, settings.low, settings.high],
  () => {
    const chosen = presetsFor(settings.low, settings.high)
    preset.value = chosen
    if (chosen) deck.value = settings.high.amount && !settings.low.amount ? 'high' : 'low'
  },
  { immediate: true },
)
function presetsFor(low: Layer, high: Layer) {
  for (const id of Object.keys(presets) as Preset[]) {
    const reference = decks(id)
    if (
      sliders.value.every(
        ({ key }) => reference.low[key] === low[key] && reference.high[key] === high[key],
      )
    )
      return id
  }
  return ''
}
function edit(k: Key, event: Event) {
  settings[deck.value] = editLayer(
    layer.value,
    k,
    (event.target as HTMLInputElement).valueAsNumber,
    study.elapsedMs / 1000,
  )
}
function sizeGap(e: Event) {
  if (settings.gap)
    settings.gap = { ...settings.gap, radius: (e.target as HTMLInputElement).valueAsNumber }
}
</script>
<template>
  <TimeControls
    v-if="!settings.field"
    :rate="study.rate"
    :replaying="study.replaying"
    @rate="study.setRate"
    @start="study.seek(0)"
    @ahead="study.seek(study.elapsedMs + 600000)"
  />
  <ArtPanel
    v-if="artStudy"
    :key="settings.sceneVisit"
    :study="study"
    @place="(d, k, i) => emit('place', d, k, i)"
  />
  <CloudControls
    v-else-if="settings.field"
    :key="settings.sceneVisit"
    :study="study"
    @place="(d, k, i) => emit('place', d, k, i)"
  />
  <AirControls v-else-if="settings.airMode" :study="study" />
  <template v-else
    ><p>{{ study.scene.detail }}</p>
    <button
      v-if="study.scene.source === 'AU08' || study.scene.source === 'AU09'"
      class="ui-button"
      @click="study.seek(study.scene.peakMs)"
    >
      Pause at {{ study.scene.source === 'AU08' ? 'flash' : 'crossing' }}
    </button>
    <label
      >Preset
      <select
        class="ui-field"
        aria-label="Cloud preset"
        :value="preset"
        @change="applyPreset(($event.target as HTMLSelectElement).value as Preset)"
      >
        <option value="" disabled>Custom</option>
        <option v-for="(label, id) in presets" :key="id" :value="id">{{ label }}</option>
      </select>
    </label>
    <div class="deck-types" role="group" aria-label="Cloud layer">
      <button class="carbon-button" :aria-pressed="deck === 'low'" @click="deck = 'low'">
        Low · {{ settings.low.amount }}%
      </button>
      <button class="carbon-button" :aria-pressed="deck === 'high'" @click="deck = 'high'">
        High · {{ settings.high.amount }}%
      </button>
    </div>
    <p v-if="settings.method === 'off' && !settings.split">
      Original shows the unchanged sky. Choose A, B or C to see your edits.
    </p>
    <div class="aim-row">
      <button
        class="carbon-button"
        :disabled="!layer.amount || !layer.depth"
        @click="emit('aim', deck, settings.gap?.radius ?? (deck === 'low' ? 0.85 : 3))"
      >
        <Crosshair />{{ settings.gap ? 'Move' : 'Place' }} clearing · {{ deck }}
      </button>
      <button
        v-if="settings.gap"
        class="carbon-icon"
        aria-label="Remove clearing"
        title="Remove clearing"
        @click="settings.gap = null"
      >
        <Trash2 />
      </button>
    </div>
    <label v-if="settings.gap" class="study-range">
      {{ settings.gap.deck === 'low' ? 'Low' : 'High' }} clearing radius
      <span>{{ settings.gap.radius }} km</span>
      <input
        type="range"
        aria-label="Clearing radius"
        min=".1"
        max="10"
        step=".05"
        :value="settings.gap.radius"
        :style="{ '--level': (100 * (settings.gap.radius - 0.1)) / 9.9 + '%' }"
        @input="sizeGap"
      />
    </label>
    <label v-for="s in sliders" :key="s.key" class="study-range">
      {{ s.name }}<span>{{ layer[s.key] }}{{ s.unit }}</span>
      <input
        type="range"
        :aria-label="s.name"
        :min="s.min"
        :max="s.max"
        :step="s.step"
        :value="layer[s.key]"
        :aria-valuetext="layer[s.key] + s.unit"
        :style="{ '--level': (100 * (layer[s.key] - s.min)) / (s.max - s.min) + '%' }"
        @input="edit(s.key, $event)"
      />
    </label>
    <h3>Both layers</h3>
    <label
      >Seed
      <input
        class="ui-field"
        type="text"
        inputmode="numeric"
        v-model="seed"
        :aria-invalid="invalid"
        :aria-describedby="invalid ? 'seed-hint' : undefined"
        @keydown.enter.prevent="applySeed"
        @blur="applySeed"
        @keydown.esc="seed !== String(settings.seed) && ($event.stopPropagation(), restoreSeed())"
      />
    </label>
    <p v-if="invalid" id="seed-hint" class="seed-warning">
      Use a whole number from 0 to 999999. Applied seed {{ settings.seed }}.
    </p>
    <label class="study-range"
      >Aerosol haze<span>{{ settings.aerosol }}×</span>
      <input
        type="range"
        aria-label="Aerosol haze"
        min="0"
        max="3"
        step=".05"
        v-model.number="settings.aerosol"
        :style="{ '--level': (100 * settings.aerosol) / 3 + '%' }"
      />
    </label>
  </template>
  <h3 v-if="settings.field">Scene and playback</h3>
  <TimeControls
    v-if="settings.field"
    :rate="study.rate"
    :replaying="study.replaying"
    @rate="study.setRate"
    @start="study.seek(0)"
    @ahead="study.seek(study.elapsedMs + 600000)"
  />
  <label
    >Landscape<select
      class="ui-field"
      :value="study.landscape"
      @change="study.setLandscape(($event.target as HTMLSelectElement).value as LandscapeId)"
    >
      <option value="open-prairie">Open Prairie</option>
      <option value="mountain-valley">Mountain Valley</option>
    </select></label
  >
  <label v-if="!settings.airMode && !spatialStudy"
    >Resolution<select class="ui-field" v-model="settings.quality">
      <option value="light">Light · 420 px</option>
      <option value="standard">Standard · {{ settings.field ? 512 : 768 }} px</option>
      <option value="fine">Fine · {{ settings.field ? 1152 : 1280 }} px</option>
    </select></label
  >
  <label class="study-range compact-lens"
    >Field of view<span>{{ Math.round(study.view.fov) }}°</span>
    <input
      type="range"
      aria-label="Field of view"
      :min="minFov"
      :max="maxFov"
      v-model.number="study.view.fov"
      :style="{ '--level': (100 * (study.view.fov - minFov)) / (maxFov - minFov) + '%' }"
    />
  </label>
  <button class="ui-button compact-home" @click="study.resetView">Reset view</button>
  <button class="ui-button" @click="study.reset"><RotateCcw /> Reset scene and time</button>
</template>
