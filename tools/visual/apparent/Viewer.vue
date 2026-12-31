<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
  watchSyncEffect,
} from 'vue'
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Columns2,
  EyeOff,
  GripVertical,
  LocateFixed,
  Maximize,
  Minimize,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scan,
  Sun,
  X,
} from '@lucide/vue'
import { civil, displayDate } from '../../../src/exploration/civil'
import { landscapes } from '../../../src/landscapes/registry'
import { skyGestures } from '../../../src/observer/gestures'
import { maxFov, minFov, stepZoom, turn } from '../../../src/observer/view'
import { LunarStatus, useSkyStudy } from '../useSkyStudy'
import CalibrationPanel from './CalibrationPanel.vue'
import { defaults, enhancedDisplay, pixelDensity, suggestProfile } from './calibration'
import { display } from './display'
import { measure, sightlines, treatment } from './geometry'
import { matchedFov, physicalDiameter, scaleFactor, type Mode } from './scale'
import { scenes, scenarioFor, type ScaleScene } from './scenes'

const modes = {
  astronomical: 'Astronomical',
  adaptive: 'Adaptive',
  enhanced: 'Enhanced',
} as const satisfies Record<Mode, string>
const letters = { astronomical: 'A', adaptive: 'D', enhanced: 'E' }
const order = Object.keys(modes) as Mode[]
const fields = [72, 32, 10, 2]
const params = new URLSearchParams(location.search)
const initial = scenes.find((s) => s.id === params.get('scene')) ?? scenes[0]!
const rates = [1, 10, 60, 600]
const canvas = useTemplateRef('sky')
const study = useSkyStudy<ScaleScene, Record<string, never>>(canvas, {
  initial,
  scenes,
  siteOf: (s) => s.site,
  scenario: scenarioFor,
  openingUtc: (s) => s.openingUtcMs,
  endUtc: (s) => s.endUtcMs,
  settings: () => ({}),
  configure: () => null,
  rates,
})
const scene = computed(() => study.scene)
const index = computed(() => scenes.indexOf(scene.value))
const width = ref(Math.max(1, innerWidth)),
  height = ref(Math.max(1, innerHeight))
const screenWidth = ref(screen.width || width.value),
  screenHeight = ref(screen.height || height.value)
const settings = ref(defaults(suggestProfile(screenWidth.value, screenHeight.value)))
const density = computed(() => pixelDensity(settings.value, screenWidth.value, screenHeight.value))
const automatic = computed(() => enhancedDisplay(screenWidth.value, screenHeight.value))
const match = computed(() => matchedFov(height.value, density.value, settings.value.distance * 10))
const mode = ref<Mode>(order.find((k) => k === params.get('mode')) ?? 'enhanced')
function defaultReference(key: Mode): Mode {
  return key === 'enhanced' ? 'adaptive' : 'enhanced'
}
const reference = ref<Mode>(
  order.find((k) => k === params.get('left') && k !== mode.value) ?? defaultReference(mode.value),
)
const split = ref(params.has('split'))
const divider = ref(50)
const peek = ref(false)
const reduceGlare = ref(false)
const hidden = ref(false)
const follow = ref(false)
const full = ref(!!document.fullscreenElement)
const canExpand = document.fullscreenEnabled
const fullError = ref('')
const clock = computed(() => civil(study.utcMs, scene.value.place.zone))
const span = computed(() => scene.value.endUtcMs - scene.value.startUtcMs)
const subject = computed(() => (scene.value.subject === 'moon' ? 'Moon' : 'Sun'))
const tick = computed(() => Math.floor(study.utcMs / 1000) * 1000)
const lines = computed(() => sightlines(scene.value.site, tick.value, study.terrain))
const body = computed(() => lines.value[scene.value.subject])
const target = computed(() =>
  physicalDiameter(body.value.diameterDeg, settings.value.distance * 10),
)
const gains = computed(() =>
  order.map((key) => {
    const enhanced = key === 'enhanced'
    const requested = scaleFactor(
      key,
      study.view.fov,
      height.value,
      enhanced ? automatic.value.density : density.value,
      (enhanced ? automatic.value.distance : settings.value.distance) * 10,
    )
    const moon = treatment(lines.value.moon, requested, enhanced)
    const sun = treatment(lines.value.sun, requested, enhanced)
    // Ease back to the original glare as the enlargement disappears,
    // also when the Sun is the secondary disk in an observation.
    const light = enhanced ? Math.min(1, (sun.scale - 1) / 1.5) : 0
    const glare = light * light * (3 - 2 * light)
    const disc = scene.value.subject === 'moon' ? moon : sun
    const size = measure(study.view, width.value, height.value, body.value, disc.scale)
    return { key, glare, moon, sun, disc, size, mm: size.centered / density.value }
  }),
)
const gain = (id: Mode) => gains.value[order.indexOf(id)]!
const active = computed(() => gain(peek.value ? 'astronomical' : mode.value))
const gainText = (factor: number) => Number(factor.toFixed(2)) + '×'
const schedule = (utc: number) => civil(utc, scene.value.place.zone).clock
const condition = computed(() => {
  const line = body.value
  if (line.altitudeDeg < 0) return 'Below horizon'
  if (line.covered) return 'Behind terrain'
  if (!active.value.size.visible) return 'Outside view'
  if (active.value.disc.limited) return 'Limited by ' + line.limit
  return ''
})
// presented() publishes the UTC during the observer's draw. Use the same
// whole-second ephemeris and set both halves before the GPU reads them.
watchSyncEffect(() => {
  const right = active.value
  const left = split.value && !peek.value ? gain(reference.value) : right
  Object.assign(display, {
    leftSun: left.sun.angular,
    leftMoon: left.moon.angular,
    rightSun: right.sun.angular,
    rightMoon: right.moon.angular,
    leftGlare: left.glare,
    rightGlare: right.glare,
    split: split.value && !peek.value ? divider.value / 100 : 1,
    reduceGlare: scene.value.subject === 'sun' && reduceGlare.value,
  })
})
watch(
  [
    mode,
    reference,
    split,
    divider,
    peek,
    reduceGlare,
    density,
    automatic,
    height,
    width,
    () => settings.value.distance,
  ],
  () => study.redraw(),
)

type Panel = 'scenes' | 'display' | 'readings' | 'help'
const panel = ref<Panel | null>(null)
const panelTitle = useTemplateRef('panelTitle')
const headings = {
  scenes: 'Choose a sky',
  display: 'Display calibration',
  readings: 'Disk measurements',
  help: 'Comparing scale',
}
let opener: HTMLElement | null = null
function show(key: Panel | null, focus = true) {
  if (key === panel.value) key = null
  const was = panel.value
  if (key && (!was || document.activeElement?.closest('.tools,.scene-chooser,.reading')))
    opener = document.activeElement as HTMLElement | null
  panel.value = key
  if (key) hidden.value = false
  if (focus) void nextTick(() => (key ? panelTitle.value : opener)?.focus({ preventScroll: true }))
}
function toggleHud() {
  show(null, false)
  hidden.value = !hidden.value
  canvas.value?.focus({ preventScroll: true })
}
function choose(key: Mode) {
  if (split.value && key === reference.value && mode.value !== key) reference.value = mode.value
  mode.value = key
}
function comparison() {
  if (reference.value === mode.value) reference.value = defaultReference(mode.value)
  split.value = !split.value
  if (split.value) divider.value = 50
}
function changeReference(event: Event) {
  const key = (event.target as HTMLSelectElement).value as Mode
  if (key === mode.value) choose(reference.value)
  reference.value = key
}
function slide(e: PointerEvent) {
  const element = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') element.setPointerCapture(e.pointerId)
  if (!element.hasPointerCapture(e.pointerId)) return
  divider.value = Math.max(4, Math.min(96, (e.clientX / width.value) * 100))
}
function center() {
  manual = true
  const t = body.value
  Object.assign(study.view, { azimuth: t.azimuthDeg, altitude: Math.max(0, t.altitudeDeg) })
}
// Narrowing the field from a preset framing should not lose the subject.
// After a deliberate pan the visitor owns the optical axis.
let manual = false
watch(
  () => study.view.fov,
  (fov, was) => {
    if (manual || follow.value || !study.ready || fov === was) return
    const { view } = study.scene
    const t = Math.min(1, Math.tan((fov * Math.PI) / 360) / Math.tan((view.fov * Math.PI) / 360))
    const { altitudeDeg, azimuthDeg } = body.value
    study.view.altitude = Math.max(0, altitudeDeg + (view.altitude - altitudeDeg) * t)
    study.view.azimuth =
      (360 + azimuthDeg + (((view.azimuth - azimuthDeg + 540) % 360) - 180) * t) % 360
  },
)
function track() {
  follow.value = !follow.value
  if (follow.value) center()
}
watch(body, () => {
  if (follow.value && study.ready) center()
})
const gesture = skyGestures(
  study.view,
  () => {
    if (hidden.value) toggleHud()
    else if (panel.value) show(null, false)
  },
  undefined,
  undefined,
  (intent) => {
    if (intent === 'pan') {
      manual = true
      follow.value = false
    }
  },
)

function reset() {
  manual = false
  follow.value = false
  study.resetView()
}
function opening() {
  if (!study.ready) return
  reset()
  study.seek(scene.value.openingUtcMs - scene.value.startUtcMs)
  study.setRate(scene.value.speed)
}
async function select(s: ScaleScene) {
  if (!study.ready) return
  show(null)
  if (s.id === scene.value.id) return opening()
  manual = false
  follow.value = false
  gesture.reset()
  await study.select(s.id)
}
function stepScene(direction: number) {
  void select(scenes[(index.value + direction + scenes.length) % scenes.length]!)
}
function seek(value: number) {
  if (study.ready) study.seek(value)
}
function replay() {
  if (!study.ready) return
  reset()
  study.replayWindow(0, span.value, scene.value.speed)
}
function frameAt(value: number) {
  center()
  study.view.fov = Math.min(maxFov, Math.max(minFov, value))
}
function resize() {
  width.value = Math.max(1, canvas.value?.clientWidth || innerWidth)
  height.value = Math.max(1, canvas.value?.clientHeight || innerHeight)
  screenWidth.value = screen.width || width.value
  screenHeight.value = screen.height || height.value
  full.value = !!document.fullscreenElement
}
async function fullscreen() {
  fullError.value = ''
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    fullError.value = 'Fullscreen is unavailable in this browser.'
  }
}
function release() {
  peek.value = false
  gesture.reset()
}
function keydown(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
  const k = e.key.toLowerCase()
  if (k === 'escape') {
    if (hidden.value) toggleHud()
    else if (panel.value) show(null)
    else if (split.value) split.value = false
    return
  }
  if (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,[role="slider"]'))
    return
  if ((k === ' ' || k === 'enter') && e.target instanceof HTMLButtonElement) return
  if (
    e.repeat &&
    !['j', 'l', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '+', '-', '='].includes(k)
  )
    return
  const key = order.find((id) => letters[id].toLowerCase() === k)
  if (key) choose(key)
  else if (k === 'q') peek.value = true
  else if (k === 'w') comparison()
  else if (k === 'h') toggleHud()
  else if (k === '?') show('help')
  else if (!study.ready) return
  else if (k === ' ') study.toggle()
  else if (k === 'r') replay()
  else if (k === '0') opening()
  else if (k === 'f') track()
  else if (/^[1-4]$/.test(k)) frameAt(fields[Number(k) - 1]!)
  else if (k === 'home') seek(0)
  else if (k === 'j' || k === 'l')
    seek(study.elapsedMs + (k === 'l' ? 1 : -1) * (e.shiftKey ? 60000 : 1000))
  else if (k === '-' || k === '=' || k === '+') stepZoom(study.view, k === '-' ? 1 : -1)
  else if (k === '[' || k === ']') stepScene(k === '[' ? -1 : 1)
  else if (k.startsWith('arrow')) {
    manual = true
    follow.value = false
    const step = study.view.fov * (e.shiftKey ? 0.004 : 0.04)
    turn(
      study.view,
      k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0,
      k === 'arrowup' ? step : k === 'arrowdown' ? -step : 0,
    )
  } else return
  e.preventDefault()
}
function keyup(e: KeyboardEvent) {
  if (e.key.toLowerCase() === 'q') peek.value = false
}
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('fullscreenchange', resize)
  window.addEventListener('keydown', keydown)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', release)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  document.removeEventListener('fullscreenchange', resize)
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('keyup', keyup)
  window.removeEventListener('blur', release)
})
</script>

<template>
  <main class="carbon-surface" aria-label="Sun and Moon apparent scale study" :data-panel="panel">
    <canvas
      ref="sky"
      :key="study.canvasKey"
      tabindex="0"
      :aria-busy="!study.ready"
      :aria-label="scene.title + ' · ' + scene.place.name + ' · ' + modes[active.key] + ' scale'"
      @pointerdown="gesture.pointerdown"
      @pointermove="gesture.pointermove"
      @pointerup="gesture.pointerup"
      @pointercancel="gesture.pointercancel"
      @lostpointercapture="gesture.lostpointercapture"
      @wheel="gesture.wheel"
      @dblclick="center"
    />
    <LunarStatus />
    <div class="loading carbon-box" v-if="study.error || study.busy" role="status">
      <template v-if="study.error"
        >{{ study.error
        }}<button class="carbon-primary" @click="study.retry">Retry</button></template
      >
      <template v-else
        ><span class="spinner"></span> Preparing
        {{ scene.clouds ? 'clouds and sky' : 'the sky' }}…</template
      >
    </div>
    <button v-if="hidden" class="restore carbon-box carbon-button" @click="toggleHud">
      Show controls
    </button>
    <template v-else>
      <header>
        <div class="carbon-box scene-chooser">
          <button
            class="carbon-icon flank"
            title="Previous scene ([)"
            aria-label="Previous scene"
            :disabled="!study.ready"
            @click="stepScene(-1)"
          >
            <ChevronLeft />
          </button>
          <button
            class="carbon-button subject"
            :aria-expanded="panel === 'scenes'"
            aria-label="Choose a sky"
            @click="show('scenes')"
          >
            <component :is="scene.subject === 'moon' ? Moon : Sun" />
            <span
              ><strong>{{ scene.title }}</strong
              ><small>{{ scene.place.name }} · {{ displayDate(clock.date) }}</small></span
            >
            <ChevronDown />
          </button>
          <button
            class="carbon-icon flank"
            aria-label="Next scene"
            title="Next scene (])"
            :disabled="!study.ready"
            @click="stepScene(1)"
          >
            <ChevronRight />
          </button>
        </div>
        <div class="carbon-box tools">
          <button
            class="carbon-button"
            :aria-expanded="panel === 'display'"
            aria-label="Display calibration"
            title="Display calibration"
            @click="show('display')"
          >
            <Ruler /><span>Display</span>
          </button>
          <button
            class="carbon-icon"
            :aria-expanded="panel === 'help'"
            aria-label="Study guide"
            title="Study guide (?)"
            @click="show('help')"
          >
            <CircleHelp />
          </button>
          <button
            v-if="canExpand"
            class="carbon-icon fullscreen"
            :aria-label="full ? 'Exit fullscreen' : 'Fullscreen'"
            :title="full ? 'Exit fullscreen' : 'Fullscreen'"
            @click="fullscreen"
          >
            <component :is="full ? Minimize : Maximize" />
          </button>
          <button
            class="carbon-icon"
            aria-label="Hide controls"
            title="Hide controls (H) · Tap sky to restore"
            @click="toggleHud"
          >
            <EyeOff />
          </button>
        </div>
      </header>
      <p class="error" v-if="fullError" role="alert">{{ fullError }}</p>

      <div v-if="split && !peek" class="wipe" :style="{ '--divider': divider + '%' }">
        <div class="split-controls carbon-box">
          <label
            >Left<select aria-label="Left comparison" :value="reference" @change="changeReference">
              <option v-for="id in order" :key="id" :value="id">
                {{ height <= 560 ? modes[id] : modes[id] + ' · ' + gainText(gain(id).disc.scale) }}
              </option>
            </select></label
          >
          <button
            class="carbon-icon"
            aria-label="Swap comparison sides"
            title="Swap sides"
            @click="choose(reference)"
          >
            <ArrowLeftRight />
          </button>
          <span
            >Right <b>{{ modes[mode] }}</b></span
          >
        </div>
        <div class="cut" @pointerdown.prevent="slide" @pointermove.prevent="slide">
          <div class="handle carbon-box">
            <GripVertical />
            <input
              type="range"
              aria-label="Comparison divider"
              min="4"
              max="96"
              step="0.5"
              v-model.number="divider"
              :aria-valuetext="divider + ' percent from the left'"
            />
          </div>
        </div>
      </div>
      <div class="peek carbon-box" v-if="peek" role="status">Astronomical · 1×</div>
      <button
        v-if="scene.subject === 'sun'"
        class="glare carbon-button carbon-box"
        title="Use the same low-glare filter on both sides to compare disk edges"
        :aria-pressed="reduceGlare"
        @click="reduceGlare = !reduceGlare"
      >
        <Sun /> Reduce glare
      </button>
      <section class="reading carbon-box" aria-label="Current subject">
        <button
          class="carbon-button"
          title="Disk measurements"
          aria-label="Disk measurements"
          :aria-expanded="panel === 'readings'"
          @click="show('readings')"
        >
          <span
            ><strong>{{ subject }} · {{ body.diameterDeg.toFixed(3) }}°</strong>
            <small :class="{ warn: condition }">{{
              condition ||
              active.size.centered.toFixed(1) +
                ' px' +
                (width < 630 ? ' · Details' : ' · ≈ ' + active.mm.toFixed(1) + ' mm at center')
            }}</small></span
          ><Scan />
        </button>
      </section>

      <div class="instrument">
        <section class="carbon-box modes" aria-label="Display scale">
          <div role="group" class="choices" aria-label="Scale approach">
            <button
              v-for="entry in gains"
              :key="entry.key"
              class="carbon-button method"
              :aria-label="modes[entry.key]"
              :aria-keyshortcuts="letters[entry.key]"
              :aria-description="
                gainText(entry.disc.scale) +
                ' · ' +
                entry.size.centered.toFixed(1) +
                ' CSS pixels at center'
              "
              :aria-pressed="entry.key === active.key"
              :title="
                modes[entry.key] +
                ' (' +
                letters[entry.key] +
                ') · ' +
                entry.size.centered.toFixed(1) +
                ' px at center'
              "
              @click="choose(entry.key)"
            >
              <span>{{ modes[entry.key] }}</span><small
                >{{ letters[entry.key] }} · {{ gainText(entry.disc.scale) }}</small
              >
            </button>
          </div>
          <button
            class="carbon-button compare"
            title="Drag a divider across the same sky (W)"
            aria-label="Split comparison"
            :aria-pressed="split"
            @click="comparison"
          >
            <Columns2 /><span>Split</span>
          </button>
        </section>

        <section class="carbon-box transport" aria-label="Playback">
          <button
            class="carbon-primary play"
            :disabled="!study.ready"
            :aria-label="study.playing ? 'Pause' : 'Play'"
            :title="study.playing ? 'Pause (Space)' : 'Play (Space)'"
            @click="study.toggle"
          >
            <component :is="study.playing ? Pause : Play" fill="currentColor" />
          </button>
          <button
            class="carbon-button replay"
            aria-label="Replay scene"
            :disabled="!study.ready"
            title="Replay the whole scene at its suggested speed (R)"
            @click="replay"
          >
            <RotateCcw /><span>Replay</span>
          </button>
          <time aria-live="off" :datetime="new Date(study.utcMs).toISOString()"
            >{{ clock.clock }}<small>{{ clock.short }}</small></time
          >
          <div class="timeline">
            <i :style="{ left: ((scene.openingUtcMs - scene.startUtcMs) * 100) / span + '%' }"></i>
            <input
              type="range"
              aria-label="Scene time"
              :aria-valuetext="clock.clock + ' ' + clock.short"
              :max="span"
              min="0"
              step="1000"
              :value="study.elapsedMs"
              :disabled="!study.ready"
              @input="seek(Number(($event.target as HTMLInputElement).value))"
            />
          </div>
          <select
            aria-label="Playback speed"
            :value="study.rate"
            :disabled="!study.ready || study.replaying"
            @change="study.setRate(Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="rate in rates" :key="rate" :value="rate">{{ rate }}×</option>
          </select>
          <button
            class="carbon-icon"
            :disabled="!study.ready"
            aria-label="Reset opening"
            title="Restore opening time and framing (0)"
            @click="opening"
          >
            <LocateFixed />
          </button>
        </section>
      </div>
      <div class="lens carbon-box">
        <button
          v-if="scene.contactUtcMs"
          class="carbon-button field contact"
          title="Jump to the physical center crossing"
          @click="seek(scene.contactUtcMs - scene.startUtcMs)"
          :disabled="!study.ready"
        >
          Crossing
        </button>
        <button
          class="carbon-icon"
          title="Center the subject and follow as the sky moves (F)"
          :aria-label="'Follow ' + subject"
          :aria-pressed="follow"
          :disabled="!study.ready"
          @click="track"
        >
          <Orbit />
        </button>
        <label
          ><span>FOV</span>
          <input
            type="range"
            aria-label="Vertical field of view"
            :min="minFov"
            :max="maxFov"
            step="0.5"
            v-model.number="study.view.fov"
          />
          <output>{{ Number(study.view.fov.toFixed(1)) }}°</output>
        </label>
      </div>
    </template>
    <aside
      class="carbon-box panel"
      v-if="panel && !hidden"
      :class="{ left: panel === 'scenes' || panel === 'readings' }"
      aria-labelledby="panel-heading"
    >
      <div class="heading">
        <h2 id="panel-heading" tabindex="-1" ref="panelTitle">{{ headings[panel] }}</h2>
        <button
          type="button"
          class="carbon-icon"
          :aria-label="'Close ' + headings[panel]"
          @click="show(null)"
        >
          <X />
        </button>
      </div>
      <div class="contents" :key="panel">
        <template v-if="panel === 'scenes'">
          <button
            class="scene-row carbon-button"
            v-for="s in scenes"
            :key="s.id"
            :aria-pressed="scene.id === s.id"
            :disabled="!study.ready"
            @click="select(s)"
          >
            <component :is="s.subject === 'moon' ? Moon : Sun" />
            <span
              ><strong>{{ s.title }}</strong
              ><small>{{ landscapes[s.landscapeId].name }} · {{ s.place.name }}</small></span
            >
            <ChevronRight />
          </button>
        </template>
        <CalibrationPanel
          v-if="panel === 'display'"
          v-model="settings"
          :density="density"
          :height="height"
          :matched="match"
          :automatic="automatic"
        />
        <template v-if="panel === 'readings'">
          <h3 id="measurement-label">Centered disk · {{ study.view.fov.toFixed(1) }}° field</h3>
          <table aria-labelledby="measurement-label">
            <thead>
              <tr>
                <th>Method</th>
                <th>Scale</th>
                <th>CSS px</th>
                <th>mm</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in gains" :key="row.key" :class="{ selected: row.key === active.key }">
                <th scope="row" :aria-current="row.key === active.key ? true : undefined">
                  {{ modes[row.key] }}
                </th>
                <td>{{ gainText(row.disc.scale) }}</td>
                <td>{{ row.size.centered.toFixed(1) }}</td>
                <td>{{ row.mm.toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
          <div class="rule"></div>
          <h3>Frame the {{ subject }}</h3>
          <div class="choices framing">
            <button class="carbon-button field" @click="center">Center</button>
            <button
              v-for="(value, i) in fields"
              :key="value"
              class="carbon-button field"
              :title="'Center at ' + value + '° (' + (i + 1) + ')'"
              @click="frameAt(value)"
            >
              {{ value }}°
            </button>
          </div>
          <p v-if="condition" class="warn">{{ condition }}.</p>
          <div class="rule"></div>
          <dl>
            <dt>Angular diameter</dt>
            <dd>{{ body.diameterDeg.toFixed(4) }}°</dd>
            <dt v-if="scene.subject === 'moon'">Illuminated</dt>
            <dd v-if="scene.subject === 'moon'">{{ (body.illumination * 100).toFixed(2) }}%</dd>
            <dt>Azimuth / altitude</dt>
            <dd>{{ body.azimuthDeg.toFixed(1) }}° / {{ body.altitudeDeg.toFixed(1) }}°</dd>
            <dt>Adaptive target · {{ settings.distance }} cm</dt>
            <dd>{{ target.toFixed(2) }} mm</dd>
            <dt>{{ modes[active.key] }} · projected</dt>
            <dd>
              {{
                active.size.visible
                  ? active.size.major.toFixed(1) + ' × ' + active.size.minor.toFixed(1) + ' px'
                  : 'Off screen'
              }}
            </dd>
          </dl>
          <p class="subtle">
            {{
              settings.rulerPx === null
                ? 'Estimated from ' + settings.inches + '″ diagonal'
                : 'Using your ruler'
            }}
            · excludes glare, cloud cover and foreground masking.
          </p>
          <p>
            Enhanced assumes {{ automatic.name.toLowerCase() }} viewing at
            {{ automatic.distance }} cm. Its gain fades near the horizon, terrain and other bodies.
          </p>
          <button class="carbon-button field" @click="show('display')">
            <Ruler />Calibrate display
          </button>
          <div class="rule"></div>
          <p>{{ scene.cue }}</p>
          <p v-if="scene.subject === 'sun'">
            {{
              reduceGlare
                ? 'Both sides use the same low-glare filter.'
                : 'Enhanced softens the solar glow automatically. Use Reduce glare to compare with the same filter on both sides.'
            }}
          </p>
          <p class="subtle">
            {{ landscapes[study.landscape].name }} · {{ schedule(scene.startUtcMs) }} –
            {{ schedule(scene.endUtcMs) }} {{ clock.short }}
          </p>
        </template>
        <template v-if="panel === 'help'">
          <p>{{ scene.cue }}</p>
          <div class="rule"></div>
          <h3>One sky, three approaches</h3>
          <p><b>A · Astronomical</b> keeps the original angles. Use it to judge separations.</p>
          <p>
            <b>D · Adaptive</b> aims for a fixed physical width using your Display settings, within
            1–8×.
          </p>
          <p>
            <b>E · Enhanced</b> estimates a comfortable size automatically, up to 6×. The disk grows
            as you zoom in and returns to astronomical scale at a 10° field. Enhanced also softens
            glare around the enlarged Sun.
          </p>
          <p>
            Both enlargements ease away near a ridge or another body. The sky clock and
            environmental lighting keep the original geometry. This study excludes eclipses.
          </p>
          <div class="rule"></div>
          <h3>Compare without moving</h3>
          <p>
            In Split, pick the left view at the top and the right view below. Drag the handle across
            the subject. Hold <b>Q</b> for astronomical size. Use <b>Follow</b> beside the field
            slider to keep the subject centered. Drag to turn freely, pinch or scroll to zoom.
          </p>
          <dl class="keys">
            <dt>Scale</dt>
            <dd>A D E</dd>
            <dt>72° / 32° / 10° / 2°</dt>
            <dd>1 / 2 / 3 / 4</dd>
            <dt>Split / Follow</dt>
            <dd>W / F</dd>
            <dt>Play or pause</dt>
            <dd>Space</dd>
            <dt>Replay / Opening</dt>
            <dd>R / 0</dd>
            <dt>Step 1 s / 1 min</dt>
            <dd>J L / Shift</dd>
            <dt>Pan / Zoom</dt>
            <dd>Arrows / + −</dd>
            <dt>Previous or next sky</dt>
            <dd>[ ]</dd>
            <dt>Hide / Show</dt>
            <dd>H / tap</dd>
          </dl>
          <p class="subtle">
            The optional Reduce glare button helps reveal a washed-out solar disk. Compare on
            screen. Never sight the real Sun to calibrate this study.
          </p>
        </template>
      </div>
    </aside>
  </main>
</template>
