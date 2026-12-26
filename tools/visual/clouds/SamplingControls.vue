<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw } from '@lucide/vue'
import { sampling } from '../../../src/renderer/clouds/sampling'
import {
  adaptiveSettings,
  diagnostics,
  patterns,
  samplers,
  showDiagnostic,
  showDisplay,
  type AdaptiveSettings,
} from './adaptive'
import type { Method, Settings } from './weather'
import { lightingStats as stats } from './lightingStats'

const { settings: s } = defineProps<{ settings: Settings }>()
const both = computed(() => (s.split ? [s.marchLeft, s.marchRight] : [s.marchLeft]))
const bounded = computed(() => both.value.some((m) => m === 'skip' || m === 'combined'))
const variable = computed(() => both.value.some((m) => m !== 'skip' && m !== 'fixed'))
const sliders = [
  { key: 'spacingM', name: 'Target spacing', unit: ' m', min: 100, max: 1200, step: 25 },
  { key: 'maxSamples', name: 'Maximum samples', unit: '', min: 18, max: 96, step: 1 },
] as const

const descriptions: Record<AdaptiveSettings['marchLeft'], string> = {
  fixed: 'The original sampling intervals at this quality.',
  distance: 'Longer paths get more samples, up to the selected limit.',
  adaptive: 'Spend more samples near potential cloud material.',
  skip: 'Keep fixed positions and skip intervals known to be empty.',
  combined: 'Use adaptive refinement and skip known empty intervals.',
}
const scales = computed(
  () =>
    ({
      final:
        'Both sides use Linear reconstruction and share the same weather, camera, light and air.',
      count:
        'White at 96 low cloud density evaluations. Excludes preliminary estimates and lighting.',
      spacing:
        'White at 2 km or more between samples. Shows the largest interval in the low layer.',
      occupancy: 'White when nonzero density fills the whole sampled path through the low layer.',
      skipped:
        'White when the entire low layer path is known to be empty. Stops behind opaque cloud do not count.',
      rendered:
        'Transmission through both layers from the displayed sampling method. Black is blocked and white is clear.',
      error:
        'Absolute transmission difference against 256 low samples and one high sample. White at 25 percentage points or more.',
      budget: 'White where requested refinement reaches the selected limit and needs more samples.',
      lighting:
        'Low cloud lighting evaluations. White at ' +
        Math.ceil(sampling[s.quality].steps / sampling[s.quality].group) +
        ' for the selected quality.',
    }) satisfies Record<AdaptiveSettings['samplingDiagnostic'], string>,
)
const selecting = computed(() => s.method === 'B' && s.diagnostic === 'final')
const reset = () => {
  Object.assign(s, adaptiveSettings())
  showDisplay(s, 'B')
}
</script>
<template>
  <label>
    Cloud display
    <select
      class="ui-field"
      aria-label="Cloud display"
      :value="s.method"
      @change="showDisplay(s, ($event.target as HTMLSelectElement).value as Method)"
    >
      <option value="B">Selected quality</option>
      <option value="C">Reference</option>
      <option value="A">Direct transmission</option>
      <option value="off">Clear</option>
    </select>
  </label>
  <label class="sampling-view">
    Sampling diagnostic
    <select
      class="ui-field"
      aria-label="Sampling diagnostic"
      :value="selecting ? s.samplingDiagnostic : ''"
      @change="
        showDiagnostic(
          s,
          ($event.target as HTMLSelectElement).value as AdaptiveSettings['samplingDiagnostic'],
        )
      "
    >
      <option v-if="!selecting" value="" disabled>
        {{ s.method === 'B' ? 'Light diagnostic' : 'Shared display' }}
      </option>
      <option v-for="(label, key) in diagnostics" :key="key" :value="key">{{ label }}</option>
    </select>
  </label>
  <p role="status" v-if="selecting">{{ scales[s.samplingDiagnostic] }}</p>
  <p v-else-if="s.method === 'A'">
    T uses the same independent beam on both sides. Choose Rendered transmission to compare
    samplers.
  </p>
  <p v-else-if="s.method === 'C'">
    Both sides use the same dense reference. Choose Final to return to the comparison.
  </p>
  <p v-else-if="s.method === 'B'">Choose Final to leave the lighting diagnostic.</p>
  <template v-for="m in new Set(both)" :key="m">
    <p>
      <strong>{{ samplers[m] }}</strong> · {{ descriptions[m] }}
    </p>
  </template>
  <h3>Sample placement</h3>
  <label>
    {{ s.split ? 'Left pattern' : 'Sample pattern' }}
    <select
      class="ui-field"
      :aria-label="s.split ? 'Left pattern' : 'Sample pattern'"
      v-model="s.patternLeft"
    >
      <option v-for="(label, key) in patterns" :key="key" :value="key">{{ label }}</option>
    </select>
  </label>
  <label v-if="s.split">
    Right pattern
    <select class="ui-field" aria-label="Right pattern" v-model="s.patternRight">
      <option v-for="(label, key) in patterns" :key="key" :value="key">{{ label }}</option>
    </select>
  </label>
  <p>Match the samplers to isolate placement. Match the patterns to isolate the sampling method.</p>
  <h3>Sampling limits</h3>
  <label class="study-range" v-for="{ key, name, unit, min, max, step } in sliders" :key="key">
    {{ name }}<span>{{ s[key] }}{{ unit }}</span>
    <input
      type="range"
      :aria-label="name"
      :aria-valuetext="s[key] + unit"
      :min="min"
      :max="max"
      :step="step"
      :disabled="!variable"
      v-model.number="s[key]"
      :style="{ '--level': (100 * (s[key] - min)) / (max - min) + '%' }"
    />
  </label>
  <p>
    Spacing and sample limits apply to Distance, Adaptive and Combined. All samplers retain the same
    lighting groups.
  </p>
  <label class="bounds-toggle">
    Use occupancy hierarchy
    <input
      type="checkbox"
      aria-label="Use occupancy hierarchy"
      :disabled="!bounded"
      v-model="s.hierarchy"
    />
  </label>
  <p>
    Skip and Combined can check the weather map for empty space. Turn this off to isolate geometric
    bounds.
  </p>
  <label>
    Cloud precision
    <select class="ui-field" aria-label="Cloud precision" v-model="s.precision">
      <option value="auto">Auto · {{ stats?.floatSupported ? 'Floating point' : '8-bit' }}</option>
      <option value="byte">8-bit · Force cloud texture</option>
    </select>
  </label>
  <button class="ui-button" @click="reset"><RotateCcw />Reset sampling</button>
</template>
<style scoped>
@media (max-width: 630px) {
  .aurora-panel label.sampling-view {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
}
</style>
