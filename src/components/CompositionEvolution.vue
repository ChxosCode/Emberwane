<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChartSpline } from '@lucide/vue'
import { metricMass } from '../observer/breakup'
import {
  elementColors,
  elementMetrics,
  elementNames,
  metals,
  symbols,
  ratio,
  showValue,
  type ElementMetric,
} from '../observer/elementPlot'
import type { FlightInspection } from '../observer/useFlightInspection'
import { elements, type Element } from '../simulation/composition'
import { compositionTiming, type TimingMark } from '../simulation/composition/study'

const { inspection: ui } = defineProps<{ inspection: FlightInspection }>()
defineEmits<{ plot: []; seek: [utcMs: number] }>()
const budget = ref(false)
const mode = ref<'release' | 'light'>('release')
const model = computed(() => ui.inventory!)
const track = computed(() => model.value.branches.find((b) => b.id === ui.componentId))
const birth = computed(() => track.value?.initialMg ?? model.value.initialMg)
const transfer = computed(
  () => track.value?.termination === 'split' || track.value?.termination === 'release',
)
const sample = computed(() => model.value.sample(ui.utcMs, ui.componentId))
const signals = computed(() => ui.materialEmission!.signals(ui.utcMs, ui.componentId))
// This is a complete-flight measurement. Playhead movement and camera
// changes must never reintegrate the history.
const timing = computed(() =>
  compositionTiming(ui.thermal!, model.value, ui.materialEmission!, ui.componentId),
)
const marks = computed(() => timing.value[mode.value])
const difference = computed(() => {
  const { sodium, magnesium } = marks.value
  if (!sodium || !magnesium) return 'No paired Na and Mg signal'
  const ms = magnesium.utcMs - sodium.utcMs
  if (Math.abs(ms) < 0.005) return 'Na and Mg coincide'
  const km =
    sodium.heightKm !== null && magnesium.heightKm !== null
      ? sodium.heightKm - magnesium.heightKm
      : null
  return (
    'Na ' +
    Math.abs(ms).toFixed(2) +
    ' ms ' +
    (ms > 0 ? 'before' : 'after') +
    ' Mg' +
    (km === null ? '' : ' · Δh ' + (km > 0 ? '+' : '') + km.toFixed(2) + ' km')
  )
})
function cells(key: Element) {
  if (budget.value) {
    const branch = track.value
    return [
      birth.value[key],
      (branch?.vaporizedMg ?? model.value.budget.vaporizedMg)[key],
      (branch?.terminalMg ?? model.value.budget.residualMg)[key],
    ]
  }
  const s = sample.value
  return s ? [s.solidMg[key], s.releasedMg[key], s.rateMgS[key]] : [null, null, null]
}
function format(v: number | null, i: number) {
  if (v === null) return '—'
  if (!budget.value && i === 2) return showValue(v)
  // Retain the numerical residual in the ledger, but avoid suggesting we
  // measured sub-atomic quantities in a continuous mass approximation.
  return v > 0 && v < 1e-9 ? '<0.001 ng' : metricMass(v / 1e6)
}
function jumpLabel(mark: TimingMark | null) {
  return mark ? '+' + ((mark.utcMs - ui.start) / 1000).toFixed(4) + ' s' : '—'
}
function graph(e: Event) {
  const node = e.target as HTMLSelectElement
  ui.chooseElements(node.value as ElementMetric)
}
</script>
<template>
  <div class="evolution">
    <div class="tabs ui-segments">
      <button :aria-pressed="!budget" @click="budget = false">At cursor</button>
      <button :aria-pressed="budget" @click="budget = true">Mass balance</button>
    </div>
    <table aria-label="Element inventories">
      <thead>
        <tr>
          <th></th>
          <template v-if="budget">
            <th>{{ track ? 'At birth' : 'At entry' }}</th>
            <th>Vapor</th>
            <th>{{ transfer ? 'Transferred' : 'Residual' }}</th>
          </template>
          <template v-else
            ><th>Solid</th>
            <th>Vapor</th>
            <th>Rate · mg/s</th></template
          >
        </tr>
      </thead>
      <tbody>
        <tr v-for="key in elements" :key="key" :data-element="key">
          <th :style="{ color: key === 'other' ? 'var(--secondary)' : elementColors[key] }">
            {{ symbols[key] }}
          </th>
          <td class="ui-number" v-for="(v, i) in cells(key)" :key="i">{{ format(v, i) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!sample && !budget">
      {{
        track && ui.utcMs < track.startMs
          ? 'Before this track begins.'
          : transfer
            ? 'Solids transferred. See Mass balance.'
            : 'After flight. See Mass balance.'
      }}
    </p>
    <p v-else-if="track && track.multiplicity > 1" data-testid="na-per-piece">
      Na per piece at birth · {{ metricMass(birth.sodium / track.multiplicity / 1e6) }}
    </p>
    <div class="ratios">
      <span>{{ budget ? 'Integrated' : 'Current' }} light</span>
      <span v-for="key in ['sodium', 'iron'] as const" :key="key" :data-ratio="key">
        {{ symbols[key] }}/Mg
        {{
          showValue(
            budget
              ? ratio(timing.integrated[key], timing.integrated.magnesium)
              : ratio(signals[key], signals.magnesium),
          )
        }}
      </span>
    </div>
    <div class="timing">
      <span>Time to 50%</span>
      <div class="tabs ui-segments">
        <button :aria-pressed="mode === 'release'" @click="mode = 'release'">Vapor</button>
        <button :aria-pressed="mode === 'light'" @click="mode = 'light'">Line light</button>
      </div>
    </div>
    <div class="stamps">
      <button
        v-for="key in metals"
        :key="key"
        :disabled="!marks[key]"
        :aria-label="
          'Jump to half ' +
          elementNames[key].toLowerCase() +
          ' ' +
          (mode === 'release' ? 'release' : 'light')
        "
        @click="$emit('seek', marks[key]!.utcMs)"
      >
        <span :style="{ color: elementColors[key] }">{{ symbols[key] }}</span>
        {{ jumpLabel(marks[key]) }}
      </button>
    </div>
    <p data-testid="half-difference">{{ difference }}</p>
    <div class="picker">
      <select aria-label="Element graph" :value="ui.elementMetric ?? ''" @change="graph">
        <option value="" disabled>Choose element graph</option>
        <option v-for="([title, unit], key) in elementMetrics" :key="key" :value="key">
          {{ title }} ({{ unit }})
        </option>
      </select>
      <button aria-label="View graph" :disabled="!ui.elementMetric" @click="$emit('plot')">
        <ChartSpline :size="15" />View
      </button>
    </div>
  </div>
</template>
<style scoped>
.evolution {
  font-size: var(--size-note);
  color: var(--secondary);
  container-type: inline-size;
}
.stamps,
.timing,
.ratios,
.picker {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.tabs button,
.stamps button,
.picker button {
  font-size: var(--size-note);
}
table {
  width: 100%;
  border-collapse: collapse;
  margin-top: var(--space-1);
}
th {
  font-weight: 400;
  text-align: right;
}
th:first-child {
  text-align: left;
}
td,
th {
  padding: var(--space-1) 0;
}
td {
  color: var(--text);
  text-align: right;
}
tbody tr {
  border-top: 1px solid var(--line);
}
tbody th {
  font-weight: 550;
}
.timing,
.ratios {
  justify-content: space-between;
  margin: var(--space-2) 0;
  flex-wrap: wrap;
}
.ratios {
  border-block: 1px solid var(--line);
  padding: var(--space-2) 0;
}
.ratios span + span {
  color: var(--text);
}
.timing .tabs button {
  flex: auto;
  white-space: nowrap;
  min-width: 56px;
}
.stamps button {
  min-height: var(--target);
  flex: 1;
  flex-direction: column;
  gap: 1px;
  font-variant-numeric: tabular-nums;
  padding-inline: var(--space-1);
}
p {
  font-size: var(--size-note);
  margin-top: var(--space-2);
  line-height: 1.45;
  color: var(--mint);
}
.picker {
  margin-top: var(--space-2);
}
.picker select {
  font-size: var(--size-note);
  flex: 1;
}
.picker button {
  color: var(--mint);
}
@container (max-width: 286px) {
  table,
  .stamps button,
  .ratios {
    font-size: var(--size-dense);
  }
}
@container (max-width: 244px) {
  table {
    table-layout: fixed;
    overflow-wrap: anywhere;
  }
  th:first-child {
    width: 36px;
  }
}
@media (pointer: coarse) {
  .tabs button {
    min-height: var(--control-height);
  }
}
</style>
