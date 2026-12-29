<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronsLeftRight,
  Blend,
  CircleHelp,
  ChartLine,
  Columns2,
  Eye,
  EyeOff,
  Image,
  LocateFixed,
  Maximize,
  Minimize,
  RotateCcw,
  SlidersHorizontal,
  MapPin,
  Scan,
  X,
} from '@lucide/vue'
import { skyGestures } from '../../../src/observer/gestures'
import { skyProjection } from '../../../src/observer/celestialGeometry'
import { stepZoom, turn } from '../../../src/observer/view'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import { cloudDirection, createCloudOptics } from '../../../src/simulation/clouds/direct'
import { cloudPreset } from '../../../src/simulation/clouds/config'
import { groups, scenes, names } from './scenes'
import {
  historicalModes,
  methods,
  sample,
  sides,
  studyTimes,
  usesDust,
  type HistoricalMode,
  type Hold,
  type Method,
} from './bridge'
import { activityAt } from '../../../src/astronomy/comets/activity'
import ActivityGraph from './ActivityGraph.vue'
import ComparisonPanel from './ComparisonPanel.vue'
import { graphValue, type Measurement } from './graph'
import { LunarStatus, twilightView, useStudy } from './study'
import { dustStudy } from './dustStatus'
import { references } from './reference'
import { useEnvironmentStudy } from './environmentStudy'
import VisibilityReading from './VisibilityReading.vue'
import EnvironmentControls from './EnvironmentControls.vue'
import { step, bookmarks } from './transport'
import { historicalMarks, historyScenes, relocate } from './history'
import { shiftDays } from './historicalTime'
import HistoricalTime from './HistoricalTime.vue'
import ObserverSiteForm from './ObserverSiteForm.vue'
import type { NamedSite } from './observerForm'
import type { PlateId } from './reference'
import ReferencePlate from './ReferencePlate.vue'
import TimeControls from './TimeControls.vue'
import './viewer.css'

const canvas = useTemplateRef('canvas')
const study = useStudy(canvas)
const experiment = useEnvironmentStudy(study)
const settings = study.settings
const clouds = study.clouds
const refPlate = useTemplateRef('refPlate')
const controls = useTemplateRef('controls')
const observer = useTemplateRef('observer')
const compare = useTemplateRef('compare')
const graphButton = useTemplateRef('graphButton')
const graphOpen = ref(false)
const compactChoice = ref<boolean>()
const lowHead = ref(false)
const shortView = ref(innerHeight <= 540)
const compactGraph = computed(() => compactChoice.value ?? (shortView.value || lowHead.value))
const metric = ref<Measurement>('magnitude')
const help = useTemplateRef('help')
const heading = useTemplateRef('heading')
const hidden = ref(false)
type Panel = 'sky' | 'help' | 'site' | 'compare'
const panel = ref<Panel | null>(null)
const titles = {
  sky: 'Sky controls',
  help: 'Study guide',
  site: 'Location',
  compare: 'Compare appearances',
}
const history = computed(() => study.scene.history)
const landmarks = computed(() => historicalMarks(study.scene))
const full = ref(!!document.fullscreenElement)
const canExpand = document.fullscreenEnabled
const trouble = ref('')
const mark = ref(false)
const probeMark = ref(false)
const aspect = ref(innerWidth / innerHeight)
const scale = [72, 32, 12, 2]
const clocks = computed(() => studyTimes(study.utcMs, settings.hold))
const skyHeld = computed(() => settings.hold?.kind === 'sky')
const activity = computed(() =>
  history.value ? activityAt(history.value.id, clocks.value.appearance) : null,
)
const pair = computed(() => sides(settings))
const dusk = computed(
  () =>
    history.value?.id === 'neowise' &&
    pair.value.includes('integrated') &&
    study.scene.site.latitudeDeg === references.N3.site.latitudeDeg &&
    study.scene.site.longitudeDeg === references.N3.site.longitudeDeg,
)
function twilight() {
  if (!study.ready || !dusk.value || settings.hold || study.replaying || clouds.pending) return
  settings.follow = false
  Object.assign(study.view, twilightView())
  study.replayWindow(
    Date.parse(references.N3.utc) - study.scene.startUtcMs,
    Date.parse(references.N4.utc) - study.scene.startUtcMs,
    180,
  )
}
const hasDust = computed(() => !!history.value && pair.value.some(usesDust))
const canIsolatePrimary = computed(
  () => history.value?.id === 'mcnaught' && pair.value.includes('refined2'),
)
watch(canIsolatePrimary, (available) => {
  if (!available && settings.diagnostic === 'primary') settings.diagnostic = 'off'
})
const hasActivity = computed(() => hasDust.value || pair.value.includes('evolving'))
const labels = {
  integrated: 'Integrated',
  refined2: 'Refined II',
  refined: 'Refined',
  historical: 'Dust',
  evolving: 'Evolving',
  fixed: 'Fixed',
  sky: 'Sky',
}
const modeTitle = computed(() => {
  const primaryOnly = settings.diagnostic === 'primary'
  if (settings.split)
    return pair.value
      .map((id) => {
        if (id === 'refined2' && primaryOnly) return 'Primary'
        if (shortView.value && id === 'integrated') return 'D'
        if (id === 'refined2' && pair.value.includes('integrated')) return 'II'
        if (shortView.value && primaryOnly && id === 'refined') return 'I'
        if (shortView.value && id === 'refined2') return 'II'
        return labels[id]
      })
      .join(' / ')
  if (primaryOnly) return shortView.value ? 'Primary dust' : 'Primary dust only'
  if (shortView.value && settings.mode === 'refined2') return labels.refined2
  if (settings.mode === 'fixed') return 'Fixed Hybrid · ' + study.scene.id
  return historicalModes[settings.mode]
})
function stamp(utc: number) {
  return new Date(utc).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
}
const target = computed(() =>
  sample(study.scene, settings.freeze ? study.scene.anchorUtcMs : clocks.value.sky),
)
const position = computed(() => target.value?.position)
const comparisonId = computed(
  () =>
    landmarks.value.find((m) => m.utcMs === study.utcMs && m.label.length === 2)?.label ??
    study.scene.id,
)
const trackMarks = computed(() => bookmarks(study.scene))
const moment = computed(() => trackMarks.value.find((m) => m.utcMs === study.utcMs)?.id)
const shownId = computed(() => moment.value ?? study.scene.id)
const beam = computed(() => clouds.field && createCloudOptics(clouds.field))
const pass = computed(() => {
  if (blocked.value || below.value || !target.value || !beam.value) return null
  const percent = 100 * beam.value.ray(cloudDirection(target.value.head.axis), clocks.value.sky)
  return percent < 0.1 ? '<0.1%' : percent > 99.9 ? '>99.9%' : percent.toFixed(1) + '%'
})
const head = computed(() => {
  if (!target.value) return null
  return { azimuthDeg: target.value.az, altitudeDeg: target.value.alt }
})
const blocked = computed(
  () => !!(head.value && study.terrain && terrainBlocks(study.terrain, head.value)),
)
const below = computed(() => !target.value || target.value.alt < 0)
const marker = computed(() => {
  if (!head.value || below.value || blocked.value) return null
  const q = skyProjection(study.view, head.value, aspect.value)
  if (!q || Math.abs(q.x) > 1 || Math.abs(q.y) > 1) return null
  return { left: (q.x + 1) * 50 + '%', top: (1 - q.y) * 50 + '%' }
})
const status = computed(() =>
  below.value
    ? 'Head below horizon'
    : blocked.value
      ? 'Head behind terrain'
      : (history.value || mark.value) && !marker.value
        ? 'Head outside view'
        : '',
)
const skyBusy = computed(() => study.busy || clouds.pending)
function fmt(x: number) {
  return x.toFixed(2).replace('-', '−') + '°'
}
function choose(which: 'primary' | 'secondary', m: Method) {
  const other = which === 'primary' ? 'secondary' : 'primary'
  if (settings[other] === m) settings[other] = settings[which]
  settings[which] = m
}
// O is a quick view of the background. Returning to a split restores the
// pair under study. Selecting Sky only in Compare includes it in the pair.
let previousMode: HistoricalMode | null = null
function toggleSplit() {
  if (previousMode) {
    settings.mode = previousMode
    previousMode = null
  }
  settings.split = !settings.split
  if (settings.split && settings.primary === settings.secondary)
    settings.secondary = settings.primary === 'C' ? 'B' : 'C'
}
function mode(next: HistoricalMode, shortcut = false) {
  const current = previousMode ?? settings.mode
  previousMode = shortcut && next === 'sky' ? current : null
  if (settings.other === next && !previousMode) {
    settings.other = current
    if (!settings.split || shortcut) settings.swapped = !settings.swapped
  }
  settings.mode = next
  if (shortcut) settings.split = false
}
function compareWith(other: HistoricalMode) {
  previousMode = null
  settings.other = other
  settings.split = true
}
function hold(kind: Hold['kind'] | null) {
  if (kind === settings.hold?.kind) kind = null
  settings.hold = kind ? { kind, utcMs: study.utcMs } : null
  if (kind && !settings.split && !hasActivity.value) mode('evolving')
  if (kind) gestures.reset()
}
function graph(on: boolean) {
  panel.value = null
  graphOpen.value = on
  if (!on) void nextTick(() => graphButton.value?.focus({ preventScroll: true }))
}
// Activation temporarily visits the start of the catalog. Measure only
// after the requested sky is ready, and never resize while scrubbing.
let measuredScene: typeof study.scene | undefined
watch(
  [graphOpen, () => study.scene, () => study.ready],
  () => {
    if (!graphOpen.value) {
      measuredScene = undefined
      return
    }
    if (
      !study.ready ||
      !study.scene.history ||
      compactChoice.value !== undefined ||
      measuredScene === study.scene
    )
      return
    measuredScene = study.scene
    const point = head.value && skyProjection(study.view, head.value, aspect.value)
    // Reserve room for the full graph, timeline and touch controls.
    lowHead.value = !!point && ((1 + point.y) * innerHeight) / 2 < 290
  },
  { flush: 'post' },
)
function aim(fov?: number) {
  if (!below.value && target.value) {
    study.view.azimuth = target.value.az
    study.view.altitude = target.value.alt
  }
  if (fov !== undefined) study.view.fov = fov
}
function resetView() {
  settings.follow = false
  study.resetView()
  mark.value = false
}
function change(e: Event) {
  const id = (e.target as HTMLSelectElement).value as PlateId
  mark.value = false
  void study.select(id)
}
function changeComet(e: Event) {
  const next = historyScenes.find((s) => s.history?.id === (e.target as HTMLSelectElement).value)
  if (!next) return
  panel.value = null
  mark.value = false
  void study.select(next.id)
}
async function changeSite(site: NamedSite) {
  if (study.replaying) study.seek(study.elapsedMs)
  await relocate(study, site)
  if (!study.error && panel.value === 'site') openPanel(null)
}
function openPanel(kind: Panel | null, restore = true) {
  const last = panel.value
  panel.value = last === kind ? null : kind
  if (panel.value) void nextTick(() => heading.value?.focus({ preventScroll: true }))
  else if (restore)
    void nextTick(() =>
      (last === 'sky'
        ? controls
        : last === 'site'
          ? observer
          : last === 'compare'
            ? compare
            : help
      ).value?.focus({
        preventScroll: true,
      }),
    )
}
function toggleHidden() {
  panel.value = null
  hidden.value = !hidden.value
  canvas.value?.focus({ preventScroll: true })
}
const gestures = skyGestures(
  study.view,
  () => {
    if (hidden.value) toggleHidden()
    else if (panel.value) openPanel(null, false)
  },
  undefined,
  undefined,
  (intent) => {
    if (intent === 'pan') settings.follow = false
  },
)
const weather = computed(() => (clouds.enabled ? cloudPreset(clouds.current) : 'off'))
function changeWeather(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  if (value === 'off' || value === 'sparse' || value === 'scattered' || value === 'broken')
    void clouds.change(value)
}
function placeGap() {
  if (!head.value || below.value || blocked.value) return
  void clouds.edit(
    { kind: 'place', type: 'clearing', radius: 1.3, direction: head.value, drift: false },
    'Clearing placed.',
  )
}

function dismissNotice() {
  trouble.value = ''
  clouds.cancel()
}
function adjustViewport() {
  aspect.value = innerWidth / innerHeight
  shortView.value = innerHeight <= 540
  full.value = !!document.fullscreenElement
}
async function fullscreen() {
  trouble.value = ''
  try {
    if (full.value) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    trouble.value = 'Fullscreen unavailable in this browser.'
  }
}
function key(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.isComposing ||
    document.querySelector('dialog[open]')
  )
    return
  const k = e.key.toLowerCase()
  if (k === 'escape') {
    if (panel.value) openPanel(null)
    else if (hidden.value) toggleHidden()
    else if (graphOpen.value) graph(false)
    else if (settings.split) toggleSplit()
    else return
    e.preventDefault()
    return
  }
  if (
    !study.ready ||
    clouds.pending ||
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLSelectElement
  )
    return
  if (e.repeat && !k.startsWith('arrow') && !'+-='.includes(k)) return
  const deg = study.view.fov / 15
  if (skyHeld.value && (k.startsWith('arrow') || ['t', 'f', '0', '+', '-', '='].includes(k))) return
  if (k.startsWith('arrow')) settings.follow = false
  if (history.value && ['a', 'b', 'c', 'e', 'o', 'x', 's', 'g', 'd', 'v', '2', 'i'].includes(k)) {
    if (k === 'i') mode('integrated', true)
    if (k === '2') mode('refined2', true)
    if (k === 'v') mode('refined', true)
    if (k === 'd') mode('historical', true)
    if (k === 'e') mode('evolving', true)
    if (k === 'c') mode('fixed', true)
    if (k === 'o') mode('sky', true)
    if (k === 's') toggleSplit()
    if (k === 'x' && settings.split) settings.swapped = !settings.swapped
    if (k === 'g') {
      hidden.value = false
      graph(!graphOpen.value)
    }
    e.preventDefault()
    return
  }
  switch (k) {
    case '[':
    case ']':
      if (!history.value) return
      shiftDays(study, k === '[' ? -1 : 1)
      break
    case 't':
      if (!history.value) return
      settings.follow = !settings.follow
      break
    case 'a':
    case 'b':
    case 'c':
    case 'o':
      choose(
        e.shiftKey && settings.split ? 'secondary' : 'primary',
        k === 'o' ? 'off' : (k.toUpperCase() as Method),
      )
      break
    case 's':
      toggleSplit()
      break
    case 'x':
      if (settings.split) choose('primary', settings.secondary)
      else return
      break
    case 'r':
      study.replay()
      break
    case 'j':
    case 'l':
      step(study, k === 'j' ? -1 : 1, e.shiftKey)
      break
    case ' ':
      if (e.target instanceof HTMLButtonElement) return
      study.toggle()
      break
    case 'home':
      study.seek(0)
      break
    case 'end':
      study.seek(study.scene.endUtcMs - study.scene.startUtcMs)
      break
    case 'arrowup':
      turn(study.view, 0, deg)
      break
    case 'arrowdown':
      turn(study.view, 0, -deg)
      break
    case 'arrowleft':
      turn(study.view, -deg, 0)
      break
    case 'arrowright':
      turn(study.view, deg, 0)
      break
    case '+':
    case '=':
    case '-':
      stepZoom(study.view, k === '-' ? 3 : -3)
      break
    case '0':
      resetView()
      break
    case 'f':
      aim()
      break
    case 'h':
      toggleHidden()
      break
    case '?':
      hidden.value = false
      openPanel('help')
      break
    default:
      return
  }
  e.preventDefault()
}
watch(
  () => study.scene.id,
  () => {
    trouble.value = ''
  },
)
onMounted(() => {
  window.addEventListener('keydown', key)
  window.addEventListener('resize', adjustViewport)
  document.addEventListener('fullscreenchange', adjustViewport)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', key)
  window.removeEventListener('resize', adjustViewport)
  document.removeEventListener('fullscreenchange', adjustViewport)
})
</script>
<template>
  <main class="comet-view carbon-surface" aria-label="Comet study">
    <LunarStatus />
    <canvas
      ref="canvas"
      :key="study.canvasKey"
      tabindex="0"
      aria-label="Night sky"
      aria-description="Drag or use arrows to look around. Pinch or use plus and minus to zoom. Tap the sky or press H to restore hidden controls."
      :aria-busy="skyBusy || (hasDust && dustStudy.pending)"
      @pointerdown="gestures.pointerdown"
      @pointermove="!skyHeld && gestures.pointermove($event)"
      @pointerup="gestures.pointerup"
      @pointercancel="gestures.pointercancel"
      @lostpointercapture="gestures.lostpointercapture"
      @wheel="!skyHeld && gestures.wheel($event)"
    />
    <div v-if="study.error" role="alert" class="load carbon-box">
      {{ study.error }} <button class="carbon-primary" @click="study.retry">Retry</button>
    </div>
    <div v-else-if="skyBusy" role="status" class="load carbon-box">
      {{ clouds.pending ? 'Preparing clouds…' : 'Preparing the sky…' }}
    </div>
    <div
      v-if="settings.split && !hidden"
      class="boundary"
      aria-hidden="true"
      :style="{ left: 100 * settings.divider + '%' }"
    ></div>
    <button v-if="hidden" class="carbon-box carbon-button restore-tools" @click="toggleHidden">
      <Eye />Show controls
    </button>
    <div
      v-else
      class="comet-hud"
      :class="{
        'has-panel': panel,
        'with-graph': graphOpen && history,
        'compact-graph': graphOpen && history && compactGraph,
        historical: history,
      }"
      :inert="!study.ready"
    >
      <div v-if="marker && mark" class="target-ring" :style="marker" aria-hidden="true"></div>
      <svg
        v-if="history && probeMark"
        class="probe-cross"
        width="28"
        height="28"
        viewBox="0 0 28 28"
        aria-hidden="true"
      >
        <path d="M14 1v8m0 10v8M1 14h8m10 0h8" stroke="currentColor" stroke-width="1.5" />
      </svg>
      <div class="headings">
        <div v-if="history" class="scene carbon-box historical-scene">
          <span class="refcode">{{ new Date(history.perihelionUtcMs).getUTCFullYear() }}</span>
          <span
            ><strong>{{ history.name }}</strong
            ><small>{{ modeTitle }}</small></span
          >
          <ChevronDown :size="16" />
          <select
            aria-label="Comet"
            :value="history.id"
            @change="changeComet"
            :disabled="clouds.pending"
          >
            <option v-for="s in historyScenes" :key="s.id" :value="s.history?.id">
              {{ s.name }} · {{ s.designation }}
            </option>
          </select>
        </div>
        <div v-else class="scene carbon-box">
          <span class="refcode">{{ shownId }}</span>
          <span
            ><strong>{{ study.scene.name }}</strong
            ><small>{{
              settings.freeze
                ? 'Held at ' + study.scene.id
                : moment
                  ? names[moment]
                  : study.scene.site.name
            }}</small></span
          >
          <ChevronDown :size="16" />
          <select aria-label="Scene" :value="shownId" @change="change" :disabled="clouds.pending">
            <optgroup v-for="g in groups" :key="g.name" :label="g.name + ' · ' + g.designation">
              <option
                v-for="s in scenes.filter((s) => s.name === g.name)"
                :value="s.id"
                :key="s.id"
              >
                {{ s.id }} · {{ s.label }}
              </option>
            </optgroup>
          </select>
        </div>
        <div
          v-if="history"
          class="techniques historical-actions carbon-box"
          role="group"
          aria-label="Historical observation"
        >
          <button
            ref="observer"
            class="carbon-button"
            :disabled="skyHeld"
            :aria-expanded="panel === 'site'"
            @click="openPanel('site')"
          >
            <MapPin />Location
          </button>
          <button
            class="carbon-button"
            title="Follow comet (T)"
            :disabled="skyHeld"
            :aria-pressed="settings.follow"
            @click="settings.follow = !settings.follow"
          >
            <Scan />Follow
          </button>
          <button
            ref="compare"
            class="carbon-button"
            :aria-expanded="panel === 'compare'"
            @click="openPanel('compare')"
          >
            <Blend />Compare
          </button>
          <button
            class="carbon-button"
            :aria-pressed="settings.split"
            title="Split comparison (S)"
            aria-label="Split"
            @click="toggleSplit"
          >
            <Columns2 />Split
          </button>
          <button
            ref="graphButton"
            class="carbon-button"
            title="Activity graph (G)"
            :aria-expanded="graphOpen"
            @click="graph(!graphOpen)"
          >
            <ChartLine />Activity
          </button>
        </div>
        <div
          v-else
          class="techniques carbon-box"
          role="group"
          :aria-label="settings.split ? 'Left method' : 'Rendering method'"
        >
          <div v-if="settings.split" class="pair">
            <label
              >Left<b aria-hidden="true"
                >{{ settings.primary === 'off' ? 'Off' : settings.primary
                }}<ChevronDown :size="14" /></b
              ><select
                aria-label="Left rendering"
                :value="settings.primary"
                @change="choose('primary', ($event.target as HTMLSelectElement).value as Method)"
              >
                <option v-for="(n, k) in methods" :key="k" :value="k">
                  {{ k === 'off' ? n : k + ' · ' + n }}
                </option>
              </select></label
            >
            <button
              class="carbon-icon"
              aria-label="Swap sides"
              title="Swap sides (X)"
              @click="choose('primary', settings.secondary)"
            >
              <ArrowLeftRight />
            </button>
            <label
              >Right<b aria-hidden="true"
                >{{ settings.secondary === 'off' ? 'Off' : settings.secondary
                }}<ChevronDown :size="14" /></b
              ><select
                aria-label="Right rendering"
                :value="settings.secondary"
                @change="choose('secondary', ($event.target as HTMLSelectElement).value as Method)"
              >
                <option v-for="(n, k) in methods" :key="k" :value="k">
                  {{ k === 'off' ? n : k + ' · ' + n }}
                </option>
              </select></label
            >
          </div>
          <template v-else
            ><button
              v-for="(name, k) in methods"
              :key="k"
              class="carbon-button"
              :aria-pressed="settings.primary === k"
              :aria-label="k === 'off' ? 'Off' : k + ' · ' + name"
              :title="methods[k]"
              @click="choose('primary', k)"
            >
              <b>{{ k === 'off' ? 'Off' : k }}</b><span v-if="k !== 'off'">{{ name }}</span>
            </button></template
          >
          <button
            class="carbon-button divide"
            :aria-pressed="settings.split"
            title="Split comparison (S)"
            aria-label="Split"
            @click="toggleSplit"
          >
            <Columns2 />Split
          </button>
        </div>
        <div class="actions carbon-box">
          <a
            v-if="history"
            class="carbon-button"
            title="Open the original comparison in a new tab"
            :href="'?phase=b&scene=' + comparisonId"
            target="_blank"
            rel="noopener"
            aria-label="Phase B"
            ><span>Phase B</span><b class="short-b">B</b><ArrowUpRight
          /></a>
          <button
            v-if="!history"
            class="carbon-button"
            aria-label="Phase A reference"
            title="Phase A reference"
            @click="refPlate?.show()"
          >
            <Image /><span>Phase A</span>
          </button>
          <button
            ref="controls"
            class="carbon-button"
            title="Sky controls"
            aria-label="Sky controls"
            :aria-expanded="panel === 'sky'"
            @click="openPanel('sky')"
          >
            <SlidersHorizontal /><span>Sky</span>
          </button>
          <button
            ref="help"
            class="carbon-icon"
            title="Study guide (?)"
            aria-label="Study guide"
            :aria-expanded="panel === 'help'"
            @click="openPanel('help')"
          >
            <CircleHelp />
          </button>
          <button
            v-if="canExpand"
            class="carbon-icon fullscreen"
            :title="full ? 'Exit fullscreen' : 'Fullscreen'"
            :aria-label="full ? 'Exit fullscreen' : 'Fullscreen'"
            @click="fullscreen"
          >
            <Minimize v-if="full" /><Maximize v-else />
          </button>
          <button
            class="carbon-icon"
            title="Hide controls (H)"
            aria-label="Hide controls"
            @click="toggleHidden"
          >
            <EyeOff />
          </button>
        </div>
      </div>
      <div class="sky-room">
        <button
          v-if="
            !experiment.showing &&
            !panel &&
            !graphOpen &&
            !settings.hold &&
            dusk &&
            !study.replaying
          "
          class="carbon-box carbon-button twilight"
          aria-label="Replay twilight"
          aria-description="Frame NEOWISE from Duluth. Replay 02:45 to 03:30 UTC in 15 seconds and pause."
          :disabled="skyBusy"
          @click="twilight"
        >
          <RotateCcw aria-hidden="true" /> Replay twilight
        </button>
        <button
          v-if="experiment.showing && !panel && !settings.hold"
          class="carbon-box carbon-button reference-switch"
          :disabled="skyBusy"
          @click="experiment.toggle"
        >
          Reference · Show working sky
        </button>
        <div
          v-if="hasDust && !skyBusy && (dustStudy.error || dustStudy.pending)"
          class="dust-notice carbon-box"
          :role="dustStudy.error ? 'alert' : 'status'"
        >
          <template v-if="dustStudy.error">
            {{ dustStudy.error }}
            <button class="carbon-primary" @click="dustStudy.retry()">Retry</button>
          </template>
          <template v-else>Preparing dust…</template>
        </div>
        <button
          class="held-time carbon-box"
          v-if="settings.hold && !panel"
          aria-label="Release hold"
          :aria-description="
            (skyHeld ? 'Sky held' : 'Appearance held') + ' at ' + stamp(settings.hold.utcMs)
          "
          title="Release hold and link both times"
          @click="hold(null)"
        >
          <span
            >{{ skyHeld ? 'Sky held' : 'Appearance held' }} · {{ stamp(settings.hold.utcMs) }}</span
          ><X :size="14" />
        </button>
        <div
          class="split-slider"
          v-if="settings.split"
          :style="{ '--split': settings.divider * 100 + '%' }"
        >
          <span class="thumb"><ChevronsLeftRight /></span>
          <input
            aria-label="Split position"
            type="range"
            min="0"
            max="100"
            step="1"
            :value="Math.round(settings.divider * 100)"
            :aria-valuetext="Math.round(settings.divider * 100) + '% from left'"
            @input="settings.divider = ($event.target as HTMLInputElement).valueAsNumber / 100"
          />
        </div>
        <aside class="comet-panel carbon-box" v-if="panel" :aria-label="titles[panel]">
          <div class="panel-title">
            <h2 ref="heading" tabindex="-1">
              {{ titles[panel] }}
            </h2>
            <button aria-label="Close panel" class="carbon-icon" @click="openPanel(null)">
              <X />
            </button>
          </div>
          <div class="panel-scroll" :key="panel">
            <ComparisonPanel
              v-if="panel === 'compare'"
              :settings="settings"
              :can-isolate-primary="canIsolatePrimary"
              :reference="study.scene.id"
              :sky-utc="stamp(clocks.sky)"
              :appearance-utc="stamp(clocks.appearance)"
              @mode="mode"
              @other="compareWith"
              @diagnostic="settings.diagnostic = $event"
              @hold="hold"
              @split="toggleSplit"
              @swap="settings.swapped = !settings.swapped"
            />
            <template v-else-if="panel === 'site'">
              <ObserverSiteForm :site="study.scene.site" :busy="skyBusy" @apply="changeSite" />
              <p>Applying pauses at this UTC. The camera stays fixed unless Follow is on.</p>
            </template>
            <template v-else-if="panel === 'sky'">
              <h3>{{ study.scene.designation }} · {{ study.scene.name }}</h3>
              <p>
                {{ study.scene.site.name }} ·
                {{ study.scene.site.elevationM.toLocaleString('en-US') }} m
              </p>
              <template v-if="history">
                <div class="switches">
                  <label><input type="checkbox" v-model="mark" />Locate head</label>
                  <label><input type="checkbox" v-model="probeMark" />Mark camera center</label>
                </div>
                <VisibilityReading :experiment="experiment" :disabled="skyBusy" />
                <EnvironmentControls :study="study" :head="head" :experiment="experiment" />
                <h3>Position and activity</h3>
              </template>
              <template v-if="activity">
                <p class="caution" v-if="settings.hold">
                  Sky · {{ stamp(clocks.sky) }}<br />Appearance · {{ stamp(clocks.appearance) }}
                </p>
                <details class="activity-details">
                  <summary>Coma model · {{ graphValue('magnitude', activity.magnitude) }}</summary>
                  <dl>
                    <dt>Scattering included</dt>
                    <dd>{{ graphValue('scatteringMag', activity.scatteringMag) }}</dd>
                    <dt>Coma diameter</dt>
                    <dd>{{ (activity.comaDiameterDeg * 60).toFixed(1) }}′</dd>
                    <dt>Condensation</dt>
                    <dd>{{ activity.condensation.toFixed(1) }} / 9</dd>
                    <dt>Dust index · % of peak</dt>
                    <dd>{{ graphValue('dustActivity', activity.dustActivity) }}</dd>
                    <dt>Gas index · % of peak</dt>
                    <dd>{{ graphValue('gasActivity', activity.gasActivity) }}</dd>
                    <dt>Dust scale · Evolving</dt>
                    <dd>{{ fmt(activity.dustLengthDeg) }}</dd>
                    <dt>Plasma scale</dt>
                    <dd>{{ fmt(activity.plasmaLengthDeg) }}</dd>
                  </dl>
                  <p>
                    Estimated coma magnitude before local extinction.
                    {{
                      activity.evidence === 'constrained'
                        ? 'A visual check is within five days.'
                        : 'No visual check within five days.'
                    }}
                    Indices are relative to this comet’s own peak. They are not production rates.
                    The dust scale applies to the Evolving template. Integrated, both Refined Hybrid
                    versions and Historical dust project earlier releases. Local conditions
                    determine how far you can see.
                  </p>
                </details>
              </template>
              <dl v-if="target">
                <dt>Head azimuth</dt>
                <dd>{{ fmt(target.az) }}</dd>
                <dt>Head altitude</dt>
                <dd>{{ fmt(target.alt) }}</dd>
                <template v-if="pass"
                  ><dt>Cloud transmission at head</dt>
                  <dd>{{ pass }}</dd></template
                >
                <dt>Solar elongation</dt>
                <dd>{{ fmt(target.elongation) }}</dd>
                <dt>Earth distance</dt>
                <dd>{{ target.delta.toFixed(3) }} au</dd>
                <dt>Sun distance</dt>
                <dd>{{ target.r.toFixed(3) }} au</dd>
                <template v-if="position">
                  <dt>Right ascension · ICRF</dt>
                  <dd>{{ fmt(position.raDeg) }}</dd>
                  <dt>Declination · ICRF</dt>
                  <dd>{{ fmt(position.decDeg) }}</dd>
                  <dt>Phase angle</dt>
                  <dd>{{ fmt(position.phaseDeg) }}</dd>
                  <dt>Anti-solar angle</dt>
                  <dd>
                    {{
                      position.antiSunPositionAngleDeg === null
                        ? 'Undefined'
                        : fmt(position.antiSunPositionAngleDeg)
                    }}
                  </dd>
                  <dt>Motion against stars</dt>
                  <dd>{{ position.motionDegPerHour.toFixed(4) }}°/h</dd>
                  <dt>Sun altitude</dt>
                  <dd>{{ fmt(target.sun.altitudeDeg) }}</dd>
                </template>
              </dl>
              <p v-if="status" class="caution">{{ status }}. The tail can still be visible.</p>
              <div class="switches" v-if="!history">
                <label><input type="checkbox" v-model="mark" />Locate head</label>
                <label v-if="!history"
                  ><input type="checkbox" v-model="settings.freeze" />Hold comet at
                  {{ study.scene.id }}</label
                >
              </div>
              <p v-if="history">
                JPL Horizons · {{ history.solution }}. Angles are airless. Anti-solar angle runs
                east from celestial north. Brightness and tail structure are estimates.
              </p>
              <p v-else>
                Hold the comet’s plate direction and detail while the sky and weather move.
              </p>
              <template v-if="!history">
                <h3>Environment</h3>
                <p v-if="skyHeld">Release Hold sky to change the surroundings.</p>
                <fieldset class="sky-conditions" :disabled="skyHeld">
                  <label class="select-row"
                    >Terrain<select
                      aria-label="Terrain"
                      :value="study.landscape"
                      :disabled="clouds.pending"
                      @change="
                        study.setLandscape(
                          ($event.target as HTMLSelectElement).value as
                            'open-prairie' | 'mountain-valley',
                        )
                      "
                    >
                      <option value="open-prairie">Open Prairie</option>
                      <option value="mountain-valley">Mountain Valley</option>
                    </select></label
                  >
                  <label class="select-row"
                    >Clouds<select
                      aria-label="Clouds"
                      :value="weather"
                      :disabled="clouds.pending"
                      @change="changeWeather"
                    >
                      <option value="off">Off</option>
                      <option value="sparse">Sparse</option>
                      <option value="scattered">Scattered</option>
                      <option value="broken">Broken</option>
                    </select></label
                  >
                  <div class="gap" v-if="clouds.enabled">
                    <button
                      class="carbon-button"
                      :disabled="
                        clouds.pending || below || blocked || !!clouds.current.regions.length
                      "
                      @click="placeGap"
                    >
                      Clear at head
                    </button>
                    <button
                      class="carbon-button"
                      :disabled="clouds.pending || !clouds.current.regions.length"
                      @click="clouds.edit({ kind: 'clear' }, 'Clearing removed.')"
                    >
                      Remove gap
                    </button>
                  </div>
                  <p v-if="clouds.saved?.regions.length">
                    Gap pinned to the local sky. The comet can move beyond it.
                  </p>
                  <div class="switches">
                    <label
                      ><input
                        type="checkbox"
                        :checked="study.sunlight"
                        @change="study.setSource('sunlight', !study.sunlight)"
                      />Sunlight</label
                    >
                    <label
                      ><input
                        type="checkbox"
                        :checked="study.moonlight"
                        @change="study.setSource('moonlight', !study.moonlight)"
                      />Moonlight</label
                    >
                  </div>
                  <p>
                    These switches change local sky light. The comet retains its own illumination.
                    Clouds attenuate different parts of the tail independently.
                  </p>
                  <button
                    class="carbon-button reset"
                    @click="study.reset"
                    :disabled="clouds.pending"
                  >
                    Restore scene
                  </button>
                </fieldset>
              </template>
            </template>
            <template v-else>
              <template v-if="history">
                <h3>Historical sky · {{ history.name }}</h3>
                <p>
                  {{ new Date(history.startUtcMs).toISOString().slice(0, 10) }} to
                  {{ new Date(history.untilUtcMs - 1).toISOString().slice(0, 10) }} UTC
                </p>
                <p>
                  Choose the clock to enter a date or Jump to visit perihelion, closest approach or
                  a reference time. Jump keeps the observer site. Choosing another comet opens its
                  example.
                </p>
                <p>
                  Use Location to move the observer. Follow tracks the head in azimuth and stops at
                  the horizon as it sets. Dragging the sky releases Follow.
                </p>
                <p>
                  In Integrated at Duluth, Replay twilight frames NEOWISE from 02:45 to 03:30 UTC on
                  July 15. It plays at 180× and pauses after 15 seconds. Close panels and release
                  any hold first.
                </p>
                <p>
                  Sky → Read visibility samples the head, coma and camera center on demand. Save a
                  reference before changing sky conditions to switch back at the same time and
                  framing. A new site, comet or scene reset clears it.
                </p>
                <p>
                  Compare shows the rendering options and dust diagnostics. Split places two
                  renderings on the same sky. Drag the divider or swap sides to inspect the fan.
                  Hold one date to isolate changes and release the hold to link both times again.
                </p>
                <p>
                  Activity shows the model at the clock time. Magnitudes are estimates before
                  atmospheric extinction. Higher on the magnitude graph means brighter. Compact and
                  Expand change the graph height without moving the camera. Dust and gas indices are
                  provisional. Only Evolving uses a scaled dust template. Historical dust shows the
                  reconstructed distribution. Refined Hybrid II revises the dust envelope and plasma
                  detail. Use Refined Hybrid for the original treatment. Phase B opens the original
                  comparisons.
                </p>
              </template>
              <template v-else>
                <h3>Compare the same sky</h3>
                <p>
                  <b>A · Analytical</b> uses smooth curved profiles. <b>B · Particles</b> projects
                  grains from a sequence of releases. <b>C · Hybrid</b> combines that density with a
                  shaped dust envelope. Off shows the sky alone.
                </p>
                <p>
                  Try H1 at 32° for the two tails, N3 → N4 for twilight, and M3 → M4 at 600× for the
                  setting fan. The plate buttons on the timeline seek without moving your camera.
                </p>
                <p>
                  Positions use short JPL Horizons windows. Brightness, dust history, ion motion and
                  landscapes are illustrations. Phase A shows the original static plate. Match
                  reference restores its instant and framing.
                </p>
                <a
                  class="carbon-button"
                  :href="'?phase=c1&scene=' + shownId"
                  target="_blank"
                  rel="noopener"
                  >Explore historical dates <ArrowUpRight
                /></a>
              </template>
              <h3>Shortcuts</h3>
              <dl>
                <template v-if="history">
                  <dt>[ / ]</dt>
                  <dd>− / + 1 day</dd>
                  <dt>T</dt>
                  <dd>Follow</dd>
                  <dt>G</dt>
                  <dd>Activity graph</dd>
                  <dt>I / 2</dt>
                  <dd>Integrated / Refined Hybrid II</dd>
                  <dt>V / D</dt>
                  <dd>Refined Hybrid / historical dust</dd>
                  <dt>E / C / O</dt>
                  <dd>Evolving / fixed / sky preview</dd>
                  <dt>S / X</dt>
                  <dd>Split / swap</dd>
                </template>
                <template v-else>
                  <dt>A / B / C / O</dt>
                  <dd>Left or single</dd>
                  <dt>Shift + key</dt>
                  <dd>Right side</dd>
                  <dt>S / X</dt>
                  <dd>Split / swap</dd>
                </template>
                <dt>Space / R</dt>
                <dd>Play / replay</dd>
                <dt>J / L</dt>
                <dd>− / + 1 min</dd>
                <dt>Shift + J / L</dt>
                <dd>− / + 10 min</dd>
                <dt>Home / End</dt>
                <dd>Time bounds</dd>
                <dt>Arrows / + −</dt>
                <dd>Turn / zoom</dd>
                <dt>F / 0</dt>
                <dd>Center / reset</dd>
                <dt>H / Esc</dt>
                <dd>Hide / return</dd>
              </dl>
              <p>
                Drag to look around. Pinch or scroll to zoom. Tap the sky to restore hidden
                controls.
              </p>
            </template>
          </div>
        </aside>
      </div>
      <div v-if="trouble || clouds.error" role="alert" class="notice carbon-box">
        {{ trouble || clouds.error }}
        <button v-if="clouds.canRetry" class="carbon-button" @click="clouds.retry">Retry</button
        ><button class="carbon-icon" @click="dismissNotice" aria-label="Dismiss">
          <X />
        </button>
      </div>
      <div class="under">
        <div v-if="history && status && !panel" class="compact-status carbon-box">{{ status }}</div>
        <div v-if="!skyHeld" class="lens carbon-box" role="group" aria-label="Camera">
          <button
            class="carbon-icon"
            aria-label="Center head"
            :disabled="below"
            title="Center head (F)"
            @click="aim()"
          >
            <LocateFixed />
          </button>
          <button
            v-for="d in scale"
            :key="d"
            class="carbon-button"
            :aria-pressed="Math.abs(study.view.fov - d) < 0.01"
            :title="d + '° vertical field'"
            @click="aim(d)"
          >
            {{ d }}°
          </button>
          <button
            class="carbon-icon"
            title="Reset view (0)"
            aria-label="Reset view"
            @click="resetView"
          >
            <RotateCcw />
          </button>
        </div>
        <div class="reading carbon-box" v-if="target">
          <span v-if="settings.freeze" class="caution">Held · {{ study.scene.id }}</span>
          <span :class="{ caution: status }">{{ status || study.scene.site.name }}</span>
          <span v-if="activity && hasActivity" class="magnitude">{{
            graphValue('magnitude', activity.magnitude)
          }}</span>
          <span>Head {{ fmt(target.alt) }}</span>
          <span
            >Sun
            {{
              fmt(
                settings.freeze
                  ? (sample(study.scene, study.utcMs)?.sun.altitudeDeg ?? 0)
                  : target.sun.altitudeDeg,
              )
            }}</span
          >
        </div>
      </div>
      <template v-if="history">
        <ActivityGraph
          v-if="graphOpen"
          v-model="metric"
          :compact="compactGraph"
          @resize="compactChoice = !compactGraph"
          :study="study"
          :held-utc-ms="settings.hold?.kind === 'appearance' ? settings.hold.utcMs : null"
          @close="graph(false)"
        />
        <HistoricalTime :study="study" :landmarks="landmarks" />
      </template>
      <TimeControls v-else :study="study" />
    </div>
    <ReferencePlate v-if="!history" ref="refPlate" :study="study" />
  </main>
</template>
