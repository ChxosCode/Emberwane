<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crosshair,
  GalleryHorizontalEnd,
  Info,
  List,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  X,
} from '@lucide/vue'
import { civil, displayDate } from '../../exploration/civil'
import { eclipseCue } from '../../observer/lunarReadings'
import { watchDurationMs } from '../../observer/lunarVisit'
import { useNavigationSurface } from '../../observer/navigationSurfaces'
import type { Opportunity } from '../../opportunities/types'
import EclipseScale from './EclipseScale.vue'
import EclipsePhotos from './EclipsePhotos.vue'
import DiskScale from '../DiskScale.vue'
import LunarTile from './LunarTile.vue'
import { aboveHorizon, instantLabel, stageList, wholeSecond } from './timing'

const props = withDefaults(
  defineProps<{
    item: Opportunity
    utcMs: number
    playing: boolean
    speed: number
    watching: boolean
    replay?: boolean
    closeUp: boolean
    following: boolean
    showBrowse?: boolean
    disabledReason?: string
    blockedReason?: string
  }>(),
  { showBrowse: true },
)
const emit = defineEmits<{
  play: []
  speed: [value: number]
  watch: []
  seek: [utcMs: number]
  framing: [close: boolean]
  follow: [enabled: boolean]
  details: []
  enable: []
  browse: []
  fold: []
}>()
const rates = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 60, 600, 3600]
const root = useTemplateRef('root')
const speedMenu = useTemplateRef('speedMenu')
const openClock = useTemplateRef('openClock')
const timeButton = useTemplateRef('timeButton')
const closeStages = useTemplateRef('closeStages')
const stageButton = useTemplateRef('stageButton')
const stripButton = useTemplateRef('stripButton')
const scroller = useTemplateRef('scroller')
const clockId = useId(),
  photosId = useId(),
  stagesId = useId()
const expanded = ref(false),
  showPhotos = ref(false),
  stages = ref(false)
const lunar = computed(() => props.item.eclipse!)
const zone = computed(() => props.item.place.zone)
const at = computed(() => wholeSecond(props.utcMs))
const local = computed(() => civil(at.value, zone.value))
const above = computed(() => aboveHorizon(lunar.value, props.item.site, at.value))
const canZoom = computed(() => props.closeUp || (above.value && !props.disabledReason))
const label = computed(() => (props.closeUp ? 'Return to wide view' : 'Moon close-up'))
const cue = computed(() => eclipseCue(lunar.value.event, at.value, lunar.value))
// Manual rate selection exits Watch, even when it matches the slow rate.
// A pause within the guided passage keeps its pacing and explanation.
const pacing = computed(() =>
  props.watching && props.item.playback && props.speed < props.item.playback.speed
    ? 'Slowed for totality'
    : '',
)
const pacingId = useId()
const showFollow = computed(
  () => !props.disabledReason && above.value && (!props.following || props.closeUp),
)
const action = computed(() => (props.replay || props.watching ? 'Replay' : 'Watch'))
const watchHint = computed(() =>
  !props.item.playback
    ? 'This eclipse is below the horizon here.'
    : action.value +
      ' the locally visible passage from ' +
      instantLabel(props.item.playback.startUtcMs ?? props.item.utcMs, zone.value) +
      ' · ' +
      Math.round(watchDurationMs(props.item) / 1000) +
      ' s',
)
const contacts = computed(() =>
  stageList(lunar.value).map((m) => ({
    ...m,
    above: aboveHorizon(lunar.value, props.item.site, m.utc),
    when: instantLabel(m.utc, zone.value),
  })),
)
let trigger: HTMLButtonElement | null = null
function toggleClock() {
  expanded.value = !expanded.value
  showPhotos.value = false
}
function viewStages(source: HTMLButtonElement | null) {
  trigger = source
  stages.value = true
  void nextTick(() => closeStages.value?.focus({ preventScroll: true }))
}
function dismiss() {
  let target = expanded.value ? openClock.value : stripButton.value
  if (stages.value) {
    stages.value = false
    target = trigger?.isConnected ? trigger : timeButton.value
  } else {
    expanded.value = false
    showPhotos.value = false
  }
  void nextTick(() => target?.focus({ preventScroll: true }))
}
function jump(utcMs: number) {
  emit('seek', utcMs)
  dismiss()
}
useNavigationSurface(
  () => (stages.value || expanded.value || showPhotos.value ? root.value : null),
  { dismiss },
)
watch(
  () => props.item.id,
  () => {
    stages.value = showPhotos.value = expanded.value = false
  },
)
watch(
  [expanded, showPhotos, stages],
  () => {
    if (scroller.value) scroller.value.scrollTop = 0
  },
  { flush: 'post' },
)
defineExpose({
  focusRate() {
    speedMenu.value?.focus({ preventScroll: true })
  },
})
</script>
<template>
  <section
    v-if="item.eclipse"
    ref="root"
    class="carbon-box eclipse-clock"
    aria-label="Eclipse clock"
    data-guide-obstacle
  >
    <div ref="scroller" class="scroll-clock">
      <template v-if="stages">
        <div class="section-head">
          <b>{{ pacing || 'Eclipse moments' }}</b>
          <button v-if="showBrowse" type="button" class="carbon-button" @click="emit('browse')">
            <BookOpen aria-hidden="true" />Browse
          </button>
          <button
            ref="closeStages"
            type="button"
            class="carbon-icon"
            aria-label="Close eclipse moments"
            @click="dismiss"
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <div :id="stagesId" class="stage-list" role="group" aria-label="Jump to a moment">
          <button
            v-for="m in contacts"
            :key="m.name"
            type="button"
            class="carbon-button"
            :aria-current="at === m.utc ? 'step' : undefined"
            @click="jump(m.utc)"
          >
            <span>{{ m.name }}<small v-if="!m.above">Below horizon</small></span>
            <span>{{ m.when }}</span>
          </button>
        </div>
      </template>
      <template v-else>
        <div class="stage-row">
          <button
            ref="stageButton"
            type="button"
            class="carbon-button stage"
            :aria-label="(pacing || cue.stage) + ' · Eclipse moments'"
            :aria-description="cue.cue"
            title="Jump to a moment"
            @click="viewStages(stageButton)"
          >
            <b>{{ pacing || cue.stage }}</b><small>{{ cue.cue }}</small>
          </button>
          <button
            v-if="expanded"
            type="button"
            class="carbon-button toggle"
            :disabled="!canZoom"
            @click="emit('framing', !closeUp)"
          >
            <component :is="closeUp ? Minimize2 : Maximize2" aria-hidden="true" />{{
              closeUp ? 'Wide' : 'Close-up'
            }}
          </button>
          <button
            v-else
            ref="stripButton"
            type="button"
            class="carbon-button toggle"
            :aria-expanded="showPhotos"
            :aria-controls="showPhotos ? photosId : undefined"
            @click="showPhotos = !showPhotos"
          >
            <GalleryHorizontalEnd aria-hidden="true" />Photos
          </button>
          <button
            ref="openClock"
            type="button"
            class="carbon-icon"
            :aria-label="expanded ? 'Collapse clock' : 'Expand clock'"
            :aria-expanded="expanded"
            :aria-controls="expanded ? clockId : undefined"
            @click="toggleClock"
          >
            <component :is="expanded ? ChevronDown : ChevronUp" aria-hidden="true" />
          </button>
        </div>
        <div v-if="expanded" :id="clockId" class="day">
          <div class="section-head">
            <b>Observing night</b>
            <button
              v-if="showBrowse"
              type="button"
              class="carbon-icon"
              aria-label="Browse visits"
              title="Browse visits"
              @click="emit('browse')"
            >
              <BookOpen aria-hidden="true" />
            </button>
            <button type="button" class="carbon-button" @click="viewStages(null)">
              <List aria-hidden="true" />Stages
            </button>
            <button
              type="button"
              class="carbon-icon"
              aria-label="Moon details"
              title="Moon details"
              @click="emit('details')"
            >
              <Info aria-hidden="true" />
            </button>
            <button
              type="button"
              class="carbon-icon"
              aria-label="Fold visit controls"
              title="Fold visit controls"
              @click="emit('fold')"
            >
              <Minus aria-hidden="true" />
            </button>
          </div>
          <EclipseScale night :item :utc-ms="at" @seek="emit('seek', $event)" />
        </div>
        <EclipseScale :item :utc-ms="at" :compact="!expanded" @seek="emit('seek', $event)" />
        <EclipsePhotos
          v-if="expanded || showPhotos"
          :id="photosId"
          :item
          :utc-ms="at"
          @seek="emit('seek', $event)"
        />
        <DiskScale v-if="expanded" compact :close-up />
      </template>
    </div>
    <div v-if="disabledReason" class="notice">
      <span>{{ disabledReason }}</span>
      <button type="button" class="carbon-button" @click="emit('enable')">Enable Moonlight</button>
    </div>
    <small v-else-if="blockedReason && above" class="warning">{{ blockedReason }}</small>
    <div class="playback" role="group" aria-label="Playback">
      <button
        type="button"
        class="carbon-primary play"
        :aria-label="playing ? 'Pause' : 'Play'"
        :title="playing ? 'Pause (Space)' : 'Play (Space)'"
        :aria-description="!playing && watching ? 'Resume the guided eclipse.' : undefined"
        @click="emit('play')"
      >
        <component :is="playing ? Pause : Play" fill="currentColor" aria-hidden="true" />
      </button>
      <div class="stamp">
        <button
          type="button"
          class="tile carbon-icon"
          :aria-label="label"
          :aria-description="cue.stage + ' · ' + cue.cue"
          :disabled="!canZoom"
          :title="disabledReason || (!above ? 'Moon below horizon' : label)"
          @click="emit('framing', !closeUp)"
        >
          <span class="disk" aria-hidden="true">
            <LunarTile v-if="above && !disabledReason" :site="item.site" :utc-ms="at" />
            <Moon v-else />
          </span>
          <component v-if="canZoom" :is="closeUp ? Minus : Plus" class="zoom" aria-hidden="true" />
        </button>
        <button
          ref="timeButton"
          type="button"
          class="carbon-button time"
          aria-label="Time and stages"
          :aria-description="instantLabel(at, zone)"
          :aria-expanded="stages"
          :aria-controls="stages ? stagesId : undefined"
          @click="stages ? dismiss() : viewStages(timeButton)"
        >
          <span
            ><small>{{ displayDate(local.date) }}</small
            ><b>{{ local.clock }} {{ local.short }}</b></span
          >
          <ChevronDown aria-hidden="true" />
        </button>
      </div>
      <time
        class="ui-sr-only"
        role="timer"
        aria-live="off"
        aria-label="Simulation UTC"
        :datetime="new Date(utcMs).toISOString()"
        >{{ new Date(utcMs).toISOString() }}</time
      >
      <span :id="pacingId" class="ui-sr-only" role="status">{{
        pacing && speed + '× · ' + pacing
      }}</span>
      <label class="speed ui-focus">
        {{ speed }}×<ChevronDown aria-hidden="true" />
        <select
          ref="speedMenu"
          :value="speed"
          aria-label="Playback speed"
          :aria-describedby="pacing ? pacingId : undefined"
          @change="emit('speed', Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="rate in rates" :key="rate" :value="rate">{{ rate }}×</option>
        </select>
      </label>
      <button
        type="button"
        class="carbon-button replay"
        :aria-label="action + ' eclipse'"
        :aria-description="watchHint"
        :title="watchHint"
        :disabled="!!disabledReason || !item.playback"
        @click="emit('watch')"
      >
        <RotateCcw aria-hidden="true" />{{ action }}
      </button>
    </div>
    <button
      v-if="showFollow"
      type="button"
      class="carbon-box carbon-button tracking"
      :aria-pressed="following"
      :aria-label="following ? 'Following Moon' : 'Follow Moon'"
      @click="emit('follow', !following)"
    >
      <component :is="following ? LocateFixed : Crosshair" aria-hidden="true" />{{
        following ? 'Following' : 'Follow Moon'
      }}
    </button>
  </section>
</template>
<style scoped>
.eclipse-clock {
  container-type: inline-size;
  width: min(100%, 428px);
  min-width: 0;
  position: relative;
  padding: 8px 10px 9px;
  display: flex;
  flex-direction: column;
  background: var(--carbon-deep);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  text-shadow: none;
  --row: max(40px, var(--carbon-row));
  max-height: var(--eclipse-height, 46dvh);
}
.scroll-clock {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding-inline: 4px;
  margin-inline: -4px;
}
.eclipse-clock button {
  font-size: 13px;
  gap: 5px;
}
.stage-row,
.playback,
.notice,
.section-head,
.stamp,
.speed {
  display: flex;
  align-items: center;
  gap: 5px;
}
.stage-row .stage {
  flex: 1;
  min-width: 0;
  justify-content: start;
  padding: 1px 2px;
  flex-wrap: wrap;
  gap: 2px 7px;
  text-align: left;
}
.stage b {
  font-size: 14px;
  font-weight: 600;
}
.stage :is(b, small) {
  white-space: normal;
  overflow-wrap: anywhere;
}
.stage small,
.time small,
.stage-list small {
  color: var(--carbon-soft);
  font-size: 12px;
}
.stage-row .toggle {
  padding-inline: 8px;
}
.toggle,
.stamp,
.replay {
  background: var(--carbon-field);
}
.section-head {
  border-top: 1px solid var(--carbon-line);
  padding: 3px 0;
}
.section-head b {
  flex: 1;
  font-size: 13px;
  font-weight: 550;
}
.section-head .carbon-button {
  padding-inline: 7px;
}
.section-head button svg,
.stage-row button svg,
.replay svg {
  width: 16px;
  height: 16px;
}
.stage-list .carbon-button {
  display: flex;
  width: 100%;
  text-align: left;
  justify-content: space-between;
  padding-inline: 4px;
  gap: 4px;
}
.stage-list :is(small, span) {
  display: block;
}
.stage-list .carbon-button span:last-child {
  text-align: right;
  font-size: 12px;
}
.stage-list [aria-current] {
  background: var(--carbon-selected);
}
.notice {
  justify-content: space-between;
  flex-wrap: wrap;
  margin: 6px 0;
}
.warning,
.notice span {
  font-size: 12px;
  color: var(--carbon-warning);
}
.warning {
  display: block;
  margin-bottom: 5px;
}
.notice button {
  background: var(--carbon-field);
}
.playback {
  flex: none;
  min-height: var(--row);
  margin-top: 5px;
}
.playback button,
.speed {
  min-height: var(--row);
}
.play {
  width: var(--row);
  padding: 0;
}
.stamp {
  flex: 1 1 140px;
  min-width: 0;
  gap: 0;
  border-radius: var(--carbon-control);
}
.tile {
  position: relative;
  width: var(--row);
  height: var(--row);
}
.disk {
  display: grid;
  place-items: center;
  width: calc(var(--row) - 6px);
  height: calc(var(--row) - 6px);
}
.tile .zoom {
  width: 13px;
  height: 13px;
  background: var(--carbon-panel);
  color: var(--carbon-text);
  border-radius: 3px;
  position: absolute;
  right: 0;
  bottom: 0;
}
.time {
  flex: 1;
  min-width: 0;
  padding: 1px 2px;
  gap: 2px;
}
.time span {
  min-width: 0;
  line-height: 1.25;
}
.time small,
.time b {
  display: block;
  overflow-wrap: anywhere;
}
.time b {
  font-size: 13px;
  font-weight: 550;
}
.time svg,
.speed svg {
  width: 14px;
  height: 14px;
}
.speed {
  position: relative;
  align-self: stretch;
  padding-inline: 3px;
  justify-content: center;
  min-width: var(--row);
  gap: 3px;
}
.speed select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.replay {
  padding-inline: 8px;
}
.tracking {
  position: absolute;
  bottom: calc(100% + 9px);
  right: 0;
  background: var(--carbon-deep);
  font-size: 13px;
}
@container (max-width:360px) {
  .time svg,
  .replay svg {
    display: none;
  }
  .replay {
    padding-inline: 7px;
  }
  .time b {
    font-size: 12px;
  }
  .stage-row .stage {
    align-items: start;
    flex-direction: column;
    justify-content: center;
  }
}
@container (max-width:310px) {
  .speed svg,
  .section-head .carbon-button svg,
  .stage-row .toggle svg {
    display: none;
  }
  .time small,
  .time b {
    font-size: 11.5px;
  }
  .stage b,
  .section-head b {
    font-size: 12.5px;
  }
  .section-head,
  .stage-row,
  .playback {
    gap: 2px;
  }
  .section-head b {
    overflow-wrap: anywhere;
  }
  .section-head .carbon-button,
  .replay {
    padding-inline: 5px;
  }
}
@media (max-height: 470px) {
  .eclipse-clock {
    padding-block: 5px;
    --row: 38px;
  }
  .playback {
    margin-top: 2px;
  }
}
</style>
