<script setup lang="ts">
import { computed } from 'vue'
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  LocateFixed,
  Search,
  Undo2,
  X,
} from '@lucide/vue'
import DiskScale from '../DiskScale.vue'
import type { Target } from '../../observer/celestialTargets'
import { fieldNote, fieldPosition } from '../../observer/fieldGuide'
import { useCelestial } from '../../observer/useCelestial'
import { useShower } from '../../observer/shower'

const props = defineProps<{
  target: Target
  fromFind: boolean
  lastMeteor: boolean
}>()
const expanded = defineModel<boolean>('expanded', { required: true })
const emit = defineEmits<{
  close: []
  guide: []
  results: []
  neighbor: [id: string]
  center: []
  lastMeteor: []
}>()
const nav = useCelestial()
const shower = useShower()
const chart = computed(() => nav.finder)
const wide = computed(() => expanded.value && chart.value?.named)
const primary = computed(() => props.target.details[0])
const visibleStatus = computed(() => props.target.status !== 'In view')
const identity = computed(() =>
  props.target.kind === 'star' ? props.target.constellation + ' · Star' : props.target.subtitle,
)
const details = computed(() => {
  const target = props.target
  const headings = [
    ['Azimuth', target.azimuthDeg?.toFixed(2) + '°'],
    ['Altitude', target.altitudeDeg?.toFixed(2) + '°'],
    ...(target.kind === 'star' ? [['Catalog', 'HIP ' + target.id.slice(5)]] : []),
  ]
  return headings
})
function goBack() {
  if (props.fromFind) emit('results')
  else emit('guide')
}
</script>
<template>
  <div class="guide-heading">
    <button
      v-if="fromFind || nav.guideOrigin"
      type="button"
      class="carbon-icon"
      :aria-label="
        fromFind
          ? 'Back to results'
          : nav.guideOrigin === 'list'
            ? 'Back to observing list'
            : 'Back to Highlights'
      "
      @click="goBack"
    >
      <Search v-if="fromFind" aria-hidden="true" /><ArrowLeft v-else aria-hidden="true" />
    </button>
    <h2 id="object-heading">{{ target.name }}</h2>
    <button
      class="carbon-button detail"
      type="button"
      :aria-expanded="expanded"
      aria-controls="guide-details"
      @click="expanded = !expanded"
    >
      {{ expanded ? 'Less' : 'Details' }}
      <component :is="expanded ? ChevronUp : ChevronDown" aria-hidden="true" />
    </button>
    <button
      class="carbon-icon"
      type="button"
      aria-label="Close identification"
      @click="emit('close')"
    >
      <X aria-hidden="true" />
    </button>
  </div>
  <div class="guide-content">
    <div class="description" :class="{ wide }">
      <div class="copy">
        <small
          >{{ identity
          }}<template v-if="target.enlarged"> · Displayed at enhanced scale</template></small
        >
        <strong v-if="visibleStatus" class="status">{{ target.status }}</strong>
        <p>{{ fieldNote(target, true) }}</p>
      </div>
      <figure v-if="chart" :class="{ wide }">
        <figcaption>{{ chart.title }}</figcaption>
        <div class="finder-chart" :style="{ aspectRatio: (wide ? 260 : 112) + '/110' }">
          <svg :viewBox="(wide ? -74 : 0) + ' 0 ' + (wide ? 260 : 112) + ' 110'" aria-hidden="true">
            <component
              :is="chart.closed ? 'polygon' : 'polyline'"
              fill="none"
              stroke="#abbad0"
              stroke-width="1"
              :points="chart.points.map((p) => p.x + ',' + p.y).join(' ')"
            />
            <g v-for="point in chart.points" :key="point.id">
              <circle
                :cx="point.x"
                :cy="point.y"
                r="3"
                :fill="point.warm ? '#ffcf9a' : '#f4f7fb'"
              />
              <circle
                v-if="point.id === target.id"
                :cx="point.x"
                :cy="point.y"
                r="8.5"
                fill="none"
                stroke="white"
                stroke-width="1.4"
              />
            </g>
          </svg>
          <button
            v-for="point in chart.points"
            :key="point.id"
            type="button"
            class="pick"
            :class="{ east: wide && point.x >= 56, west: wide && point.x < 56 }"
            :style="{
              left: (100 * (point.x + (wide ? 74 : 0))) / (wide ? 260 : 112) + '%',
              top: (100 * point.y) / 110 + '%',
            }"
            :aria-label="'Show ' + point.name + ' in the sky'"
            :aria-pressed="point.id === target.id"
            @click="emit('neighbor', point.id)"
          >
            <span v-if="wide">{{ point.name }}</span>
          </button>
        </div>
      </figure>
    </div>
    <div class="values" :class="{ inline: expanded }">
      <div v-if="primary">
        <strong>{{ primary[1] }}{{ primary[0].endsWith(' V') ? ' mag' : '' }}</strong>
        <small>{{
          primary[0] === 'Catalog V'
            ? 'Catalog brightness'
            : primary[0] === 'Apparent V'
              ? 'Apparent brightness'
              : primary[0]
        }}</small>
      </div>
      <div v-if="target.position && !expanded">
        <strong>{{ fieldPosition(target.position) }}</strong>
        <small>Position</small>
      </div>
    </div>
    <div v-show="expanded" id="guide-details">
      <div class="coordinates">
        <div v-for="[label, value] in details" :key="label">
          <small>{{ label }}</small><strong>{{ value }}</strong>
        </div>
      </div>
      <DiskScale v-if="target.kind === 'moon' || target.kind === 'sun'" compact />
      <details :key="target.id">
        <summary>More measurements</summary>
        <small v-if="target.kind === 'star'">{{ target.subtitle }}</small>
        <dl class="fine-print">
          <template v-for="[name, value] in target.details.slice(1)" :key="name">
            <dt>{{ name }}</dt>
            <dd>{{ value }}</dd>
          </template>
          <template v-if="target.distanceDeg !== null"
            ><dt>From {{ shower.singular }} radiant</dt>
            <dd>{{ target.distanceDeg.toFixed(2) }}°</dd></template
          >
        </dl>
      </details>
      <button
        v-if="lastMeteor && target.code && target.constellation"
        type="button"
        class="carbon-button more"
        @click="nav.showFigure(target.code)"
      >
        Show {{ target.constellation }}
      </button>
    </div>
  </div>
  <div class="guide-buttons">
    <button
      type="button"
      class="carbon-primary"
      :aria-label="'Center ' + target.name"
      :disabled="!target.canCenter"
      @click="emit('center')"
    >
      <LocateFixed aria-hidden="true" />Center
    </button>
    <button
      v-if="nav.canBack"
      class="carbon-icon"
      type="button"
      aria-label="Return to previous view"
      @click="nav.back()"
    >
      <Undo2 aria-hidden="true" />
    </button>
    <button v-if="lastMeteor" type="button" class="carbon-button" @click="emit('lastMeteor')">
      <Activity aria-hidden="true" />Last meteor
    </button>
    <button
      v-else-if="target.code && target.constellation"
      class="carbon-button"
      type="button"
      @click="nav.showFigure(target.code)"
    >
      Show {{ target.constellation }}
    </button>
  </div>
</template>
<style scoped>
.guide-heading,
.guide-buttons,
.description,
.coordinates,
.values {
  display: flex;
  align-items: center;
  gap: 7px;
}
.guide-heading,
.guide-buttons {
  flex-shrink: 0;
  background: var(--carbon-panel);
}
.guide-heading {
  border-bottom: 1px solid var(--line);
  padding: 5px;
  gap: 4px;
}
.guide-heading h2 {
  flex: 1;
  min-width: 0;
  font-size: 16px;
  line-height: 1.3;
  letter-spacing: -0.27px;
  margin-left: 6px;
}
.detail,
.guide-buttons .carbon-button,
.guide-buttons .carbon-icon,
.more {
  background: var(--carbon-field);
  font-size: 13px;
  gap: 5px;
}
.detail {
  padding-inline: 8px;
}
.detail svg {
  width: 14px;
}
.guide-content {
  padding: 12px 13px 0;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  overflow-anchor: none;
  scrollbar-width: thin;
}
.description {
  gap: 12px;
}
.copy {
  flex: 1;
  min-width: 0;
}
.description.wide {
  flex-direction: column-reverse;
  align-items: stretch;
  gap: 8px;
}
.guide-content small,
.guide-content dt {
  display: block;
  color: var(--carbon-soft);
  font-size: 12.5px;
  line-height: 1.4;
}
.copy p {
  font-size: 14px;
  margin: 4px 0 0;
  line-height: 1.43;
}
.copy .status {
  font-weight: 560;
  font-size: 13px;
  display: block;
  margin-top: 3px;
}
figure {
  width: 109px;
  margin: 0;
  background: #0b101a;
  display: flex;
  flex-direction: column-reverse;
  border-radius: 5px;
  overflow: hidden;
}
figure.wide {
  width: 100%;
  flex-direction: column;
}
figcaption {
  text-align: center;
  font-size: 12px;
  padding: 0 2px 6px;
  color: #d7dbe1;
}
.wide figcaption {
  padding: 6px 2px 0;
}
.finder-chart {
  position: relative;
  width: 100%;
  max-width: 276px;
  margin-inline: auto;
}
.finder-chart svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.finder-chart .pick,
.hud.carbon .celestial-card .finder-chart .pick[aria-pressed] {
  position: absolute;
  transform: translate(-50%, -50%);
  min-width: 40px;
  min-height: 40px;
  background: transparent;
  padding: 0;
  color: var(--carbon-main);
  font-size: 12px;
  border-radius: 4px;
}
.finder-chart .pick span {
  white-space: nowrap;
  padding: 4px;
  border-radius: 3px;
}
.finder-chart .pick[aria-pressed='true'] span {
  color: var(--carbon-ink);
  background: var(--carbon-main);
  font-weight: 600;
}
.hud.carbon .celestial-card .finder-chart .pick.east {
  transform: translate(-20px, -50%);
  padding-left: 32px;
}
.hud.carbon .celestial-card .finder-chart .pick.west {
  transform: translate(calc(20px - 100%), -50%);
  padding-right: 32px;
}
.finder-chart .pick:hover,
.finder-chart .pick:focus-visible {
  background: #dbe3f038 !important;
}
.values {
  margin-top: 11px;
}
.values div {
  flex: 1;
}
.values strong {
  font-size: 16px;
  font-weight: 550;
}
.values small {
  font-size: 12px;
}
.coordinates {
  margin-top: 9px;
  padding-block: 7px;
  border-top: 1px solid var(--line);
  justify-content: space-between;
  flex-wrap: wrap;
}
.coordinates strong,
.fine-print {
  font-size: 13px;
}
.fine-print {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px;
  margin: 6px 0 0;
  padding: 0;
}
.fine-print dd {
  margin: 0;
  text-align: right;
}
.guide-buttons {
  padding: 10px 12px 12px;
  flex-wrap: wrap;
}
.guide-buttons .carbon-primary {
  flex: 1 1 auto;
  min-width: min-content;
}
.guide-buttons .carbon-button {
  max-width: 100%;
  min-width: 0;
}
@media (hover: hover) {
  .guide-buttons button:not(.carbon-primary):hover,
  .detail:hover {
    background: var(--carbon-hover);
  }
}
@media (max-width: 360px), (max-height: 470px) {
  .guide-content {
    padding: 8px 9px 0;
  }
  .description {
    gap: 9px;
  }
  .description p {
    font-size: 13px;
  }
  .guide-buttons {
    padding: 6px 9px 8px;
    gap: 4px;
  }
  .guide-buttons button {
    padding-inline: 6px;
    font-size: 12.5px;
  }
  .detail {
    font-size: 12px;
  }
  .guide-heading h2 {
    font-size: 14px;
  }
  .guide-content small {
    font-size: 12px;
  }
  .values strong {
    font-size: 14px;
  }
  .finder-chart .pick {
    font-size: 11.5px;
  }
}
@media (max-height: 350px) {
  .guide-content {
    overflow: visible;
    min-height: auto;
  }
}
@media (forced-colors: active) {
  .finder-chart svg,
  .finder-chart .pick,
  figcaption {
    forced-color-adjust: none;
  }
  .finder-chart {
    background: #0b101a;
  }
  .finder-chart .pick[aria-pressed='true'] span {
    background: white;
    color: black;
  }
}
details summary {
  font-size: 13px;
  color: var(--carbon-soft);
  cursor: pointer;
  min-height: var(--carbon-row);
  padding: 7px 2px;
}
.values.inline div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 7px;
  flex-direction: row-reverse;
}
.values.inline strong {
  font-size: 14px;
}
.guide-heading,
.guide-buttons {
  isolation: isolate;
}
@media (max-width: 860px) {
  .description.wide .finder-chart {
    max-width: 240px;
  }
  .description.wide {
    gap: 6px;
  }
  .description.wide p {
    font-size: 13px;
    line-height: 1.35;
  }
  .values.inline {
    margin-top: 6px;
  }
  .coordinates {
    padding-block: 5px;
    margin-top: 6px;
  }
  .guide-buttons {
    padding-block: 5px 8px;
  }
}
</style>
