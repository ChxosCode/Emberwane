<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { civil } from '../../exploration/civil'
import { eventSpan, hiddenParts, instantLabel, localDuration, nightTrack } from './timing'
import type { Opportunity } from '../../opportunities/types'

const props = defineProps<{
  item: Opportunity
  utcMs: number
  night?: boolean
  compact?: boolean
  preview?: boolean
}>()
const emit = defineEmits<{ seek: [utcMs: number] }>()
const eclipse = computed(() => props.item.eclipse!)
const zone = computed(() => props.item.place.zone)
const span = computed(() => eventSpan(eclipse.value))
const daylight = computed(() =>
  props.night ? nightTrack(eclipse.value, props.item.site, zone.value, props.item.utcMs) : null,
)
const bounds = computed(() => daylight.value ?? span.value)
const position = (t: number) => {
  const { startUtcMs: a, endUtcMs: b } = bounds.value
  return Math.max(0, Math.min(1, (t - a) / (b - a)))
}
const offset = (t: number) => position(t) * 100 + '%'
const part = (start: number, end: number) => ({
  left: offset(start),
  width: (position(end) - position(start)) * 100 + '%',
})
const bands = computed(() => {
  const { u1, u2, u3, u4 } = eclipse.value.event
  const { startUtcMs: start, endUtcMs: end } = span.value
  return {
    outer: part(start, end),
    partial: u1 !== null && u4 !== null ? part(u1, u4) : null,
    total: u2 !== null && u3 !== null ? part(u2, u3) : null,
    gaps: hiddenParts(eclipse.value).map(({ startUtcMs, endUtcMs }) => part(startUtcMs, endUtcMs)),
  }
})
const label = computed(() =>
  props.night ? 'Observing night' : props.preview ? 'Eclipse preview time' : 'Eclipse time',
)
const caption = computed(() => {
  const { riseUtcMs: rise, setUtcMs: set, intervals } = eclipse.value
  if (!intervals.length) return 'Moon below horizon throughout'
  if (!rise && !set) return ''
  const messages = []
  if (rise) messages.push({ utc: rise, name: 'Moonrise' })
  if (set) messages.push({ utc: set, name: 'Moonset' })
  return (
    messages
      .sort((a, b) => a.utc - b.utc)
      .map((m) => m.name + ' ' + clock(m.utc))
      .join(' · ') + ' · Hatched when below horizon'
  )
})
const clock = (instant: number) => civil(instant, zone.value).clock.slice(0, 5)
const hint = useId()
const durationId = useId()
const available = computed(() =>
  Math.floor((bounds.value.endUtcMs - bounds.value.startUtcMs) / 1000),
)
const at = computed(() => Math.floor((props.utcMs - bounds.value.startUtcMs) / 1000))
const clamped = computed(() => Math.max(0, Math.min(at.value, available.value)))
const out = computed(() => at.value !== clamped.value)
const draft = ref<number>()
const cursor = computed(() => draft.value ?? clamped.value)
const instant = computed(() => bounds.value.startUtcMs + 1000 * cursor.value)
let pending: number | undefined
let raf: number | undefined
function cancel() {
  if (raf !== undefined) cancelAnimationFrame(raf)
  raf = undefined
  pending = draft.value = undefined
}
watch(bounds, cancel)
onBeforeUnmount(cancel)
function scrub(ev: Event, commit: boolean) {
  const seconds = (ev.target as HTMLInputElement).valueAsNumber
  if (!Number.isFinite(seconds)) return
  const t = bounds.value.startUtcMs + seconds * 1000
  if (commit) {
    cancel()
    if (t !== props.utcMs) emit('seek', t)
    return
  }
  draft.value = seconds
  pending = t
  if (raf !== undefined) return
  raf = requestAnimationFrame(() => {
    const target = pending
    cancel()
    if (target !== undefined) emit('seek', target)
  })
}
</script>
<template>
  <div class="scale" :class="{ night, compact }">
    <div v-if="daylight" aria-hidden="true" class="legend">
      <span v-for="(tick, index) in daylight.ticks" :key="index">{{ tick }}</span>
    </div>
    <div v-else-if="!compact" class="legend">
      <span>{{ clock(span.startUtcMs) }}</span>
      <strong :id="durationId">{{
        eclipse.intervals.length ? localDuration(eclipse) : 'Eclipse below horizon'
      }}</strong>
      <span>{{ clock(span.endUtcMs) }}</span>
    </div>
    <label class="ruler ui-focus">
      <span class="rail" :style="{ backgroundImage: daylight?.gradient }" aria-hidden="true">
        <i class="band outer" :style="bands.outer"></i>
        <i v-if="bands.partial" class="band partial" :style="bands.partial"></i>
        <i v-if="bands.total" class="band total" :style="bands.total"></i>
        <i v-for="gap in bands.gaps" :key="gap.left" class="band gap" :style="gap"></i>
        <i class="peak" :style="{ left: offset(eclipse.event.peak) }"></i>
      </span>
      <span
        v-if="!out || draft !== undefined"
        class="cursor"
        :style="{ left: offset(instant) }"
        aria-hidden="true"
      ></span>
      <input
        type="range"
        min="0"
        :max="available"
        step="1"
        :value="cursor"
        :aria-label="label"
        :aria-describedby="night || compact ? hint : durationId + ' ' + hint"
        :aria-valuetext="instantLabel(instant, zone)"
        @input="scrub($event, false)"
        @change="scrub($event, true)"
      />
    </label>
    <small
      :id="hint"
      :class="{ 'ui-sr-only': night || !caption || (!compact && !eclipse.intervals.length) }"
      >{{ caption || 'Drag or use the arrow keys to pause at a moment.' }}</small
    >
  </div>
</template>
<style scoped>
.scale {
  min-width: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--carbon-soft);
}
.legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.legend strong {
  font-weight: 500;
  text-align: center;
  text-wrap: balance;
  color: var(--carbon-text);
}
.ruler {
  position: relative;
  display: block;
  height: 34px;
  border-radius: 3px;
  isolation: isolate;
}
.rail,
.band,
.peak,
.cursor,
.cursor::before,
input {
  position: absolute;
}
.rail {
  inset-inline: 0;
  top: calc(50% - 6px);
  height: 12px;
  overflow: hidden;
  background: #4b5462;
  border-radius: 3px;
}
.band {
  height: 100%;
  bottom: 0;
}
.outer {
  background: #535e76;
}
.partial {
  background: #97694c;
}
.total {
  background: #e4a77d;
  min-width: 2px;
}
.night .rail {
  top: calc(50% - 10px);
  height: 20px;
}
.night .band {
  height: 6px;
}
.gap {
  background: repeating-linear-gradient(125deg, #15181bd6 0 4px, #646970b8 4px 6px);
}
.peak {
  height: 100%;
  width: 1.5px;
  background: #fff9;
}
.cursor {
  width: 3px;
  top: calc(50% - 13px);
  height: 26px;
  transform: translateX(-50%);
  background: white;
  box-shadow: 0 0 2px #131418;
  border-radius: 2px;
}
.cursor::before {
  content: '';
  width: 9px;
  height: 5px;
  top: 0;
  left: -3px;
  background: white;
  border-radius: 2px;
}
input {
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: ew-resize;
  touch-action: pan-y;
}
input::-webkit-slider-thumb {
  appearance: none;
  width: 1px;
}
input::-moz-range-thumb {
  width: 1px;
}
small {
  display: block;
  color: inherit;
  font-size: 12px;
  margin-bottom: 4px;
  line-height: 1.4;
}
.ruler:focus-within .cursor {
  box-shadow: 0 0 0 1px #141518;
}
@media (pointer: coarse) {
  .ruler {
    height: 44px;
  }
}
@media (forced-colors: active) {
  .rail,
  .cursor {
    forced-color-adjust: none;
  }
}
</style>
