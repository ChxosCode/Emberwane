<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw } from '@lucide/vue'
import type { SpatialView } from '../../../src/renderer/clouds/spatial'
import type { Method } from './weather'
import type { useCloudStudy } from './study'
import { lightingStats as stats } from './lightingStats'
import SpatialCamera from './SpatialCamera.vue'
import {
  cleanSpatial,
  fields,
  independent,
  modes,
  names,
  spatialDiagnostic,
  spatialDisplay,
  views,
  type Axis,
} from './spatial'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const sections = computed(() => {
  if (!s.split) return [{ name: 'Solo', side: 'spatialLeft', axes: independent.combined }] as const
  const compared = independent[s.spatialMode]
  return [
    { name: 'Left', side: 'spatialLeft', axes: compared },
    { name: 'Right', side: 'spatialRight', axes: compared },
    {
      name: 'Shared',
      side: 'spatialLeft',
      axes: independent.combined.filter((k) => !compared.includes(k)),
    },
  ] as const
})
const descriptions: Record<SpatialView, string> = {
  final:
    'Configuration B lighting and air. Both sides use Combined sampling with up to 64 samples and a 350 m target.',
  raw: 'Nearest cloud texel before reconstruction. Only the diffuse cloud contribution is shown.',
  rendered:
    'Transmission through the reconstructed cloud layers. White is clear and black is blocked.',
  error:
    'Absolute transmission error against 256 low samples and one high sample. White at 25 percentage points or more.',
  edges: 'Range of local transmission. White spans fully blocked to fully clear.',
  pattern:
    'First sample within the interval. Black marks its start, gray its center and white its end.',
  refined:
    'Weight of the extra 32-step transmission estimate near edges. White at full weight. Only Refine uses it.',
  saturation: 'Red where all channels clip, amber where one or two clip. Other pixels are gray.',
  transmission: 'Shared direct beam. Black is blocked and white is clear.',
}
const guidance = {
  combined: 'Choose presets above the sky or edit either side below.',
  placement:
    'Jitter controls displacement within each interval. Midpoint stays centered. Compare at the same jitter to isolate patterns.',
  reconstruction:
    'Strength blends from Linear. Greater sensitivity responds to smaller edges. Refine also samples transmission near boundaries.',
  resolution:
    'Compare cloud buffer caps with the same placement and filter. The full sky retains its original resolution.',
  glow: 'Choose CL23. Compare the original Source glow with Luminous or the broader Radiant glow as the cloud crosses the Sun.',
}
const passages = computed(() =>
  study.scene.id === 'CL23' ? [0, 8, 28] : study.scene.id === 'CL27' ? [0, 8, 13, 18] : [],
)
function change(side: 'spatialLeft' | 'spatialRight', key: Axis, event: Event) {
  const v = (event.target as HTMLInputElement | HTMLSelectElement).value
  s[side] = { ...s[side], [key]: key === 'width' || !(key in names) ? Number(v) : v }
}
</script>
<template>
  <button class="ui-button" @click="cleanSpatial(s)"><RotateCcw />Clean comparison</button>
  <p>Restore rendering defaults and split view. Keep the weather, camera and time.</p>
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
      @change="spatialDisplay(s, ($event.target as HTMLSelectElement).value as Method)"
    >
      <option value="B">Selected settings</option>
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
      :value="s.method === 'off' || s.method === 'C' ? '' : s.spatialView"
      @change="spatialDiagnostic(s, ($event.target as HTMLSelectElement).value as SpatialView)"
    >
      <option v-if="s.method === 'off' || s.method === 'C'" value="" disabled>
        Shared display
      </option>
      <option v-for="(label, key) in views" :key="key" :value="key">{{ label }}</option>
    </select>
  </label>
  <p role="status">
    <template v-if="s.method === 'C'"
      >Dense Configuration B on both sides. Choose Final to return to the comparison.</template
    >
    <template v-else-if="s.method === 'off'">Choose Final to return to the comparison.</template>
    <template v-else>{{ descriptions[s.spatialView] }}</template>
  </p>
  <label
    >Compare by
    <select class="ui-field" v-model="s.spatialMode">
      <option v-for="(label, key) in modes" :key="key" :value="key">{{ label }}</option>
    </select>
  </label>
  <p>{{ guidance[s.spatialMode] }}</p>
  <SpatialCamera :study="study" />
  <template v-for="{ name, side, axes } in sections" :key="name">
    <h3 v-if="axes.length">{{ name }}</h3>
    <template v-for="key in axes" :key="key">
      <label
        v-if="key === 'jitter' || key === 'strength' || key === 'sensitivity'"
        class="study-range"
      >
        {{ fields[key][0]!.toUpperCase() + fields[key].slice(1) }}
        <span>{{
          key === 'jitter' && s[side].pattern === 'midpoint'
            ? 'Centered'
            : key !== 'jitter' && s[side].filter === 'linear'
              ? 'Off'
              : s[side][key] + '%'
        }}</span>
        <input
          :aria-label="name + ' ' + fields[key]"
          type="range"
          min="0"
          max="100"
          step="1"
          :disabled="
            key === 'jitter' ? s[side].pattern === 'midpoint' : s[side].filter === 'linear'
          "
          :value="s[side][key]"
          :aria-valuetext="s[side][key] + '%'"
          :style="{ '--level': s[side][key] + '%' }"
          @input="change(side, key, $event)"
        />
      </label>
      <label v-else>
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
  </template>
  <p>
    Resolution caps the longer side of the cloud buffer. Fixed texel keeps the filter radius in
    cloud pixels. Angular scales the radius with the buffer to preserve its apparent size.
  </p>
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
