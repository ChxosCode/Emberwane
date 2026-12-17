<script setup lang="ts">
import CelestialOverlay from './components/CelestialOverlay.vue'
import RadiantStudy from './components/RadiantStudy.vue'
import CelestialSelection from './components/CelestialSelection.vue'
import SkyInterruption from './components/SkyInterruption.vue'
import { useWorkspaceModules } from './observer/useWorkspaceModules'
import { useFeedback } from './observer/workProtection'
import LandscapeTransition from './components/LandscapeTransition.vue'
import { landscapes } from './landscapes/registry'
import ConfirmChange from './components/ConfirmChange.vue'
import MoreActions from './components/MoreActions.vue'
import { compactQuery } from './observer/compactLayout'
import { useCompactPanel } from './observer/usePanelFocus'
import { provideShortcuts, shortcutKey, shortcutTitle, nativeKey } from './observer/shortcuts'
import { describeView } from './observer/viewSummary'
import SkyStatus from './components/SkyStatus.vue'
import ExploreSky from './components/ExploreSky.vue'
import ObservationHint from './components/ObservationHint.vue'
import { createOpeningHints, type OpeningHint } from './observer/openingHints'
import FlightTools from './components/FlightTools.vue'
import ObserverHelp from './components/ObserverHelp.vue'
import { fireballCommand, flightTools, toggleTool } from './observer/flightTools'
import {
  exampleHomeView,
  exampleView,
  isSkyOnlyExample,
  type ExampleId,
  type FeaturedMeteor,
  type ObservationStart,
} from './observer/examples'
import type { Entry } from './simulation/arrivals'
import type { ObservationSetup } from './observer/observationSetup'
import { computed, nextTick, provide, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SkyTimeline from './components/SkyTimeline.vue'
import {
  Ellipsis,
  ArrowLeft,
  ArrowRightFromLine,
  SlidersHorizontal,
  LogOut,
  Orbit,
  Crosshair,
  EyeOff,
  Maximize,
  Minimize,
  QuestionMark,
  Telescope,
} from '@lucide/vue'
import CompassStrip from './components/CompassStrip.vue'
import ObservationDialog from './components/ObservationDialog.vue'
import SkyPanel from './components/SkyPanel.vue'
import EntryPanel from './components/EntryPanel.vue'
import TransportBar from './components/TransportBar.vue'
import { skyGestures } from './observer/gestures'
import { useObserver } from './observer/useObserver'
import {
  initialView,
  maxFov,
  minFov,
  minInspectionFov,
  wideFov,
  turn,
  wrap,
  stepZoom,
} from './observer/view'

const props = defineProps<{ start?: ObservationStart }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const help = ref<InstanceType<typeof ObserverHelp> | null>(null)
const settings = ref<InstanceType<typeof ObservationDialog> | null>(null)
const hidden = ref(false)
const shortcuts = provideShortcuts()
const shortcut = (label: string, key: string) => shortcutTitle(label, key, shortcuts.value)
const compact = useCompactPanel(compactQuery)
const narrowSky = useCompactPanel('(max-width:1060px)')
const more = ref<InstanceType<typeof MoreActions> | null>(null)
const header = ref<HTMLElement | null>(null)
const startInDemo = new URLSearchParams(window.location.search).has('demo')
// Temporary examples leave this camera target intact. A new custom
// observation uses the original northward reference again.
let homeView = startInDemo
  ? initialView
  : props.start
    ? (props.start.view ?? initialView)
    : exampleView
const skyExpanded = ref(false)
const entriesExpanded = ref(false)
let savedPanels: { sky: boolean; entries: boolean } | null = null
let returnLocal = false
const hints = createOpeningHints()
const hint = ref<OpeningHint | null>(null)
const demoHint = ref(startInDemo)
let demoTimer = 0
const message = ref('')
let messageTimer = 0
const fullscreen = ref(false)
const supportsFullscreen = document.fullscreenEnabled
const {
  nav,
  relationship,
  view,
  playing,
  rate,
  seconds,
  skip,
  preparation,
  skyFailure,
  skyTiming,
  navigating,
  numerical,
  retrySky,
  ready,
  canvasKey,
  graphics,
  graphicsPhase,
  galaxyFallback,
  galaxyStatus,
  retryGraphics,
  prepareTerrain,
  terrainStatus,
  terrainPhase,
  retryTerrain,
  cancelTerrain,
  holdWorkspace,
  holdExplore,
  holdSettings,
  observationSetup,
  observationRevision,
  setupHasSavedWork,
  snapshot,
  conditions,
  optics,
  terrain,
  scenery,
  marker,
  openMap,
  allSky,
  example,
  exampleStatus,
  exampleError,
  launchExample,
  leaveExample,
  retryExample,
  tryFireball,
  returnToDemo,
  centerRadiant,
  entriesEnabled,
  entryWindow,
  seed,
  minimumMg,
  points,
  inspection,
  seekFlight,
  inspectEntry,
  featured,
  watchAgain,
  inspectFeatured,
  inspectRecent,
  lastViewed,
  pick,
  jumpPeak,
  recovery,
  beginRecovery,
  resetStudy,
  canRestore,
  restoreExperiment,
  restorationFeedback,
  userNavigation,
  confirmation,
  resolveConfirmation,
  protectExample,
  leaveRecovery,
  switchObserver,
  toggleTrain,
  beginTrain,
  leaveTrain,
  cancelStudyLaunch,
  frameFlight,
  centerMeteor,
  exitFlight,
  cancelFocus,
} = useObserver(canvas, startInDemo, props.start)
provide(fireballCommand, tryFireball)

const {
  FlightInspector,
  TrainInspector,
  RecoveryInspector,
  pending: loadingWorkspace,
  phase: workspacePhase,
  retry: retryWorkspace,
} = useWorkspaceModules(inspection, holdWorkspace, () => exampleStatus.value === 'loading')

function leaveWorkspace() {
  const request = loadingWorkspace.value
  if (!request) return
  if (request.from === 'guided') leave()
  else if (request.from === 'observation') exitFlight('return')
  else cancelStudyLaunch()
}

const galaxyNotice = computed(() => {
  if (!snapshot.value || !galaxyFallback.value) return ''
  if (inspection.inspecting)
    return inspection.panel ? '' : 'Illustrative Milky Way · Retry in Observing conditions'
  if (skyExpanded.value || (compact.value && entriesExpanded.value)) return ''
  return 'Illustrative Milky Way · Retry in Sky conditions'
})
const inStudy = computed(() => inspection.trainMode || inspection.recoveryMode)
const workspace = computed(() =>
  inspection.recoveryMode
    ? 'Observer recovery'
    : inspection.trainMode
      ? 'Persistent train'
      : inspection.inspecting
        ? 'Flight inspection'
        : 'Observation',
)

function currentView() {
  const rows = describeView({
    sky: snapshot.value,
    landscapeName: landscapes[scenery.id].name,
    camera: view,
    playing: playing.value,
    speed: rate.value,
    elapsed: seconds.value,
    entriesEnabled: entriesEnabled.value,
    inspection,
    endMs: inspection.thermal?.endMs ?? null,
    recovery,
  })
  if (!snapshot.value) return rows
  const extras: [string, string][] = [['Center of view', nav.centerRegion]]
  if (inspection.recoveryMode && recovery.notice) extras.push(['Recovery', recovery.notice])
  if (!inspection.inspecting) {
    const selected = nav.selected
    if (selected)
      extras.push(
        ['Selected object', selected.name + ' · ' + selected.status],
        [
          'Position',
          selected.azimuthDeg === null
            ? 'Unavailable'
            : selected.azimuthDeg.toFixed(1) +
              '° azimuth · ' +
              selected.altitudeDeg?.toFixed(1) +
              '° altitude',
        ],
      )
    if (nav.guides.mode !== 'off' || nav.guides.shower)
      extras.push(['Sky guides', nav.guides.shower ? 'Shower guide' : nav.guides.mode])
  }
  return [...rows, ...extras]
}

function showMore() {
  cancelSearch()
  more.value?.show()
}

// Keep an open panel with the focused control when a wide map folds.
// Otherwise prefer the activity panel, including any in-progress search.
watch(compact, async (small) => {
  const focused = document.activeElement
  more.value?.close()
  if (small && skyExpanded.value && entriesExpanded.value) {
    if (focused?.closest('.panel') || (!inspection.flightsEnabled && !entriesEnabled.value))
      entriesExpanded.value = false
    else skyExpanded.value = false
  }
  await nextTick()
  if (
    !hidden.value &&
    focused !== document.body &&
    !document.querySelector('dialog[open]') &&
    (document.activeElement === document.body || !document.activeElement?.getClientRects().length)
  ) {
    focusHeader(small ? 'More' : 'Help')
  }
})
watch(skyExpanded, (open) => {
  if (compact.value && open) entriesExpanded.value = false
})
watch(entriesExpanded, (open) => {
  if (compact.value && open) skyExpanded.value = false
})

function focusHeader(label: string) {
  const button = header.value?.querySelector<HTMLElement>('button[aria-label="' + label + '"]')
  const target = button?.getClientRects().length ? button : header.value
  target?.focus({ preventScroll: true })
}

watch(
  () => nav.findOpen,
  (open) => {
    if (open) {
      cancelSearch()
      cancelFocus()
    }
  },
)
watch(
  [() => nav.selected?.id, () => nav.identifying, () => nav.choices.length],
  ([id, identify, choices]) => {
    if (!id && !identify && !choices) return
    if (compact.value || narrowSky.value) {
      skyExpanded.value = false
      entriesExpanded.value = false
    }
  },
)
watch(
  hidden,
  (value) => {
    nav.hidden = value
  },
  { flush: 'sync' },
)
let hiddenFocus: HTMLElement | null = null
watch(hidden, async (hide) => {
  if (hide) {
    const active = document.activeElement
    hiddenFocus = active instanceof HTMLElement && active !== document.body ? active : null
    await nextTick()
    canvas.value?.focus({ preventScroll: true })
  } else {
    await nextTick()
    if (
      hiddenFocus?.getClientRects().length &&
      !hiddenFocus.closest('[inert]') &&
      !hiddenFocus.matches(':disabled')
    )
      hiddenFocus.focus({ preventScroll: true })
    else focusHeader(compact.value ? 'More' : 'Hide controls')
    hiddenFocus = null
  }
})
watch([workspace, exampleStatus, loadingWorkspace], async ([destination]) => {
  await nextTick()
  if (hidden.value || document.querySelector('dialog[open]') || workspace.value !== destination)
    return
  // A pending guided launch can finish after the workspace switches.
  // Restore focus if the previous workspace or progress dialog lost it.
  if (document.activeElement === document.body || !document.activeElement?.getClientRects().length)
    header.value?.focus({ preventScroll: true })
})

function launch(id: ExampleId) {
  protectExample(() => {
    launchExample(id, () => {
      savedPanels ??= { sky: skyExpanded.value, entries: entriesExpanded.value }
      skyExpanded.value = entriesExpanded.value = false
    })
  })
}
function leave() {
  protectExample(() => leaveExample(finishLeave))
}
function finishLeave() {
  returnLocal = false
  if (savedPanels) {
    skyExpanded.value =
      savedPanels.sky &&
      (!compact.value ||
        !savedPanels.entries ||
        (!inspection.flightsEnabled && !entriesEnabled.value))
    entriesExpanded.value = savedPanels.entries && (!compact.value || !skyExpanded.value)
    savedPanels = null
  }
}
// A delayed sighting must not take the user to Flight behind a dialog.
function cancelSearch() {
  inspection.navigationRevision++
}
function openExplore() {
  cancelSearch()
  holdExplore(true)
}
function hideControls() {
  cancelSearch()
  hidden.value = true
}
function showHelp() {
  cancelSearch()
  help.value?.show()
}
function showSettings() {
  if (!settings.value || settings.value.isOpen()) return
  if (scenery.intent === 'live') scenery.cancel()
  if (!prepareTerrain(showSettings)) return
  cancelSearch()
  holdSettings(true)
  settings.value.show(observationSetup())
}
function configure(setup: ObservationSetup) {
  openMap(setup, () => {
    savedPanels = null
    returnLocal = false
    homeView = initialView
    skyExpanded.value = entriesExpanded.value = !compact.value
    settings.value?.dismiss()
  })
}
function inspectSighting(entry: Entry, ms: number) {
  returnLocal = !allSky.value
  inspectEntry(entry, true, ms)
  allSky.value = true
}
watch(
  () => inspection.inspecting,
  (active) => {
    if (!active && returnLocal) {
      allSky.value = false
      returnLocal = false
    }
  },
)
watch([workspace, example, () => snapshot.value !== null], () => {
  clearTimeout(messageTimer)
  message.value = ''
})
function restartSky() {
  if (document.activeElement?.closest('.sky-status'))
    (hidden.value ? canvas.value : header.value)?.focus({ preventScroll: true })
  retrySky()
}
// The observer samples the displayed UTC at 10 Hz and on each seek. Avoid
// running a separate timer while the astronomical clock is held.
watch([featured, entryWindow, view, () => graphics.value.stage], ([event, windowData, , stage]) => {
  // A draw can fail after sampling. Wait for the recovered frame before
  // advancing the cue, just as the clock waits for presentation.
  if (stage === 'ready')
    hint.value = event && windowData ? hints.sample(event, windowData.utcMs, view) : null
})
const showHint = computed(
  () =>
    (featured.value || (demoHint.value && !snapshot.value && !example.value)) &&
    !inspection.inspecting &&
    !hidden.value &&
    !entriesEnabled.value &&
    !skyExpanded.value &&
    !entriesExpanded.value &&
    !nav.findOpen &&
    !nav.identifying &&
    !nav.selected &&
    !nav.choices.length &&
    !scenery.pending &&
    !scenery.failure &&
    !message.value &&
    graphics.value.stage === 'ready' &&
    (exampleStatus.value === 'idle' || exampleStatus.value === 'ready'),
)
const hintRevision = ref(0)
function dismissHint() {
  if (featured.value) hints.dismiss(featured.value)
  hint.value = null
  demoHint.value = false
  focusHeader('Explore')
  hintRevision.value++
}
function replayFeatured(event: FeaturedMeteor) {
  if (!watchAgain(event)) return
  hints.replay(event)
  hint.value = null
  hintRevision.value++
  skyExpanded.value = entriesExpanded.value = false
  // Focus the observation itself so Space can pause the replay immediately.
  header.value?.focus({ preventScroll: true })
}
watch(ready, (loaded) => {
  if (loaded && demoHint.value)
    demoTimer = window.setTimeout(() => {
      demoHint.value = false
    }, 5500)
})
function interact() {
  demoHint.value = false
  cancelFocus()
}
const cameraMinimum = computed(() =>
  inspection.inspecting ? minInspectionFov : snapshot.value ? minFov : wideFov,
)
const fieldOfView = computed(() => Number(view.fov.toFixed(view.fov < 10 ? 1 : 0)))
const gestures = skyGestures(
  view,
  (x, y, touch) => {
    if (hidden.value) hidden.value = false
    else pick(x, y, touch)
  },
  () => inspection.preview,
  () => cameraMinimum.value,
)

function instant() {
  if (inspection.inspecting) {
    exitFlight('return')
    return
  }
  if (!inspectRecent()) {
    message.value = inspection.flightsEnabled
      ? 'No recent meteor in your view. Try Find a meteor in ' + inspection.shower.name + '.'
      : 'Enable ' + inspection.shower.singular + ' flights in Sky Map first'
    clearTimeout(messageTimer)
    messageTimer = window.setTimeout(() => {
      message.value = ''
    }, 2600)
  }
}
function look(az: number, alt: number) {
  inspection.follow = false
  view.azimuth = az
  view.altitude = alt
}

function resetView() {
  inspection.follow = false
  nav.centeredRadiant = false
  const id = example.value
  Object.assign(view, id ? exampleHomeView(id) : homeView)
}

const {
  feedback: fullscreenNotice,
  notify: notifyFullscreen,
  clearFeedback: clearFullscreen,
} = useFeedback()
watch([workspace, hidden], clearFullscreen)
let fullscreenPending = false
function syncFullscreen() {
  fullscreen.value = !!document.fullscreenElement
}

async function toggleFullscreen() {
  if (!supportsFullscreen || fullscreenPending) return
  const exiting = !!document.fullscreenElement
  clearFullscreen()
  fullscreenPending = true
  try {
    if (exiting) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    if (exiting === !!document.fullscreenElement)
      notifyFullscreen(
        exiting
          ? 'Could not exit fullscreen. Try Escape.'
          : 'Fullscreen unavailable. Check browser permissions.',
      )
  } finally {
    fullscreenPending = false
    syncFullscreen()
  }
}

function handleShortcut(event: KeyboardEvent) {
  const key = shortcutKey(event, shortcuts.value, inspection.inspecting)
  if (
    !key ||
    !ready.value ||
    graphics.value.stage !== 'ready' ||
    nativeKey(event.target, key) ||
    document.querySelector('dialog[open]')
  )
    return
  if (
    key === 'escape' &&
    'showPopover' in HTMLElement.prototype &&
    document.querySelector(':popover-open')
  )
    return
  interact()
  if (relationship.active && !hidden.value && key === 'escape') {
    event.preventDefault()
    relationship.close()
    return
  }
  if (
    relationship.active &&
    !['h', 'escape', 'f', '-', '+', '='].includes(key) &&
    !key.startsWith('arrow')
  )
    return
  if (!inspection.inspecting && snapshot.value && key === 'n') {
    hidden.value = false
    nav.findOpen = true
    event.preventDefault()
    return
  }
  if (
    !inspection.inspecting &&
    !hidden.value &&
    key === 'escape' &&
    (nav.selected || nav.choices.length || nav.identifying)
  ) {
    nav.clear()
    event.preventDefault()
    return
  }
  if (inspection.inspecting && !relationship.active) {
    if (inspection.recoveryMode) {
      if (['a', 'd', 'e', 'c', '1', '2', '3', '4', 't', 'm', 'g', 'v'].includes(key)) return
      if (['j', 'l', 'b', 'r', 'p', 'o'].includes(key)) {
        if (key === 'o') {
          hidden.value = false
          leaveRecovery()
        } else if (key === 'b') switchObserver(recovery.slot === 'A' ? 'B' : 'A')
        else if (key === 'r') recovery.aim(recovery.settings.gaze)
        else if (key === 'p') seekFlight(inspection.thermal!.peakMs)
        else
          skip(
            (key === 'j' ? -1 : 1) *
              (event.altKey ? 10 : event.shiftKey ? 10000 : inspection.recoveryStepMs),
          )
        event.preventDefault()
        return
      }
    }
    if (inspection.thermalReason && (key === 'o' || key === 'd')) return
    if (key === 'o' && !inspection.trainMode) {
      hidden.value = false
      if (inspection.canStudy) beginRecovery()
      else inspection.panel = 'after'
      event.preventDefault()
      return
    }
    if (key === 'd') {
      hidden.value = false
      toggleTrain()
      event.preventDefault()
      return
    }
    if (inspection.trainMode) {
      if (['a', 'b', 'e', 'c', '1', '2', '3', '4'].includes(key)) return
      if (key === 'j' || key === 'l' || key === 'p') {
        if (key === 'p') seekFlight(inspection.thermal!.peakMs)
        else
          skip(
            (key === 'j' ? -1 : 1) *
              (event.altKey ? 1000 : event.shiftKey ? 60000 : inspection.trainStepMs),
          )
        event.preventDefault()
        return
      }
    }
    const tool = flightTools.find((t) => t.shortcut && t.shortcut.toLowerCase() === key)
    if (tool) {
      hidden.value = false
      inspection.panel = toggleTool(inspection.panel, tool)
      event.preventDefault()
      return
    }
    if (key === 'b') {
      hidden.value = false
      seekFlight(inspection.utcMs)
      inspection.appearanceSlot = inspection.appearanceSlot === 'A' ? 'B' : 'A'
      event.preventDefault()
      return
    }
    const model = (['empirical', 'classical', 'thermal', 'experiment'] as const)[Number(key) - 1]
    if (model) {
      if (!inspection.unsupportedReason(model)) inspection.activate(model)
      event.preventDefault()
      return
    }
    if (key === 'v' || key === 'g' || key === 'm') return
    if (key === 'r' || key === 'c' || key === 'p' || key === 'j' || key === 'l') {
      if (key === 'r') frameFlight()
      else if (key === 'c') {
        if (inspection.canCompare) inspection.compare = !inspection.compare
      } else if (key === 'p') jumpPeak()
      else
        skip(
          (key === 'j' ? -1 : 1) *
            (event.altKey ? 1 : event.shiftKey ? 100 : inspection.flightStep),
        )
      event.preventDefault()
      return
    }
  }
  const angle = (event.shiftKey ? 15 : 5) * Math.min(1, view.fov / wideFov)
  if (key.startsWith('arrow') || ['-', '+', '='].includes(key)) userNavigation()
  if (key.startsWith('arrow')) inspection.follow = false
  switch (key) {
    case 'arrowleft':
      turn(view, -angle, 0)
      break
    case 'arrowright':
      turn(view, angle, 0)
      break
    case 'arrowup':
      turn(view, 0, angle)
      break
    case 'arrowdown':
      turn(view, 0, -angle)
      break
    case '-':
      stepZoom(view, 3, cameraMinimum.value)
      break
    case '+':
    case '=':
      stepZoom(view, -3, cameraMinimum.value)
      break
    case ' ':
      if (!inspection.inspecting || !inspection.activeBlocked) playing.value = !playing.value
      break
    case 'i':
      hidden.value = false
      instant()
      break
    case 'j':
      skip(-10)
      break
    case 'l':
      skip(10)
      break
    case 'r':
      resetView()
      break
    case 'm':
      hidden.value = false
      showSettings()
      break
    case 'g':
      if (snapshot.value) entriesEnabled.value = !entriesEnabled.value
      break
    case 'v':
      if (snapshot.value) inspection.flightsEnabled = !inspection.flightsEnabled
      break
    case 't':
      if (inspection.flightsEnabled) inspection.paths = !inspection.paths
      break
    case 'f':
      void toggleFullscreen()
      break
    case 'h':
      if (hidden.value) hidden.value = false
      else hideControls()
      break
    case 'escape':
      if (hidden.value) hidden.value = false
      else if (inspection.panel) inspection.panel = null
      else if (inspection.recoveryMode) leaveRecovery()
      else if (inspection.trainMode) leaveTrain()
      else if (inspection.inspecting) exitFlight('return')
      else if (example.value) leave()
      break
    case '?':
      showHelp()
      break
    default:
      return
  }
  event.preventDefault()
}

onMounted(() => {
  document.addEventListener('fullscreenchange', syncFullscreen)
  window.addEventListener('keydown', handleShortcut)
})
onBeforeUnmount(() => {
  clearTimeout(demoTimer)
  clearTimeout(messageTimer)
  document.removeEventListener('fullscreenchange', syncFullscreen)
  window.removeEventListener('keydown', handleShortcut)
})
function startPan() {
  inspection.follow = false
  userNavigation()
}
</script>

<template>
  <main
    aria-label="Emberwane meteor shower simulator"
    @pointerdown.capture="interact"
    @wheel.capture.passive="!$event.ctrlKey && !$event.metaKey && interact()"
  >
    <canvas
      ref="canvas"
      :key="canvasKey"
      aria-label="Night sky"
      :data-milky-way="galaxyStatus"
      :aria-busy="preparation === 'waiting'"
      :tabindex="hidden ? 0 : undefined"
      :aria-description="hidden ? 'Tap the sky or press Escape to restore controls.' : undefined"
      @pointerdown="startPan"
      @wheel.passive="!$event.ctrlKey && !$event.metaKey && userNavigation()"
      v-on="gestures"
    ></canvas>
    <CelestialOverlay v-if="!hidden && nav.overlay" :frame="nav.overlay" />
    <div v-show="!hidden"><RadiantStudy /></div>
    <div
      v-if="ready"
      v-show="!hidden && !relationship.active"
      class="hud"
      :class="{
        'bright-sky': optics && optics.zenith.skyMag < 12,
        inspecting: inspection.inspecting,
        training: inspection.trainMode,
      }"
    >
      <CelestialSelection
        v-if="snapshot && !inspection.inspecting"
        :covered="(compact || narrowSky) && (skyExpanded || entriesExpanded)"
      />
      <MoreActions ref="more" />
      <header ref="header" role="region" tabindex="-1" :aria-label="workspace">
        <CompassStrip
          v-if="!inspection.inspecting && !(compact && snapshot)"
          :azimuth="view.azimuth"
        />
        <ExploreSky
          :map="!!snapshot"
          :flights="inspection.flightsEnabled"
          :inspecting="inspection.inspecting"
          :example="example"
          :status="exampleStatus"
          :error="exampleError"
          :physics-phase="inspection.calculationPhase"
          :sky-phase="preparation === 'waiting' ? skyTiming : 'idle'"
          @restart="(which) => (which === 'physics' ? inspection.restartCalculation() : retrySky())"
          @settings="showSettings"
          @open="openExplore"
          @close="holdExplore(false)"
          @launch="launch"
          @leave="leave"
          @retry="retryExample"
        />
        <div v-if="inspection.inspecting || example" class="exits">
          <Teleport defer to="#more-exits" :disabled="!compact">
            <button
              v-if="example && exampleStatus === 'ready'"
              :class="{ glass: !compact }"
              aria-label="Leave example"
              title="Restore the previous observation and experiment"
              @click="leave"
            >
              <LogOut :size="17" /><span>Leave example</span>
            </button>
          </Teleport>
          <template v-if="inspection.inspecting">
            <Teleport defer to="#more-exits" :disabled="!compact || !inStudy">
              <button
                :class="{ glass: !compact || !inStudy }"
                aria-label="Return to observation"
                aria-describedby="return-hint"
                :title="shortcut('Restore original observation', 'I')"
                @click="exitFlight('return')"
              >
                <ArrowLeft :size="17" /><span>{{
                  compact && inStudy ? 'Return to observation' : 'Return'
                }}</span>
              </button>
            </Teleport>
            <Teleport defer to="#more-exits" :disabled="!compact">
              <button
                :class="{ glass: !compact }"
                aria-label="Continue from here"
                aria-describedby="continue-hint"
                title="Keep this time and direction, paused"
                @click="exitFlight('continue')"
              >
                <ArrowRightFromLine :size="17" /><span>Continue from here</span>
              </button>
            </Teleport>
            <span hidden id="return-hint"
              >Restore the observation, camera, time and playback from before inspection.</span
            >
            <span hidden id="continue-hint"
              >Keep this time, direction and conditions, paused at the original zoom.</span
            >
            <button
              v-if="inStudy"
              class="glass back"
              aria-label="Back to flight"
              @click="inspection.recoveryMode ? leaveRecovery() : toggleTrain()"
            >
              <Orbit :size="17" /><span>{{ compact ? 'Back to flight' : 'Flight' }}</span>
            </button>
          </template>
        </div>
        <FlightTools
          v-if="inspection.inspecting && !inspection.trainMode && !inspection.recoveryMode"
          :inspection="inspection"
        />
        <div class="tools">
          <button
            v-if="inspection.inspecting"
            class="glass"
            aria-label="Observing conditions"
            title="Observing conditions"
            :aria-pressed="inspection.panel === 'conditions'"
            :class="{ active: inspection.panel === 'conditions' }"
            @click="inspection.panel = inspection.panel === 'conditions' ? null : 'conditions'"
          >
            <SlidersHorizontal />
          </button>
          <button
            v-else
            class="glass"
            :class="{ active: snapshot }"
            :title="shortcut('Sky map', 'M')"
            aria-label="Sky map settings"
            aria-haspopup="dialog"
            @click="showSettings"
          >
            <Telescope />
          </button>
          <button
            v-if="compact"
            class="glass more"
            aria-label="More"
            aria-haspopup="dialog"
            @click="showMore"
          >
            <Ellipsis :size="18" /> More
          </button>
          <Teleport defer to="#more-display" :disabled="!compact">
            <button
              :class="{ glass: !compact }"
              :title="shortcut('Controls', '?')"
              aria-label="Help"
              @click="showHelp"
            >
              <QuestionMark /><span v-if="compact">Help</span>
            </button>
            <button
              :class="{ glass: !compact }"
              :title="shortcut('Hide controls', 'H') + ' · Click sky to restore'"
              aria-label="Hide controls"
              @click="hideControls"
            >
              <EyeOff /><span v-if="compact">Hide controls</span>
            </button>
            <button
              v-if="supportsFullscreen"
              :class="{ glass: !compact }"
              :title="shortcut(fullscreen ? 'Exit fullscreen' : 'Fullscreen', 'F')"
              :aria-label="fullscreen ? 'Exit fullscreen' : 'Fullscreen'"
              @click="toggleFullscreen"
            >
              <Minimize v-if="fullscreen" />
              <Maximize v-else />
              <span v-if="compact">{{ fullscreen ? 'Exit fullscreen' : 'Fullscreen' }}</span>
            </button>
          </Teleport>
        </div>
        <p v-if="fullscreenNotice" role="status" class="fullscreen-notice ui-panel">
          {{ fullscreenNotice }}
        </p>
      </header>
      <ObservationHint
        v-if="showHint"
        :key="hintRevision"
        :meteor="featured"
        :phase="featured ? hint : 'camera'"
        @dismiss="dismissHint"
        @replay="replayFeatured"
        @inspect="inspectFeatured"
      />
      <svg
        v-if="
          snapshot &&
          inspection.flightsEnabled &&
          inspection.paths &&
          !(inspection.inspecting && inspection.showComponents && inspection.active?.system)
        "
        class="paths"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-label="Projected luminous paths"
      >
        <g v-for="guide in inspection.guides" :key="guide.id" :class="{ focus: guide.selected }">
          <path :d="guide.path" vector-effect="non-scaling-stroke" />
          <template v-if="guide.selected">
            <path
              v-for="(point, i) in [guide.begin, guide.end].filter((p) => p !== null)"
              :key="i"
              :d="'M' + point.x + ',' + point.y + 'h0'"
              class="endpoint"
              vector-effect="non-scaling-stroke"
            />
          </template>
        </g>
      </svg>
      <div v-show="!inspection.inspecting" :key="observationRevision">
        <SkyPanel
          v-if="snapshot && optics"
          :visible="!inspection.inspecting && !hidden"
          v-model:expanded="skyExpanded"
          :example="!!example"
          :can-return-to-demo="startInDemo"
          v-model:conditions="conditions"
          :optics="optics"
          v-model:entries="entriesEnabled"
          v-model:flights="inspection.flightsEnabled"
          v-model:enhanced="inspection.enhanced"
          v-model:spectral="inspection.skySpectral"
          v-model:sky-optics="inspection.skyOptics"
          v-model:paths="inspection.paths"
          :sky="snapshot"
          :marker="
            !nav.classicMarker ||
            (isSkyOnlyExample(example) && !entriesEnabled && !inspection.flightsEnabled)
              ? null
              : marker
          "
          :view="view"
          @center="centerRadiant"
          @look="look"
          @demo="returnToDemo"
        />
        <EntryPanel
          v-if="snapshot && entryWindow && optics && terrain"
          :optics="optics"
          :conditions="conditions"
          :fast="navigating || (playing && rate > 60)"
          v-model:seed="seed"
          v-model:minimum-mg="minimumMg"
          :window-data="entryWindow"
          :points="points"
          :inspection="inspection"
          :selected="inspection.selected"
          :entries-enabled="entriesEnabled"
          v-model:all-sky="allSky"
          v-model:expanded="entriesExpanded"
          @sighting="inspectSighting"
          @pause="playing = false"
          :recent="!!lastViewed"
          :featured="featured"
          @replay="replayFeatured"
          @inspect-featured="inspectFeatured"
          @instant="instant"
          @select="inspectEntry"
          @dismiss="inspection.dismiss()"
          :can-restore="canRestore"
          @restore="restoreExperiment"
          @skip="skip"
        />

        <footer v-if="!inspection.inspecting">
          <div class="bearing">
            <button aria-label="Reset view" :title="shortcut('Reset view', 'R')" @click="resetView">
              <Crosshair />
            </button>
            <span>AZ</span>
            <output aria-live="off" data-testid="azimuth" aria-label="Azimuth"
              >{{ String(wrap(Math.round(view.azimuth))).padStart(3, '0') }}°</output
            >
            <span class="divider"></span>
            <span>ALT</span>
            <output aria-live="off" data-testid="altitude" aria-label="Altitude"
              >{{ Math.round(view.altitude) }}°</output
            >
          </div>
          <TransportBar
            :numerical="numerical"
            v-model:playing="playing"
            v-model:rate="rate"
            :seconds="seconds"
            :utc-ms="snapshot?.utcMs ?? null"
            @skip="skip"
          />
          <label class="fov" title="Vertical field of view">
            <span>FOV</span>
            <input
              v-model.number="view.fov"
              type="range"
              aria-label="Field of view"
              :min="cameraMinimum"
              :max="maxFov"
              :step="view.fov < 10 ? 0.1 : 1"
              :aria-valuetext="fieldOfView + ' degrees'"
              :style="{
                '--level': ((view.fov - cameraMinimum) / (maxFov - cameraMinimum)) * 100 + '%',
              }"
            />
            <output aria-live="off">{{ fieldOfView }}°</output>
          </label>
        </footer>
      </div>
      <RecoveryInspector
        v-if="
          RecoveryInspector && inspection.recoveryMode && inspection.thermal && optics && terrain
        "
        :terrain="terrain"
        :inspection="inspection"
        :study="recovery"
        :optics="optics"
        :view="view"
        v-model:playing="playing"
        v-model:rate="rate"
        v-model:conditions="conditions"
        @seek="seekFlight"
        @look="look"
        @switch="switchObserver"
        @reset="resetStudy"
      />
      <TrainInspector
        v-else-if="TrainInspector && inspection.trainMode && inspection.trainRecord && optics"
        :inspection="inspection"
        :record="inspection.trainRecord"
        :optics="optics"
        :view="view"
        v-model:playing="playing"
        v-model:rate="rate"
        v-model:conditions="conditions"
        @seek="seekFlight"
        @frame="frameFlight"
        @look="look"
        @remove="leaveTrain(true)"
      />
      <FlightInspector
        v-else-if="
          FlightInspector &&
          !inStudy &&
          inspection.inspecting &&
          inspection.selected &&
          optics &&
          terrain
        "
        :inspection="inspection"
        :entry="inspection.selected"
        :optics="optics"
        :terrain="terrain"
        :view="view"
        v-model:playing="playing"
        v-model:rate="rate"
        v-model:conditions="conditions"
        @frame="frameFlight"
        @center="centerMeteor"
        @peak="jumpPeak"
        @train="beginTrain"
        :comparing-landscapes="example === 'landscapes'"
        :guided-fireball="example === 'fireball'"
        :restoration-feedback="restorationFeedback"
        :can-restore="canRestore"
        @restore="restoreExperiment"
        @recovery="beginRecovery"
        @look="look"
        @seek="seekFlight"
        @select="(e: Entry) => inspectEntry(e, true)"
      >
        <template v-if="allSky && entryWindow && inspection.selectedFlight" #navigation>
          <SkyTimeline
            :site="optics.sky.site"
            :conditions="conditions"
            :selected="inspection.selectedFlight"
            :model="inspection.skyModel"
            :profile="inspection.profile"
            :structure="inspection.structure"
            :revision="inspection.navigationRevision"
            :minimum-mg="minimumMg"
            :seed="seed"
            :window-data="entryWindow"
            :fast="false"
            @inspect="(s, t) => inspectEntry(s.flight.entry, true, t)"
            @skip="skip"
          />
        </template>
      </FlightInspector>
    </div>
    <LandscapeTransition :hidden="hidden" :graphics-ready="graphics.stage === 'ready'" />
    <ConfirmChange :prompt="confirmation" @resolve="resolveConfirmation" />
    <SkyStatus
      v-if="
        ready &&
        graphics.stage === 'ready' &&
        exampleStatus !== 'loading' &&
        exampleStatus !== 'failed'
      "
      :model="inspection.skyModel"
      :preparation="preparation"
      :issue="skyFailure"
      :timing="skyTiming"
      :navigating="navigating"
      :hidden="hidden"
      :message="message || galaxyNotice"
      :inspecting="inspection.inspecting"
      :show-waiting="!inspection.trainMode || playing"
      @retry="restartSky"
    />
    <ObservationDialog
      ref="settings"
      :has-observation="!!snapshot"
      :current-utc-ms="snapshot?.utcMs"
      :example="!!example"
      :has-saved-work="setupHasSavedWork"
      @apply="configure"
      @dismiss="holdSettings(false)"
    />
    <ObserverHelp
      ref="help"
      :featured="!!featured"
      :current-view="currentView"
      :inspection="inspection"
      :map="!!snapshot"
      :example="example"
    />
    <SkyInterruption
      :ready="ready"
      :graphics="graphics"
      :graphics-phase="graphicsPhase"
      :terrain-pending="terrainStatus === 'pending'"
      :terrain-phase="terrainPhase"
      :terrain-failed="terrainStatus === 'failed'"
      :workspace="loadingWorkspace"
      :workspace-phase="workspacePhase"
      :guided="exampleStatus === 'loading'"
      @retry-graphics="retryGraphics"
      @retry-terrain="retryTerrain"
      @cancel-terrain="cancelTerrain"
      @retry-workspace="retryWorkspace"
      @leave-workspace="leaveWorkspace"
    />
  </main>
</template>

<style scoped>
.fullscreen-notice {
  position: absolute;
  right: 0;
  top: calc(100% + var(--space-2));
  max-width: min(100%, 310px);
  padding: var(--space-3);
  font-size: var(--size-note);
  pointer-events: none;
}
header {
  gap: var(--space-2);
  justify-content: space-between;
}
.tools {
  margin-left: auto;
}
.exits {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}
.exits button {
  display: flex;
  align-items: center;
  gap: 6px;
  height: var(--icon-size);
  padding: 0 var(--space-3);
  border-radius: 999px;
  font-size: var(--size-body);
  white-space: nowrap;
}
.exits button:hover {
  border-color: var(--action);
}
.exits button[aria-label='Leave example'] {
  color: var(--action-hover);
}
.inspecting header {
  left: var(--edge);
  right: var(--edge);
  padding-top: max(10px, env(safe-area-inset-top));
  z-index: 3;
  --icon-size: 36px;
}
.inspecting .explore {
  position: absolute;
}
.inspecting .tools {
  gap: var(--space-2);
}
.inspecting .tools button {
  border-color: var(--line-strong);
}
@media (min-width: 761px) and (max-width: 1259px) {
  .inspecting .exits button {
    padding-inline: var(--space-2);
    font-size: var(--size-note);
  }
  .inspecting .exits button svg {
    display: none;
  }
}
@media (max-width: 1119px) and (min-width: 761px) {
  .exits button {
    padding-inline: var(--space-2);
  }
  header:has(.exits) .compass {
    display: none;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .hud header {
    --icon-size: var(--target);
    left: max(12px, env(safe-area-inset-left));
    right: max(12px, env(safe-area-inset-right));
    padding-top: calc(6px + env(safe-area-inset-top));
    gap: var(--space-1);
  }
  .exits:empty {
    display: none;
  }
  .inspecting .tools,
  .tools {
    gap: var(--space-1);
    margin-left: 0;
  }
  .tools .more {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: auto;
    padding-inline: var(--space-3);
    border-radius: 999px;
    gap: var(--space-1);
    font-size: var(--size-body);
  }
  .tools .more svg {
    width: 18px;
    height: 18px;
  }
}
@media (max-width: 360px) {
  .hud header {
    left: max(8px, env(safe-area-inset-left));
    right: max(8px, env(safe-area-inset-right));
  }
  .tools .more,
  .exits button {
    padding-inline: var(--space-2);
  }
}
.paths {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.paths path {
  stroke: #9eece280;
  stroke-width: 1;
  stroke-dasharray: 4 5;
  fill: none;
}
.paths .focus path {
  stroke: #d5e2ff61;
  stroke-width: 1;
  stroke-dasharray: none;
}
.paths .focus .endpoint {
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: none;
}
.training .paths .focus path {
  stroke: #dddfee95;
  stroke-dasharray: 5 6;
}
</style>
