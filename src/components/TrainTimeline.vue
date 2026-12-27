<script setup lang="ts">
import { computed, toRef, useId, useTemplateRef, watch } from 'vue'
import StudyPlotActions from './StudyPlotActions.vue'
import type { FlightLayout } from '../observer/flightLayout'
import ChartReadings from './ChartReadings.vue'
import StudyTransport from './StudyTransport.vue'
import { significant } from '../observer/measurements'
import { dominantLight } from '../observer/studyInterpretation'
import { timeFromFlightEnd } from '../observer/timelineSteps'
import { trainHistory, type TrainRecord } from '../simulation/trains'
import { trainAge, trainRates, trainDurationS } from '../observer/useTrain'
import type { FlightInspection } from '../observer/useFlightInspection'

const props = defineProps<{
  compact: boolean
  display: FlightLayout
  inspection: FlightInspection
  record: TrainRecord
}>()
const ui = props.inspection
const emit = defineEmits<{ hide: []; seek: [ms: number, play?: boolean] }>()
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })

const zoom = toRef(ui, 'trainZoom')
const age = computed(() => ui.utcMs - props.record.endMs)
const span = computed(() => (zoom.value ? 30 : trainDurationS) * 1000)
const progress = computed(() => Math.max(0, Math.min(1, age.value / span.value)))
const times = [2, 10, 30, 60, 120, 300, 600, 900]
const stamp = useTemplateRef('stamp')
function seek(s: number) {
  emit('seek', props.record.endMs + 1000 * s)
}
function toggle() {
  zoom.value = !zoom.value
  if (zoom.value && (age.value < 0 || age.value > span.value)) {
    seek(0)
    stamp.value?.moved(props.record.endMs, 'At flight end')
  } else stamp.value?.clearFeedback()
}
watch(age, (ms) => {
  if (ms > 30000) zoom.value = false
})

function scrub(e: Event) {
  seek((e.target as HTMLInputElement).valueAsNumber / 1000)
}
// Both channels use the same linear scale. Resolve the initial flash
// even when the entire 15 minutes are visible in a narrow viewport.
const chart = computed(() => {
  const at = trainHistory(props.record, ui.trainSettings)
  const values = Array.from({ length: 281 }, (_, i) => {
    const f = (i / 280) ** 2
    const light = at(props.record.endMs + span.value * f)
    return { x: 1000 * f, ...light }
  })
  const max = Math.max(...values.map((p) => Math.max(p.afterglow, p.persistent))) || 1
  function points(key: 'afterglow' | 'persistent') {
    return values.map((p) => p.x.toFixed(2) + ',' + (97 - (92 * p[key]) / max).toFixed(2)).join(' ')
  }
  return { max, afterglow: points('afterglow'), persistent: points('persistent'), at }
})
const readingsId = useId()
// The chart, slider and snapshot use one cursor sample, before observer losses.
const source = computed(() => chart.value.at(ui.utcMs))
defineExpose({ sourceLight: () => source.value })
function interpret() {
  return dominantLight(source.value.afterglow, source.value.persistent)
}
const current = computed(() => {
  const light = source.value
  return [
    { name: 'Afterglow', label: significant(light.afterglow), color: '#7be6d7', dash: 'none' },
    { name: 'Persistent', label: significant(light.persistent), color: '#ffb567', dash: '6 3' },
  ]
})
</script>

<template>
  <section class="train-deck study-timeline" aria-label="Train timeline">
    <div class="chart-tools row">
      <strong class="caption">Source light <span>· relative</span></strong>
      <button
        class="range"
        :title="
          !zoom && (age < 0 || age > 30000) ? 'First 30 seconds · moves to flight end' : undefined
        "
        :data-active="zoom"
        :aria-label="zoom ? 'All 15 minutes' : 'First 30 seconds'"
        :aria-description="
          zoom
            ? 'Showing the first 30 seconds after flight end.'
            : age < 0 || age > 30000
              ? 'Showing all 15 minutes. First 30 seconds moves the cursor to flight end.'
              : 'Showing all 15 minutes after flight end.'
        "
        @click="toggle"
      >
        {{ zoom ? 'All 15 min' : 'First 30 s' }}
      </button>
      <ChartReadings
        :description-id="readingsId"
        quantity="Source light · relative"
        :time="
          new Date(ui.utcMs).toISOString().slice(11, 23) +
          ' UTC · ' +
          trainAge(age) +
          ' from flight end'
        "
        :readings="current"
        :interpret="interpret"
        :scale-note="age < 0 ? 'During flight, before the chart begins.' : ''"
      />
      <StudyPlotActions :display="display" @hide="emit('hide')" />
    </div>
    <div class="row key">
      <span class="line">Afterglow</span><span class="line slow">Persistent</span>
      <span class="study-utc ui-number"
        >{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span
      >
    </div>
    <div class="plot">
      <div class="axis">
        <span>{{ significant(chart.max) }}</span><span>0</span>
      </div>
      <div class="track ui-focus" :style="{ '--x': progress * 100 + '%' }">
        <svg
          class="ui-chart"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          role="img"
          aria-label="Relative afterglow and persistent source light by time after flight"
        >
          <path
            class="grid-line"
            d="M0 5H1000 M0 51H1000 M0 97H1000"
            stroke="#ffffff20"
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
          <polygon
            class="tint"
            :points="'0,97 ' + chart.persistent + ' 1000,97'"
            fill="#ffb46716"
          />
          <polyline
            :points="chart.persistent"
            fill="none"
            stroke="#ffb567"
            stroke-dasharray="6 3"
            stroke-width="1.8"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            :points="chart.afterglow"
            fill="none"
            stroke="#7be6d7"
            stroke-width="1.8"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div class="cursor chart-cursor"></div>
        <input
          aria-label="Time after flight"
          :aria-describedby="readingsId"
          type="range"
          :aria-valuetext="timeFromFlightEnd(age)"
          min="0"
          :max="span"
          :step="zoom ? 10 : 100"
          :value="progress * span"
          @input="scrub"
        />
        <div class="row ticks">
          <span>Flight end</span>
          <span v-for="i in 3" :key="i">{{ zoom ? i * 10 + ' s' : i * 5 + ' min' }}</span>
        </div>
      </div>
    </div>
    <StudyTransport
      ref="stamp"
      workspace="train"
      :inspection="ui"
      :compact="compact"
      :step="ui.trainStepMs"
      :age="trainAge(age)"
      :rates="trainRates"
      v-model:playing="playing"
      v-model:rate="rate"
      @seek="(time, play) => emit('seek', time, play)"
    >
      <button :disabled="!ui.thermal?.light.peak" @click="emit('seek', ui.thermal!.peakMs)">
        Emission peak
      </button>
      <button :aria-pressed="age === 0" aria-description="Physical flight end" @click="seek(0)">
        Flight end
      </button>
      <button
        v-for="s in times"
        :key="s"
        :aria-pressed="Math.abs(age - 1000 * s) < 1"
        @click="seek(s)"
      >
        +{{ s < 60 ? s + 's' : s / 60 + 'm' }}
      </button>
    </StudyTransport>
  </section>
</template>
