<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { CalendarDays, Pause, Play, RotateCcw } from '@lucide/vue'
import {
  detailWindow,
  historicalSpeeds,
  readInstant,
  shiftDays,
  shiftedUtc,
} from './historicalTime'
import type { Study } from './study'

const { study, landmarks } = defineProps<{
  study: Study
  landmarks: readonly { label: string; utcMs: number }[]
}>()
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const iso = computed(() => new Date(study.utcMs).toISOString())
const date = computed(() => iso.value.slice(0, 10))
const time = computed(() => iso.value.slice(11, 19))
const first = computed(() => dateOf(study.scene.startUtcMs))
const last = computed(() => dateOf(study.scene.endUtcMs))
const atEnd = computed(() => study.utcMs >= study.scene.endUtcMs)

// Keep the short window stationary while dragging. Only shift it if the
// clock moves past an edge through playback or a separate navigation action.
const span = ref<'all' | 'detail'>('all')
const detail = ref(detailWindow(study.scene, study.utcMs))
const recenter = () => {
  detail.value = detailWindow(study.scene, study.utcMs)
}
watch([() => study.scene, span], recenter)
watch(
  () => study.utcMs,
  (ms) => {
    if (
      span.value === 'detail' &&
      (ms < detail.value.startUtcMs || ms >= detail.value.endUtcMs + 1000)
    )
      recenter()
  },
)
const windowBounds = computed(() => (span.value === 'detail' ? detail.value : study.scene))
const from = computed(() => windowBounds.value.startUtcMs)
const duration = computed(() => Math.floor((windowBounds.value.endUtcMs - from.value) / 1000))
const seconds = computed(() => Math.floor((study.utcMs - from.value) / 1000))
const ticks = computed(() =>
  landmarks.filter((m) => m.utcMs >= from.value && m.utcMs <= windowBounds.value.endUtcMs),
)
function pauseForSeek() {
  if (study.playing || study.replaying) study.seek(study.elapsedMs)
}
function jump(event: Event) {
  const select = event.target as HTMLSelectElement
  const value = select.value
  select.value = ''
  if (value === '-7' || value === '7') return shiftDays(study, Number(value))
  const mark = landmarks.find((m) => m.label === value)
  if (mark) study.seek(mark.utcMs - study.scene.startUtcMs)
}

const modal = useTemplateRef('modal')
const title = useId()
const boundsId = useId()
const issueId = useId()
const editDate = ref('')
const editTime = ref('')
const submitted = ref(false)
const instant = computed(() => readInstant(study.scene, editDate.value, editTime.value))
const invalid = computed(() => submitted.value && instant.value === null)
let resume = false
function edit() {
  if (!study.ready || !modal.value || modal.value.open) return
  resume = study.playing
  study.playing = false
  submitted.value = false
  editDate.value = date.value
  editTime.value = time.value
  modal.value.showModal()
}
function apply() {
  submitted.value = true
  if (instant.value === null || !study.ready) return
  resume = false
  study.seek(instant.value - study.scene.startUtcMs)
  modal.value?.close()
}
function dismiss() {
  if (resume && study.ready) study.playing = true
  resume = false
}
</script>

<template>
  <div class="timeline">
    <div class="history carbon-box" role="group" aria-label="Playback">
      <div class="steps">
        <button
          class="carbon-button week"
          title="Previous week"
          aria-label="Previous week"
          :disabled="shiftedUtc(study, -7) === study.utcMs"
          @click="shiftDays(study, -7)"
        >
          −7d
        </button>
        <button
          class="carbon-button"
          title="Previous day"
          aria-label="Previous day"
          :disabled="shiftedUtc(study, -1) === study.utcMs"
          @click="shiftDays(study, -1)"
        >
          −1d
        </button>
        <button
          class="carbon-icon carbon-primary"
          :title="
            study.playing ? 'Pause (Space)' : atEnd ? 'Play from start (Space)' : 'Play (Space)'
          "
          :aria-label="study.playing ? 'Pause' : 'Play'"
          @click="study.toggle"
        >
          <Pause v-if="study.playing" fill="currentColor" aria-hidden="true" />
          <Play v-else fill="currentColor" aria-hidden="true" />
        </button>
        <button
          class="carbon-button"
          title="Next day"
          aria-label="Next day"
          :disabled="shiftedUtc(study, 1) === study.utcMs"
          @click="shiftDays(study, 1)"
        >
          +1d
        </button>
        <button
          class="carbon-button week"
          title="Next week"
          aria-label="Next week"
          :disabled="shiftedUtc(study, 7) === study.utcMs"
          @click="shiftDays(study, 7)"
        >
          +7d
        </button>
      </div>
      <button
        class="carbon-button clock"
        title="Set date and time"
        aria-label="Set date and time"
        aria-haspopup="dialog"
        :aria-description="date + ' ' + time + ' UTC'"
        @click="edit"
      >
        <CalendarDays aria-hidden="true" />
        <time role="timer" aria-label="Simulation UTC" aria-live="off" :datetime="iso">
          <b>{{ time }} UTC</b><span>{{ date }}</span>
        </time>
      </button>
      <div class="track ui-focus">
        <span
          v-for="m in ticks"
          :key="m.label"
          class="tick"
          aria-hidden="true"
          :style="{ left: (100 * (m.utcMs - from)) / (duration * 1000) + '%' }"
        ></span>
        <input
          type="range"
          aria-label="Study time"
          :aria-valuetext="date + ' ' + time + ' UTC'"
          min="0"
          :max="duration"
          step="1"
          :value="seconds"
          :style="{ '--level': (100 * seconds) / duration + '%' }"
          @pointerdown="pauseForSeek"
          @input="
            study.seek(
              from -
                study.scene.startUtcMs +
                ($event.target as HTMLInputElement).valueAsNumber * 1000,
            )
          "
        />
      </div>
      <select v-model="span" class="span" title="Timeline span" aria-label="Timeline span">
        <option value="all">All dates</option>
        <option value="detail">2 hours</option>
      </select>
      <select class="jump" aria-label="Jump to" title="Jump to a date or event" @change="jump">
        <option value="" disabled selected>Jump</option>
        <option value="-7" :disabled="shiftedUtc(study, -7) === study.utcMs">Previous week</option>
        <option value="7" :disabled="shiftedUtc(study, 7) === study.utcMs">Next week</option>
        <optgroup label="Events · UTC">
          <option v-for="m in landmarks" :key="m.label" :value="m.label">
            {{ m.label }} · {{ new Date(m.utcMs).toISOString().slice(0, 16).replace('T', ' ') }}
          </option>
        </optgroup>
      </select>
      <button
        class="carbon-button replay"
        :aria-label="study.replaying ? 'Replaying' : 'Replay'"
        :title="
          study.replaying ? 'Replaying' : 'Replay up to 15 seconds at ' + study.rate + '× (R)'
        "
        :disabled="study.replaying || study.elapsedMs <= 0"
        @click="study.replay"
      >
        <RotateCcw aria-hidden="true" />
        <span>{{ study.replaying ? 'Replaying' : 'Replay' }}</span>
      </button>
      <select
        class="speed"
        aria-label="Playback speed"
        title="Playback speed"
        :value="study.rate"
        :disabled="study.replaying"
        @change="study.setRate(Number(($event.target as HTMLSelectElement).value))"
      >
        <option
          v-if="study.replaying && !historicalSpeeds.includes(study.rate)"
          :value="study.rate"
        >
          {{ study.rate }}×
        </option>
        <option v-for="rate in historicalSpeeds" :key="rate" :value="rate">{{ rate }}×</option>
      </select>
    </div>
    <dialog
      ref="modal"
      class="carbon-surface"
      :aria-labelledby="title"
      @keydown.stop
      @close="dismiss"
    >
      <form novalidate @submit.prevent="apply">
        <h2 :id="title">Set date and time</h2>
        <p :id="boundsId">{{ study.scene.name }} · {{ first }} to {{ last }} UTC</p>
        <div class="fields">
          <label
            >Date<input
              type="date"
              v-model="editDate"
              :min="first"
              :max="last"
              required
              autofocus
              :aria-invalid="invalid"
              :aria-describedby="invalid ? issueId : boundsId"
          /></label>
          <label
            >Time (UTC)<input
              type="time"
              step="1"
              v-model="editTime"
              required
              :aria-invalid="invalid"
              :aria-describedby="invalid ? issueId : boundsId"
          /></label>
        </div>
        <p v-if="invalid" :id="issueId" role="alert">
          Enter a complete time and a date from {{ first }} to {{ last }} UTC.
        </p>
        <p v-else>Apply to pause at the chosen instant.</p>
        <div class="edits">
          <button class="carbon-button" type="button" @click="modal?.close()">Cancel</button>
          <button class="carbon-primary" type="submit" :disabled="!study.ready">Apply</button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.timeline {
  container: historic / inline-size;
  pointer-events: auto;
  width: min(100%, 1050px);
  margin-inline: auto;
}
.history {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto auto auto auto;
  grid-template-areas: 'steps utc track zoom jump replay speed';
  --tap: max(var(--carbon-row), 40px);
  align-items: center;
  gap: 6px;
  padding: 4px;
}
.steps {
  grid-area: steps;
  display: flex;
  gap: 2px;
}
.history button,
.history select {
  min-width: var(--tap);
  min-height: var(--tap);
  padding-inline: 6px;
  font-size: 13px;
  white-space: nowrap;
}
.history select {
  font-family: var(--carbon-sans);
  height: var(--tap);
}
.clock {
  grid-area: utc;
  gap: 7px;
  background: var(--carbon-field);
}
time {
  display: grid;
  font: 12px/1.3 var(--carbon-mono);
  color: inherit;
}
time b {
  font-size: 13px;
}
time span {
  color: var(--carbon-soft);
}
.span {
  grid-area: zoom;
  width: 88px;
}
.jump {
  grid-area: jump;
  width: 72px;
}
.replay {
  grid-area: replay;
  gap: 5px;
}
.speed {
  grid-area: speed;
  width: 80px;
}
.track {
  grid-area: track;
  position: relative;
  min-width: 0;
  margin-inline: 9px;
  border-radius: var(--carbon-control);
}
.track input {
  display: block;
  width: calc(100% + 16px);
  height: var(--tap);
  margin: 0 -8px;
}
.tick {
  position: absolute;
  pointer-events: none;
  width: 2px;
  height: 6px;
  background: var(--carbon-main);
  top: calc(50% + 7px);
  transform: translateX(-50%);
}
.track:focus-within {
  --accent: var(--carbon-ink);
  --field-line: #65676b;
}
.track:focus-within .tick {
  background: var(--carbon-ink);
}
dialog {
  overscroll-behavior: contain;
  border-radius: var(--carbon-radius);
  pointer-events: auto;
}
dialog::backdrop {
  background: #040609b3;
  backdrop-filter: none;
}
form {
  padding: 16px;
  display: grid;
  gap: 10px;
}
h2 {
  font-size: 16px;
  margin: 0;
}
p {
  color: var(--carbon-soft);
  font-size: 13px;
}
p[role='alert'] {
  color: var(--carbon-warning);
}
.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(157px, 100%), 1fr));
  gap: 8px;
}
label {
  display: grid;
  gap: 4px;
  font-size: 13px;
}
.fields input {
  min-height: var(--carbon-row);
  min-width: 0;
  width: 100%;
  padding: 4px 6px;
  border-radius: var(--carbon-control);
  border: 1px solid var(--carbon-line);
  background: var(--carbon-field);
  color: var(--carbon-text);
  font: 14px var(--carbon-sans);
}
.edits {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
.edits button {
  min-width: 85px;
}

@container historic (max-width:810px) {
  .week,
  .replay span {
    display: none;
  }
}
@container historic (max-width:660px) {
  .history {
    gap: 4px;
  }
  .history button,
  .history select {
    padding-inline: 3px;
    min-width: 36px;
  }
  .clock {
    gap: 4px;
  }
  time b {
    font-size: 12px;
  }
  .span {
    width: 84px;
  }
  .jump {
    width: 62px;
  }
  .speed {
    width: 70px;
  }
}
@container historic (max-width:509px) {
  .history {
    grid-template-columns: auto minmax(0, 1fr) auto auto auto;
    grid-template-areas:
      'steps steps jump replay speed'
      'utc track track track zoom';
    row-gap: 0;
  }
  .steps button {
    flex: 1;
  }
}
@container historic (max-width: 330px) or ((min-width: 510px) and (max-width: 565px)) {
  .clock svg {
    display: none;
  }
  .history {
    column-gap: 2px;
  }
}
</style>
