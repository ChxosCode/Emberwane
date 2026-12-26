<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw } from '@lucide/vue'
import type { OptimizationView } from '../../../src/renderer/clouds/optimization'
import type { Method } from './weather'
import type { useCloudStudy } from './study'
import { lightingStats as stats } from './lightingStats'
import {
  cleanComparison,
  fields,
  independent,
  modes,
  names,
  optimizationDiagnostic,
  optimizationDisplay,
  optimizationPair,
  views,
  type Axis,
} from './optimization'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const compared = computed(() => independent[s.optMode])
const shared = computed(() => independent.combined.filter((k) => !compared.value.includes(k)))
const sections = computed(() => {
  if (!s.split) return [{ name: 'Solo', side: 'optLeft', axes: independent.combined }] as const
  return [
    { name: 'Left', side: 'optLeft', axes: compared.value },
    { name: 'Right', side: 'optRight', axes: compared.value },
    { name: 'Shared', side: 'optLeft', axes: shared.value },
  ] as const
})
const variable = computed(() =>
  optimizationPair(s)
    .slice(0, s.split ? 2 : 1)
    .some((v) => v.sampler !== 'fixed'),
)
const descriptions: Record<OptimizationView, string> = {
  final: 'Both sides use Linear reconstruction and share one weather field.',
  incident: 'Available sunlight and phase-weighted moonlight at the cloud. Black in open sky.',
  direct: 'Light scattered directly toward the observer by the cloud.',
  indirect: 'Diffuse fill from the surroundings and inside the cloud.',
  shadow: 'Brighter areas block more direct light at the cloud.',
  depth: 'Cloud depth toward the most obscured active light source. White at optical depth 8.',
  pass: 'Air transmission weighted by cloud opacity. Black in open sky.',
  air: 'Light added by the air between the observer and the cloud.',
  distance: 'Logarithmic cloud distance. White at 200 km.',
  background: 'Captured sky before blending with clouds.',
  halo: 'Disk and surrounding glow before blending with clouds.',
  brightness: 'Cloud and air before compression. Logarithmic scale with white at 15.',
  saturation: 'Red where all channels clip, amber where one or two clip. Other pixels are gray.',
  lighting: 'Lighting evaluations including high ice. White at four evaluations.',
  steps: 'Foreground integration work. White at 56 steps.',
  transmission: 'Shared direct beam. Black is blocked and white is clear.',
}
const guidance = {
  combined: 'Choose a preset above the sky or edit the individual settings here.',
  illumination:
    'Optimized reuses lighting work. Adaptive varies the shadow calculation. Hybrid and Refined use a shared grid.',
  atmosphere:
    'Shared reuses air calculations. Incremental continues from the last cloud. Contrast adjusts foreground fill in shade. Distance is the earlier approximate treatment.',
  highlights: 'Shoulder softens bright tones. Source also separates the disk from the sky.',
  sampling:
    'Compare Screen and Midpoint with the same sampler. Geometry uses Combined without the occupancy hierarchy.',
}
const passages = computed(() => {
  if (study.scene.id === 'CL23') return [0, 8, 28]
  if (study.scene.id === 'CL27') return [0, 8, 13, 18]
  return []
})
const limits = [
  { key: 'maxSamples', label: 'Maximum samples', unit: '', min: 18, max: 96, step: 1 },
  { key: 'spacingM', label: 'Target spacing', unit: ' m', min: 100, max: 1200, step: 25 },
] as const
function change(side: 'optLeft' | 'optRight', axis: Axis, e: Event) {
  // Settings are shallow reactive, so replace the choice even on a paused sky.
  s[side] = { ...s[side], [axis]: (e.target as HTMLSelectElement).value }
}
</script>
<template>
  <button class="ui-button" @click="cleanComparison(s)"><RotateCcw />Clean comparison</button>
  <p>
    Restore the control and candidate, lighting adjustments and rendering defaults. Keep your sky,
    camera and time.
  </p>
  <div v-if="passages.length" class="aim-row" role="group" aria-label="Source passage">
    <button
      v-for="t in passages"
      :key="t"
      class="carbon-button"
      :aria-current="study.elapsedMs === t * 1000 ? 'time' : undefined"
      @click="study.seek(t * 1000)"
    >
      {{ t }} s
    </button>
  </div>
  <label
    >Cloud display
    <select
      class="ui-field"
      aria-label="Cloud display"
      :value="s.method"
      @change="optimizationDisplay(s, ($event.target as HTMLSelectElement).value as Method)"
    >
      <option value="B">Selected quality</option>
      <option value="C">Dense reference</option>
      <option value="A">Transmission</option>
      <option value="off">Clear</option>
    </select>
  </label>
  <label class="view-key"
    >Diagnostic view
    <select
      class="ui-field"
      aria-label="Diagnostic view"
      :value="s.method === 'off' || s.method === 'C' ? '' : s.optView"
      @change="
        optimizationDiagnostic(s, ($event.target as HTMLSelectElement).value as OptimizationView)
      "
    >
      <option v-if="s.method === 'off' || s.method === 'C'" value="" disabled>
        Shared display
      </option>
      <option v-for="(name, key) in views" :key="key" :value="key">{{ name }}</option>
    </select>
  </label>
  <p role="status">
    <template v-if="s.method === 'C'"
      >Dense Analytical reference with Phase B air on both sides. Choose Final to return to the
      comparison.</template
    >
    <template v-else-if="s.method === 'off'">Choose Final to return to the comparison.</template>
    <template v-else>{{ descriptions[s.optView] }}</template>
  </p>
  <label
    >Compare by
    <select class="ui-field" v-model="s.optMode">
      <option v-for="(name, key) in modes" :key="key" :value="key">{{ name }}</option>
    </select>
  </label>
  <p>{{ guidance[s.optMode] }}</p>
  <template v-for="{ name, side, axes } in sections" :key="name">
    <h3 v-if="axes.length">{{ name }}</h3>
    <label v-for="key in axes" :key="key">
      {{ fields[key][0]!.toUpperCase() + fields[key].slice(1) }}
      <select
        class="ui-field"
        :aria-label="name + ' ' + fields[key]"
        :value="s[side][key]"
        @change="change(side, key, $event)"
      >
        <option v-for="(title, id) in names[key]" :key="id" :value="id">{{ title }}</option>
      </select>
    </label>
  </template>
  <h3>Sampling limits</h3>
  <label v-for="{ key, label, unit, min, max, step } in limits" :key="key" class="study-range">
    {{ label }}<span>{{ s[key] }}{{ unit }}</span>
    <input
      type="range"
      :aria-label="label"
      :aria-valuetext="s[key] + unit"
      :min="min"
      :max="max"
      :step="step"
      :disabled="!variable"
      v-model.number="s[key]"
      :style="{ '--level': (100 * (s[key] - min)) / (max - min) + '%' }"
    />
  </label>
  <label
    >Cloud precision
    <select class="ui-field" aria-label="Cloud precision" v-model="s.precision">
      <option value="auto">Auto · {{ stats?.floatSupported ? 'Floating point' : '8-bit' }}</option>
      <option value="byte">Force 8-bit</option>
    </select>
  </label>
</template>
<style scoped>
.aurora-panel label.view-key {
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}
.aim-row button[aria-current='time'] {
  color: var(--carbon-ink);
  background: var(--carbon-main);
}
</style>
