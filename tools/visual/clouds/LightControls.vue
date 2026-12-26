<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw } from '@lucide/vue'
import {
  integratedStudy,
  adaptiveStudy,
  optimizationStudy,
  spatialStudy,
  temporalStudy,
  reconstructionStudy,
  type Method,
  type Settings,
} from './weather'
import {
  atmospheres,
  defaultTuning,
  diagnosticView,
  display,
  lightingPair,
  lights,
  outputs,
  type LightingSettings,
} from './lighting'

const { settings: s } = defineProps<{ settings: Settings }>()
const descriptions: Record<LightingSettings['diagnostic'], string> = {
  final: 'Both sides share the same generator, weather, camera and time.',
  direct: 'Light reaching the clouds directly from the Sun and Moon.',
  indirect: 'Diffuse light from the surroundings and within the clouds.',
  shadow: 'Brighter areas block more direct light.',
  air: 'Light added by the air between the observer and the clouds.',
  distance: 'Brightness increases with distance on a logarithmic scale up to 200 km.',
  transmission: 'Direct light through clouds, from black (blocked) to white (clear).',
}
const adjustments = {
  direction: 'Directional scattering',
  fill: 'Indirect fill',
  softness: 'Shadow softness',
  penetration: 'Light penetration',
}
const adjustable = computed(() =>
  reconstructionStudy
    ? s.lightingLeft.light !== 'existing'
    : lightingPair(s)
        .slice(0, s.split ? 2 : 1)
        .some((v) => v.light !== 'existing'),
)
function setDisplay(e: Event) {
  display(s, (e.target as HTMLSelectElement).value as Method)
}
function setDiagnostic(e: Event) {
  s.samplingDiagnostic = 'final'
  diagnosticView(s, (e.target as HTMLSelectElement).value as LightingSettings['diagnostic'])
}
function tune(key: keyof typeof adjustments, e: Event) {
  s.tuning = { ...s.tuning, [key]: (e.target as HTMLInputElement).valueAsNumber }
}
</script>
<template>
  <template v-if="!optimizationStudy">
    <p v-if="adaptiveStudy">
      Lighting and air apply to both samplers. Choose a lighting diagnostic to replace the sampling
      view.
    </p>
    <p v-else-if="reconstructionStudy">
      Both sides share the same light and air. Existing blends encoded light. Linear blends the
      light values after decoding any 8-bit samples.
    </p>
    <label v-if="reconstructionStudy || s.compare === 'illumination'">
      Shared atmosphere
      <select
        class="ui-field"
        aria-label="Shared atmosphere"
        :value="s.lightingLeft.air"
        @change="
          s.lightingLeft = {
            ...s.lightingLeft,
            air: ($event.target as HTMLSelectElement).value as keyof typeof atmospheres,
          }
        "
      >
        <option v-for="(name, key) in atmospheres" :key="key" :value="key">{{ name }}</option>
      </select>
    </label>
    <label v-if="reconstructionStudy || s.compare === 'atmosphere'">
      Shared illumination
      <select
        class="ui-field"
        aria-label="Shared illumination"
        :value="s.lightingLeft.light"
        @change="
          s.lightingLeft = {
            ...s.lightingLeft,
            light: ($event.target as HTMLSelectElement).value as keyof typeof lights,
          }
        "
      >
        <option v-for="(name, key) in lights" :key="key" :value="key">{{ name }}</option>
      </select>
    </label>
    <label v-if="!adaptiveStudy"
      >Cloud display
      <select aria-label="Cloud display" class="ui-field" :value="s.method" @change="setDisplay">
        <option value="B">Selected quality</option>
        <option value="C">Reference</option>
        <option value="A">Transmission</option>
        <option value="off">Clear</option>
      </select>
    </label>
    <label
      >Diagnostic view
      <select
        aria-label="Diagnostic view"
        class="ui-field"
        :value="adaptiveStudy && s.samplingDiagnostic !== 'final' ? '' : s.diagnostic"
        @change="setDiagnostic"
      >
        <option v-if="adaptiveStudy && s.samplingDiagnostic !== 'final'" value="" disabled>
          Sampling view
        </option>
        <option v-for="(name, key) in outputs" :key="key" :value="key">{{ name }}</option>
      </select>
    </label>
    <p v-if="!adaptiveStudy || s.samplingDiagnostic === 'final'">
      {{ descriptions[s.diagnostic] }}
    </p>
  </template>
  <h3>Lighting adjustments</h3>
  <p v-if="integratedStudy">
    Lighting changes affect all profiles together. Each uses Optimized lighting, Contrast air and
    Luminous solar glow.
  </p>
  <p v-else-if="temporalStudy">
    Both views use Optimized lighting, Contrast air and Luminous solar glow. Lighting edits start a
    fresh comparison.
  </p>
  <p v-else-if="spatialStudy">
    These adjustments apply to both sides with Optimized lighting. Use Compare to choose the solar
    glow.
  </p>
  <p v-else-if="optimizationStudy">
    These adjustments affect both sides. Use Compare to change the lighting model or inspect direct
    light, diffuse light and shadows separately.
  </p>
  <p v-else-if="reconstructionStudy">
    {{
      adjustable
        ? adaptiveStudy
          ? 'Choose Final to see the combined lighting adjustments.'
          : 'Lighting changes affect both filters. Choose Final to see the combined effect.'
        : 'Existing illumination stays fixed. Choose Analytical, Spatial or Hybrid to adjust lighting.'
    }}
  </p>
  <p v-else-if="!adjustable">
    Choose Analytical, Spatial or Hybrid to adjust lighting. Existing keeps its original values.
  </p>
  <p v-else>
    These controls affect Analytical, Spatial and Hybrid. Existing stays fixed. Choose Final to see
    the combined effect.
  </p>
  <label v-for="(name, key) in adjustments" :key="key" class="study-range">
    {{ name }}<span>{{ s.tuning[key].toFixed(2) }}×</span>
    <input
      type="range"
      :aria-label="name"
      min="0"
      max="2"
      step="0.05"
      :disabled="!adjustable"
      :value="s.tuning[key]"
      :aria-valuetext="s.tuning[key] + '×'"
      :style="{ '--level': 50 * s.tuning[key] + '%' }"
      @input="tune(key, $event)"
    />
  </label>
  <button class="ui-button" @click="s.tuning = defaultTuning()">
    <RotateCcw />Reset lighting adjustments
  </button>
</template>
