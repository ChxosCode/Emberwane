<script setup lang="ts">
import { computed, toRef, useId, useTemplateRef, watch } from 'vue'
import { Pause, Play, Repeat2, RotateCcw, StepBack, StepForward } from '@lucide/vue'
import ChartReadings from './ChartReadings.vue'
import TimelineAge from './TimelineAge.vue'
import { significant } from '../observer/measurements'
import { dominantLight } from '../observer/studyInterpretation'
import { stepDuration, timeFromFlightEnd } from '../observer/timelineSteps'
import { trainHistory, type TrainRecord } from '../simulation/trains'
import { trainAge, trainRates, trainDurationS } from '../observer/useTrain'
import type { FlightInspection } from '../observer/useFlightInspection'

const props = defineProps<{
  compact: boolean
  editing: boolean
  inspection: FlightInspection
  record: TrainRecord
}>()
const ui = props.inspection
const emit = defineEmits<{ seek: [ms: number, play?: boolean] }>()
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
    stamp.value?.moved(props.record.endMs, 'Moved to end')
  } else stamp.value?.clearFeedback()
}
watch(age, (ms) => {
  if (ms > 30000) zoom.value = false
})
const step = computed(() => ui.trainStepMs / 1000)
const duration = computed(() => stepDuration(ui.trainStepMs))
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
  return { afterglow: points('afterglow'), persistent: points('persistent'), at }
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
  <section class="train-deck ui-deck" aria-label="Train timeline">
    <div class="row legend">
      <div class="source">
        <span class="caption">Source light <span>· relative</span></span>
        <span class="line">Afterglow</span>
        <span class="line slow">Persistent</span>
      </div>
      <button
        class="range"
        :data-active="zoom"
        :aria-label="zoom ? 'All 15 minutes' : 'First 30 seconds'"
        :aria-description="
          zoom
            ? 'Showing the first 30 seconds after flight end.'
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
      <span class="stamp ui-number study-utc"
        >{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span
      >
      <TimelineAge ref="stamp" :utc-ms="ui.utcMs" :editing="editing">
        <strong class="study-age ui-number" data-testid="train-age">{{ trainAge(age) }}</strong>
      </TimelineAge>
    </div>
    <div class="graph ui-focus" :style="{ '--x': progress * 100 + '%' }">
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
        <polygon class="tint" :points="'0,97 ' + chart.persistent + ' 1000,97'" fill="#ffb46716" />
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
    </div>
    <div class="row ticks">
      <span>End</span
      ><span v-for="i in 5" :key="i">{{ zoom ? i * 6 + ' s' : i * 3 + ' min' }}</span>
    </div>
    <div class="row actions study-transport">
      <div class="row transport">
        <button :aria-label="'Back ' + duration" @click="emit('seek', ui.utcMs - ui.trainStepMs)">
          <StepBack />{{ step }} s
        </button>
        <button
          class="primary ui-primary"
          :aria-label="playing ? 'Pause train' : 'Play train'"
          @click="playing = !playing"
        >
          <Pause v-if="playing" fill="currentColor" /><Play v-else fill="currentColor" />{{
            playing ? 'Pause' : 'Play'
          }}
        </button>
        <button
          :aria-label="'Forward ' + duration"
          @click="emit('seek', ui.utcMs + ui.trainStepMs)"
        >
          {{ step }} s<StepForward />
        </button>
        <strong class="edit-stamp ui-number">{{ trainAge(age) }}</strong>
        <Teleport to="#more-playback" :disabled="!compact" defer>
          <button
            title="Replay from entry"
            aria-label="Replay from entry"
            @click="emit('seek', ui.start, true)"
          >
            <RotateCcw /><span v-if="compact">Replay</span>
          </button>
          <span class="speed-title" v-if="compact">Speed</span
          ><select v-model.number="rate" aria-label="Train speed">
            <option v-for="r in trainRates" :value="r" :key="r">{{ r }}×</option>
          </select>
          <button :aria-pressed="ui.loop" aria-label="Loop train" @click="ui.loop = !ui.loop">
            <Repeat2 /><span>Loop</span>
          </button>
        </Teleport>
      </div>
      <Teleport to="#more-playback" :disabled="!compact" defer>
        <div class="row jumps" role="group" aria-label="Jump to train age">
          <button :disabled="!ui.thermal?.light.peak" @click="emit('seek', ui.thermal!.peakMs)">
            Emission peak
          </button>
          <button :aria-pressed="age === 0" aria-description="Physical flight end" @click="seek(0)">
            End
          </button>
          <button
            v-for="s in times"
            :key="s"
            :aria-pressed="Math.abs(age - 1000 * s) < 1"
            @click="seek(s)"
          >
            +{{ s < 60 ? s + 's' : s / 60 + 'm' }}
          </button>
        </div>
      </Teleport>
    </div>
  </section>
</template>
<style scoped>
.legend {
  font-size: var(--size-note);
  gap: var(--space-4);
}
.caption {
  color: var(--text);
}
.caption span {
  color: var(--muted);
}
.line {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  color: #7be6d7;
}
.line::before {
  content: '';
  width: 17px;
  border-top: 2px solid currentColor;
}
.slow {
  color: #ffb567;
}
.legend .range {
  min-height: calc(var(--control-height) - var(--space-1));
  padding: 2px var(--space-2);
  border-color: var(--line);
  font-size: var(--size-note);
}
.graph {
  position: relative;
  height: clamp(46px, 8vh, 96px);
  /* The transparent slider extends 7px past either end of the trace. */
  margin: var(--space-2) 7px 2px;
}
.cursor::before {
  box-shadow: 0 0 8px #ffffff66;
}
.actions {
  margin-top: var(--space-2);
}
@media (max-width: 930px) {
  .actions {
    margin-top: var(--space-1);
  }
  .legend {
    gap: var(--space-2);
  }
}
@media (max-width: 670px) {
  .line::before {
    width: 9px;
  }
  .age {
    margin-left: auto;
  }
  .study-age {
    font-size: var(--size-section);
  }
  .legend .range {
    padding-inline: var(--space-1);
    font-size: var(--size-axis);
  }
  .graph {
    height: 48px;
  }
}
@media (max-width: 369px) {
  .study-age {
    font-size: var(--size-note);
  }
}
@media (max-height: 540px) {
  .graph {
    height: 24px;
    margin-top: var(--space-1);
  }
  .actions {
    margin-top: 0;
  }
}
.train-deck {
  container-type: inline-size;
}
.train-deck .graph input {
  touch-action: pan-y pinch-zoom;
}
.source {
  display: flex;
  gap: inherit;
  align-items: center;
}
.slow::before {
  border-top-style: dashed;
}
@container (max-width: 510px) {
  .legend {
    flex-wrap: wrap;
    row-gap: var(--space-1);
  }
  .source {
    order: 1;
    width: 100%;
    justify-content: space-between;
    flex-wrap: wrap;
    font-size: var(--size-axis);
  }
}
@media (pointer: coarse) {
  .legend .range {
    min-height: var(--target);
    padding-inline: var(--space-2);
  }
}
</style>
