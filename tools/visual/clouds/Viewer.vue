<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronsLeftRight,
  CircleHelp,
  Columns2,
  Crosshair,
  Eye,
  EyeOff,
  Maximize,
  Minimize,
  ScanLine,
  SlidersHorizontal,
  X,
} from '@lucide/vue'
import { skyGestures } from '../../../src/observer/gestures'
import { stepZoom, turn } from '../../../src/observer/view'
import StudyPlayback from '../StudyPlayback.vue'
import { LunarStatus } from '../useSkyStudy'
import WeatherControls from './WeatherControls.vue'
import { useCloudStudy } from './study'
import { scenes, site } from './scenes'
import {
  methods as cloudMethods,
  selectMethod,
  skyRay,
  clearingAt,
  type Method,
  type Deck,
} from './weather'

const canvas = useTemplateRef('canvas')
const study = useCloudStudy(canvas)
const settings = study.settings
const methods = computed<Partial<Record<Method, string>>>(() =>
  settings.airMode ? { off: 'Original', A: 'Phase A', B: 'Phase B' } : cloudMethods,
)
function changeMode(clear: boolean) {
  if (settings.airMode === clear) return
  settings.airMode = clear
  if (clear) {
    settings.method = 'B'
    settings.other = 'off'
  }
}
const hidden = ref(false)
const aiming = ref<{ deck: Deck; radius: number } | null>(null)
const invalidAim = ref(false)
const adjust = useTemplateRef('adjust')
const help = useTemplateRef('help')
const heading = useTemplateRef('heading')
const splitButton = useTemplateRef('splitButton')
const divider = useTemplateRef('divider')
const panel = ref<'adjust' | 'help' | null>(null)
const expanded = ref(!!document.fullscreenElement)
const canExpand = document.fullscreenEnabled
const screenError = ref(false)
const coords = computed(() => site(study.scene))
const utc = computed(() => new Date(study.utcMs).toISOString().slice(0, 19).replace('T', ' '))
const shortcuts = computed(() => [
  settings.airMode ? ['A / B', 'Phase A or Phase B'] : ['A / B / C', 'Layers, Hybrid or Volume'],
  ['O', 'Original sky'],
  ['S', 'Compare or return to one view'],
  ['Space', 'Play or pause'],
  ['M', 'Pause at the key moment'],
  ['R', 'Replay up to 15 seconds'],
  ['J / L', 'Move 5 seconds'],
  ['Shift + J / L', 'Move 10 minutes'],
  ['Home', 'Start of scene'],
  ['Arrows', 'Turn the camera'],
  ['+ / −', 'Zoom'],
  ['0', 'Reset camera'],
  ['H', 'Hide or show controls'],
  ['?', 'Help'],
  ['Esc', 'Close or cancel'],
])
function showPanel(next: typeof panel.value, restore = true) {
  const origin = panel.value === 'adjust' ? adjust : help
  panel.value = panel.value === next ? null : next
  if (panel.value) {
    hidden.value = false
    void nextTick(() => heading.value?.focus({ preventScroll: true }))
  } else if (restore) void nextTick(() => origin.value?.focus({ preventScroll: true }))
}
function toggleUI() {
  panel.value = null
  hidden.value = !hidden.value
  canvas.value?.focus()
}
function aim(deck: Deck, radius: number) {
  if (settings.method === 'off' && !settings.split) selectMethod(settings, 'B')
  invalidAim.value = false
  aiming.value = { deck, radius }
  panel.value = null
  canvas.value?.focus()
}
function finishAim() {
  aiming.value = null
  showPanel('adjust')
}
function place(x = 0, y = 0) {
  if (!aiming.value || !canvas.value) return
  const { deck, radius } = aiming.value
  const { clientWidth: w, clientHeight: h } = canvas.value
  const spot = clearingAt(
    settings[deck],
    deck,
    study.elapsedMs / 1000,
    skyRay(study.view, x, y, w / h),
    radius,
  )
  if (!spot) {
    invalidAim.value = true
    return
  }
  settings.gap = spot
  finishAim()
}
const gesture = skyGestures(study.view, (x, y) => {
  if (hidden.value) toggleUI()
  else if (aiming.value && canvas.value) {
    const rect = canvas.value.getBoundingClientRect()
    place(((x - rect.left) * 2) / rect.width - 1, 1 - ((y - rect.top) * 2) / rect.height)
  } else if (panel.value) showPanel(null, false)
})
function split() {
  settings.split = !settings.split
  void nextTick(() => {
    const target = settings.split ? divider : splitButton
    target.value?.focus({ preventScroll: true })
  })
}
function changeSide(e: Event, right = false) {
  const method = (e.target as HTMLSelectElement).value as Method
  if (!right) selectMethod(settings, method)
  else if (method === settings.method) selectMethod(settings, settings.other)
  else settings.other = method
}
function drag(e: PointerEvent) {
  if (e.type === 'pointerdown') {
    if (e.button !== 0) return
    divider.value?.setPointerCapture(e.pointerId)
  }
  if (!divider.value?.hasPointerCapture(e.pointerId)) return
  const bounds = canvas.value!.getBoundingClientRect()
  settings.divide = Math.min(96, Math.max(4, (100 * (e.clientX - bounds.left)) / bounds.width))
}
function slide(e: KeyboardEvent) {
  const dx = e.shiftKey ? 10 : 1
  const pos = (
    {
      Home: 4,
      End: 96,
      ArrowLeft: settings.divide - dx,
      ArrowDown: settings.divide - dx,
      ArrowUp: settings.divide + dx,
      ArrowRight: settings.divide + dx,
    } as Record<string, number>
  )[e.key]
  if (pos === undefined) return
  settings.divide = Math.max(4, Math.min(96, pos))
  e.preventDefault()
}
function key(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !study.ready)
    return
  if (e.key === 'Escape') {
    if (aiming.value) finishAim()
    else if (hidden.value) toggleUI()
    else if (panel.value) showPanel(null)
    else if (settings.split) split()
    return
  }
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
  if (e.target instanceof HTMLButtonElement && [' ', 'Enter'].includes(e.key)) return
  const k = e.key.toLowerCase(),
    step = study.view.fov / 15
  if (e.repeat && !k.startsWith('arrow') && !'+-='.includes(k)) return
  switch (k) {
    case 'a':
    case 'b':
    case 'c':
    case 'o':
      if (k === 'c' && settings.airMode) return
      selectMethod(settings, k === 'o' ? 'off' : (k.toUpperCase() as Method))
      break
    case ' ':
      study.toggle()
      break
    case 'r':
      study.replay()
      break
    case 'm':
      study.seek(study.scene.peakMs)
      break
    case 'j':
    case 'l':
      study.seek(study.elapsedMs + (k === 'j' ? -1 : 1) * (e.shiftKey ? 600000 : 5000))
      break
    case 'home':
      study.seek(0)
      break
    case 'arrowleft':
    case 'arrowright':
      turn(study.view, k === 'arrowleft' ? -step : step, 0)
      break
    case 'arrowup':
    case 'arrowdown':
      turn(study.view, 0, k === 'arrowup' ? step : -step)
      break
    case '+':
    case '=':
    case '-':
      stepZoom(study.view, k === '-' ? 3 : -3)
      break
    case '0':
      study.resetView()
      break
    case 'enter':
      if (aiming.value) place()
      break
    case 'h':
      if (!aiming.value) toggleUI()
      break
    case 's':
      if (!aiming.value && !hidden.value) split()
      break
    case '?':
      if (!aiming.value) showPanel('help')
      break
    default:
      return
  }
  e.preventDefault()
}
function scene(e: Event) {
  const control = e.target as HTMLSelectElement
  void study.select(control.value)
  canvas.value?.focus()
}
watch(
  () => study.canvasKey,
  () => gesture.reset(),
)
function syncScreen() {
  expanded.value = !!document.fullscreenElement
  screenError.value = false
}
async function full() {
  try {
    if (expanded.value) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    screenError.value = true
  }
}
onMounted(() => {
  window.addEventListener('keydown', key)
  document.addEventListener('fullscreenchange', syncScreen)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', key)
  document.removeEventListener('fullscreenchange', syncScreen)
})
</script>
<template>
  <main
    class="aurora wx carbon-surface"
    :aria-label="settings.airMode ? 'Clear sky study' : 'Cloud study'"
  >
    <LunarStatus />
    <canvas
      ref="canvas"
      :key="study.canvasKey"
      tabindex="0"
      aria-label="Night sky"
      aria-description="Drag or use arrows to turn. H hides or restores the controls."
      :aria-busy="study.busy"
      @pointerdown="gesture.pointerdown"
      @pointermove="gesture.pointermove"
      @pointerup="gesture.pointerup"
      @pointercancel="gesture.pointercancel"
      @lostpointercapture="gesture.lostpointercapture"
      @wheel="gesture.wheel"
    />
    <div v-if="study.error" class="study-message ui-panel" role="alert">
      {{ study.error }}<button class="ui-primary" @click="study.retry">Retry</button>
    </div>
    <div v-else-if="!study.ready" class="study-message ui-panel" role="status">
      Preparing the sky…
    </div>
    <button v-else-if="hidden" class="show-study ui-button" @click="toggleUI">
      <Eye /> Show controls
    </button>
    <div
      v-if="!hidden && settings.split && !aiming"
      class="split-marker"
      :style="{ left: settings.divide + '%' }"
      :inert="!study.ready"
    >
      <div
        class="handle"
        ref="divider"
        role="slider"
        tabindex="0"
        aria-label="Comparison divider"
        aria-valuemin="4"
        aria-valuemax="96"
        :aria-valuenow="Math.round(settings.divide)"
        :aria-valuetext="
          methods[settings.method] +
          ' ' +
          Math.round(settings.divide) +
          '%, ' +
          methods[settings.other] +
          ' ' +
          Math.round(100 - settings.divide) +
          '%'
        "
        @keydown="slide"
        @pointerdown="drag"
        @pointermove="drag"
      >
        <ChevronsLeftRight :size="20" />
      </div>
    </div>
    <div v-show="!hidden" class="study-controls" :inert="!study.ready">
      <template v-if="aiming">
        <div class="place carbon-box">
          <span role="status">{{
            invalidAim ? 'Choose a point above the horizon.' : 'Tap the sky or aim the camera.'
          }}</span>
          <button class="carbon-primary" @click="place()">Place at center</button>
          <button class="carbon-icon" aria-label="Cancel placement" @click="finishAim">
            <X />
          </button>
        </div>
        <Crosshair class="reticle" aria-hidden="true" />
      </template>
      <div v-else class="study-top">
        <div class="scene-nav carbon-box">
          <label class="scene-choice ui-focus">
            <span>{{ settings.airMode ? 'Clear sky' : 'Cloud study' }} · {{ study.scene.id }}</span>
            <strong>{{ study.scene.name }}</strong><ChevronDown />
            <select aria-label="Scene" :value="study.scene.id" @change="scene">
              <option v-for="s in scenes" :key="s.id" :value="s.id">
                {{ s.id }} · {{ s.name }}
              </option>
            </select>
          </label>
          <button
            class="carbon-icon"
            title="Pause at key moment (M)"
            aria-label="Pause at key moment"
            @click="study.seek(study.scene.peakMs)"
          >
            <ScanLine />
          </button>
        </div>
        <div class="techniques study-glass" role="group" aria-label="Rendering method">
          <template v-if="settings.split">
            <label class="side ui-focus">
              {{
                settings.method === 'off'
                  ? 'Original'
                  : settings.method + ' · ' + methods[settings.method]
              }}<ChevronDown />
              <select aria-label="Left method" :value="settings.method" @change="changeSide">
                <option v-for="(name, id) in methods" :key="id" :value="id">
                  {{ id === 'off' ? name : id + ' · ' + name }}
                </option>
              </select>
            </label>
            <button
              class="carbon-icon"
              aria-label="Swap sides"
              title="Swap sides"
              @click="selectMethod(settings, settings.other)"
            >
              <ArrowLeftRight />
            </button>
            <label class="side ui-focus">
              {{
                settings.other === 'off'
                  ? 'Original'
                  : settings.other + ' · ' + methods[settings.other]
              }}<ChevronDown />
              <select
                aria-label="Right method"
                :value="settings.other"
                @change="changeSide($event, true)"
              >
                <option v-for="(name, id) in methods" :key="id" :value="id">
                  {{ id === 'off' ? name : id + ' · ' + name }}
                </option>
              </select>
            </label>
          </template>
          <template v-else>
            <button
              v-for="(name, id) in methods"
              :key="id"
              :aria-label="id === 'off' ? 'Off · Original' : id + ' · ' + name"
              :title="id === 'off' ? 'Original sky (O)' : id + ' · ' + name"
              :aria-pressed="settings.method === id"
              @click="selectMethod(settings, id)"
            >
              {{ id === 'off' ? 'Off' : id }}
            </button>
            <span>{{ methods[settings.method] }}</span>
          </template>
          <button
            ref="splitButton"
            class="carbon-icon"
            :aria-label="settings.split ? 'Close comparison' : 'Split view'"
            :title="settings.split ? 'Close comparison (S)' : 'Split view (S)'"
            @click="split"
          >
            <X v-if="settings.split" /><Columns2 v-else />
          </button>
        </div>
        <div class="study-actions carbon-box">
          <button
            ref="adjust"
            class="carbon-button"
            :aria-label="settings.airMode ? 'Adjust atmosphere' : 'Adjust clouds'"
            :aria-expanded="panel === 'adjust'"
            :title="settings.airMode ? 'Adjust atmosphere' : 'Adjust clouds'"
            @click="showPanel('adjust')"
          >
            <SlidersHorizontal /><span>Adjust</span>
          </button>
          <button
            ref="help"
            class="carbon-icon"
            aria-label="Help"
            title="Help (?)"
            :aria-expanded="panel === 'help'"
            @click="showPanel('help')"
          >
            <CircleHelp />
          </button>
          <button
            class="carbon-icon"
            aria-label="Hide controls"
            title="Hide controls (H)"
            @click="toggleUI"
          >
            <EyeOff />
          </button>
          <button
            v-if="canExpand"
            class="carbon-icon expand"
            :aria-label="expanded ? 'Exit fullscreen' : 'Fullscreen'"
            @click="full"
          >
            <Minimize v-if="expanded" /><Maximize v-else />
          </button>
        </div>
      </div>
      <aside
        v-show="panel"
        :data-open="!!panel"
        class="aurora-panel ui-panel ui-drawer"
        aria-labelledby="panel-heading"
      >
        <div class="aurora-heading">
          <h2 ref="heading" tabindex="-1" id="panel-heading" class="ui-heading">
            {{
              panel === 'help'
                ? 'Study guide'
                : settings.airMode
                  ? 'Clear atmosphere'
                  : 'Adjust clouds'
            }}
          </h2>
          <button class="carbon-icon" aria-label="Close panel" @click="showPanel(null)">
            <X />
          </button>
        </div>
        <div v-show="panel === 'adjust'" class="panel-section">
          <div role="group" class="deck-types" aria-label="Study">
            <button
              class="carbon-button"
              :aria-pressed="!settings.airMode"
              @click="changeMode(false)"
            >
              Clouds
            </button>
            <button
              class="carbon-button"
              :aria-pressed="settings.airMode"
              @click="changeMode(true)"
            >
              Clear sky
            </button>
          </div>
          <WeatherControls :study="study" @aim="aim" />
        </div>
        <div v-show="panel === 'help'" class="panel-section">
          <p>
            Compare one sky at one instant. Switch methods during playback or drag the divider in
            Split view. Jump to a key moment with the icon beside Scene.
          </p>
          <p v-if="settings.airMode">
            Off shows the original sky. A uses the Phase A atmosphere. B uses the new model with
            indirect light. Adjust affects Phase B only. Switch back to Clouds to compare cloud
            shapes.
          </p>
          <dl v-else class="ui-readings">
            <dt>Off</dt>
            <dd>Original Emberwane sky</dd>
            <dt>A · Layers</dt>
            <dd>Two curved cloud sheets</dd>
            <dt>B · Hybrid</dt>
            <dd>Low volume and high sheet</dd>
            <dt>C · Volume</dt>
            <dd>Two volumes with deeper shadows</dd>
          </dl>
          <p v-if="!settings.airMode">
            All three share experimental sky scattering. Select Clear air to isolate it. These are
            visual approximations. The scientific readings in the app stay unchanged.
          </p>
          <p v-if="!settings.airMode">
            Coverage targets the layer area. Optical depth controls direct loss. Drift and evolution
            move each layer independently. A clearing follows the selected layer’s wind. Place it
            again to move it.
          </p>
          <p>
            Drag to turn and pinch or scroll to zoom. Tap to restore hidden controls. Replay returns
            to the previous speed and play state. A new scene resets the weather and time.
          </p>
          <dl class="ui-readings">
            <template v-for="[k, v] in shortcuts" :key="k"
              ><dt>{{ k }}</dt>
              <dd>{{ v }}</dd></template
            >
          </dl>
        </div>
        <dl class="ui-readings study-site">
          <dt>Site</dt>
          <dd>{{ coords.latitudeDeg.toFixed(2) }}°, {{ coords.longitudeDeg.toFixed(2) }}°</dd>
          <dt>UTC</dt>
          <dd>{{ utc }}</dd>
        </dl>
      </aside>
      <StudyPlayback :study="study" />
    </div>
    <button v-if="screenError" class="study-message ui-button" @click="screenError = false">
      Fullscreen unavailable. Dismiss
    </button>
  </main>
</template>
