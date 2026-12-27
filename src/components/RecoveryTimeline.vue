<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import StudyPlotActions from './StudyPlotActions.vue'
import type { FlightLayout } from '../observer/flightLayout'
import type { FlightInspection } from '../observer/useFlightInspection'
import { timeFromFlightEnd, type RecoveryWindow } from '../observer/timelineSteps'
import { recoveryRates, type Recovery } from '../observer/useRecovery'
import ChartReadings from './ChartReadings.vue'
import StudyTransport from './StudyTransport.vue'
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
  display: FlightLayout
  inspection: FlightInspection
  study: Recovery
  terrain: Terrain
}>()
const ui = props.inspection,
  eye = props.study
const emit = defineEmits<{ hide: []; seek: [utcMs: number, play?: boolean] }>()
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
  { label: 'Flight end', ms: flightEnd.value },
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
  <section class="eye-deck study-timeline" aria-label="Recovery timeline" :aria-busy="eye.updating">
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
          :title="ui.utcMs > flightEnd + s * 1000 ? 'Moves to emission peak' : undefined"
          @click="setRange(s)"
        >
          {{ s === 2 ? 'Flash' : s === 60 ? '60 s' : '10 min' }}
        </button>
      </div>
      <StudyPlotActions :display="display" @hide="emit('hide')" />
    </div>
    <div class="row key">
      <span v-for="(line, i) in graph?.paths" :key="line.name" :style="{ color: colors[i] }"
        ><i :class="'dash' + i"></i>{{ line.name }}</span
      >
      <span class="study-utc ui-number"
        >{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span
      >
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
    <StudyTransport
      ref="stamp"
      workspace="recovery"
      :inspection="ui"
      :compact="compact"
      :step="step"
      :age="ageLabel(age)"
      :rates="recoveryRates"
      v-model:playing="playing"
      v-model:rate="rate"
      @seek="(time, play) => emit('seek', time, play)"
    >
      <button
        v-for="jump in jumps"
        :key="jump.label"
        :aria-description="jump.label === 'Flight end' ? 'Physical flight end' : undefined"
        :aria-pressed="Math.abs(ui.utcMs - jump.ms) < 1"
        @click="emit('seek', jump.ms)"
      >
        {{ jump.label }}
      </button>
    </StudyTransport>
  </section>
</template>
