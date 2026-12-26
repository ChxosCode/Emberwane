<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { active } from '../../../src/simulation/clouds/weather'
import { sampling, type Sampling } from '../../../src/renderer/clouds/sampling'
import { trials, notes } from './lab'
import { measurePasses } from './passTimer'
import type { useCloudStudy } from './study'
import { morphologyStudy } from './weather'
import { profileLabel, resolveField, setAxis } from './morphology'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const trial = computed(() => trials[s.trial])
const base = computed(() => sampling[s.quality])
const baseLabel = computed(() => s.quality[0]!.toUpperCase() + s.quality.slice(1))
const cloudy = computed(() => {
  const field = resolveField(s, 'left')
  return active(field, 'low') || active(field, 'high')
})
const rows: [keyof Sampling, string][] = [
  ['cap', 'Buffer cap (px)'],
  ['steps', 'Max steps'],
  ['shadows', 'Shadow samples'],
  ['group', 'Steps per light'],
  ['radius', 'Filter offset (px)'],
]
const busy = ref(false)
const error = ref('')
const report = shallowRef<Awaited<ReturnType<typeof measurePasses>>>()
const labels = {
  sky: 'Celestial sky',
  volume: 'Cloud layers',
  composite: 'Blend + terrain',
  combined: 'Combined draw',
}
const allowed = computed(
  () => cloudy.value && !s.split && (s.method === 'B' || s.method === 'C') && !study.playing,
)
function compare() {
  Object.assign(s, { quality: 'standard', method: 'B', other: 'C', split: true, divide: 50 })
}
function single(method: 'B' | 'C') {
  Object.assign(s, { method, other: method === 'B' ? 'C' : 'B', split: false })
}
function clearReport() {
  error.value = ''
  report.value = undefined
}
watch(
  [
    s,
    study.view,
    () => [study.utcMs, study.landscape, study.moonlight, study.sunlight, study.playing],
  ],
  clearReport,
)
window.addEventListener('resize', clearReport)
onBeforeUnmount(() => window.removeEventListener('resize', clearReport))
async function time() {
  busy.value = true
  report.value = undefined
  error.value = ''
  try {
    report.value = await measurePasses(study)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'GPU timing unavailable.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <p>{{ notes[study.scene.id] ?? study.scene.detail }}</p>
  <template v-if="morphologyStudy">
    <template v-if="s.axis === 'shape'">
      <button class="ui-button" @click="setAxis(s, 'sampling')">Compare sampling</button>
      <p>Use {{ profileLabel(s, 'left') }} for both views to isolate rendering quality.</p>
    </template>
    <template v-else>
      <button class="ui-button" @click="setAxis(s, 'shape')">Compare models</button>
      <p>Sampling {{ profileLabel(s, 'left') }}. Change the generator under Shape.</p>
    </template>
  </template>
  <template v-if="s.axis === 'sampling'">
    <label
      >Comparison<select
        class="ui-field"
        aria-label="Comparison profile"
        v-model="s.trial"
        @change="compare"
      >
        <option v-for="(value, key) in trials" :key="key" :value="key">{{ value.label }}</option>
      </select></label
    >
    <p>{{ trial.detail }}</p>
    <table class="lab-table">
      <thead>
        <tr>
          <th>Sampling</th>
          <th>{{ baseLabel }}</th>
          <th>{{ trial.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[key, name] in rows" :key="key">
          <th>{{ name }}</th>
          <td>{{ base[key] }}</td>
          <td>
            <strong v-if="base[key] !== trial.config[key]">{{ trial.config[key] }}</strong><template
              v-else
              >{{ trial.config[key] }}</template
            >
          </td>
        </tr>
      </tbody>
    </table>
    <button class="ui-button" @click="compare">Compare with Standard</button>
    <div class="aim-row">
      <button class="carbon-button" @click="single('B')">B · {{ baseLabel }}</button>
      <button class="carbon-button" @click="single('C')">C · {{ trial.label }}</button>
    </div>
  </template>
  <h3>GPU time</h3>
  <p v-if="!cloudy">No cloud passes. Choose a cloudy scene to measure.</p>
  <p v-else-if="!allowed">
    {{
      s.axis === 'shape'
        ? 'Pause on a single cloudy view or Reference to measure.'
        : 'Pause and choose a single B or C view to measure.'
    }}
  </p>
  <button class="ui-button" :disabled="busy || !allowed" @click="time">
    {{ busy ? 'Measuring…' : 'Measure passes' }}
  </button>
  <div role="status">
    <p v-if="error">{{ error }}</p>
    <template v-if="report">
      <table class="lab-table">
        <thead>
          <tr>
            <th>GPU · ms</th>
            <th>Median</th>
            <th>p95</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(name, key) in labels" :key="key">
            <th>{{ name }}</th>
            <td>{{ report[key].median.toFixed(2) }}</td>
            <td>{{ report[key].p95.toFixed(2) }}</td>
          </tr>
        </tbody>
      </table>
      <p>
        24 samples of three draws each, in ms per draw. Combined is timed separately. Excludes
        atmosphere preparation and display refresh.
      </p>
    </template>
  </div>
</template>
