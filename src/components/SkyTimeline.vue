<script setup lang="ts">
import { useShower } from '../observer/shower'
import { computed, watch, useTemplateRef } from 'vue'
import { ChevronLeft, ChevronRight, Eye, Sparkles, Crosshair } from '@lucide/vue'

import { showerKey, type ProfileChoice, type StructureChoice } from '../simulation/showers'
import { FIELD_ALTITUDE_DEG } from '../simulation/visibility/sightings'
import type { Conditions } from '../simulation/visibility/environment'
import type { ObserverSite } from '../astronomy/earth'
import type { ReportSighting as Sighting, SkyPeak, SkyModel } from '../observer/skyReport'
import { modelLabels } from '../observer/plot'
import { MINUTE_MS, type EntryWindow } from '../observer/entries'
import { SEARCH_MINUTES } from '../observer/skyReport'
import { useSkyReport } from '../observer/useSkyReport'
import { chanceLabel } from '../observer/flightVisibility'
import TimelinePicker from './TimelinePicker.vue'

const shower = useShower()
const props = defineProps<{
  conditions: Conditions
  site: ObserverSite
  model: SkyModel
  profile: ProfileChoice
  structure: StructureChoice
  windowData: EntryWindow
  revision: number
  selected: SkyPeak | null
  minimumMg: number
  seed: number
  fast: boolean
}>()
const timeline = useTemplateRef('timeline')
function feedbackAction(action: () => void) {
  if (document.activeElement?.closest('.cancel')) timeline.value?.focus({ preventScroll: true })
  action()
}
const picked = defineModel<string>('picked', { default: '' })
const emit = defineEmits<{ inspect: [s: Sighting, time: number]; skip: [delta: number] }>()
function inspect(s: Sighting, time: number) {
  cancel()
  emit('inspect', s, time)
}
const startMs = computed(() => {
  const { epochUtcMs, startMs } = props.windowData
  if (!props.selected) return startMs
  return epochUtcMs + Math.floor((props.selected.peakMs - epochUtcMs) / MINUTE_MS) * MINUTE_MS
})
// Replacing the window on each tick must not restart a minute's report.
const earliest = computed(() => props.windowData.earliestUtcMs)
const request = computed(() =>
  props.fast
    ? null
    : {
        startMs: startMs.value,
        earliestUtcMs: earliest.value,
        showerKey: showerKey(shower.value),
        model: props.model,
        profile: props.profile,
        structure: props.structure,
        site: props.site,
        conditions: props.conditions,
        seed: props.seed,
        minimumMg: props.minimumMg,
      },
)
const {
  report,
  searching,
  notice,
  progress,
  minute,
  failed,
  phase,
  find,
  cancel,
  cancelSearch,
  retry,
} = useSkyReport(() => request.value, inspect)
const choices = computed(() =>
  (report.value?.candidates ?? []).map((s) => ({
    id: s.flight.entry.id,
    utcMs: s.bestMs,
    detail: chanceLabel(s.probability) + (s.seen ? ' · Seen' : ''),
    value: s,
  })),
)
watch([() => props.revision, () => props.selected?.entry.id], () => {
  cancelSearch()
})
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 19)
const fraction = (ms: number) => Math.max(0, Math.min(1, (ms - startMs.value) / MINUTE_MS))
function clickTick(e: MouseEvent) {
  const peaks = report.value?.candidates
  if (!peaks?.length) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const target =
    startMs.value + MINUTE_MS * (e.detail === 0 ? 0 : (e.clientX - rect.left) / rect.width)
  const diff = (s: Sighting) => Math.abs(s.flight.peakMs - target)
  const selected = peaks.reduce((a, b) => (diff(a) < diff(b) ? a : b))
  inspect(selected, selected.bestMs)
}
function search(mode: 'previous' | 'next' | 'sighting') {
  find(
    mode,
    props.selected?.peakMs ?? props.windowData.utcMs,
    props.windowData.epochUtcMs,
    props.selected?.entry.id,
  )
}
</script>
<template>
  <div class="timeline" tabindex="-1" ref="timeline" role="group" aria-label="All sky timeline">
    <p v-if="fast">
      Pause or slow to {{ model === 'empirical' ? '60' : '1' }}× to calculate sightings.
    </p>
    <template v-else-if="report">
      <template v-if="!selected">
        <div class="line">
          <span>All sky · {{ report.candidates.length }} candidates</span>
          <button
            aria-label="Previous minute"
            :disabled="startMs <= windowData.epochUtcMs"
            @click="emit('skip', -60)"
          >
            <ChevronLeft :size="16" />
          </button>
          <button aria-label="Next minute" @click="emit('skip', 60)">
            <ChevronRight :size="16" />
          </button>
        </div>
        <button
          class="plot"
          aria-label="Inspect nearest candidate"
          :disabled="!report.candidates.length"
          @click="clickTick"
          title="Taller ticks indicate greater detection probability. Gold marks reference sightings."
        >
          <i
            v-for="s in report.candidates"
            :key="s.flight.entry.id"
            :class="{ seen: s.seen }"
            :style="{
              left: 100 * fraction(s.flight.peakMs) + '%',
              height: 12 + 86 * Math.sqrt(s.probability) + '%',
            }"
          ></i>
          <b :style="{ left: 100 * fraction(windowData.utcMs) + '%' }"></b>
        </button>
        <div class="times">
          <span>{{ clock(startMs) }}</span> UTC <span>{{ clock(startMs + MINUTE_MS) }}</span>
        </div>
        <p>
          {{ modelLabels[model] }} flights. Taller ticks mean higher detection probability. Gold
          marks reference sightings with a diamond.
        </p>
        <div class="ref-field">
          <div class="line">
            <Eye :size="15" />Reference field<span
              >{{ conditions.azimuthDeg }}° AZ · {{ FIELD_ALTITUDE_DEG }}° ALT</span
            >
          </div>
          <div class="result" data-testid="sightings">
            <span>{{ report.expected.toFixed(2) }} expected</span
            ><span>{{ report.seen }} seen</span>
          </div>
          <p>
            Expected is the average for this field. Seen counts detections by the simulated observer
            this minute.
          </p>
        </div>
        <template v-if="!report.candidates.length">
          <p>No detectable flights this minute.</p>
          <p>
            {{
              windowData.activity === 0
                ? 'Outside the ' +
                  shower.singular +
                  ' season. Try a date near the ' +
                  (shower.guide.peakLabel ?? 'shower peak') +
                  '.'
                : 'Try another minute or review Sky conditions.'
            }}
          </p>
        </template>
        <p v-else-if="!report.seen">
          No reference sightings this minute. Use Sighting to search ahead.
        </p>
        <div class="pair" v-if="report.brightest">
          <button
            @click="inspect(report.brightest, report.brightest.receivedMs)"
            title="Brightest received light this minute"
          >
            <Sparkles :size="14" />Brightest received
          </button>
          <button
            :disabled="!report.easiest"
            @click="report.easiest && inspect(report.easiest, report.easiest.bestMs)"
            title="Highest detection probability this minute"
          >
            Most detectable
          </button>
        </div>
      </template>
      <div class="pager">
        <button aria-label="Previous candidate" :disabled="searching" @click="search('previous')">
          <ChevronLeft :size="16" />
        </button>
        <button :disabled="searching" @click="search('next')">
          <Crosshair :size="15" />Next candidate
        </button>
        <button
          aria-label="Next reference sighting"
          title="Next reference sighting"
          :disabled="searching"
          @click="search('sighting')"
        >
          <Eye :size="15" />Sighting<ChevronRight :size="15" />
        </button>
      </div>
      <TimelinePicker
        v-if="!selected"
        v-model="picked"
        kind="candidate"
        :choices="choices"
        @inspect="inspect($event, $event.bestMs)"
      />
    </template>
    <div
      class="cancel"
      v-if="!fast && (!report || searching || notice)"
      :aria-busy="phase === 'pending'"
    >
      <span v-if="notice" role="status">{{ notice }}</span>
      <span v-else-if="phase === 'slow' || phase === 'stalled'" role="status">
        {{
          phase === 'stalled'
            ? 'No progress for 30 seconds.'
            : 'Calculation is taking longer than usual.'
        }}
      </span>
      <span v-else-if="!report && phase === 'working'" role="status">Calculating sightings…</span>
      <span v-if="searching && phase !== 'stalled'" aria-live="off"
        >Searching nearby minutes {{ minute }} of {{ SEARCH_MINUTES }}</span
      >
      <span v-if="phase !== 'pending' && progress && !failed && !notice" aria-live="off"
        >{{ progress }}%</span
      >
      <button v-if="searching" @click="feedbackAction(cancel)" aria-label="Cancel search">
        Cancel
      </button>
      <button v-if="failed || phase === 'stalled'" @click="feedbackAction(retry)">
        {{ failed ? 'Retry' : 'Restart' }} {{ report ? 'search' : 'sightings' }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.timeline {
  margin-top: var(--space-1);
}
button,
.line,
.times,
.pager,
.pair,
.result {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
button {
  justify-content: center;
  min-height: var(--control-height);
  min-width: 26px;
  border-radius: var(--radius-control);
  gap: var(--space-1);
  font-size: var(--size-body);
}
button:hover:enabled {
  background: var(--hover);
  color: var(--text);
}
.line span:first-child {
  color: var(--text);
  margin-right: auto;
}
.plot {
  width: 100%;
  height: 60px;
  position: relative;
  border-radius: 0;
  border-block: 1px solid var(--line);
  background: repeating-linear-gradient(90deg, #ffffff0c 0 1px, transparent 1px calc(100% / 12));
  margin: 5px 0;
}
.plot i,
.plot b {
  position: absolute;
  width: 2px;
  bottom: 0;
  border-radius: 1px;
  background: #85e5dab5;
}
.plot i.seen {
  background: var(--accent);
  width: 3px;
  z-index: 1;
}
.plot i.seen::before {
  content: '';
  width: 7px;
  height: 7px;
  position: absolute;
  top: 0;
  left: -2px;
  background: currentColor;
  color: var(--action);
  transform: rotate(45deg);
}
.plot b {
  height: 100%;
  width: 1px;
  background: #fff;
}
.plot b::before {
  content: '';
  position: absolute;
  border-top: 5px solid white;
  border-inline: 4px solid transparent;
  left: -3px;
}
.times {
  font: var(--size-axis) var(--font-mono);
  color: var(--muted);
}
.ref-field {
  padding: 12px 0;
  margin-top: var(--space-3);
  border-block: 1px solid #ffffff22;
}
.ref-field .line {
  font-size: var(--size-note);
  gap: 6px;
}
.ref-field .line span {
  margin-left: auto;
}
.result {
  color: var(--text);
  font-size: var(--size-title);
  font-variant-numeric: tabular-nums;
  margin-top: 6px;
}
.result span:last-child {
  color: var(--accent);
}
p,
.cancel {
  font-size: var(--size-note);
  color: var(--secondary);
  margin-top: var(--space-2);
  line-height: 1.4;
}
@media (max-height: 780px) {
  .ref-field {
    padding-block: var(--space-2);
    margin-top: var(--space-2);
  }
  .plot {
    height: 48px;
  }
}
.pair {
  gap: 6px;
  margin-top: var(--space-3);
}
.pair button {
  flex: 1;
  background: #ffffff10;
  min-height: var(--control-height);
}
.pager {
  background: var(--selected);
  color: var(--mint);
  border-radius: 10px;
  padding: 3px;
  margin-top: var(--space-2);
}
.pager button:last-child {
  color: #ffc07c;
  padding-left: 6px;
}
.cancel {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  align-items: center;
  justify-content: center;
  text-align: center;
}
.cancel:empty {
  display: none;
}
.cancel button {
  color: var(--action);
  padding-inline: var(--space-2);
  min-height: var(--target);
}
@media (max-width: 360px) {
  .pager button {
    font-size: var(--size-note);
  }
}
@media (pointer: coarse) {
  .line button {
    min-width: var(--target);
  }
  .pair button {
    min-height: var(--target);
  }
}
</style>
