<script setup lang="ts">
import {
  computed,
  ref,
  watch,
  watchSyncEffect,
  onMounted,
  onBeforeUnmount,
  nextTick,
  useTemplateRef,
} from 'vue'
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  CloudMoon,
  Columns2,
  EyeOff,
  Globe2,
  GripVertical,
  Maximize,
  Minimize,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Scan,
  StepBack,
  StepForward,
  Telescope,
  X,
} from '@lucide/vue'
import { civil, displayDate } from '../../../src/exploration/civil'
import { landscapes, type LandscapeId } from '../../../src/landscapes/registry'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import { skyGestures } from '../../../src/observer/gestures'
import { stepZoom, turn } from '../../../src/observer/view'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import { LunarStatus, useSkyStudy } from '../useSkyStudy'
import { display, currentSky, shadowSample, aim } from './display'
import { duration, eventById, eventsInYear, landmarks, percent, typeName } from './catalog'
import {
  studies,
  siteFor,
  atPeak,
  sceneAt,
  scenarioFor,
  exampleFor,
  defaults,
  covers,
  type Cover,
  type Shot,
} from './scenes'
import type { EclipseEvent } from './geometry'
import Locations from './Locations.vue'

const options = new URLSearchParams(location.search)
const opening = eventById(options.get('event') ?? '') ?? eventById(studies[0][0])!
const site = siteFor(options.get('site') ?? exampleFor(opening.id)?.[1] ?? 'Chicago')
const presetFov = Number(options.get('fov'))
const wide = innerWidth <= 840 ? 94 : 72
const initial = atPeak(
  opening,
  site,
  defaults,
  presetFov >= 2 && presetFov <= 108 ? presetFov : wide,
)
const canvas = useTemplateRef('canvas')
const rates = [1, 10, 60, 600, 3600]
const study = useSkyStudy<Shot, Record<string, never>>(canvas, {
  initial,
  scenes: [initial],
  siteOf: (s) => s.site,
  scenario: scenarioFor,
  openingUtc: (s) => s.openingUtcMs,
  endUtc: (s) => s.endUtcMs,
  settings: () => ({}),
  configure: () => null,
  rates,
})
const scene = computed(() => study.scene)
const event = computed(() => scene.value.event)
const year = ref(Number(opening.id.slice(0, 4)))
const catalog = computed(() => eventsInYear(year.value))
const peaks = computed(() =>
  catalog.value.map((e) => {
    const sky = observeAt({ site: scene.value.site, epochUtcMs: e.peak }, 0)
    const height = lunarAt(sky).altitudeDeg
    const label = height < 0 ? 'Peak below horizon' : height.toFixed(1) + '° at peak'
    return { e, label }
  }),
)
const utc = computed(() => Math.floor(study.utcMs / 1000) * 1000)
const zone = computed(() => scene.value.place.zone)
const local = computed(() => civil(utc.value, zone.value))
const localTime = (ms: number) => civil(ms, zone.value).clock
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19)
const span = computed(() => scene.value.endUtcMs - scene.value.startUtcMs)
const state = computed(() => shadowSample(utc.value))
const points = computed(() => (event.value ? landmarks(event.value) : []))
const moon = computed(() => currentSky.value?.moon)
const visibility = computed(() => {
  const m = moon.value
  if (!m) return ''
  if (m.altitudeDeg < -m.diameterDeg / 2) return 'Below horizon'
  if (study.terrain && terrainBlocks(study.terrain, m)) return 'Behind terrain'
  const t = currentSky.value?.clouds?.moon ?? 1
  if (t < 0.01) return 'Hidden by clouds'
  if (t < 0.95) return 'Through clouds'
  return ''
})
const phase = computed(() =>
  display.reference
    ? 'Without eclipse'
    : {
        total: 'Totality',
        partial: 'Partial eclipse',
        penumbral: 'Penumbral shading',
        clear: 'Outside eclipse',
      }[state.value.phase],
)
const stage = computed(() =>
  display.reference
    ? 'Ordinary moonlight'
    : state.value.phase === 'clear'
      ? 'No shadow'
      : state.value.phase === 'penumbral'
        ? percent(state.value.light) + ' moonlight'
        : percent(state.value.coverage) + ' in umbra',
)
const styles = ['Natural', 'Cinematic', 'Atmospheric'] as const
const numberOf = (value: string | null, fallback: number) => {
  const i = styles.findIndex((s) => s.toLowerCase() === value?.toLowerCase())
  return i < 0 ? fallback : i
}
const active = ref(numberOf(options.get('style'), 2))
const left = ref(numberOf(options.get('left'), 0))
if (left.value === active.value) left.value = (active.value + 1) % 3
const split = ref(options.has('split'))
const divider = ref(50)
const showSplit = computed(() => split.value && !display.reference)
const hidden = ref(false)
const full = ref(!!document.fullscreenElement)
const canExpand = document.fullscreenEnabled
const error = ref('')
const cover = ref<Cover>('off')
const busy = computed(() => study.busy || study.clouds.pending)
const ready = computed(() => study.ready && !study.clouds.pending)
const atmosphere = computed(() => study.conditions())
const settings = () => ({
  landscape: study.landscape,
  clouds: cover.value,
  skyMag: atmosphere.value.skyMag,
  extinction: atmosphere.value.extinction,
})
display.enhanced = options.get('scale') !== 'astronomical'
watchSyncEffect(() => {
  display.left = left.value
  display.right = active.value
  display.divider = showSplit.value ? divider.value / 100 : 0
})
watch(
  [
    active,
    left,
    split,
    divider,
    () => display.follow,
    () => display.enhanced,
    () => display.reference,
  ],
  () => study.redraw(),
)
function choose(i: number) {
  if (display.reference) display.reference = false
  if (i === left.value) left.value = active.value
  active.value = i
}
function swap() {
  choose(left.value)
}
function changeLeft(e: Event) {
  const index = Number((e.target as HTMLSelectElement).value)
  if (index === active.value) swap()
  else left.value = index
}
function toggleSplit() {
  const enable = !showSplit.value
  display.reference = false
  split.value = enable
  if (split.value) divider.value = 50
}
function slide(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId)
  if (el.hasPointerCapture(e.pointerId))
    divider.value = Math.max(3, Math.min(97, (100 * e.clientX) / innerWidth))
}
const cursorPosition = (ms: number) => (100 * (ms - scene.value.startUtcMs)) / span.value + '%'
const umbralBand = computed(() => {
  const e = event.value
  if (!e) return []
  return [
    [e.p1, e.p4],
    [e.u1, e.u4],
    [e.u2, e.u3],
  ].flatMap(([a, b], index) =>
    a && b ? [{ index, left: cursorPosition(a), width: (100 * (b - a)) / span.value + '%' }] : [],
  )
})
function go(time: number) {
  study.seek(time - scene.value.startUtcMs)
}
function stepContact(direction: number) {
  const list = direction < 0 ? points.value.slice().reverse() : points.value
  return list.find((p) => (p.utc - utc.value) * direction > 0)
}
function jump(direction: number) {
  const found = stepContact(direction)
  if (found) go(found.utc)
}
function restart() {
  display.follow = true
  study.replayWindow(0, span.value, 600)
}
function frame(fov: number) {
  display.follow = true
  study.view.fov = fov
  if (moon.value) aim(study.view, moon.value)
  study.redraw()
}
function reset() {
  frame(wide)
  go(event.value ? Math.round(event.value.peak / 1000) * 1000 : scene.value.openingUtcMs)
}
const panels = {
  events: 'Choose an eclipse',
  place: 'Place and time',
  sky: 'Sky conditions',
  data: 'Eclipse readings',
  help: 'Study guide',
}
type Panel = keyof typeof panels
const panel = ref<Panel | null>(null)
const title = useTemplateRef('title')
let opener: HTMLElement | null = null
function open(key: Panel | null, restore = true) {
  if (key === panel.value) key = null
  if (key === 'events') year.value = new Date(event.value?.peak ?? utc.value).getUTCFullYear()
  if (
    key &&
    document.activeElement instanceof HTMLElement &&
    (!panel.value || document.activeElement.closest('header'))
  )
    opener = document.activeElement
  panel.value = key
  if (key) hidden.value = false
  if (restore) void nextTick(() => (key ? title.value : opener)?.focus({ preventScroll: true }))
}
function toggleHud() {
  open(null, false)
  hidden.value = !hidden.value
  canvas.value?.focus({ preventScroll: true })
}
const gesture = skyGestures(
  study.view,
  () => {
    if (hidden.value) toggleHud()
    else if (panel.value) open(null, false)
  },
  undefined,
  undefined,
  (intent) => {
    if (intent === 'pan') display.follow = false
  },
)
async function change(shot: Shot) {
  if (!ready.value) return
  error.value = ''
  open(null)
  gesture.reset()
  display.follow = true
  display.reference = false
  await study.openShot(shot)
}
function visit(e: EclipseEvent, recommended?: string) {
  const destination = recommended ? siteFor(recommended) : scene.value.location
  void change(atPeak(e, destination, settings(), study.view.fov))
}
function relocate(location: Shot['location'], ms: number) {
  void change(sceneAt(location, ms, settings(), study.view.fov))
}
async function weather(key: Cover) {
  if (!ready.value) return
  await study.clouds.change(key)
  if (!study.clouds.error) cover.value = key
}
function adjust(which: 'extinction' | 'skyMag', e: Event) {
  study.setConditions({ [which]: Number((e.target as HTMLInputElement).value) })
}
function chooseLand(e: Event) {
  void study.setLandscape((e.target as HTMLSelectElement).value as LandscapeId)
}
const contacts = computed(() => {
  const { site } = scene.value
  return points.value.map((p) => {
    const ray = lunarAt(observeAt({ site, epochUtcMs: p.utc }, 0))
    const blocked =
      ray.altitudeDeg < 0
        ? 'Below horizon'
        : study.terrain && terrainBlocks(study.terrain, ray)
          ? 'Behind terrain'
          : ray.altitudeDeg.toFixed(1) + '°'
    return { ...p, blocked, date: displayDate(civil(p.utc, zone.value).date) }
  })
})
const references = [
  ['Eclipse geometry', 'https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html'],
  ['Lunar eclipse brightness', 'https://eclipse.gsfc.nasa.gov/OH/OHres/Danjon.html'],
  ['March 2025 · Telescopic view', 'https://svs.gsfc.nasa.gov/5472/'],
  [
    'Tololo · Totality photographs',
    'https://science.nasa.gov/image-article/apod-2025-march-15-tololo-totality/',
  ],
  [
    'March 2026 · Visibility',
    'https://science.nasa.gov/solar-system/moon/march-2026-total-lunar-eclipse-your-questions-answered/',
  ],
]
const nasa = computed(() => {
  const year = new Date(event.value?.peak ?? utc.value).getUTCFullYear()
  const end = Math.ceil(year / 100) * 100
  return 'https://eclipse.gsfc.nasa.gov/LEcat5/LE' + (end - 99) + '-' + end + '.html'
})
function fullscreenChanged() {
  full.value = !!document.fullscreenElement
}
async function fullscreen() {
  try {
    if (full.value) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    error.value = 'Fullscreen unavailable in this browser.'
  }
}
function keydown(e: KeyboardEvent) {
  if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || e.isComposing) return
  const key = e.key.toLowerCase()
  if (key === 'escape') {
    if (hidden.value) toggleHud()
    else if (panel.value) open(null)
    else if (split.value) split.value = false
    else if (display.reference) display.reference = false
    return
  }
  if (e.target instanceof HTMLElement && e.target.closest('select,input,textarea,[role=slider]'))
    return
  if (e.target instanceof HTMLButtonElement && [' ', 'enter'].includes(key)) return
  if (
    e.repeat &&
    !['j', 'l', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', '+', '-', '='].includes(key)
  )
    return
  if (key === 'h') toggleHud()
  else if (key === '?') open('help')
  else if (!ready.value) return
  else if (['a', 'b', 'c'].includes(key)) choose('abc'.indexOf(key))
  else if (key === 'w') toggleSplit()
  else if (key === 'q') display.reference = !display.reference
  else if (key === 'e') display.enhanced = !display.enhanced
  else if (key === 'f') display.follow = !display.follow
  else if (key === ' ') study.toggle()
  else if (key === 'r') restart()
  else if (key === '0') reset()
  else if (key === '1' || key === '2' || key === '3')
    frame(key === '1' ? wide : key === '2' ? 8 : 2)
  else if (key === 'j' || key === 'l')
    go(utc.value + (key === 'j' ? -1 : 1) * (e.shiftKey ? 60000 : 1000))
  else if (key === '[' || key === ']') jump(key === '[' ? -1 : 1)
  else if (['+', '-', '='].includes(key)) stepZoom(study.view, key === '-' ? 1 : -1)
  else if (key.startsWith('arrow')) {
    display.follow = false
    const d = study.view.fov * (e.shiftKey ? 0.004 : 0.04)
    turn(
      study.view,
      key === 'arrowleft' ? -d : key === 'arrowright' ? d : 0,
      key === 'arrowdown' ? -d : key === 'arrowup' ? d : 0,
    )
  } else return
  e.preventDefault()
}
function release() {
  gesture.reset()
}
function dismiss() {
  error.value = ''
  study.clouds.cancel()
}
function clearWeather() {
  study.setConditions({ skyMag: defaults.skyMag, extinction: defaults.extinction })
  void weather('off')
}
onMounted(() => {
  window.addEventListener('keydown', keydown)
  window.addEventListener('blur', release)
  document.addEventListener('fullscreenchange', fullscreenChanged)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('blur', release)
  document.removeEventListener('fullscreenchange', fullscreenChanged)
})
</script>

<template>
  <main class="carbon-surface" aria-label="Lunar eclipse study">
    <canvas
      ref="canvas"
      :key="study.canvasKey"
      tabindex="0"
      :aria-busy="!study.ready"
      :aria-label="
        [
          phase,
          scene.place.name,
          local.clock,
          display.reference ? 'Reference' : styles[active],
          visibility,
        ]
          .filter(Boolean)
          .join(' · ')
      "
      @pointerdown="gesture.pointerdown"
      @pointermove="gesture.pointermove"
      @pointerup="gesture.pointerup"
      @pointercancel="gesture.pointercancel"
      @lostpointercapture="gesture.lostpointercapture"
      @wheel="gesture.wheel"
      @dblclick="frame(study.view.fov > 10 ? 2 : wide)"
    />
    <LunarStatus />
    <div v-if="study.error || busy" class="loading carbon-box" role="status">
      <template v-if="study.error"
        >{{ study.error
        }}<button class="carbon-primary" @click="study.retry">Retry</button></template
      >
      <template v-else>Preparing the sky…</template>
    </div>
    <button class="carbon-box restore" v-if="hidden" @click="toggleHud">Show controls</button>
    <template v-else>
      <header>
        <div class="carbon-box row topleft">
          <button
            class="carbon-button scene"
            aria-label="Choose an eclipse"
            :aria-expanded="panel === 'events'"
            @click="open('events')"
          >
            <Moon class="copper" /><span
              ><b>{{ event ? typeName(event) : 'Free observation' }}</b
              ><small
                >{{ displayDate(local.date)
                }}<span class="compact-site"> · {{ scene.place.name }}</span></small
              ></span
            ><ChevronDown />
          </button>
          <button
            class="carbon-button place"
            aria-label="Place and time"
            :aria-expanded="panel === 'place'"
            @click="open('place')"
          >
            <Globe2 /><span>{{ scene.place.name }}</span>
          </button>
        </div>
        <div class="carbon-box row tools">
          <button
            class="carbon-button"
            aria-label="Sky conditions"
            :aria-expanded="panel === 'sky'"
            @click="open('sky')"
          >
            <CloudMoon /><span>Sky</span>
          </button>
          <button
            class="carbon-button"
            aria-label="Eclipse readings"
            :aria-expanded="panel === 'data'"
            @click="open('data')"
          >
            <Scan /><span>Readings</span>
          </button>
          <button
            class="carbon-icon"
            aria-label="Study guide"
            :aria-expanded="panel === 'help'"
            @click="open('help')"
          >
            <CircleHelp />
          </button>
          <button
            v-if="canExpand"
            class="carbon-icon fullscreen"
            :aria-label="full ? 'Exit fullscreen' : 'Fullscreen'"
            @click="fullscreen"
          >
            <component :is="full ? Minimize : Maximize" />
          </button>
          <button class="carbon-icon" aria-label="Hide controls" @click="toggleHud">
            <EyeOff />
          </button>
        </div>
      </header>

      <div
        class="wipe"
        :class="{ closeup: study.view.fov <= 18 }"
        v-if="showSplit"
        :style="{ '--cut': divider + '%' }"
      >
        <div class="carbon-box row compare">
          <label
            >Left<select aria-label="Left treatment" :value="left" @change="changeLeft">
              <option v-for="(s, i) in styles" :key="s" :value="i">{{ s }}</option>
            </select></label
          >
          <button class="carbon-icon" aria-label="Swap treatments" @click="swap">
            <ArrowLeftRight />
          </button>
          <span><small>Right</small> {{ styles[active] }}</span>
        </div>
        <div class="line" @pointerdown.prevent="slide" @pointermove.prevent="slide">
          <div class="grip carbon-box">
            <GripVertical /><input
              aria-label="Comparison divider"
              type="range"
              min="3"
              max="97"
              step=".5"
              v-model.number="divider"
            />
          </div>
        </div>
      </div>

      <div v-if="error || study.clouds.error" class="trouble carbon-box" role="alert">
        {{ error || study.clouds.error
        }}<button class="carbon-icon" @click="dismiss" aria-label="Dismiss">
          <X />
        </button>
      </div>
      <div class="hud" :class="{ obscured: panel }">
        <section class="carbon-box methods row" aria-label="Lunar treatment">
          <button
            v-for="(s, i) in styles"
            :key="s"
            class="carbon-button"
            :aria-pressed="!display.reference && i === active"
            :aria-label="s"
            :aria-keyshortcuts="'ABC'[i]"
            @click="choose(i)"
          >
            <small>{{ 'ABC'[i] }}</small>{{ s }}
          </button>
          <button
            class="carbon-button split"
            aria-label="Split comparison"
            :aria-pressed="showSplit"
            @click="toggleSplit"
          >
            <Columns2 /><span>Split</span>
          </button>
        </section>
        <section class="carbon-box lens row" aria-label="Camera">
          <button
            class="carbon-button"
            title="Frame the whole sky (1)"
            aria-label="Wide view"
            :aria-pressed="study.view.fov === wide"
            @click="frame(wide)"
          >
            Wide
          </button>
          <button
            class="carbon-button"
            title="Follow at 8° (2)"
            aria-label="Moon view"
            :aria-pressed="study.view.fov === 8"
            @click="frame(8)"
          >
            Moon
          </button>
          <button
            class="carbon-button"
            title="Examine the surface at 2° (3)"
            aria-label="Detail view"
            :aria-pressed="study.view.fov === 2"
            @click="frame(2)"
          >
            <Telescope />Detail
          </button>
          <button
            class="carbon-icon"
            title="Follow the Moon (F)"
            aria-label="Follow Moon"
            :aria-pressed="display.follow"
            @click="display.follow = !display.follow"
          >
            <Orbit />
          </button>
          <input
            type="range"
            aria-label="Vertical field of view"
            min="2"
            max="108"
            step=".5"
            v-model.number="study.view.fov"
          />
          <output>{{ +study.view.fov.toFixed(1) }}°</output>
        </section>
        <button
          class="carbon-box carbon-button reference"
          :aria-pressed="display.reference"
          title="Same sky with the eclipse removed (Q)"
          @click="display.reference = !display.reference"
        >
          <Moon />{{ display.reference ? 'Restore eclipse' : 'Without eclipse' }}
        </button>
        <button class="carbon-box info" aria-label="Current phase" @click="open('data')">
          <b>{{ phase }}</b><small :class="{ warn: visibility }">{{ visibility || stage }}</small>
        </button>
        <section class="carbon-box transport" aria-label="Playback">
          <div class="row clock">
            <button
              class="carbon-primary play"
              :aria-label="study.playing ? 'Pause' : 'Play'"
              :disabled="!ready"
              @click="study.toggle"
            >
              <component :is="study.playing ? Pause : Play" fill="currentColor" />
            </button>
            <button
              class="carbon-button replay"
              :disabled="!ready"
              :aria-label="event ? 'Replay eclipse' : 'Replay window'"
              title="Replay at 600× (R)"
              @click="restart"
            >
              <RotateCcw />Replay
            </button>
            <time :datetime="iso(utc) + 'Z'" :title="iso(utc) + ' UTC'"
              >{{ local.clock }}<small>{{ local.short }}</small></time
            >
            <select
              aria-label="Playback speed"
              :disabled="!ready || study.replaying"
              :value="study.rate"
              @change="study.setRate(Number(($event.target as HTMLSelectElement).value))"
            >
              <option v-for="r in rates" :key="r" :value="r">{{ r }}×</option>
            </select>
            <div v-if="event" class="row jump">
              <button
                class="carbon-icon"
                aria-label="Previous stage"
                :disabled="!ready || !stepContact(-1)"
                @click="jump(-1)"
              >
                <StepBack />
              </button>
              <button
                class="carbon-button peak"
                :disabled="!ready"
                @click="go(Math.round(event.peak / 1000) * 1000)"
              >
                Peak
              </button>
              <button
                class="carbon-icon"
                aria-label="Next stage"
                :disabled="!ready || !stepContact(1)"
                @click="jump(1)"
              >
                <StepForward />
              </button>
            </div>
            <button v-else class="carbon-button" @click="reset">Reset</button>
          </div>
          <div class="timeline">
            <div class="track">
              <i
                v-for="item in umbralBand"
                :key="item.index"
                :class="'band b' + item.index"
                :style="{ left: item.left, width: item.width }"
              ></i>
              <i
                v-for="p in points"
                :key="p.key"
                :style="{ left: cursorPosition(p.utc) }"
                class="tick"
              ></i>
              <i class="thumb" :style="{ left: cursorPosition(study.utcMs) }"></i>
            </div>
            <input
              type="range"
              aria-label="Eclipse timeline"
              :aria-valuetext="local.clock + ' ' + local.short + ' · ' + phase"
              min="0"
              :max="span"
              :value="study.elapsedMs"
              step="1000"
              :disabled="!ready"
              @input="go(scene.startUtcMs + Number(($event.target as HTMLInputElement).value))"
            />
          </div>
        </section>
      </div>

      <aside
        v-if="panel"
        :class="[
          'panel carbon-box',
          {
            left: panel === 'events' || panel === 'place',
            sheet: panel === 'data' || panel === 'sky',
          },
        ]"
        :aria-labelledby="'panel-title'"
      >
        <div class="panel-title">
          <h2 id="panel-title" ref="title" tabindex="-1">{{ panels[panel] }}</h2>
          <button class="carbon-icon" :aria-label="'Close ' + panels[panel]" @click="open(null)">
            <X />
          </button>
        </div>
        <div class="contents" :key="panel">
          <template v-if="panel === 'events'">
            <h3>At {{ scene.place.name }} · UTC dates</h3>
            <div class="row years">
              <button
                class="carbon-icon"
                aria-label="Previous year"
                @click="year--"
                :disabled="year <= 1900"
              >
                <ChevronLeft />
              </button>
              <input
                type="number"
                min="1900"
                max="2100"
                step="1"
                aria-label="Catalog year"
                v-model.number="year"
                @change="year = Math.max(1900, Math.min(2100, Math.round(year || 2025)))"
              />
              <button
                class="carbon-icon"
                aria-label="Next year"
                @click="year++"
                :disabled="year >= 2100"
              >
                <ChevronRight />
              </button>
            </div>
            <p v-if="!catalog.length">Enter a year from 1900 through 2100.</p>
            <button
              class="carbon-button item"
              v-for="{ e, label } in peaks"
              :key="e.id"
              :aria-current="e.id === event?.id"
              :disabled="!ready"
              @click="visit(e)"
            >
              <span
                ><b>{{ displayDate(e.id) }}</b
                ><small>{{ typeName(e) }} · {{ label }}</small></span
              ><ChevronRight />
            </button>
            <h3>Study skies · suggested sites</h3>
            <button
              v-for="[id, where, why] in studies"
              :key="id"
              class="carbon-button item"
              :aria-current="event?.id === id && scene.place.name === where"
              :disabled="!ready"
              @click="visit(eventById(id)!, where)"
            >
              <span
                ><b>{{ displayDate(id) }} · {{ where }}</b
                ><small>{{ why }}</small></span
              ><ChevronRight />
            </button>
          </template>
          <Locations v-if="panel === 'place'" :site="scene.location" :utc="utc" @apply="relocate" />
          <template v-if="panel === 'sky'">
            <h3>Sun and Moon scale</h3>
            <div class="row choice">
              <button
                class="carbon-button"
                :aria-pressed="!display.enhanced"
                @click="display.enhanced = false"
              >
                Astronomical
              </button>
              <button
                class="carbon-button"
                :aria-pressed="display.enhanced"
                @click="display.enhanced = true"
              >
                Enhanced
              </button>
            </div>
            <p>Both scales show the same shadow. Zoom to 10° or closer for astronomical scale.</p>
            <label
              >Landscape<select
                aria-label="Landscape"
                :value="study.landscape"
                :disabled="!ready"
                @change="chooseLand"
              >
                <option v-for="(v, k) in landscapes" :key="k" :value="k">{{ v.name }}</option>
              </select></label
            >
            <label
              >Clouds<select
                aria-label="Clouds"
                :value="cover"
                :disabled="!ready"
                @change="weather(($event.target as HTMLSelectElement).value as Cover)"
              >
                <option v-for="(v, k) in covers" :key="k" :value="k">{{ v }}</option>
              </select></label
            >
            <label
              ><span
                >Haze <b>{{ atmosphere.extinction.toFixed(2) }} mag</b></span
              ><input
                aria-label="Haze"
                type="range"
                min=".05"
                max=".8"
                step=".01"
                :value="atmosphere.extinction"
                @input="adjust('extinction', $event)"
            /></label>
            <label
              ><span
                >Background sky <b>{{ atmosphere.skyMag.toFixed(1) }} mag/arcsec²</b></span
              ><input
                aria-label="Background sky"
                type="range"
                min="16"
                max="22"
                step=".1"
                :value="atmosphere.skyMag"
                @input="adjust('skyMag', $event)"
            /></label>
            <p>
              Higher sky magnitudes mean less light pollution. Haze and clouds affect the local
              view. They do not change Earth's shadow on the Moon.
            </p>
            <button class="carbon-button field" @click="clearWeather">
              Restore clear conditions
            </button>
          </template>
          <template v-if="panel === 'data'">
            <p v-if="display.reference" class="warn">
              Ordinary moonlight is shown. The contact list still describes the eclipse.
            </p>
            <p v-else>
              {{ phase }} · {{ scene.place.name }} {{ visibility ? '· ' + visibility : '' }}
            </p>
            <dl>
              <dt>UTC</dt>
              <dd>{{ iso(utc).replace('T', ' ') }}</dd>
              <dt>Moon altitude</dt>
              <dd>{{ moon?.altitudeDeg.toFixed(2) }}°</dd>
              <dt>Sun altitude</dt>
              <dd>{{ currentSky?.sky.sun.altitudeDeg.toFixed(2) }}°</dd>
              <dt>Illuminated by phase</dt>
              <dd>{{ percent(moon?.fraction ?? 0) }}</dd>
              <dt>Disk inside umbra</dt>
              <dd>{{ percent(display.reference ? 0 : state.coverage) }}</dd>
              <dt>Remaining moonlight</dt>
              <dd>
                {{
                  display.reference
                    ? '100%'
                    : state.light < 0.001
                      ? '≈ ' + (state.light * 100).toPrecision(2) + '%'
                      : percent(state.light)
                }}
              </dd>
              <dt>Zenith sky</dt>
              <dd>{{ currentSky?.zenith.skyMag.toFixed(2) }} mag/arcsec²</dd>
              <dt>Stellar limit at zenith</dt>
              <dd>{{ currentSky?.zenith.limit.toFixed(2) }} mag</dd>
              <template v-if="currentSky?.clouds"
                ><dt>Cloud transmission</dt>
                <dd>{{ percent(currentSky.clouds.moon) }}</dd></template
              >
            </dl>
            <p>
              Remaining light is an estimate before local extinction. Color is illustrative. All
              three treatments illuminate the environment identically.
            </p>
            <template v-if="event">
              <h3>Jump to a stage · local time</h3>
              <button
                v-for="p in contacts"
                :key="p.key"
                class="carbon-button item contact"
                :aria-current="p.utc === utc"
                @click="go(p.utc)"
              >
                <span
                  >{{ p.name }}<small>{{ p.date }} · {{ p.blocked }}</small></span
                ><time :datetime="iso(p.utc) + 'Z'"
                  >{{ localTime(p.utc) }} {{ civil(p.utc, zone).short }}</time
                >
              </button>
              <p v-if="event.u2 !== null && event.u3 !== null">
                Totality lasts {{ duration(event.u3 - event.u2) }}. Times are calculated. Terrain
                and clouds can shorten your view.
              </p>
              <a :href="nasa" target="_blank" rel="noopener noreferrer">NASA eclipse catalog ↗</a>
            </template>
          </template>
          <template v-if="panel === 'help'">
            <h3>One sky, three interpretations</h3>
            <p>
              <b>A · Natural</b> keeps the umbra dark. <b>B · Cinematic</b> lifts copper tones and
              surface detail. <b>C · Atmospheric</b> balances a darker center with a warmer edge.
            </p>
            <p>
              Compare in Detail, then return to Wide. Switch to Without eclipse to see the light
              return to the same sky. This comparison leaves the time, view and clouds in place.
            </p>
            <p>
              The penumbra dims the Moon gradually. The umbra blocks direct sunlight. Earth’s
              atmosphere can still bend red light into the shadow.
            </p>
            <h3>Controls</h3>
            <p>
              Drag to pan. Pinch or scroll to zoom. Follow keeps the Moon in view until you pan.
              Times are local unless labeled UTC.
            </p>
            <dl>
              <dt>Choose treatment</dt>
              <dd>A B C</dd>
              <dt>Split / Reference</dt>
              <dd>W / Q</dd>
              <dt>Wide / Moon / Detail</dt>
              <dd>1 / 2 / 3</dd>
              <dt>Enhanced / Follow</dt>
              <dd>E / F</dd>
              <dt>Play / Replay</dt>
              <dd>Space / R</dd>
              <dt>Previous / Next stage</dt>
              <dd>[ / ]</dd>
              <dt>Step second / minute</dt>
              <dd>J L / Shift</dd>
              <dt>Turn / Zoom</dt>
              <dd>Arrows / + −</dd>
              <dt>Peak and wide view</dt>
              <dd>0</dd>
              <dt>Hide / Restore</dt>
              <dd>H / tap</dd>
            </dl>
            <h3>References</h3>
            <a
              v-for="[label, url] in references"
              :href="url"
              :key="url"
              target="_blank"
              rel="noopener noreferrer"
              >{{ label }} ↗</a
            >
          </template>
        </div>
      </aside>
    </template>
  </main>
</template>
