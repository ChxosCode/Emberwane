<script setup lang="ts">
import { authoredLabel, type AuthoredSky } from '../observer/authoredSky'
import { useShower } from '../observer/shower'
import { computed, watch, useId, useTemplateRef } from 'vue'
import { ChevronLeft, ChevronRight, Eye, Sparkles, Crosshair } from '@lucide/vue'

import { showerKey, type ProfileChoice, type StructureChoice } from '../simulation/showers'
import { expectedLabel, fieldDirection, simulationSeedHint } from '../observer/activityReadings'
import type { Conditions } from '../simulation/visibility/environment'
import type { ObserverSite } from '../astronomy/earth'
import type { ReportSighting as Sighting, SkyPeak, SkyModel } from '../observer/skyReport'
import { modelLabels } from '../observer/plot'
import { MINUTE_MS, type EntryWindow } from '../observer/entries'
import { SEARCH_MINUTES } from '../observer/skyReport'
import { useSkyReport } from '../observer/useSkyReport'
import { chanceLabel } from '../observer/flightVisibility'
import TimelinePicker from './TimelinePicker.vue'
import { nearestTick, retainTimelineFocus } from '../observer/timelineSelection'

const shower = useShower()
const legendId = useId()
const props = defineProps<{
  conditions: Conditions
  authored: AuthoredSky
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
  cancelByUser,
  cancelSearch,
  retry,
} = useSkyReport(() => request.value, inspect)
const plot = useTemplateRef('plot')
const candidates = computed(() => report.value?.candidates ?? [])
watch([report, searching], () =>
  retainTimelineFocus(timeline.value, () =>
    plot.value?.getClientRects().length ? plot.value : timeline.value,
  ),
)
const breakdown = computed(() => {
  const minute = report.value,
    sources = minute?.sources
  if (!minute || !sources) return []
  return [
    { name: 'Generated', ...sources.generated },
    { name: 'Authored', ...sources.authored },
    {
      name: 'Combined',
      candidates: minute.candidates.length,
      expected: minute.expected,
      seen: minute.seen,
    },
  ]
})
const choices = computed(() =>
  candidates.value.map((s) => ({
    id: s.flight.entry.id,
    utcMs: s.bestMs,
    detail:
      (s.flight.entry.draws ? authoredLabel(props.authored, s.flight.entry.id) + ' · ' : '') +
      'Path ' +
      chanceLabel(s.probability) +
      (s.seen ? ' · Seen in field' : ''),
    value: s,
  })),
)
watch([() => props.revision, () => props.selected?.entry.id], () => {
  cancelSearch()
})
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 19)
const fraction = (ms: number) => Math.max(0, Math.min(1, (ms - startMs.value) / MINUTE_MS))
function clickTick(e: MouseEvent) {
  if (props.fast || report.value?.startMs !== props.windowData.startMs) return
  const selected = nearestTick(e, props.windowData, candidates.value, (s) => s.flight.peakMs)
  if (selected) inspect(selected, selected.bestMs)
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
    <div v-if="!selected" :class="{ unavailable: !report }">
      <div class="line">
        <span
          >All sky<template v-if="report">
            · {{ candidates.length }}
            {{ candidates.length === 1 ? 'candidate' : 'candidates' }}</template
          ></span
        >
        <button
          aria-label="Previous minute"
          :disabled="startMs <= windowData.earliestUtcMs"
          @click="emit('skip', -60)"
        >
          <ChevronLeft :size="16" />
        </button>
        <button aria-label="Next minute" @click="emit('skip', 60)">
          <ChevronRight :size="16" />
        </button>
      </div>
      <p class="population" v-if="report?.sources">
        {{ report.sources.generated.candidates }} generated ·
        {{ report.sources.authored.candidates }} authored
      </p>
      <button
        ref="plot"
        class="plot minute-plot"
        aria-label="Inspect nearest candidate"
        :aria-describedby="legendId"
        :aria-disabled="!candidates.length"
        :tabindex="candidates.length ? undefined : -1"
        @click="clickTick"
        title="Select an emission peak to inspect the meteor at best contrast."
      >
        <i
          v-for="s in candidates"
          :key="s.flight.entry.id"
          :class="{ seen: s.seen, authored: !!s.flight.entry.draws }"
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
      <p :id="legendId">
        <template v-if="report?.sources"
          >Ticks mark emission peaks. Squares mark authored meteors.</template
        >
        <template v-else>Ticks mark {{ modelLabels[model] }} emission peaks.</template> Taller ticks
        mean a higher chance of detection if watching the path. Select one to inspect best contrast.
      </p>
    </div>
    <p v-if="fast">
      Pause or slow to {{ model === 'empirical' ? '60' : '1' }}× to calculate sightings.
    </p>
    <template v-else-if="report">
      <template v-if="!selected">
        <div class="ref-field">
          <div class="line"><Eye :size="15" />Fixed reference field</div>
          <span class="direction">{{ fieldDirection(conditions.azimuthDeg) }}</span>
          <dl class="result ui-readings" data-testid="sightings">
            <dt>Expected detections</dt>
            <dd>{{ expectedLabel(report.expected) }}</dd>
            <dt>Simulated detections</dt>
            <dd>{{ report.seen }}</dd>
          </dl>
          <p>
            The reference observer watches this field independently of your camera. Diamonds mark
            simulated detections.
          </p>
          <details v-if="report.sources">
            <summary>Detection breakdown</summary>
            <table aria-label="Detections by source">
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Candidates</th>
                  <th scope="col">Expected</th>
                  <th scope="col">Simulated</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in breakdown" :key="row.name">
                  <th scope="row">{{ row.name }}</th>
                  <td>{{ row.candidates }}</td>
                  <td>{{ expectedLabel(row.expected) }}</td>
                  <td>{{ row.seen }}</td>
                </tr>
              </tbody>
            </table>
            <p>
              Generated counts exclude replaced originals. Authored meteors use their applied
              Thermal trials. Overlapping events count separately even if they look like one meteor.
            </p>
          </details>
        </div>
        <p v-if="report.obscured">
          The horizon or landscape blocked every luminous path this minute. Try another minute or
          site.
        </p>
        <p v-else-if="!report.candidates.length && report.brightest">
          Light reached this site, but no flight cleared the detection threshold. Review Sky
          conditions.
        </p>
        <p v-else-if="!report.candidates.length && !windowData.activity && !report.sources">
          Outside the {{ shower.singular }} season. Try a date near the
          {{ shower.guide.peakLabel ?? 'shower peak' }}.
        </p>
        <p v-else-if="!report.candidates.length">
          No luminous flights peaked this minute. Try another minute.
        </p>
        <p v-else-if="!report.seen">
          The reference observer reported no meteors this minute. Use Sighting to search ahead.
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
            aria-description="Highest detection chance when watching the path. Opens at best contrast."
            title="Highest detection chance when watching the path"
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
          aria-description="Go to the next simulated detection at best contrast in the fixed reference field."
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
      <details v-if="!selected">
        <summary>How to read this minute</summary>
        <p>
          Each candidate has a nonzero chance of detection somewhere along its path. The whole sky
          includes meteors beyond the local entry region.
        </p>
        <p>
          Expected detections add up each flight’s probability in the reference field. The observer
          seed determines which flights that observer reports.
          <template v-if="report.sources"
            >The simulation seed and minimum mass affect the generated shower only.</template
          >
          <template v-else>{{ simulationSeedHint }}</template>
        </p>
        <p>
          Emission peaks set the reporting minute. The picker, candidate controls and Most
          detectable open at best contrast along the path. Sighting uses best contrast in the
          reference field. Brightest received opens at maximum light reaching this site, even below
          the detection threshold.
        </p>
      </details>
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
      <button v-if="searching" @click="feedbackAction(cancelByUser)" aria-label="Cancel search">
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
.pair {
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
button:hover:enabled:not([aria-disabled='true']) {
  background: var(--hover);
  color: var(--text);
}
/* Keep a focused minute in place across report changes without showing
   an empty chart to other visitors before a result is available. */
.unavailable:not(:focus-within) {
  display: none;
}
.plot[aria-disabled='true'] {
  cursor: default;
  opacity: 0.52;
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
  background: var(--tick-ink, #85e5dab5);
}
.plot i.seen {
  background: var(--tick-ink, var(--accent));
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
  background: var(--tick-ink, var(--action));
  transform: rotate(45deg);
}
.plot b {
  height: 100%;
  width: 1px;
  background: var(--tick-ink, white);
  z-index: 2;
}
.plot b::before {
  content: '';
  position: absolute;
  border-top: 5px solid var(--tick-ink, white);
  border-inline: 4px solid transparent;
  left: -3px;
}
.times {
  font: var(--size-axis) var(--font-mono);
  color: var(--muted);
}
.population {
  margin: 0 0 var(--space-1);
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--size-note);
  line-height: 1.4;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: var(--space-1) 0;
  text-align: right;
  overflow-wrap: anywhere;
}
th {
  font-weight: 500;
  color: var(--secondary);
}
th:first-child {
  text-align: left;
}
tbody tr:last-child {
  border-top: 1px solid var(--line);
  color: var(--mint);
}
tbody tr:last-child th {
  color: inherit;
}
.ref-field {
  padding: 12px 0;
  margin-top: var(--space-3);
  border-block: 1px solid #ffffff22;
}
.ref-field .line {
  justify-content: flex-start;
  font-weight: 500;
  color: var(--text);
  gap: 6px;
}
.direction {
  display: block;
  font-size: var(--size-note);
  font-variant-numeric: tabular-nums;
  margin-block: var(--space-1) var(--space-2);
}
.result {
  row-gap: var(--space-1);
}
.result dd {
  font-size: var(--size-body);
}
.result dd:last-child {
  color: var(--accent);
}
summary {
  cursor: pointer;
  padding-block: var(--space-2);
  min-height: var(--control-height);
  font-size: var(--size-note);
}
summary:hover,
details[open] summary {
  color: var(--mint);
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
