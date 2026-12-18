<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { Play, Pause, Repeat2, RotateCcw, StepBack, StepForward } from '@lucide/vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import {
  stepDuration,
  stepLabel,
  timeFromFlightEnd,
  type RecoveryWindow,
} from '../observer/timelineSteps'
import { recoveryRates, type Recovery } from '../observer/useRecovery'
import ChartReadings from './ChartReadings.vue'
import TimelineAge from './TimelineAge.vue'
import {
  recoveryInterpretation,
  recoveryReadings,
  recoveryColors as colors,
  recoveryDashes,
} from '../observer/chartReadings'
import type { Terrain } from '../observer/terrain'
import {
  ageLabel,
  eyeValue,
  eyeMetrics,
  recoveryChart,
  type EyeMetric,
} from '../observer/recoveryPlot'
const props = defineProps<{
  compact: boolean
  editing: boolean
  inspection: FlightInspection
  study: Recovery
  terrain: Terrain
}>()
const ui = props.inspection,
  eye = props.study
const emit = defineEmits<{ seek: [utcMs: number, play?: boolean] }>()
const rate = defineModel<number>('rate', { required: true })
const playing = defineModel<boolean>('playing', { required: true })
const metric = defineModel<EyeMetric>('metric', { required: true })

// The flight clock survives an observer switch. Keep the timeline and native
// readings popover mounted while the replacement history is being prepared.
const flightEnd = computed(() => ui.thermal!.endMs)
const span = computed(() => ui.stop - ui.start)
const age = computed(() => ui.utcMs - flightEnd.value)
const graph = computed(() => {
  if (!eye.history) return null
  return metric.value === 'margin'
    ? eye.margin
    : recoveryChart(ui, eye, props.terrain, metric.value)
})
const readingsId = useId()
const values = computed(() => (graph.value && eye.state ? graph.value.valuesAt(eye.state) : null))
const current = computed(() => (values.value ? recoveryReadings(metric.value, values.value) : []))
const status = computed(() => {
  if (values.value) return eye.notice
  if (eye.failed) return 'Recovery update failed. No reading is available.'
  if (eye.updating) return 'Updating observer ' + eye.slot + '. No reading is available yet.'
  return 'Recovery readings are unavailable.'
})
function interpret() {
  return recoveryInterpretation(
    metric.value,
    values.value ?? [],
    eye.readings?.target?.inField ?? false,
  )
}
const heading = computed(() => {
  const target = eye.target.hip === null ? 'Test star' : 'HIP ' + eye.target.hip
  return (
    eyeMetrics[metric.value][0] +
    ' · Observer ' +
    eye.slot +
    (metric.value === 'margin' ? ' · ' + target : '')
  )
})
const ranges = [2, 60, 600] as const
const step = computed(() => ui.recoveryStepMs)
function axisValue(value: number) {
  const label = eyeValue(value)
  return label.length > 7 ? value.toExponential(2) : label
}
const labels = computed(() =>
  Array.from({ length: 6 }, (_, i) => {
    const t = (ui.start + (i * span.value) / 5 - flightEnd.value) / 1000
    return (t > 0 ? '+' : '') + Number(t.toFixed(ui.recoveryWindow === 2 ? 2 : 1)) + 's'
  }),
)
const jumps = computed(() => [
  { label: 'Before', ms: ui.start },
  { label: 'Emission peak', ms: ui.thermal!.peakMs },
  { label: 'End', ms: flightEnd.value },
  ...[1, 5, 10, 30, 60].map((t) => ({ label: '+' + t + 's', ms: flightEnd.value + t * 1000 })),
])
const stamp = useTemplateRef('stamp')
function setRange(seconds: RecoveryWindow) {
  ui.recoveryWindow = seconds
  if (ui.utcMs > ui.stop) {
    const peak = ui.thermal!.peakMs
    emit('seek', peak)
    stamp.value?.moved(peak, 'Moved to peak')
  } else stamp.value?.clearFeedback()
}
function scrub(e: Event) {
  emit('seek', ui.start + (e.target as HTMLInputElement).valueAsNumber)
}
</script>
<template>
  <section class="eye-deck ui-deck" aria-label="Recovery timeline" :aria-busy="eye.updating">
    <div class="row chart-tools">
      <select v-model="metric" aria-label="Recovery graph">
        <option v-for="([name, unit], key) in eyeMetrics" :key="key" :value="key">
          {{ name }} · {{ unit }}
        </option>
      </select>
      <ChartReadings
        :description-id="readingsId"
        :quantity="heading"
        :time="
          new Date(ui.utcMs).toISOString().slice(11, 23) +
          ' UTC · ' +
          ageLabel(age) +
          ' from flight end'
        "
        :readings="current"
        :interpret="interpret"
        :status="status"
        :note="
          status
            ? ''
            : graph?.empty
              ? 'Target obscured throughout this window'
              : 'Illustrative fixed-gaze model'
        "
      />
      <div class="windows ui-segments" role="group" aria-label="Timeline range">
        <button
          v-for="s in ranges"
          :key="s"
          :aria-pressed="ui.recoveryWindow === s"
          @click="setRange(s)"
        >
          {{ s === 2 ? 'Flash' : s === 60 ? '60 s' : '10 min' }}
        </button>
      </div>
      <span class="utc ui-number study-utc"
        >{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span
      >
      <TimelineAge ref="stamp" :utc-ms="ui.utcMs" :editing="editing">
        <strong class="study-age ui-number" data-testid="recovery-age">{{ ageLabel(age) }}</strong>
      </TimelineAge>
    </div>
    <div class="row key">
      <span v-for="(line, i) in graph?.paths" :key="line.name" :style="{ color: colors[i] }"
        ><i :class="'dash' + i"></i>{{ line.name }}</span
      >
      <span class="origin">Illustrative recovery · Fixed gaze</span>
    </div>
    <div class="plot">
      <div v-if="graph" class="axis">
        <span>{{ axisValue(graph.max) }}</span><span>{{ axisValue(graph.min) }}</span>
      </div>
      <div class="track ui-focus">
        <svg
          class="ui-chart"
          role="img"
          :aria-label="eyeMetrics[metric][0] + ' by time from flight end'"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
        >
          <path
            class="grid-line"
            d="M0 6H1000 M0 50H1000 M0 94H1000"
            stroke="#ffffff24"
            vector-effect="non-scaling-stroke"
          />
          <path
            v-for="i in 4"
            class="grid-line"
            :key="i"
            :d="'M' + i * 200 + ' 0V100'"
            stroke="#ffffff14"
            vector-effect="non-scaling-stroke"
          />
          <line
            v-if="graph && graph.zero > 6 && graph.zero < 94"
            x1="0"
            x2="1000"
            :y1="graph.zero"
            :y2="graph.zero"
            stroke="#ffffff80"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="(1000 * (flightEnd - ui.start)) / span"
            :x2="(1000 * (flightEnd - ui.start)) / span"
            y1="0"
            y2="100"
            stroke="#ffb568ad"
            stroke-dasharray="2 3"
            vector-effect="non-scaling-stroke"
          />
          <path
            v-for="(line, i) in graph?.paths"
            :key="i"
            :d="line.path"
            :stroke="colors[i]"
            :stroke-width="i ? 1.4 : 2"
            :stroke-dasharray="recoveryDashes[i]"
            fill="none"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div
          class="cursor chart-cursor"
          :style="{ left: (100 * (ui.utcMs - ui.start)) / span + '%' }"
        ></div>
        <span class="empty" v-if="graph?.empty">Target obscured in this window</span>
        <input
          type="range"
          min="0"
          :max="span"
          step="any"
          :value="ui.utcMs - ui.start"
          aria-label="Recovery time"
          :aria-describedby="readingsId"
          :aria-valuetext="timeFromFlightEnd(age)"
          @input="scrub"
          @keydown.left.prevent="emit('seek', ui.utcMs - step)"
          @keydown.right.prevent="emit('seek', ui.utcMs + step)"
        />
        <div class="row ticks">
          <span v-for="(text, i) in labels" :key="i" :style="{ left: i * 20 + '%' }">{{
            text
          }}</span>
        </div>
      </div>
    </div>
    <div class="row controls study-transport">
      <div class="row transport">
        <button :aria-label="'Back ' + stepDuration(step)" @click="emit('seek', ui.utcMs - step)">
          <StepBack />{{ stepLabel(step) }}
        </button>
        <button
          :aria-label="playing ? 'Pause recovery' : 'Play recovery'"
          class="primary ui-primary"
          @click="playing = !playing"
        >
          <Pause v-if="playing" fill="currentColor" /><Play v-else fill="currentColor" />{{
            playing ? 'Pause' : 'Play'
          }}
        </button>
        <button
          :aria-label="'Forward ' + stepDuration(step)"
          @click="emit('seek', ui.utcMs + step)"
        >
          {{ stepLabel(step) }}<StepForward />
        </button>
        <strong v-if="editing" class="edit-stamp ui-number">{{ ageLabel(age) }}</strong>
        <Teleport to="#more-playback" :disabled="!compact" defer>
          <button
            aria-label="Replay recovery"
            title="Play from before entry"
            @click="emit('seek', ui.start, true)"
          >
            <RotateCcw /><span v-if="compact">Replay</span>
          </button>
          <span class="speed-title" v-if="compact">Speed</span
          ><select v-model.number="rate" aria-label="Recovery speed">
            <option v-for="r in recoveryRates" :key="r" :value="r">{{ r }}×</option>
          </select>
          <button aria-label="Loop recovery" :aria-pressed="ui.loop" @click="ui.loop = !ui.loop">
            <Repeat2 /><span>Loop</span>
          </button>
        </Teleport>
      </div>
      <Teleport to="#more-playback" :disabled="!compact" defer>
        <div class="row jumps">
          <button
            v-for="jump in jumps"
            :key="jump.label"
            :aria-description="jump.label === 'End' ? 'Physical flight end' : undefined"
            :aria-pressed="Math.abs(ui.utcMs - jump.ms) < 1"
            @click="emit('seek', jump.ms)"
          >
            {{ jump.label }}
          </button>
        </div>
      </Teleport>
    </div>
  </section>
</template>
<style scoped>
.windows {
  white-space: nowrap;
}
.windows button {
  flex: auto;
}
.key {
  gap: var(--space-4);
  margin-block: var(--space-2) var(--space-1);
  font-size: var(--size-note);
}
.key span {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.key i {
  width: 16px;
  border-top: 2px solid currentColor;
}
.key .dash1 {
  border-top-style: dashed;
}
.key .dash2 {
  border-top-style: dotted;
}
.origin {
  margin-left: auto;
  color: var(--muted);
}
.plot {
  position: relative;
  margin: 0 var(--space-3) 28px 60px;
}
.axis {
  white-space: nowrap;
  position: absolute;
  inset: 0 calc(100% + var(--space-2)) 0 auto;
  font-size: var(--size-axis);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.track {
  position: relative;
  height: clamp(64px, 10dvh, 124px);
}
.empty {
  position: absolute;
  top: 30%;
  text-align: center;
  width: 100%;
  left: 0;
}
.ticks {
  position: relative;
}
.ticks span {
  position: absolute;
  top: 2px;
  white-space: nowrap;
  transform: translateX(-50%);
}
.ticks span:last-child {
  transform: translateX(-75%);
}
@media (max-width: 930px) {
  .chart-tools {
    justify-content: space-between;
  }
  .jumps button {
    flex: 1;
  }
}
@media (max-width: 670px) {
  .key .origin {
    display: none;
  }
  .chart-tools {
    gap: var(--space-1);
    flex-wrap: wrap;
  }
  .chart-tools select {
    max-width: 48%;
    font-size: var(--size-note);
    padding-inline: var(--space-1);
  }
  .windows button {
    font-size: var(--size-note);
  }
  .key {
    font-size: var(--size-axis);
    gap: var(--space-2);
  }
  .plot {
    margin-left: 56px;
  }
  .track {
    height: 57px;
  }
  .study-age {
    font-size: var(--size-section);
  }
}
@media (max-width: 475px) {
  .key {
    margin-block: var(--space-1);
  }
  .ticks span:nth-child(2),
  .ticks span:nth-child(4) {
    display: none;
  }
}
@media (max-height: 520px) {
  .track {
    height: 28px;
  }
  .plot {
    margin-bottom: var(--space-1);
  }
  .key {
    display: none;
  }
}
.eye-deck {
  container-type: inline-size;
}
.eye-deck .track input {
  touch-action: pan-y pinch-zoom;
}
@container (max-width: 650px) {
  .chart-tools select {
    flex: 1;
    min-width: 0;
  }
}
@container (max-width: 510px) {
  .chart-tools select {
    max-width: none;
  }
  .windows {
    order: 3;
    width: 100%;
  }
  .windows button {
    flex: 1;
  }
}
@container (max-width: 420px) {
  /* Keep the unit visible on the native metric picker. Pair the clock with
     the range buttons so the same two rows still fit at increased spacing. */
  .chart-tools select {
    flex-basis: calc(100% - var(--target) - var(--space-1));
  }
  .windows {
    width: auto;
    flex: 1;
  }
  .chart-tools .age {
    order: 4;
  }
  .ticks span:nth-child(5) {
    display: none;
  }
}
@media (pointer: coarse) {
  .chart-tools select {
    min-height: var(--target);
  }
  .windows button {
    min-width: var(--target);
    min-height: calc(var(--target) - 2 * var(--space-1));
  }
}
</style>
