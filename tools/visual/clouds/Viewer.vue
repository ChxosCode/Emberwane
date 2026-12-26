<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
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
import { placeRegion, type Region } from '../../../src/simulation/clouds/weather'
import WeatherControls from './WeatherControls.vue'
import GeneratorControls from './GeneratorControls.vue'
import LightingPair from './LightingPair.vue'
import ArtPair from './ArtPair.vue'
import { artNames, compareArt, selectArt, type Art } from './art'
import InteractionPair from './InteractionPair.vue'
import { interactionEdition, treatments, chooseTreatment, type Treatment } from './interaction'
import { interactionStudy, artStudy, isOriginal } from './weather'
import DirectBar from './DirectBar.vue'
import { crossingAnchor } from './directControls'
import ProfilePair from './ProfilePair.vue'
import {
  createProfileReview,
  profileDisplay,
  profileReviewKey,
  profileViews,
} from './profileReview'
import TemporalPair from './TemporalPair.vue'
import { labels as temporalLabels, temporalDisplay, views as temporalViews } from './temporal'
import SpatialPair from './SpatialPair.vue'
import { spatialDisplay, spatialLabel, spatialPair, views as spatialViews } from './spatial'
import OptimizationPair from './OptimizationPair.vue'
import { optimizationDisplay, optimizationLabel, optimizationPair, views } from './optimization'
import SamplingPair from './SamplingPair.vue'
import { legend, samplerLabel, showDisplay } from './adaptive'
import ReconstructionPair from './ReconstructionPair.vue'
import { filters } from './reconstruction'
import { display, lightingPair, outputs, renderingLabel } from './lighting'
import { lightingStats as stats } from './lightingStats'
import { profileLabel } from './morphology'
import { useCloudStudy } from './study'
import { scenes, site } from './scenes'
import { trials } from './lab'
import {
  adaptiveStudy,
  diagnostics,
  integratedStudy,
  directStudy,
  qualificationStudy,
  lightingStudy,
  reconstructionStudy,
  morphologyStudy,
  optimizationStudy,
  spatialStudy,
  temporalStudy,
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
const modern = !!settings.field
const reference = computed(() => isOriginal(settings))
const directCrossing = computed(
  () => directStudy && !reference.value && study.scene.source === 'AU09',
)
const comparing = computed(() => settings.split || settings.artSplit)
// Keep the wipe position outside the simulation state. Dragging a paused
// comparison changes only the clip, not the camera or either render.
const wipe = ref(50)
const divide = computed({
  get: () => (settings.artSplit ? wipe.value : settings.divide),
  set: (v: number) => {
    if (settings.artSplit) wipe.value = v
    else settings.divide = v
  },
})
if (artStudy) {
  document.title = interactionStudy
    ? 'Emberwane · ' + interactionEdition + ' · Environment and visibility'
    : 'Emberwane · D.1.5 · Volumetric clouds'
  watch(
    () => study.playing,
    (playing) => {
      if (playing) compareArt(settings, false)
    },
    { flush: 'sync' },
  )
}
const unavailablePeak = ref(false)
watch([settings, () => study.scene.id], () => (unavailablePeak.value = false))

function keyMoment(replay = false) {
  const peak = directCrossing.value ? crossingAnchor(settings, study.conditions().extinction) : null
  unavailablePeak.value = directCrossing.value && peak === null
  const offset = peak === null ? study.scene.peakMs : peak - study.scene.startUtcMs
  if (replay) study.replayWindow(Math.max(0, offset - 1000), offset + 1000)
  else study.seek(offset)
}

const replayLabel = computed(() => {
  if (study.scene.source === 'AU08' || study.scene.id === 'CL52') return 'Replay flash'
  if (directCrossing.value) return 'Replay crossing'
  return 'Replay passage'
})
function replayInteraction() {
  if (directCrossing.value) {
    keyMoment(true)
    return
  }
  const key = study.scene.peakMs
  const span = study.scene.source === 'AU08' || study.scene.id === 'CL52' ? 1250 : 10500
  study.replayWindow(Math.max(0, key - span), key + span)
}
const review = createProfileReview(settings)
if (integratedStudy) {
  provide(profileReviewKey, review)
  watch(
    () => settings.sceneVisit,
    () => {
      if (review.session.blind) review.start(study.scene.id)
    },
  )
}
const comparingModels = computed(() => morphologyStudy && settings.axis === 'shape')
// Later studies reuse the earlier controls, so the newest enabled edition
// determines both the compact scene heading and the accessible page name.
const edition = computed(() => {
  if (interactionStudy)
    return {
      tag: interactionEdition,
      name: interactionEdition + ' · Environmental lighting refinement',
    }
  if (artStudy) return { tag: 'D.1.5', name: 'D.1.5 · Volumetric cloud artistic redevelopment' }
  if (directStudy)
    return { tag: 'D.1', name: 'D.1 · Celestial visibility and direct light transmission' }
  if (qualificationStudy) return { tag: 'C.5.5', name: 'C.5.5 · Cloud renderer qualification' }
  if (integratedStudy)
    return { tag: 'C.5.4.5', name: 'C.5.4.5 · Integrated cloud renderer and quality profiles' }
  if (temporalStudy)
    return { tag: 'C.5.4.4b', name: 'Temporal cloud reconstruction and motion compensation study' }
  if (spatialStudy)
    return {
      tag: 'C.5.4.4a',
      name: 'Deterministic cloud sampling and spatial reconstruction study',
    }
  if (optimizationStudy)
    return { tag: 'C.5.4.3', name: 'Cloud illumination and atmospheric optimization study' }
  if (adaptiveStudy) return { tag: 'C.5.4.2', name: 'Adaptive cloud sampling study' }
  if (reconstructionStudy) return { tag: 'C.5.4.1', name: 'Cloud reconstruction study' }
  if (lightingStudy) return { tag: 'C.5.3', name: 'Cloud illumination study' }
  if (morphologyStudy) return { tag: 'C.5.2', name: 'Cloud morphology study' }
  if (diagnostics) return { tag: 'C.5.1', name: 'Cloud diagnostics' }
  if (modern) return { tag: 'Phase C', name: 'Phase C cloud study' }
  if (settings.airMode) return { tag: 'Clear sky', name: 'Clear sky study' }
  return { tag: 'Cloud study', name: 'Cloud study' }
})
const methods = computed<Partial<Record<Method, string>>>(() =>
  modern
    ? {
        off: 'Clear',
        B: diagnostics ? settings.quality[0]!.toUpperCase() + settings.quality.slice(1) : 'Clouds',
        C: comparingModels.value || lightingStudy ? 'Reference' : trials[settings.trial].label,
        A: 'Transmission',
      }
    : settings.airMode
      ? { off: 'Original', A: 'Phase A', B: 'Phase B' }
      : cloudMethods,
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
const aiming = ref<{ deck: Deck; radius: number; kind?: Region['kind']; id?: number } | null>(null)
const label = (m: Method) =>
  modern || m === 'off' ? methods.value[m] : m + ' · ' + methods.value[m]
function profileNames() {
  if (interactionStudy && settings.artSplit)
    return [treatments[settings.treatment], treatments[settings.treatmentOther]]
  if (settings.artSplit) return [artNames[settings.art], artNames[settings.artOther]]
  if (integratedStudy) return [review.label('profileLeft'), review.label('profileRight')]
  if (temporalStudy)
    return [temporalLabels[settings.temporalLeft], temporalLabels[settings.temporalRight]]
  if (spatialStudy) return spatialPair(settings).map(spatialLabel)
  if (optimizationStudy) return optimizationPair(settings).map(optimizationLabel)
  if (adaptiveStudy) return [samplerLabel(settings), samplerLabel(settings, true)]
  if (reconstructionStudy) return [filters[settings.filterLeft], filters[settings.filterRight]]
  if (lightingStudy) return lightingPair(settings).map(renderingLabel)
  if (comparingModels.value)
    return [profileLabel(settings, 'left'), profileLabel(settings, 'right')]
  return [methods.value[settings.method], methods.value[settings.other]]
}
const dividerLabel = computed(() => {
  if (spatialStudy && settings.method !== 'B')
    return diagnosticLabel.value + ' on both sides · ' + Math.round(divide.value) + '% left'
  const [left, right] = profileNames()
  return (
    left +
    ' ' +
    Math.round(divide.value) +
    '%, ' +
    right +
    ' ' +
    Math.round(100 - divide.value) +
    '%'
  )
})
const diagnosticLabel = computed(() => {
  if (!lightingStudy) return ''
  const method = settings.method
  if (method === 'off') return 'Clear sky'
  if (integratedStudy) {
    if (method === 'C') return 'Dense reference · Luminous'
    return settings.profileView === 'final' ? '' : profileViews[settings.profileView]
  }
  if (temporalStudy) {
    if (method === 'C') return 'Dense reference · Luminous'
    return settings.temporalView === 'final' ? '' : temporalViews[settings.temporalView]
  }
  if (spatialStudy) {
    if (method === 'C') return 'Dense reference · Configuration B'
    return settings.spatialView === 'final' ? '' : spatialViews[settings.spatialView]
  }
  if (optimizationStudy) {
    if (method === 'C') return 'Dense reference · Analytical · Phase B'
    return settings.optView === 'final' ? '' : views[settings.optView]
  }
  if (adaptiveStudy && settings.samplingDiagnostic !== 'final')
    return legend[settings.samplingDiagnostic]
  const view = settings.diagnostic === 'final' || method === 'A' ? '' : outputs[settings.diagnostic]
  return [method === 'C' ? 'Reference' : '', view].filter(Boolean).join(' · ')
})
function showMethod(method: Method) {
  if (interactionStudy && method === 'off') {
    chooseTreatment(settings, 'clear')
    return
  }
  if (reference.value) return
  if (interactionStudy && settings.treatment === 'clear' && method === 'B')
    chooseTreatment(settings, 'integrated')
  if (artStudy) compareArt(settings, false)
  if (directStudy && method === 'B') settings.directMode = 'direct'
  if (integratedStudy) profileDisplay(settings, method)
  else if (temporalStudy) temporalDisplay(settings, method)
  else if (spatialStudy) spatialDisplay(settings, method)
  else if (optimizationStudy) optimizationDisplay(settings, method)
  else if (adaptiveStudy) showDisplay(settings, method)
  else if (lightingStudy) display(settings, method)
  else selectMethod(settings, method)
}
function placeLocal(deck: Deck, kind: Region['kind'], id?: number) {
  if (interactionStudy && settings.treatment === 'clear') chooseTreatment(settings, 'integrated')
  if (morphologyStudy && settings.isolation !== 'both' && settings.isolation !== deck)
    settings.isolation = 'both'
  aim(deck, 1)
  aiming.value = { deck, radius: 1, kind, ...(id !== undefined && { id }) }
}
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
  ...(interactionStudy
    ? [['1 – 3', 'Clear, Direct or Integrated']]
    : artStudy
      ? [['1 – 4', 'Original B, Current, Revived or Evolved']]
      : []),
  modern
    ? [
        'B / C / T',
        artStudy
          ? 'Modern candidates · quality, reference or transmission'
          : comparingModels.value || lightingStudy
            ? 'Quality, reference or transmission'
            : diagnostics
              ? 'Quality, lab comparison or transmission'
              : 'Clouds, Reference or Transmission',
      ]
    : settings.airMode
      ? ['A / B', 'Phase A or Phase B']
      : ['A / B / C', 'Layers, Hybrid or Volume'],
  ['O', artStudy ? 'Modern candidates · clear sky' : modern ? 'Phase B clear sky' : 'Original sky'],
  ['S', artStudy ? 'Pause and compare or return to one view' : 'Compare or return to one view'],
  ['Space', 'Play or pause'],
  ['M', directCrossing.value ? 'Pause at the cloudy peak' : 'Pause at the key moment'],
  ['R', 'Replay up to 15 seconds'],
  ['J / L', 'Move 5 seconds'],
  ['Shift + J / L', 'Move 10 minutes'],
  ...(lightingStudy
    ? [
        [
          '[ / ]',
          (directStudy ? 'Step through CL06, CL22 or CL37 by ' : 'Step through CL06 or CL22 by ') +
            settings.stepMs +
            ' ms',
        ],
      ]
    : []),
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
  if (settings.method === 'off' && (!settings.split || comparingModels.value || lightingStudy))
    showMethod('B')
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
  const ray = skyRay(study.view, x, y, w / h)
  if (settings.field && aiming.value.kind) {
    if (ray.y < 0) {
      invalidAim.value = true
      return
    }
    settings.field = placeRegion(
      settings.field,
      deck,
      aiming.value.kind,
      ray,
      study.utcMs,
      aiming.value.id,
    )
    finishAim()
    return
  }
  const spot = clearingAt(settings[deck], deck, study.elapsedMs / 1000, ray, radius)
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
  if (artStudy && !settings.split) {
    if (!settings.artSplit && study.playing) study.toggle()
    if (interactionStudy && !settings.artSplit) chooseTreatment(settings, settings.treatment)
    compareArt(settings, !settings.artSplit)
  } else settings.split = !settings.split
  void nextTick(() => {
    const target = comparing.value ? divider : splitButton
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
  divide.value = Math.min(96, Math.max(4, (100 * (e.clientX - bounds.left)) / bounds.width))
}
function slide(e: KeyboardEvent) {
  const dx = e.shiftKey ? 10 : 1
  const pos = (
    {
      Home: 4,
      End: 96,
      ArrowLeft: divide.value - dx,
      ArrowDown: divide.value - dx,
      ArrowUp: divide.value + dx,
      ArrowRight: divide.value + dx,
    } as Record<string, number>
  )[e.key]
  if (pos === undefined) return
  divide.value = Math.max(4, Math.min(96, pos))
  e.preventDefault()
}
function key(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !study.ready)
    return
  if (e.key === 'Escape') {
    if (aiming.value) finishAim()
    else if (hidden.value) toggleUI()
    else if (panel.value) showPanel(null)
    else if (comparing.value) split()
    return
  }
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
  if (e.target instanceof HTMLButtonElement && [' ', 'Enter'].includes(e.key)) return
  const k = e.key.toLowerCase(),
    step = study.view.fov / 15
  const crossing =
    lightingStudy && (study.scene.source === 'AU09' || (directStudy && study.scene.id === 'CL37'))
  if (
    e.repeat &&
    !k.startsWith('arrow') &&
    !'+-='.includes(k) &&
    !(crossing && (k === '[' || k === ']'))
  )
    return
  if (artStudy && /^[1-4]$/.test(k) && !aiming.value) {
    if (interactionStudy) {
      const treatment = (Object.keys(treatments) as Treatment[])[Number(k) - 1]
      if (treatment) chooseTreatment(settings, treatment)
    } else selectArt(settings, (Object.keys(artNames) as Art[])[Number(k) - 1]!)
    e.preventDefault()
    return
  }
  switch (k) {
    case '[':
    case ']':
      if (!crossing) return
      study.seek(study.elapsedMs + (k === '[' ? -1 : 1) * settings.stepMs)
      break
    case 't':
      if (!modern) return
      showMethod('A')
      break
    case 'a':
      if (modern) return
      selectMethod(settings, 'A')
      break
    case 'b':
    case 'c':
    case 'o':
      if (k === 'c' && settings.airMode) return
      showMethod(k === 'o' ? 'off' : (k.toUpperCase() as Method))
      break
    case ' ':
      study.toggle()
      break
    case 'r':
      study.replay()
      break
    case 'm':
      keyMoment()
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
    :class="{
      'wx-art': artStudy,
      'wx-phase': modern,
      'wx-models': morphologyStudy,
      'wx-lighting': lightingStudy,
    }"
    :aria-label="edition.name"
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
    <canvas
      v-if="settings.artSplit"
      data-art-frame
      aria-hidden="true"
      :style="{ clipPath: 'inset(0 0 0 ' + wipe + '%)' }"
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
      v-if="!hidden && comparing && !aiming"
      class="split-marker"
      :style="{ left: divide + '%' }"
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
        :aria-valuenow="Math.round(divide)"
        :aria-valuetext="dividerLabel"
        @keydown="slide"
        @pointerdown="drag"
        @pointermove="drag"
      >
        <ChevronsLeftRight :size="20" />
      </div>
    </div>
    <div
      v-if="
        modern &&
        !hidden &&
        !aiming &&
        !panel &&
        (settings.method === 'A' ||
          (!comparingModels && !lightingStudy && settings.split && settings.other === 'A'))
      "
      class="beam-key"
    >
      0% <i></i> 100% direct{{ adaptiveStudy ? ' · 64 steps' : '' }}
    </div>
    <div v-else-if="diagnosticLabel && !hidden && !aiming && !panel" class="beam-key">
      {{ diagnosticLabel }}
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
            <span>{{ edition.tag }} · {{ study.scene.id }}</span>
            <strong>{{ study.scene.name }}</strong><ChevronDown />
            <select aria-label="Scene" :value="study.scene.id" @change="scene">
              <option v-for="s in scenes" :key="s.id" :value="s.id">
                {{ s.id }} · {{ s.name }}
              </option>
            </select>
          </label>
          <button
            class="carbon-icon"
            :title="directCrossing ? 'Pause at cloudy peak (M)' : 'Pause at key moment (M)'"
            :aria-label="directCrossing ? 'Pause at cloudy peak' : 'Pause at key moment'"
            @click="keyMoment()"
          >
            <ScanLine />
          </button>
        </div>
        <div
          class="techniques study-glass"
          :class="{ 'model-pair': (comparingModels || lightingStudy) && comparing }"
          role="group"
          aria-label="Rendering method"
        >
          <InteractionPair v-if="interactionStudy && !settings.split" :s="settings" />
          <ArtPair v-else-if="artStudy && !settings.split" :s="settings" />
          <ProfilePair v-else-if="integratedStudy" :settings="settings" />
          <TemporalPair v-else-if="temporalStudy" :settings="settings" />
          <SpatialPair v-else-if="spatialStudy" :settings="settings" />
          <OptimizationPair v-else-if="optimizationStudy" :settings="settings" />
          <SamplingPair v-else-if="adaptiveStudy" :settings="settings" />
          <ReconstructionPair v-else-if="reconstructionStudy" :settings="settings" />
          <LightingPair v-else-if="lightingStudy" :settings="settings" />
          <GeneratorControls v-else-if="comparingModels" :settings="settings" :names="methods" />
          <template v-else-if="settings.split">
            <label class="side ui-focus">
              {{ label(settings.method) }}<ChevronDown />
              <select aria-label="Left method" :value="settings.method" @change="changeSide">
                <option v-for="(name, id) in methods" :key="id" :value="id">
                  {{ modern || id === 'off' ? name : id + ' · ' + name }}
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
              {{ label(settings.other) }}<ChevronDown />
              <select
                aria-label="Right method"
                :value="settings.other"
                @change="changeSide($event, true)"
              >
                <option v-for="(name, id) in methods" :key="id" :value="id">
                  {{ modern || id === 'off' ? name : id + ' · ' + name }}
                </option>
              </select>
            </label>
          </template>
          <template v-else>
            <button
              v-for="(name, id) in methods"
              :key="id"
              :aria-label="modern ? name : id === 'off' ? 'Off · Original' : id + ' · ' + name"
              :title="modern ? name : id === 'off' ? 'Original sky (O)' : id + ' · ' + name"
              :aria-pressed="settings.method === id"
              @click="selectMethod(settings, id)"
            >
              {{ modern ? name : id === 'off' ? 'Off' : id }}
            </button>
            <span v-if="!modern">{{ methods[settings.method] }}</span>
          </template>
          <button
            ref="splitButton"
            class="carbon-icon"
            :aria-label="
              comparing
                ? 'Close comparison'
                : interactionStudy
                  ? 'Compare treatments'
                  : artStudy
                    ? 'Compare candidates'
                    : 'Split view'
            "
            :title="
              comparing
                ? 'Close comparison (S)'
                : interactionStudy
                  ? 'Pause and compare treatments (S)'
                  : artStudy
                    ? 'Pause and compare candidates (S)'
                    : 'Split view (S)'
            "
            @click="split"
          >
            <X v-if="comparing" /><Columns2 v-else />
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
        <div
          v-if="interactionStudy && !panel && !comparing"
          class="art-tools carbon-box interaction-bar"
        >
          <button class="carbon-button" :disabled="study.replaying" @click="replayInteraction">
            {{ replayLabel }}
          </button>
          <span>{{ review.label('profileLeft') }}</span>
        </div>
        <div
          v-else-if="artStudy && !panel && !reference && !comparing"
          class="art-tools carbon-box"
        >
          <button
            class="carbon-button"
            :aria-pressed="settings.method === 'off'"
            @click="showMethod(settings.method === 'off' ? 'B' : 'off')"
          >
            Clear sky
          </button>
          <button
            v-if="directCrossing || study.scene.id === 'CL37'"
            class="carbon-button"
            :disabled="study.replaying"
            @click="keyMoment(true)"
          >
            Replay crossing
          </button>
          <span v-else>{{ review.label('profileLeft') }}</span>
        </div>
        <DirectBar
          v-if="directStudy && !artStudy && !panel"
          :s="settings"
          :crossing="directCrossing || study.scene.id === 'CL37'"
          :replaying="study.replaying"
          @replay="keyMoment(true)"
        />
        <p
          v-if="directCrossing && unavailablePeak && !panel"
          class="atlas-status carbon-box"
          role="status"
        >
          No measured cloudy peak. Showing the scene's key moment.
        </p>
        <p
          v-if="
            reconstructionStudy && stats?.diffuseFormat === 'RGBA8' && settings.precision === 'auto'
          "
          class="atlas-status carbon-box"
          role="status"
        >
          Float unavailable · using 8-bit cloud textures
        </p>
        <p v-if="stats?.atlas === 'Unavailable'" class="atlas-status carbon-box" role="alert">
          Shadow grid unavailable. {{ optimizationStudy ? 'Refined' : 'Spatial' }} and Hybrid use
          Analytical lighting.
        </p>
        <p v-else-if="stats?.atlas === 'RGBA8'" class="atlas-status carbon-box" role="status">
          Shadow grid · reduced precision (RGBA8)
        </p>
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
          <div v-if="!modern" role="group" class="deck-types" aria-label="Study">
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
          <WeatherControls :study="study" @aim="aim" @place="placeLocal" />
        </div>
        <div v-show="panel === 'help'" class="panel-section">
          <p v-if="!artStudy">
            Compare one sky at one instant. Switch methods during playback or drag the divider in
            Split view. Jump to a key moment with the icon beside Scene.
          </p>
          <template v-if="interactionStudy">
            <p>
              Clear removes the weather. Direct keeps the D.1.5 rendering and traces individual
              beams. Integrated adds scattered light, changes the local background and lights the
              landscape. Edits wait while you preview Clear.
            </p>
            <p>
              Press S to compare two paused skies. Play resumes on the left. Readings describe the
              left treatment. Under Lab, compare two quality profiles live on one sky.
            </p>
            <p>
              Follow the Moon in CL44, then replay the hidden flash in CL46. CL47 and CL48 differ
              only in artificial sky brightness. Try CL50 for a sighting and CL51 to compare a
              passing cloud with recovery after glare.
            </p>
            <p>
              Adjust → Regions places banks and clearings. Press Enter for center placement. Region
              edits survive preset changes.
              <a href="/?phase=d15" target="_blank" rel="noopener">Open the artistic study</a>.
            </p>
          </template>
          <template v-else-if="artStudy">
            <p>
              Choose Original B for the untouched Phase A reference. Your modern edits wait while
              the clock and camera stay shared. Current uses D.1 without high clouds. Revived
              restores B’s shapes in modern light. Evolved develops their bases and shadows.
            </p>
            <p>
              Press S to pause and compare two complete frames. Swap candidates to change the left
              sky. Playing again keeps the left sky. Adjust → Lab compares rendering quality live on
              a single field.
            </p>
            <p>
              Use Adjust → Weather for curated controls, or Regions to add a cloud or clearing.
              Press Enter to place at the center. Local edits survive weather changes. Selecting a
              scene resets them.
            </p>
            <p>
              Readings follow the selected modern candidate on the left. Try CL06 or CL22 to measure
              the same Geminid. Overcast and narrow openings are diagnostic fixtures.
            </p>
            <p>
              <a href="/" target="_blank" rel="noopener">Phase A</a> ·
              <a href="/?phase=d1" target="_blank" rel="noopener">D.1 direct light</a>
            </p>
          </template>
          <template v-else-if="modern">
            <template v-if="lightingStudy">
              <template v-if="integratedStudy">
                <template v-if="directStudy">
                  <p>
                    D.1 direct follows individual sources through clouds. C.5.5 compares the
                    previous renderer. Clear removes the clouds. Switching views preserves weather,
                    time and framing.
                  </p>
                  <p>
                    CL22 opens paused at the measured cloudy peak. Replay crossing plays one second
                    on each side. In CL06 and CL22, M returns to the cloudy peak for the current
                    weather. Press the button next to Scene for the same action.
                  </p>
                  <p>
                    Choose Adjust → Readings to sample an object at the current time. Try Castor and
                    Pollux in CL36, the Sun in CL23, or the Moon in CL27. Readings measure direct
                    light. They do not predict whether an observer will notice it.
                  </p>
                </template>
                <p v-if="directStudy">
                  CL36, CL37 and CL38 open paused. Try Replay crossing in CL37 to watch fragments,
                  or press Play in CL38 to follow the drifting train. M returns to the scene key.
                </p>
                <p>
                  Choose a profile above the sky. Use Split view to try a second one. Close the
                  split to keep the left view. Under Adjust → Compare, pin a profile to hold its
                  rendering settings while changing the other. Both share the same camera, clock,
                  weather and local edits.
                </p>
                <p>
                  Start a blind comparison to hide the names. A and B follow their profiles when you
                  swap sides, close the split or replay. Changing scenes starts a new trial. Vote or
                  reveal without voting under Compare. Results last until reload.
                </p>
                <p>
                  Try the slow pan on CL24, compare the banks in CL31, then follow sunlight or
                  moonlight through an opening in CL23 or CL27. B shows the chosen profiles, C shows
                  the shared dense Luminous reference and T isolates direct transmission.
                </p>
                <p>
                  <a v-if="directStudy" href="/?phase=c55" target="_blank" rel="noopener"
                    >Open the C.5.5 qualification viewer</a
                  >
                  <a
                    v-else-if="qualificationStudy"
                    href="/?phase=c545"
                    target="_blank"
                    rel="noopener"
                    >Compare the four profiles in C.5.4.5</a
                  >
                  <a v-else href="/?phase=c544b" target="_blank" rel="noopener"
                    >Review temporal rendering in C.5.4.4b</a
                  >.
                </p>
              </template>
              <template v-else-if="temporalStudy">
                <p>
                  Start with Linear and Camera in CL24. Open Adjust → Compare and play the camera
                  pan. It turns and returns while the weather stays still. Follow the smaller tower,
                  then try the bands near the horizon in CL31.
                </p>
                <p>
                  Detail, Smooth and Linear draw each frame independently. Camera reprojects a
                  previous cloud image. Sequence also varies sample positions with sky time. Wind
                  adds a drift correction where the motion is clear. Try CL03 for overlapping
                  layers.
                </p>
                <p>
                  Weight shows where the previous image contributes. Pause or seek to see a fresh
                  frame. Each temporal profile then matches Linear. Reset history keeps the camera,
                  sky and clock. Close the split to keep the left view.
                </p>
                <p>
                  B shows the selected renderings. C shows the same dense Luminous reference on both
                  sides. T shows the independent direct beam.
                  <a href="/?phase=c544a" target="_blank" rel="noopener"
                    >Review spatial reconstruction in C.5.4.4a</a
                  >.
                </p>
              </template>
              <template v-else-if="spatialStudy">
                <p>
                  Control uses Configuration B at 512 px with Screen placement and Linear
                  reconstruction. Candidate tests 384 px with Blue noise, 75% jitter and Adaptive
                  filtering. Both use Optimized illumination and Contrast air.
                </p>
                <p>
                  Placement, Reconstruction, Resolution and Solar glow isolate one comparison while
                  other settings follow the left side. Combined restores both independent choices.
                  Close the split to keep the left side.
                </p>
                <p>
                  Use Adjust → Compare to step a frozen camera path, change filters or inspect
                  diagnostics. Compare the towers in CL24 and faint bands in CL31. In CL23 try the
                  three solar glows as the cloud covers the Sun.
                </p>
                <p>
                  B shows the selected renderings. C shows the same dense Configuration B reference
                  on both sides. T isolates direct transmission.
                  <a href="/?phase=c543" target="_blank" rel="noopener"
                    >Review lighting in C.5.4.3</a
                  >.
                </p>
              </template>
              <template v-else-if="optimizationStudy">
                <p>
                  Combined starts with the C.5.4.2 control and a candidate using Optimized lighting,
                  Contrast air and Source highlights. Both use Linear reconstruction and Combined
                  sampling at up to 64 samples. Close the split to keep the left side.
                </p>
                <p>
                  Choose Illumination, Atmosphere, Highlights or Sampling to compare just that
                  setting. The rest follow the left side. Return to Combined for independent
                  choices. Adjust → Compare lets you edit each setting, show diagnostics or restore
                  a clean comparison.
                </p>
                <p>
                  Compare the Sun in CL23 and the Moon in CL27 as they pass behind a cloud. For
                  distant cloud edges, choose Sampling and compare Combined with Screen and Midpoint
                  in CL18. B returns to the selected quality. C shows the same dense reference on
                  both sides.
                  <a href="/?phase=c542" target="_blank" rel="noopener"
                    >Review sampling in C.5.4.2</a
                  >.
                </p>
              </template>
              <template v-else-if="adaptiveStudy">
                <p>
                  Choose a sampler above the sky. Both sides share one cloud field, Linear
                  reconstruction, light and air. Swap sides to move each sampler with its pattern.
                  Close the split to keep the left side.
                </p>
                <p>
                  Under Adjust → Sampling, try the same sampler with two different patterns. In
                  CL24, pause with M and compare the distant banks above the prairie. Turn the
                  camera slowly to check stability.
                </p>
                <p>
                  Rendered transmission follows the sampler. T shows an independent direct beam
                  using 64 low cloud samples. B returns to the selected quality. C shows the same
                  dense reference on both sides.
                  <a href="/?phase=c541" target="_blank" rel="noopener"
                    >Review reconstruction in C.5.4.1</a
                  >.
                </p>
              </template>
              <template v-else-if="reconstructionStudy">
                <p>
                  Reconstruction blends cloud samples into the full sky. Existing blends encoded
                  light before decoding it. Linear blends the light values directly. In 8-bit mode,
                  Linear decodes each sample before blending.
                </p>
                <p>
                  Auto uses floating point when available. Choose 8-bit to test the cloud texture
                  alone. The format beneath the selector shows what the renderer is using. Close the
                  comparison to keep the left side.
                </p>
                <p>
                  Both sides share the illumination and atmosphere in Adjust → Light. Try a slow pan
                  in CL02 or watch the Moon pass behind a cloud in CL27.
                  <a href="/?phase=c53" target="_blank" rel="noopener">Compare lighting in C.5.3</a
                  >.
                </p>
              </template>
              <p v-else>
                Combined pairs lighting with air on each side. Illumination shares the air.
                Atmosphere shares the lighting. Change the shared setting in Adjust → Light.
              </p>
              <p v-if="!optimizationStudy">
                Analytical samples nearby clouds and the path toward the light. Spatial uses a
                shadow grid. Hybrid adds local detail to that grid. Layer base puts haze in front of
                the lowest active layer. Distance follows the visible cloud. Phase B estimates how
                much light the air adds and transmits along the way.
              </p>
              <p v-if="temporalStudy">
                Shape and Light affect both sides. Lab measures a fresh paused frame. Check live
                history in Compare.
              </p>
              <p v-else-if="spatialStudy">
                Shape and Light affect both sides. Use Lab to time a single paused rendering.
              </p>
              <p v-else>
                Adjust → {{ optimizationStudy ? 'Compare' : 'Light' }} also shows individual
                contributions. Shape changes both sides together. Lab times a single paused view.
                Compare generators in
                <a href="/?phase=c52" target="_blank" rel="noopener">C.5.2</a>.
              </p>
              <p>
                In CL06 or CL22, choose Readings → Measure meteor. Jump to a peak and step through
                the crossing. The clock pauses at each measured instant.
              </p>
            </template>
            <template v-else-if="morphologyStudy">
              <p>
                Choose a generator beside the scene. Press S to compare two models against the same
                weather at the same resolution.
              </p>
              <p>
                Use Adjust → Shape to isolate layers or freeze settings on one side. Both skies keep
                moving. In one view, Compare settings copies your model and freezes its left side.
              </p>
              <p>
                Readings measures both models together. Lab → Compare sampling checks one generator
                at different rendering settings. Compare models returns to the generator selectors.
              </p>
              <p>
                <a href="/?phase=c5" target="_blank" rel="noopener">C.5.1 diagnostics</a> ·
                <a href="/?phase=c" target="_blank" rel="noopener">Original Phase C</a>
              </p>
            </template>
            <p v-else-if="diagnostics">
              Adjust → Lab sets the comparison (C). Use B for the selected quality or compare both
              sides. Measurements use the same weather throughout.
              <a href="/?phase=c" target="_blank" rel="noopener">Original Phase C</a>
            </p>
            <p v-else>
              <a href="/?phase=c5" target="_blank" rel="noopener">Open C.5.1 diagnostics</a> to
              isolate rendering settings.
            </p>
            <p>
              Clear keeps the Phase B sky. B uses the selected quality. Reference samples the same
              formations more densely and may play slowly. Transmission shows direct light from
              black (0%) to white (100%).
            </p>
            <p>
              In Adjust, use Regions to place a cloud or clearing. Turn with the arrows and press
              Enter to place it. Clearings win within their layer. Presets and seeds keep your
              edits. A different scene resets them.
            </p>
            <p>
              Choose Moonlit Geminids and open Readings to measure the crossing. Ground lighting and
              clouds lit by aurora or flashes are visual estimates.
            </p>
            <p>
              Earlier studies · <a href="/" target="_blank" rel="noopener">Prototype B</a> ·
              <a href="/?air" target="_blank" rel="noopener">Clear sky</a>
            </p>
          </template>
          <p v-else-if="settings.airMode">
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
          <p v-if="!modern && !settings.airMode">
            All three share experimental sky scattering. Select Clear air to isolate it. These are
            visual approximations. The scientific readings in the app stay unchanged.
          </p>
          <p v-if="!modern && !settings.airMode">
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
