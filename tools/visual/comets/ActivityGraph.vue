<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { ChevronsDownUp, ChevronsUpDown, List, X } from '@lucide/vue'
import { activityAt } from '../../../src/astronomy/comets/activity'
import { observations } from '../../../src/astronomy/comets/photometry'
import {
  graphDates,
  graphOffset,
  graphScale,
  graphValue,
  magnitudeDifference,
  measurements,
  observingMethod,
  relative,
  sampleSummary,
  visualMagnitude,
  type Measurement,
} from './graph'
import { shiftDays } from './historicalTime'
import type { Study } from './study'

const { study, heldUtcMs, compact } = defineProps<{
  study: Study
  heldUtcMs?: number | null
  compact: boolean
}>()
const emit = defineEmits<{ close: []; resize: [] }>()
const help = useId()
const sourceTitle = useId()
const sourceDescription = useId()
const sources = useTemplateRef('sources')
const recordsButton = useTemplateRef('recordsButton')
const key = defineModel<Measurement>({ required: true })
const apparition = computed(() => study.scene.history!)
const start = computed(() => apparition.value.startUtcMs)
const end = computed(() => apparition.value.untilUtcMs - 1)
const duration = computed(() => end.value - start.value)
const x = (t: number) => (t - start.value) / duration.value
const pct = (fraction: number) => 100 * fraction + '%'
const date = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const stamp = (utc: number) => new Date(utc).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'

const records = computed(() =>
  observations
    .filter((o) => o.id === apparition.value.id && o.utcMs >= start.value && o.utcMs <= end.value)
    .sort((a, b) => a.utcMs - b.utcMs)
    .map((record) => {
      const predicted = activityAt(record.id, record.utcMs)!.magnitude
      return {
        ...record,
        day: new Date(record.utcMs).toISOString().slice(0, 10),
        model: graphValue('magnitude', predicted),
        difference: magnitudeDifference(predicted, record.magnitude),
        summary: sampleSummary(record),
        context: observingMethod(record),
      }
    }),
)
const roles = computed(() => [...new Set(records.value.map((o) => o.role))])
const roleLabels = { check: 'Check', fit: 'Fit' }
const magnitude = computed(() => key.value === 'magnitude')
// This sample cache depends only on the apparition. Neither playback nor
// switching measurements should require re-evaluating months of activity.
const samples = computed(() =>
  graphDates(
    start.value,
    end.value,
    records.value.map((o) => o.utcMs),
  ).map((t) => ({
    x: x(t),
    activity: activityAt(apparition.value.id, t)!,
  })),
)
const plot = computed(() => {
  const metric = key.value
  const values = samples.value.map((s) => s.activity[metric])
  const markers = magnitude.value ? records.value : []
  const scale = graphScale(metric, values.concat(markers.map((o) => o.magnitude)))
  const line = samples.value
    .map((s, i) => (1000 * s.x).toFixed(3) + ',' + (100 * scale.y(values[i]!)).toFixed(3))
    .join(' ')
  const points = markers.map((o) => ({
    ...o,
    left: pct(x(o.utcMs)),
    top: pct(scale.y(o.magnitude)),
  }))
  return { scale, line, points }
})
const current = computed(() => activityAt(apparition.value.id, study.utcMs))
const reading = computed(() =>
  current.value ? graphValue(key.value, current.value[key.value]) : '—',
)
const confidence = computed(() => {
  if (!current.value) return 'Unavailable'
  if (magnitude.value) return current.value.evidence === 'constrained' ? 'Near check' : 'Estimated'
  if (relative(key.value)) return 'Of model peak'
  if (key.value === 'dustLengthDeg' || key.value === 'plasmaLengthDeg') return 'Illustrative'
  return ['rAu', 'deltaAu', 'phaseDeg'].includes(key.value) ? 'Calculated' : 'Modeled'
})
const detail = computed(() =>
  [
    stamp(study.utcMs),
    measurements[key.value],
    reading.value.replace('≈', 'about '),
    confidence.value,
  ].join(' · '),
)
function seek(event: Event) {
  const offset = (event.target as HTMLInputElement).valueAsNumber
  study.seek(graphOffset(duration.value, offset / duration.value))
}
function keys(e: KeyboardEvent) {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const step = e.shiftKey ? 7 : 1
  const days: Record<string, number> = {
    ArrowLeft: -step,
    ArrowDown: -step,
    ArrowRight: step,
    ArrowUp: step,
    PageDown: -7,
    PageUp: 7,
  }
  if (e.key === 'Home' || e.key === 'End') study.seek(e.key === 'Home' ? 0 : duration.value)
  else if (days[e.key]) shiftDays(study, days[e.key]!)
  else return
  e.preventDefault()
}
let resume = false
function openSources() {
  if (!sources.value || !study.ready) return
  resume = study.playing
  study.playing = false
  // WebKit pointer activation doesn't focus the opener automatically.
  recordsButton.value?.focus({ preventScroll: true })
  sources.value.showModal()
}
function dismiss() {
  recordsButton.value?.focus({ preventScroll: true })
  if (resume && study.ready) study.playing = true
  resume = false
}
function visit(t: number) {
  resume = false
  study.seek(t - start.value)
  sources.value?.close()
}
</script>

<template>
  <section
    class="activity-graph carbon-box"
    :class="{ compact }"
    aria-label="Activity graph"
    @keydown.esc.stop="emit('close')"
  >
    <div class="graph-header">
      <select aria-label="Graph measurement" v-model="key">
        <option v-for="(label, metric) in measurements" :key="metric" :value="metric">
          {{ label }}
        </option>
      </select>
      <div class="value">
        <b>{{ reading }}</b><span>{{ confidence }}</span>
      </div>
      <div v-if="magnitude" class="legend" aria-hidden="true">
        Brighter ↑
        <span v-for="role of roles" :key="role"><i :class="role"></i>{{ roleLabels[role] }}</span>
      </div>
      <button
        v-if="magnitude"
        ref="recordsButton"
        class="carbon-button records"
        aria-label="Observation records"
        aria-haspopup="dialog"
        title="Observation records and sources"
        @click="openSources"
      >
        <List /><span>Records</span>
      </button>
      <button
        class="carbon-button size-toggle"
        :aria-label="compact ? 'Expand activity graph' : 'Compact activity graph'"
        :title="compact ? 'Expand activity graph' : 'Compact activity graph'"
        :aria-expanded="!compact"
        @click="emit('resize')"
      >
        <ChevronsUpDown v-if="compact" /><ChevronsDownUp v-else />
        <span>{{ compact ? 'Expand' : 'Compact' }}</span>
      </button>
      <button
        class="carbon-icon"
        title="Close activity graph"
        aria-label="Close activity graph"
        @click="emit('close')"
      >
        <X />
      </button>
    </div>
    <div class="graph">
      <div class="trace" aria-hidden="true">
        <div
          v-for="tick in plot.scale.axis"
          :key="tick.label"
          class="horizontal"
          :style="{ top: pct(tick.fraction) }"
        >
          <span>{{ tick.label }}</span>
        </div>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <polyline
            :points="plot.line"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <i
          v-for="(o, i) in plot.points"
          :key="i"
          :class="o.role"
          :style="{ left: o.left, top: o.top }"
        ></i>
        <div v-if="heldUtcMs != null" class="held" :style="{ left: pct(x(heldUtcMs)) }"></div>
        <div class="cursor" :style="{ left: pct(x(study.utcMs)) }">
          <b v-if="current" :style="{ top: pct(plot.scale.y(current[key])) }"></b>
        </div>
      </div>
      <input
        type="range"
        aria-label="Activity time"
        :aria-describedby="help"
        :aria-valuetext="detail"
        :min="0"
        :max="duration"
        step="1"
        :value="Math.round(study.utcMs - start)"
        @keydown="keys"
        @input="seek"
        @pointerdown="(study.playing || study.replaying) && study.seek(study.elapsedMs)"
      />
    </div>
    <div class="graph-footer">
      <span>{{ date.format(start) }}</span>
      <span v-if="heldUtcMs != null" class="held-label" :title="stamp(heldUtcMs)"
        >╌ Held {{ date.format(heldUtcMs) }} · cursor UTC</span
      >
      <template v-else>
        <span v-if="relative(key)" class="index-note">Provisional brightness index</span>
        <span v-if="magnitude" class="narrow-legend">
          <template v-for="role of roles" :key="role"
            ><i :class="role"></i>{{ roleLabels[role] }}</template
          >
          · Brighter ↑</span
        >
        <span :class="{ 'wide-date': magnitude || relative(key) }"
          >{{ date.format(study.utcMs) }} UTC</span
        >
      </template>
      <span>{{ date.format(end) }}</span>
    </div>
    <span :id="help" class="ui-sr-only"
      >Arrows step one day. Shift steps a week. Home and End reach the limits. The cursor reports
      the study clock.
      <template v-if="heldUtcMs != null">Appearance held at {{ stamp(heldUtcMs) }}.</template>
      <template v-if="relative(key)"
        >Provisional tail brightness relative to its modeled peak for this comet. Production rates
        are unknown.</template
      >
      <template v-if="key === 'scatteringMag'"
        >Additional adjustment already included in the coma magnitude.</template
      >
      <template v-if="magnitude"
        >Brighter estimates are higher. Observation records list each source.</template
      >
    </span>
    <dialog
      ref="sources"
      :aria-labelledby="sourceTitle"
      :aria-describedby="sourceDescription"
      @keydown.stop
      @close="dismiss"
    >
      <div class="source-head">
        <h2 :id="sourceTitle">Observation records</h2>
        <button class="carbon-icon" aria-label="Close records" autofocus @click="sources?.close()">
          <X />
        </button>
      </div>
      <div class="source-copy" :id="sourceDescription">
        <strong>{{ apparition.name }} · apparent magnitude</strong>
        <p>
          The line estimates coma brightness before local extinction using published VdS curves.
          Diamonds compare historical estimates with the model. “Near check” means a record falls
          within five days of the cursor.
          <template v-if="roles.includes('fit')"
            >Circles mark observations used in the fit.</template
          >
        </p>
        <p>
          Choose a date to pause at its representative UTC. Differences use unrounded values. Amber
          marks one observer, even with repeat estimates. One observer-day groups one person’s
          reports on a UTC day. Atmospheric corrections vary.
        </p>
      </div>
      <button
        v-for="(o, i) in records"
        :key="i"
        class="carbon-button record"
        @click="visit(o.utcMs)"
      >
        <span><i :class="o.role"></i><span class="ui-sr-only">Pause at</span>{{ o.day }} UTC</span>
        <b>{{ roleLabels[o.role] }} {{ visualMagnitude(o.magnitude) }}</b>
        <span>Model {{ o.model }}</span>
        <span class="delta">{{ o.difference }}</span>
        <span class="origin">{{ o.source }}</span>
        <span class="sample" :class="{ sparse: o.observerCount === 1 }">{{ o.summary }}</span>
        <span>{{ o.context }}</span>
      </button>
      <p v-if="!records.length" class="source-copy">No records available for this apparition.</p>
    </dialog>
  </section>
</template>

<style scoped>
.activity-graph {
  width: min(100%, 1050px);
  margin-inline: auto;
  padding: 5px 8px;
  container: activity / inline-size;
  font-size: 13px;
}
.graph-header,
.legend,
.graph-footer,
.source-head,
.legend span,
.graph-footer span,
.record > span:first-child {
  display: flex;
  align-items: center;
  gap: 6px;
}
.graph-header select {
  width: 166px;
  min-width: 0;
  height: var(--carbon-row);
}
.value {
  display: grid;
  margin-right: auto;
  line-height: 1.3;
  white-space: nowrap;
}
.value b,
.record b {
  font: 600 13px var(--carbon-mono);
}
.value span,
.legend,
.graph-footer,
.source-copy p,
.record span:last-child,
.horizontal span {
  color: var(--carbon-soft);
  font-size: 12px;
}
.legend {
  gap: 14px;
  margin-right: 10px;
}
.graph {
  position: relative;
  height: 98px;
  margin: 8px 8px 5px 45px;
  color: var(--carbon-main);
}
.trace,
.trace svg,
.cursor,
.held,
.horizontal,
.trace i,
.cursor b,
.graph input {
  position: absolute;
}
.trace,
.trace svg {
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.horizontal {
  width: 100%;
  height: 1px;
  background: var(--carbon-line);
}
.horizontal span {
  position: absolute;
  right: calc(100% + 7px);
  transform: translateY(-50%);
  font: 11px var(--carbon-mono);
}
.cursor,
.held {
  inset-block: 0;
  width: 2px;
  background: var(--carbon-main);
}
.held {
  background: repeating-linear-gradient(
    to bottom,
    var(--carbon-warning) 0 5px,
    transparent 5px 9px
  );
}
i,
.cursor b {
  display: inline-block;
  width: 7px;
  height: 7px;
  background: var(--carbon-deep);
  box-shadow: inset 0 0 0 1.5px var(--carbon-soft);
  border-radius: 50%;
}
.trace i,
.cursor b {
  translate: -50% -50%;
}
.check {
  rotate: 45deg;
  border-radius: 0;
  background: var(--carbon-soft);
}
.cursor b {
  width: 10px;
  height: 10px;
  background: var(--carbon-main);
  box-shadow: 0 0 0 2px var(--carbon-deep);
  left: 1px;
}
.graph input {
  opacity: 0;
  width: calc(100% + 16px);
  height: calc(100% + 12px);
  top: -6px;
  left: -8px;
  margin: 0;
  touch-action: none;
  cursor: crosshair;
}
.graph:has(input:focus-visible) .trace {
  background: var(--carbon-selected);
}
.graph:has(input:focus-visible) .cursor b {
  width: 14px;
  height: 14px;
}
.graph-footer,
.source-head {
  justify-content: space-between;
}
.graph-footer {
  padding-inline: 4px 8px;
}
.held-label {
  color: var(--carbon-warning);
}
@media (forced-colors: active) {
  .trace,
  .legend i,
  .narrow-legend i,
  .record i {
    forced-color-adjust: none;
    --carbon-deep: Canvas;
    --carbon-main: CanvasText;
    --carbon-soft: CanvasText;
    --carbon-line: GrayText;
    --carbon-warning: LinkText;
    --carbon-selected: Canvas;
    color: CanvasText;
  }
}
dialog {
  width: min(570px, 94vw);
  pointer-events: auto;
  overscroll-behavior: contain;
  padding-inline: 12px;
  border-radius: var(--carbon-radius);
}
.source-head {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--carbon-panel);
  padding-block: 5px;
}
.source-head h2 {
  font-size: 16px;
}
.source-copy {
  padding-block: 4px 12px;
}
.source-copy p {
  margin-top: 6px;
}
.record {
  width: 100%;
  display: grid;
  grid-template-columns: auto 1fr auto;
  justify-items: start;
  text-align: left;
  gap: 4px 10px;
  padding: 10px 8px;
  font-size: 13px;
  white-space: normal;
}
.record b {
  justify-self: center;
}
.record .delta {
  grid-column: 1/3;
}
.record .origin {
  justify-self: end;
  color: var(--carbon-soft);
  font-size: 12px;
}
.record .sample {
  grid-column: 1/-1;
  color: var(--carbon-soft);
  font-size: 12px;
}
.record .sparse {
  color: var(--carbon-warning);
}
.record:nth-child(odd) {
  background: var(--carbon-field);
}
.record span:last-child {
  grid-column: 1/-1;
  overflow-wrap: anywhere;
}
.record span:nth-child(3) {
  justify-self: end;
}
.compact .legend,
.compact .graph-footer,
.compact .horizontal span {
  display: none;
}
.compact .graph {
  height: 34px;
  margin: 6px 8px;
}
.compact .trace i {
  width: 5px;
  height: 5px;
}
/* Desktop and short landscape keep the scrubber and readout on one row. */
@media (min-width: 526px) {
  .activity-graph.compact {
    display: flex;
    align-items: center;
    gap: 6px;
    padding-block: 3px;
  }
  .compact .graph-header {
    display: contents;
  }
  .compact .graph {
    flex: 1 1 auto;
    min-width: 64px;
  }
  .compact .graph-header button {
    order: 1;
  }
}
@container activity (min-width:690px) {
  .graph-footer .narrow-legend {
    display: none;
  }
}
@container activity (max-width:689px) {
  .legend,
  .graph-footer .wide-date,
  .records span,
  .size-toggle span {
    display: none;
  }
  .graph-header {
    gap: 3px;
  }
  .graph-header .carbon-button {
    padding: 0;
    min-width: var(--carbon-row);
  }
  .graph-header select {
    width: min(44%, 155px);
  }
  .value b,
  .value span {
    font-size: 12px;
  }
  .compact .graph-header select {
    width: 139px;
  }
}
@container activity (max-width:369px) {
  .graph-header select {
    width: 130px;
    font-size: 12px;
  }
  .graph-header .carbon-button,
  .graph-header .carbon-icon {
    min-width: 35px;
  }
  .graph-footer {
    font-size: 11px;
    gap: 3px;
    padding: 0;
  }
  .graph-footer span {
    gap: 4px;
  }
}
@container activity (max-width:310px) {
  .graph-header select,
  .compact .graph-header select {
    width: 132px;
    padding-inline: 2px;
    font-size: 12px;
  }
  .value span {
    font-size: 11px;
  }
  .graph-header .carbon-button,
  .graph-header .carbon-icon {
    min-width: 30px;
  }
}
@media (max-height: 500px) {
  .graph {
    height: 40px;
    margin-block: 6px 2px;
  }
  .activity-graph {
    padding-block: 2px;
  }
  .graph-footer {
    font-size: 11px;
    line-height: 1.2;
  }
}
@media (max-width: 490px) {
  .record {
    grid-template-columns: 1fr auto;
  }
  .record .origin {
    grid-row: 1;
    grid-column: 2;
  }
  .record > span:first-child {
    grid-column: 1;
  }
  .record b {
    justify-self: start;
  }
}
@media (max-width: 370px) {
  .record .origin {
    grid-row: auto;
    grid-column: 1/-1;
    justify-self: start;
  }
  .record > span:first-child {
    grid-column: 1/-1;
  }
  .activity-graph {
    padding-inline: 4px;
  }
}
</style>
