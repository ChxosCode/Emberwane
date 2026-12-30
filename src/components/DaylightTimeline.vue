<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { Check, Clock3, Minus, Plus, Sunset } from '@lucide/vue'
import {
  afterLastUtcMs,
  civil,
  displayDate,
  firstUtcMs,
  inRange,
  resolveWall,
  stepTime,
  type TimeUnit,
} from '../exploration/civil'
import { daylightStrip, solarPhase } from '../exploration/daylight'
import type { Travel } from '../exploration/places'
import TravelChoice from './TravelChoice.vue'

const props = defineProps<Travel & { error?: string | undefined; busy?: boolean | undefined }>()
const emit = defineEmits<{
  preview: [target: Travel]
  keep: [target: Travel | 'now']
  cancel: []
}>()
const dialog = useTemplateRef('dialog')
// The HUD follows every preview. Keep the editor's origin independent.
const { site, place, utcMs } = props
const utc = ref(false)
const zone = computed(() => (utc.value ? 'UTC' : place.zone))
const unit = ref<TimeUnit>('hour')
const entry = (at: number) => {
  const { date, clock } = civil(at, zone.value)
  return {
    date,
    clock,
    choice: (Math.floor(at / 1000) * 1000) as number | null,
    fraction: at - Math.floor(at / 1000) * 1000,
  }
}
const draft = ref(entry(utcMs))
const resolution = computed(() => resolveWall(draft.value.date, draft.value.clock, zone.value))
const target = computed(() => {
  const result = resolution.value
  if (result.kind !== 'valid') return null
  const time = result.instants.length === 1 ? result.instants[0]! : draft.value.choice
  return time !== null && result.instants.includes(time) ? time + draft.value.fraction : null
})
const valid = computed(() => target.value !== null && inRange(target.value))
const preview = computed(() => (valid.value ? target.value : null))
// Cursor changes should never rebuild the whole solar strip.
const calendarDate = computed(() => draft.value.date)
const strip = computed(() =>
  calendarDate.value >= '1899-12-31' && calendarDate.value <= '2101-01-01'
    ? daylightStrip(site, calendarDate.value, zone.value)
    : null,
)
const local = computed(() => (preview.value !== null ? civil(preview.value, place.zone) : null))
const other = computed(() =>
  preview.value === null ? null : utc.value ? local.value : civil(preview.value, 'UTC'),
)
const phase = computed(() => (preview.value === null ? '' : solarPhase(site, preview.value)))
const errorText = computed(() =>
  resolution.value.kind === 'invalid'
    ? 'Enter a complete date and time.'
    : target.value !== null && !valid.value
      ? 'Choose a time within 1900–2100 UTC.'
      : '',
)
const limits = computed(() => ({
  min: civil(firstUtcMs, zone.value).date,
  max: civil(afterLastUtcMs - 1, zone.value).date,
}))
function jump(at: number) {
  draft.value = entry(at)
}
function switchClock(next: boolean) {
  if (!valid.value || utc.value === next) return
  const before = target.value!
  utc.value = next
  jump(before)
}
function edit(field: 'date' | 'clock', event: Event) {
  const value = (event.target as HTMLInputElement).value
  draft.value = { ...draft.value, [field]: value, choice: null, fraction: 0 }
}
function step(direction: -1 | 1) {
  if (target.value === null) return
  const { date, clock, at } = stepTime(target.value, zone.value, unit.value, direction)
  if (at !== null) jump(at)
  else draft.value = { date, clock, choice: null, fraction: draft.value.fraction }
}
function scrub(event: Event) {
  if (strip.value) jump(strip.value.start + (event.target as HTMLInputElement).valueAsNumber * 1000)
}
function keep() {
  if (preview.value !== null) emit('keep', { site, place, utcMs: preview.value })
}
watch(preview, (at) => {
  if (at !== null) emit('preview', { site, place, utcMs: at })
})
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog"
    class="travel timeline carbon-surface"
    aria-labelledby="time-title"
    @click.self="emit('cancel')"
    @cancel.prevent="emit('cancel')"
  >
    <div class="body">
      <div class="row top">
        <Sunset :size="18" aria-hidden="true" />
        <h2 id="time-title">Time</h2>
        <span class="place" :title="place.name">{{ place.name }}</span>
        <small v-if="local" class="offset">{{ local.offset }}</small>
        <div class="segments" role="group" aria-label="Time display">
          <button :aria-pressed="!utc" :disabled="!valid" @click="switchClock(false)">Local</button>
          <button :aria-pressed="utc" :disabled="!valid" @click="switchClock(true)">UTC</button>
        </div>
      </div>
      <div v-if="strip" class="scale">
        <div class="track" :style="{ backgroundImage: strip.gradient }">
          <span
            v-for="tick in strip.ticks"
            :key="tick.position"
            aria-hidden="true"
            class="tick"
            :style="{ left: tick.position * 100 + '%' }"
            ><span v-if="tick.major">{{ tick.label }}</span></span
          >
          <input
            type="range"
            min="0"
            :max="(strip.end - strip.start) / 1000 - 1"
            step="1"
            aria-label="Time of day"
            :aria-valuetext="
              preview !== null
                ? draft.clock + ' ' + (utc ? 'UTC' : local?.offset) + ', ' + phase
                : 'Choose a time'
            "
            :value="target === null ? 0 : Math.floor((target - strip.start) / 1000)"
            @input="scrub"
          />
        </div>
      </div>
      <div class="row shift">
        <div class="row fields">
          <input
            type="date"
            aria-label="Observation date"
            :min="limits.min"
            :max="limits.max"
            :value="draft.date"
            :aria-invalid="!valid"
            aria-describedby="time-status"
            @input="edit('date', $event)"
          />
          <input
            type="time"
            step="1"
            aria-label="Observation time"
            :value="draft.clock"
            :aria-invalid="!valid"
            aria-describedby="time-status"
            @input="edit('clock', $event)"
          />
        </div>
        <div class="row steps">
          <button
            class="carbon-icon action"
            aria-label="Earlier"
            :disabled="target === null"
            @click="step(-1)"
          >
            <Minus aria-hidden="true" />
          </button>
          <select v-model="unit" aria-label="Time increment">
            <option
              v-for="size in ['minute', 'hour', 'day', 'month', 'year']"
              :key="size"
              :value="size"
            >
              1 {{ size }}
            </option>
          </select>
          <button
            class="carbon-icon action"
            aria-label="Later"
            :disabled="target === null"
            @click="step(1)"
          >
            <Plus aria-hidden="true" />
          </button>
          <button
            class="carbon-button action"
            :disabled="busy"
            title="Return to the present here and play at 1×"
            @click="emit('keep', 'now')"
          >
            <Clock3 aria-hidden="true" /> Go to now
          </button>
        </div>
      </div>
      <div id="time-status">
        <TravelChoice :resolution="resolution" :zone="zone" :choice="draft.choice" @select="jump" />
        <p v-if="errorText || error" role="alert" class="error">{{ errorText || error }}</p>
        <p v-if="strip && strip.end - strip.start !== 86400000" class="note">
          {{ (strip.end - strip.start) / 3600000 }} hours on this date due to a local clock change.
        </p>
        <p v-if="!utc && draft.date < '1970-01-01'" class="note">
          Historical local time may be approximate. UTC preserves the exact instant.
        </p>
      </div>
      <div class="commit">
        <small v-if="other"
          ><strong>{{ phase }}</strong> · Preview
          <span class="other"
            >{{ displayDate(other.date) }} · {{ other.clock }} {{ other.short }}</span
          >
        </small>
        <div class="row">
          <button class="carbon-button action" @click="emit('cancel')">Cancel</button>
          <button class="carbon-primary" :disabled="!valid || busy" @click="keep">
            <Check aria-hidden="true" /> {{ busy ? 'Preparing…' : 'Keep time' }}
          </button>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped src="../exploration/travel.css"></style>
<style scoped>
.timeline {
  --dock: min(82px, max(8px, var(--available-height) - 260px));
  width: 648px;
  margin: auto auto var(--dock);
  max-height: calc(var(--available-height) - var(--dock) - 8px);
}
.place {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  margin-left: 5px;
}
.top > svg,
.offset {
  flex: none;
}
.top .segments {
  flex: none;
  width: 124px;
  margin-left: auto;
}
.scale {
  padding: 4px 7px 23px;
  min-width: 0;
}
.track {
  height: 28px;
  border-radius: 3px;
  position: relative;
}
.tick {
  position: absolute;
  bottom: 0;
  width: 1px;
  height: 5px;
  background: #ffffff70;
}
.tick span {
  position: absolute;
  top: 11px;
  transform: translateX(-50%);
  font: 12px var(--carbon-mono);
  color: var(--carbon-soft);
}
.track input[type='range'] {
  position: absolute;
  inset: -6px -3px;
  background: none;
  height: 40px;
  width: calc(100% + 6px);
  --track: none;
}
.track input[type='range']:focus-visible {
  box-shadow: none;
}
.track input[type='range']::-webkit-slider-thumb {
  border: none;
  height: 36px;
  width: 6px;
  border-radius: 2px;
  margin-top: -15.5px;
  box-shadow:
    0 0 0 1px #111b,
    0 1px 5px #0008;
}
.track input[type='range']::-moz-range-thumb {
  border: none;
  height: 36px;
  width: 6px;
  border-radius: 2px;
  box-shadow:
    0 0 0 1px #111b,
    0 1px 5px #0008;
}
.scale:has(input:focus-visible) {
  background: var(--carbon-selected);
  border-radius: 3px;
}
.scale:has(input:focus-visible) .tick span {
  color: white;
  text-decoration: underline;
}
@media (forced-colors: active) {
  .track input[type='range'] {
    --track: ButtonText;
  }
}
.fields,
.fields input,
.steps select {
  flex: 1;
}
.fields input[type='date'] {
  flex: 1.1;
}
.steps {
  flex: none;
}
.steps select {
  min-width: 98px;
}
.steps .carbon-button {
  margin-left: 4px;
}
.commit strong {
  color: var(--carbon-text);
  font-weight: 600;
}
.commit .other {
  font: 12px var(--carbon-mono);
  margin-left: 7px;
}
.note {
  font-size: 12px;
  color: var(--carbon-soft);
}
#time-status:empty {
  display: none;
}
#time-status:not(:has(> *)) {
  display: none;
}
@media (max-width: 680px), (pointer: coarse) {
  .timeline {
    width: 438px;
    --dock: min(128px, max(8px, var(--available-height) - 360px));
  }
  .timeline .shift {
    flex-wrap: wrap;
  }
  .timeline .fields,
  .timeline .steps {
    flex-basis: 100%;
  }
  .timeline .steps .carbon-button {
    margin-left: 10px;
  }
  .timeline .other {
    display: block;
    margin: 2px 0 0;
    line-height: 1.4;
  }
  .commit small {
    flex: 1;
    min-width: 105px;
  }
}
@media (max-width: 390px) {
  .timeline .offset {
    display: none;
  }
  .timeline .fields input {
    padding-inline: 4px;
    font-size: 14px;
  }
  .timeline .steps .carbon-button {
    margin-left: 0;
  }
  .timeline .top .segments {
    width: 107px;
  }
}
@media (max-width: 355px) {
  .timeline .fields {
    gap: 5px;
  }
  .timeline .fields input {
    font-size: 13px;
  }
  .timeline .fields input[type='date'] {
    flex: 1;
  }
}
@media (max-height: 480px) and (orientation: landscape) {
  .timeline {
    --dock: min(62px, max(8px, var(--available-height) - 261px));
    --carbon-row: 35px;
  }
}
</style>
