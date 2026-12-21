<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  ChevronDown,
  CircleHelp,
  Eye,
  EyeOff,
  LocateFixed,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X,
} from '@lucide/vue'
import { skyGestures } from '../../../src/observer/gestures'
import { maxFov, minFov, stepZoom, turn } from '../../../src/observer/view'
import type { LandscapeId } from '../../../src/landscapes/registry'
import { magneticCoordinates } from '../../../src/simulation/aurora/magnetic'
import { LunarStatus, useStudy } from './study'
import { referenceSettings, scenes, siteOf } from './scenes'
import type { Form, Method, SceneId } from './settings'
import TimeControls from './TimeControls.vue'
import './controls.css'

const canvas = useTemplateRef('canvas')
const study = useStudy(canvas)
const hidden = ref(false)
type Panel = 'adjust' | 'help'
const panel = ref<Panel | null>(null)
const adjust = useTemplateRef('adjust')
const help = useTemplateRef('help')
const heading = useTemplateRef('heading')
const fullscreen = ref(!!document.fullscreenElement)
const canExpand = document.fullscreenEnabled
const methods: Record<Method, string> = {
  off: 'Clear sky',
  A: '9E shader',
  B: '9E curtains',
  F: '9F simulation',
}
const methodKeys = { a: 'A', b: 'B', f: 'F', o: 'off' } as const
const groups = [
  { name: '9F · Simulation', scenes: scenes.filter((s) => s.id.startsWith('AF')) },
  { name: '9E · Visual study', scenes: scenes.filter((s) => s.id.startsWith('AU')) },
]
const site = computed(() => siteOf(study.scene))
const magneticLatitude = computed(() => magneticCoordinates(site.value).latitudeDeg)
const utc = computed(() => new Date(study.utcMs).toISOString().slice(0, 19).replace('T', ' '))
const simulated = computed(() => study.settings.method === 'F')
const sceneNote = computed(() => {
  if (!simulated.value && study.scene.id.startsWith('AF'))
    return 'Switch to F to see this scene’s simulation. Both 9E comparisons use staged curtains.'
  if (simulated.value && study.settings.placement !== referenceSettings(study.scene, 'F').placement)
    return study.settings.placement === 'creative'
      ? 'These curtains follow the opening direction. Select Auroral oval for the reference sky.'
      : 'The oval may be out of sight here. Select Creative for the reference sky.'
  return study.scene.detail
})
const methodLabel = computed(() =>
  simulated.value
    ? study.settings.placement === 'oval'
      ? '9F · Oval'
      : '9F · Creative'
    : methods[study.settings.method],
)
const referenceForms: Record<Form, string> = {
  arc: 'Quiet arc',
  curtain: 'Draped curtains',
  active: 'Active bands',
  corona: 'Overhead corona',
  storm: 'Extreme storm',
}
// A corona in F depends on the observer's vantage point. Choosing this
// shape alone cannot move a physical arc overhead or summon a storm.
const forms = computed(() =>
  simulated.value
    ? { ...referenceForms, corona: 'Long rays', storm: 'Dense bands' }
    : referenceForms,
)
const sliders = { brightness: 'Brightness', activity: 'Activity', motion: 'Motion' }
const shortcuts = [
  ['F / O', '9F simulation or Off'],
  ['A / B', '9E shader or 3D curtains'],
  ['Space', 'Play or pause'],
  ['R', 'Replay up to 15 seconds'],
  ['J / L', 'Back or forward 5 seconds'],
  ['Shift + J / L', 'Back or forward 10 minutes'],
  ['Home', 'Return to start'],
  ['Arrows', 'Turn the camera'],
  ['+ / −', 'Zoom in or out'],
  ['0', 'Reset view'],
  ['H', 'Hide or show controls'],
  ['?', 'Open or close this guide'],
  ['Escape', 'Close panel or show controls'],
]
const waiting = computed(() => study.busy || !study.ready)
const elapsed = computed(() => {
  const ms = Math.max(0, Math.floor(study.elapsedMs))
  const hours = Math.floor(ms / 3600000)
  return (
    (hours ? hours + ':' : '') +
    String(Math.floor(ms / 60000) % 60).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
})

function showPanel(next: Panel | null, restore = true) {
  const origin = panel.value === 'adjust' ? adjust : help
  panel.value = next === panel.value ? null : next
  if (panel.value) {
    hidden.value = false
    void nextTick(() => heading.value?.focus({ preventScroll: true }))
  } else if (restore) void nextTick(() => origin.value?.focus({ preventScroll: true }))
}

function toggleControls() {
  panel.value = null
  hidden.value = !hidden.value
  canvas.value?.focus({ preventScroll: true })
}

const gesture = skyGestures(study.view, () => {
  if (hidden.value) toggleControls()
  else if (panel.value) showPanel(null, false)
})

function sceneChanged(e: Event) {
  const id = (e.target as HTMLSelectElement).value as SceneId
  void study.select(id)
}
function landscapeChanged(e: Event) {
  void study.setLandscape((e.target as HTMLSelectElement).value as LandscapeId)
}

const seed = ref('')
watch(() => [study.scene.id, study.settings.seed, panel.value], restoreSeed, { immediate: true })
function restoreSeed() {
  seed.value = String(study.settings.seed)
}
const invalid = computed(() => !/^\d+$/.test(seed.value) || Number(seed.value) > 999999)
function applySeed() {
  if (!invalid.value) {
    study.settings.seed = Number(seed.value)
    restoreSeed()
  }
}

async function reset() {
  await study.reset()
  restoreSeed()
}

function seek(seconds: number) {
  study.seek(Math.max(0, study.elapsedMs + 1000 * seconds))
}

function keydown(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.isComposing ||
    waiting.value ||
    study.error
  )
    return
  if (e.key === 'Escape') {
    if (
      panel.value === 'adjust' &&
      e.target instanceof HTMLInputElement &&
      e.target.type === 'number' &&
      seed.value !== String(study.settings.seed)
    ) {
      e.preventDefault()
      restoreSeed()
    } else if (hidden.value) toggleControls()
    else if (panel.value) showPanel(null)
    return
  }
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
  if (e.key === ' ' && e.target instanceof HTMLButtonElement) return
  const key = e.key.toLowerCase()
  const step = study.view.fov / 15
  if (e.repeat && !key.startsWith('arrow') && !'+-='.includes(key)) return
  switch (key) {
    case 'a':
    case 'b':
    case 'f':
    case 'o':
      study.settings.method = methodKeys[key]
      break
    case ' ':
      study.toggle()
      break
    case 'r':
      if (!study.replaying && study.elapsedMs > 0) study.replay()
      break
    case 'j':
      seek(e.shiftKey ? -600 : -5)
      break
    case 'l':
      seek(e.shiftKey ? 600 : 5)
      break
    case 'home':
      study.seek(0)
      break
    case 'arrowup':
      turn(study.view, 0, step)
      break
    case 'arrowdown':
      turn(study.view, 0, -step)
      break
    case 'arrowleft':
      turn(study.view, -step, 0)
      break
    case 'arrowright':
      turn(study.view, step, 0)
      break
    case '+':
    case '=':
      stepZoom(study.view, -3)
      break
    case '-':
      stepZoom(study.view, 3)
      break
    case '0':
      study.resetView()
      break
    case 'h':
      toggleControls()
      break
    case '?':
      showPanel('help')
      break
    default:
      return
  }
  e.preventDefault()
}

const fullscreenError = ref(false)
async function toggleScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    fullscreenError.value = true
  }
}
function syncScreen() {
  fullscreen.value = !!document.fullscreenElement
  fullscreenError.value = false
}
onMounted(() => {
  window.addEventListener('keydown', keydown)
  document.addEventListener('fullscreenchange', syncScreen)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keydown)
  document.removeEventListener('fullscreenchange', syncScreen)
})
</script>

<template>
  <main class="aurora" aria-label="Aurora study">
    <LunarStatus />
    <canvas
      ref="canvas"
      :key="study.canvasKey"
      tabindex="0"
      aria-label="Night sky"
      aria-description="Drag or use the arrow keys to look around. Press H or tap the sky to restore hidden controls."
      :aria-busy="waiting"
      @pointerdown="gesture.pointerdown"
      @pointermove="gesture.pointermove"
      @pointerup="gesture.pointerup"
      @pointercancel="gesture.pointercancel"
      @lostpointercapture="gesture.lostpointercapture"
      @wheel="gesture.wheel"
    />
    <div v-if="study.error" class="study-message ui-panel" role="alert">
      {{ study.error }}
      <button class="ui-primary" @click="study.retry">Retry</button>
    </div>
    <div v-else-if="waiting" class="study-message ui-panel" role="status">Preparing the sky…</div>
    <button v-else-if="hidden" class="show-study ui-button" @click="toggleControls">
      <Eye :size="18" />Show controls
    </button>
    <div v-if="!hidden" class="study-controls" :inert="waiting || !!study.error">
      <div class="study-top">
        <label class="scene-choice study-glass">
          <span
            ><span>Aurora study</span> <b>{{ study.scene.id }}</b></span
          >
          <strong>{{ study.scene.name }}</strong>
          <ChevronDown :size="17" />
          <select aria-label="Scene" :value="study.scene.id" @change="sceneChanged">
            <optgroup v-for="group in groups" :key="group.name" :label="group.name">
              <option v-for="s in group.scenes" :key="s.id" :value="s.id">
                {{ s.id }} · {{ s.name }}
              </option>
            </optgroup>
          </select>
        </label>
        <div class="techniques study-glass" role="group" aria-label="Rendering method">
          <button
            v-for="(label, id) in methods"
            :key="id"
            :title="id === 'off' ? 'Clear sky (O)' : label + ' (' + id + ')'"
            :aria-description="label"
            :aria-pressed="study.settings.method === id"
            @click="study.settings.method = id"
          >
            {{ id === 'off' ? 'Off' : id }}
          </button>
          <span>{{ methodLabel }}</span>
        </div>
        <div class="study-actions">
          <button
            ref="adjust"
            class="study-glass"
            aria-label="Adjust aurora"
            :aria-expanded="panel === 'adjust'"
            title="Adjust aurora"
            @click="showPanel('adjust')"
          >
            <SlidersHorizontal /><span>Adjust</span>
          </button>
          <button
            ref="help"
            class="study-glass"
            aria-label="Help"
            :aria-expanded="panel === 'help'"
            title="Help and shortcuts (?)"
            @click="showPanel('help')"
          >
            <CircleHelp />
          </button>
          <button
            class="study-glass"
            aria-label="Hide controls"
            title="Hide controls (H)"
            @click="toggleControls"
          >
            <EyeOff />
          </button>
          <button
            v-if="canExpand"
            class="study-glass expand"
            :aria-label="fullscreen ? 'Exit fullscreen' : 'Fullscreen'"
            :title="fullscreen ? 'Exit fullscreen' : 'Fullscreen'"
            @click="toggleScreen"
          >
            <Minimize v-if="fullscreen" /><Maximize v-else />
          </button>
        </div>
      </div>
      <aside
        v-if="panel"
        :key="panel"
        class="aurora-panel ui-panel ui-drawer"
        aria-labelledby="panel-heading"
      >
        <div class="aurora-heading">
          <h2 ref="heading" tabindex="-1" id="panel-heading" class="ui-heading">
            {{ panel === 'adjust' ? 'Adjust aurora' : 'Help and shortcuts' }}
          </h2>
          <button class="ui-icon" aria-label="Close panel" @click="showPanel(null)"><X /></button>
        </div>
        <template v-if="panel === 'adjust'">
          <TimeControls
            :rate="study.rate"
            :replaying="study.replaying"
            @rate="study.setRate"
            @start="study.seek(0)"
            @ahead="seek(600)"
          />
          <p>{{ sceneNote }}</p>
          <dl class="ui-readings study-site">
            <dt>Site</dt>
            <dd>{{ site.latitudeDeg.toFixed(2) }}°, {{ site.longitudeDeg.toFixed(2) }}°</dd>
            <dt>Magnetic lat.</dt>
            <dd>{{ magneticLatitude.toFixed(1) }}°</dd>
            <dt>UTC</dt>
            <dd>{{ utc }}</dd>
          </dl>
          <template v-if="simulated">
            <label>
              Placement
              <select class="ui-field" v-model="study.settings.placement">
                <option value="oval">Auroral oval</option>
                <option value="creative">Creative</option>
              </select>
            </label>
            <label v-if="study.settings.placement === 'oval'" class="study-range">
              Simulated Kp<span>{{ study.settings.kp }}</span>
              <input
                type="range"
                aria-label="Simulated Kp"
                min="0"
                max="9"
                step="1"
                v-model.number="study.settings.kp"
                :style="{ '--level': (study.settings.kp / 9) * 100 + '%' }"
              />
            </label>
            <label>
              Quality
              <select class="ui-field" aria-label="Aurora quality" v-model="study.settings.quality">
                <option value="standard">Standard</option>
                <option value="low">Low</option>
              </select>
            </label>
          </template>
          <label
            >Landscape
            <select class="ui-field" :value="study.landscape" @change="landscapeChanged">
              <option value="open-prairie">Open Prairie</option>
              <option value="mountain-valley">Mountain Valley</option>
            </select>
          </label>
          <label
            >Form
            <select class="ui-field" v-model="study.settings.form">
              <option v-for="(name, id) in forms" :key="id" :value="id">{{ name }}</option>
            </select>
          </label>
          <label v-for="(label, id) in sliders" :key="id" class="study-range">
            {{ label }}<span>{{ Math.round(study.settings[id] * 100) }}%</span>
            <input
              type="range"
              :aria-label="label"
              min="0"
              max="2"
              step="0.05"
              v-model.number="study.settings[id]"
              :aria-valuetext="Math.round(study.settings[id] * 100) + '%'"
              :style="{ '--level': study.settings[id] * 50 + '%' }"
            />
          </label>
          <label
            >Seed
            <input
              class="ui-field"
              type="number"
              min="0"
              max="999999"
              step="1"
              inputmode="numeric"
              :value="seed"
              @input="seed = ($event.target as HTMLInputElement).value"
              :aria-invalid="invalid"
              :aria-describedby="invalid ? 'invalid-seed' : undefined"
              @keydown.enter.prevent="applySeed"
              @blur="applySeed"
            />
          </label>
          <p v-if="invalid" id="invalid-seed" class="seed-warning">
            Enter a whole number from 0 to 999999. Using {{ study.settings.seed }}.
          </p>
          <label class="study-range compact-lens">
            Field of view<span>{{ Math.round(study.view.fov) }}°</span>
            <input
              type="range"
              aria-label="Field of view"
              :min="minFov"
              :max="maxFov"
              v-model.number="study.view.fov"
              :aria-valuetext="Math.round(study.view.fov) + ' degrees'"
              :style="{ '--level': ((study.view.fov - minFov) / (maxFov - minFov)) * 100 + '%' }"
            />
          </label>
          <button class="ui-button compact-home" @click="study.resetView">
            <LocateFixed :size="15" />Reset view
          </button>
          <button class="ui-button" @click="reset">
            <RotateCcw :size="15" /> Restore reference settings
          </button>
        </template>
        <template v-else>
          <p>
            F models the auroral oval with approximate magnetic coordinates and simulated activity
            (Kp). It provides no forecast. Raising Kp expands the oval toward the equator. Activity
            adjusts local folds and brightening. Creative places curtains near the opening view. The
            two 9E references always use staged placement.
          </p>
          <p>
            Drag to look around. Scroll or pinch to zoom. Tap the sky to bring hidden controls back.
            Use Adjust for speed and longer jumps on small screens.
          </p>
          <dl class="ui-readings">
            <template v-for="[keys, action] in shortcuts" :key="keys"
              ><dt>{{ keys }}</dt>
              <dd>{{ action }}</dd></template
            >
          </dl>
          <p>
            Replay plays at 1× from your current view, then restores your speed and play state.
            Changing Motion shifts the animation phase. Selecting a scene resets the clock and
            settings.
          </p>
        </template>
      </aside>
      <div class="study-bottom">
        <button
          class="camera-home study-glass"
          aria-label="Reset view"
          title="Reset view (0)"
          @click="study.resetView"
        >
          <LocateFixed />
          <span
            >AZ <b>{{ Math.round(study.view.azimuth) % 360 }}°</b></span
          >
          <span
            >ALT <b>{{ Math.round(study.view.altitude) }}°</b></span
          >
        </button>
        <div class="study-playback study-glass" role="group" aria-label="Playback">
          <button title="Rewind 5 seconds (J)" aria-label="Rewind 5 seconds" @click="seek(-5)">
            <RotateCcw /><span>5</span>
          </button>
          <button
            class="play"
            :aria-label="study.playing ? 'Pause' : 'Play'"
            :title="study.playing ? 'Pause (Space)' : 'Play (Space)'"
            @click="study.toggle"
          >
            <Pause v-if="study.playing" fill="currentColor" /><Play v-else fill="currentColor" />
          </button>
          <button title="Forward 5 seconds (L)" aria-label="Forward 5 seconds" @click="seek(5)">
            <RotateCw /><span>5</span>
          </button>
          <time
            role="timer"
            aria-live="off"
            aria-label="Elapsed time"
            :datetime="'PT' + study.elapsedMs / 1000 + 'S'"
            >{{ elapsed }}</time
          >
          <button
            class="repeat"
            aria-label="Replay last 15 seconds"
            title="Replay last 15 seconds (R)"
            :disabled="study.replaying || study.elapsedMs <= 0"
            @click="study.replay"
          >
            {{ study.replaying ? 'Replaying' : 'Replay' }}<span v-if="!study.replaying">15 s</span>
          </button>
          <TimeControls
            :rate="study.rate"
            :replaying="study.replaying"
            @rate="study.setRate"
            @start="study.seek(0)"
            @ahead="seek(600)"
          />
        </div>
        <div class="study-zoom study-glass">
          <label for="study-zoom">FOV</label>
          <input
            id="study-zoom"
            type="range"
            aria-label="FOV · Field of view"
            :min="minFov"
            :max="maxFov"
            v-model.number="study.view.fov"
            :aria-valuetext="Math.round(study.view.fov) + ' degrees'"
            :style="{ '--level': ((study.view.fov - minFov) / (maxFov - minFov)) * 100 + '%' }"
          />
          <b>{{ Math.round(study.view.fov) }}°</b>
        </div>
      </div>
    </div>
    <button v-if="fullscreenError" class="study-message ui-button" @click="fullscreenError = false">
      Fullscreen unavailable. Dismiss
    </button>
  </main>
</template>
