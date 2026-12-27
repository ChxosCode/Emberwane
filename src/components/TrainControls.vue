<script setup lang="ts">
import WindPresets from './WindPresets.vue'
import { useTrainWind, windProfileLabel } from '../observer/trainWind'
import StudyFeedback from './StudyFeedback.vue'
import { quantity, type ControlUnit } from '../observer/controlSemantics'
import { significant } from '../observer/measurements'
import ValidatedNumber from './ValidatedNumber.vue'
import { compactRetentionHint, retentionHint, useFeedback } from '../observer/workProtection'
import { computed, useTemplateRef, watch } from 'vue'
import { revealEditor, trackEditorFocus } from '../observer/keyboardViewport'
import { RotateCcw } from '@lucide/vue'
import {
  defaultTrain,
  inBand,
  type TrainSettings,
  type TrainRecord,
  type WindVector,
} from '../simulation/trains'
import { elements, sumInventory } from '../simulation/composition'
import type { FlightInspection } from '../observer/useFlightInspection'
const props = defineProps<{ inspection: FlightInspection; record: TrainRecord; compact: boolean }>()
const ui = props.inspection
const s = computed(() => ui.trainSettings)
const nodes = [2, 1, 0] as const
const components = { eastMS: 'East', northMS: 'North' }
const symbols = { sodium: 'Na', magnesium: 'Mg', iron: 'Fe', other: 'Other' }
type Scalar = Exclude<keyof TrainSettings, 'wind'>
type Slider = [Scalar, string, number, number, number, ControlUnit]
const fields: Record<Exclude<typeof ui.trainTab, 'measure'>, Slider[]> = {
  formation: [
    ['centerKm', 'Center', 75, 105, 0.5, ' km'],
    ['spreadKm', 'Spread σ', 1, 12, 0.5, ' km'],
  ],
  atmosphere: [
    ['radiusM', 'Initial σ', 5, 100, 1, ' m'],
    ['diffusivity', 'Diffusivity', 0, 500, 5, ' m²/s'],
  ],
  evolution: [
    ['afterglow', 'Afterglow', 0, 5, 0.05, '×'],
    ['afterglowS', 'Fast decay', 0.2, 15, 0.1, ' s'],
    ['persistent', 'Persistent', 0, 5, 0.05, '×'],
    ['ozone', 'Ozone proxy', 0, 3, 0.05, '×'],
    ['riseS', 'Rise time', 0.5, 90, 0.5, ' s'],
    ['decayS', 'Slow decay', 10, 900, 5, ' s'],
  ],
}
const sliders = computed(() => (ui.trainTab === 'measure' ? [] : fields[ui.trainTab]))
const band = computed(() => inBand(props.record, 85, 95))
const histogram = computed(() => {
  const mass = Array.from({ length: 20 }, (_, i) =>
    sumInventory(inBand(props.record, 70 + i * 2, 72 + i * 2)),
  )
  const max = Math.max(...mass) || 1
  return mass.map((m, i) => ({ height: 71 + i * 2, level: (74 * m) / max, mg: m }))
})
const response = computed(() =>
  Array.from({ length: 81 }, (_, x) => {
    const h = 70 + x / 2
    return (
      3 * x + ',' + (78 - 74 * Math.exp(-0.5 * ((h - s.value.centerKm) / s.value.spreadKm) ** 2))
    )
  }).join(' '),
)
function format(mg: number) {
  return mg > 0 && mg < 0.001 ? '<0.001' : significant(mg)
}
function change(key: Scalar, e: Event) {
  ui.editTrain({ [key]: (e.target as HTMLInputElement).valueAsNumber })
}
const { revision: windVersion, draft, replace } = useTrainWind()
// The two vector inputs share a row with their correction. Keep the whole
// row in reach when rotation or the keyboard changes the drawer's height.
const winds = useTemplateRef('winds')
watch(winds, (group, _, cleanup) => {
  const drawer = group?.closest<HTMLElement>('.study-editor')
  if (!group || !drawer) return
  cleanup(
    trackEditorFocus(
      group,
      () => {
        const field = document.activeElement
        if (
          field instanceof HTMLElement &&
          group.contains(field) &&
          field.closest('.wind-row:has(.correction)')
        )
          revealEditor(field)
      },
      drawer,
    ),
  )
})
const { feedback, notify, clearFeedback } = useFeedback()
watch(() => ui.trainTab, clearFeedback)
function resetTrain() {
  replace(() => {
    ui.trainSettings = defaultTrain
    notify('Train settings reset')
  })
}
function changeWind(i: 0 | 1 | 2, key: keyof WindVector, value: number) {
  const wind: [WindVector, WindVector, WindVector] = [...s.value.wind]
  wind[i] = { ...wind[i], [key]: value }
  ui.editTrain({ wind })
}
// Keep steep arrows inside the wind cell. The numeric components carry exact speed.
function lengthFor(v: WindVector) {
  const length = Math.hypot(v.eastMS, v.northMS)
  return Math.min(42, (16 * length) / Math.abs(v.northMS || 1), Math.max(8, length))
}
function angle(v: WindVector) {
  return (Math.atan2(v.eastMS, v.northMS) * 180) / Math.PI
}
</script>
<template>
  <div class="controls">
    <template v-if="ui.trainTab === 'formation'">
      <div class="label">
        Vapor by altitude <span>{{ format(sumInventory(record.depositedMg)) }} mg total</span>
      </div>
      <svg
        class="histogram ui-chart"
        viewBox="0 0 240 80"
        role="img"
        aria-label="Full flight vapor deposits in 2 km bins and altitude response"
      >
        <rect class="tint" x="90" width="60" height="80" fill="#7be6d71c" />
        <rect
          v-for="(bin, i) in histogram"
          :key="i"
          :x="i * 12 + 1"
          :y="78 - bin.level"
          width="10"
          :height="bin.level"
          rx="1"
          fill="#83c9fd"
        >
          <title>{{ bin.height - 1 }}–{{ bin.height + 1 }} km · {{ format(bin.mg) }} mg</title>
        </rect>
        <polyline
          class="knockout"
          :points="response"
          stroke="var(--panel)"
          fill="none"
          stroke-width="4"
        />
        <polyline :points="response" stroke="#ffb567" fill="none" stroke-width="1.6" />
      </svg>
      <div class="axis">
        <span>70</span><span>80</span><span>90</span><span>100</span><span>110 km</span>
      </div>
      <div class="label">
        85–95 km <span data-testid="band-mass">{{ format(sumInventory(band)) }} mg</span>
      </div>
      <div class="elements">
        <span v-for="name in elements" :key="name"
          >{{ symbols[name] }}<b class="ui-number">{{ format(band[name]) }}</b></span
        >
      </div>
      <p>
        All branches, in mg. The response curve weights both light sources without changing how much
        material vaporized.
      </p>
      <div class="label section">Altitude response</div>
    </template>
    <div v-show="ui.trainTab === 'atmosphere'">
      <div class="label">
        Wind profile <span>{{ windProfileLabel(s.wind) }} · Synthetic · m/s</span>
      </div>
      <WindPresets :inspection="ui" />
      <div class="winds" ref="winds">
        <span>Altitude</span><span>Flow</span><span>East</span><span>North</span>
        <div class="wind-row" v-for="i in nodes" :key="i">
          <b class="ui-number">{{ 85 + i * 5 }} km</b>
          <svg aria-hidden="true" viewBox="0 0 96 38" class="arrow ui-chart">
            <path
              d="M 4 19 H 92 M 48 0 V 38"
              stroke="var(--carbon-edge)"
              stroke-dasharray="2 3"
              opacity=".5"
            />
            <g
              :transform="'translate(48,19) rotate(' + angle(s.wind[i]) + ')'"
              :color="['#96e4be', '#f7b778', '#91c9f5'][i]"
            >
              <circle r="2.8" fill="currentColor" />
              <path
                v-if="s.wind[i].eastMS || s.wind[i].northMS"
                :d="'M0 0 V-' + lengthFor(s.wind[i]) + ' m -4 5 l4 -5 4 5'"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
              />
            </g>
          </svg>
          <ValidatedNumber
            draft-scope="investigation"
            draft-editor="train"
            :draft-field="'wind.' + (85 + i * 5) + '.' + key"
            v-for="(direction, key) in components"
            :key="key + windVersion"
            embedded
            spoken-unit="meters per second"
            integer
            :min="-100"
            :max="100"
            :name="direction + ' wind at ' + (85 + i * 5) + ' km'"
            :value="s.wind[i][key]"
            @draft="draft(key + i, $event)"
            @commit="changeWind(i, key, $event)"
          />
        </div>
      </div>
      <p>
        Wind changes smoothly between heights. Negative values move vapor west or south. Cloud wind
        is independent.
      </p>
      <div class="label section">Diffusion</div>
    </div>
    <template v-if="ui.trainTab === 'evolution'">
      <div class="label">Light over time <span>Relative</span></div>
      <p>
        Afterglow follows energy loss. The slower glow depends on released metals and the ozone
        proxy.
      </p>
    </template>
    <label
      v-for="[key, title, min, max, step, unit] in sliders"
      :key="key"
      class="slider"
      :class="{ section: key === 'persistent' }"
    >
      {{ title }}
      <input
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :value="s[key]"
        :aria-label="title"
        :aria-valuetext="quantity(s[key], unit)"
        :style="{ '--level': (100 * (s[key] - min)) / (max - min) + '%' }"
        @input="change(key, $event)"
      />
      <span class="ui-number">{{ s[key] }}{{ unit }}</span>
    </label>
    <p class="retention">{{ compact ? compactRetentionHint : retentionHint }}</p>
    <div class="control-foot section">
      <button @click="resetTrain" aria-label="Reset train"><RotateCcw />Reset</button>
      <slot />
    </div>
    <StudyFeedback :message="feedback" />
  </div>
</template>
<style scoped>
.controls {
  color: var(--secondary);
}
.label,
.control-foot,
.axis,
.elements {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.label {
  gap: var(--space-2);
  font-size: var(--size-section);
  font-weight: 500;
  color: var(--text);
  margin: var(--space-3) 0 var(--space-2);
}
.label span {
  margin-left: auto;
  text-align: right;
  font-size: var(--size-note);
  font-weight: 400;
  color: var(--muted);
}
.winds {
  display: grid;
  grid-template-columns: max-content 1fr 1fr 28px;
  gap: var(--space-2);
  align-items: center;
  margin: var(--space-3) 0;
}
.winds span {
  font-size: var(--size-note);
  color: var(--muted);
}
.winds b {
  font-size: var(--size-note);
  font-weight: 400;
}
.wind-row {
  display: grid;
  grid-column: 1/-1;
  grid-template-columns: subgrid;
  align-items: center;
  gap: inherit;
}
.arrow {
  width: 100%;
  height: 34px;
}
.winds {
  grid-template-columns: 56px minmax(36px, 1.1fr) repeat(2, minmax(0, 1fr));
  gap: 5px;
  text-align: right;
}
.winds > span:nth-child(2) {
  text-align: center;
}
.winds > span:first-child,
.wind-row b {
  text-align: left;
}
.wind-row {
  border-top: 1px solid var(--carbon-line);
  padding-top: 4px;
}
.wind-row :deep(input) {
  text-align: right;
  font-family: var(--font-mono);
}
.controls .label:first-child {
  margin-top: 0;
}
p {
  color: var(--muted);
  line-height: 1.45;
  font-size: var(--size-note);
  margin: var(--space-2) 0;
}
.section {
  border-top: 1px solid var(--line);
  padding-top: var(--space-3);
  margin-top: var(--space-3);
}
.slider {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr) 76px;
  align-items: center;
  gap: var(--space-1);
  cursor: pointer;
}
.slider span {
  text-align: right;
  color: var(--mint);
  font-size: var(--size-note);
}
.slider input {
  width: 100%;
  height: var(--control-height);
  min-width: 0;
  --accent: var(--mint);
}
.histogram {
  width: 100%;
  height: 80px;
  display: block;
}
.axis {
  margin: var(--space-1) auto var(--space-3);
  max-width: 260px;
  font-size: var(--size-axis);
  color: var(--muted);
}
.elements {
  gap: var(--space-1);
  flex-wrap: wrap;
}
.elements span {
  display: grid;
  gap: var(--space-1);
  color: var(--muted);
  font-size: var(--size-note);
}
.elements b {
  color: var(--text);
  font-weight: 450;
}
/* Keep all three wind rows legible on short screens. On laptops a denser
   vertical rhythm also keeps Reset and End experiment on screen together. */
@media (max-height: 860px) and (min-width: 761px), (max-height: 600px) {
  .winds {
    gap: var(--space-1) var(--space-2);
    margin: var(--space-2) 0;
  }
  .label,
  p {
    margin: var(--space-2) 0 var(--space-1);
  }
  .section {
    padding-top: var(--space-2);
    margin-top: var(--space-2);
  }
  .slider input {
    height: var(--space-8);
  }
}
</style>
