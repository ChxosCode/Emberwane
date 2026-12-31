<script setup lang="ts">
import { observationContext } from './observer/savedObservationContext'
import { research } from './exploration/research'
import MeteorActivity from './components/MeteorActivity.vue'
import { authoredLabel } from './observer/authoredSky'
import { meteorActionsKey } from './observer/meteorActions'
import MeteorHost from './components/MeteorHost.vue'
import ScenarioHost from './components/ScenarioHost.vue'
import { eventFramesKey } from './observer/eventFrames'
import { provideCarbonWorkspace, type CarbonPage } from './observer/carbonWorkspace'
import { resolveTime } from './scenarios/time'
import { composeKey, type CompositionRequest } from './observer/compositionAccess'
import CelestialOverlay from './components/CelestialOverlay.vue'
import CameraPanel from './components/CameraPanel.vue'
import { cameraTurnStep } from './observer/cameraControls'
import RadiantStudy from './components/RadiantStudy.vue'
import CelestialSelection from './components/CelestialSelection.vue'
import SkyInterruption from './components/SkyInterruption.vue'
import { useWorkspaceModules } from './observer/useWorkspaceModules'
import { useAutomaticCheckpoints } from './observer/useAutomaticCheckpoints'
import { useScenarioLibrary } from './observer/useScenarioLibrary'
import { sameSettings, useFeedback } from './observer/workProtection'
import LandscapeTransition from './components/LandscapeTransition.vue'
import { landscapes } from './landscapes/registry'
import ConfirmChange from './components/ConfirmChange.vue'
import WorkspaceExits from './components/WorkspaceExits.vue'
import { destinations, restoreRoute, returnsAtStudyCursor, type Exit } from './observer/navigation'
import { provideNavigationSurfaces } from './observer/navigationSurfaces'
import UtilityShelf from './components/UtilityShelf.vue'
import { provideActionLayout } from './observer/compactLayout'
import { availableFocusTarget, useCompactPanel } from './observer/usePanelFocus'
import { timelineIncrement } from './observer/timelineSteps'
import {
  modelKeys,
  provideShortcuts,
  repeatableShortcut,
  shortcutKey,
  shortcutTitle,
  nativeKey,
} from './observer/shortcuts'
import { describeSky, describeView } from './observer/viewSummary'
import type { FlightEditor } from './observer/workspaceCapture'
import type { SnapshotReader, ViewSnapshot } from './observer/readingSummary'
import SkyStatus from './components/SkyStatus.vue'
import ExploreSky from './components/ExploreSky.vue'
import VisitDock from './components/discovery/VisitDock.vue'
import { provideGuide } from './opportunities/guide'
import ObservationHint from './components/ObservationHint.vue'
import { createOpeningHints, type OpeningHint } from './observer/openingHints'
import { graphPreferences } from './observer/graphVisit'
import { flightLayout } from './observer/flightLayout'
import { summarySelection } from './observer/summaryReadings'
import ObserverHelp from './components/ObserverHelp.vue'
import { fireballCommand, flightTools, toggleTool } from './observer/flightTools'
import {
  cometExamples,
  examples,
  exampleHomeView,
  exampleView,
  isSkyOnlyExample,
  type ExampleId,
  type FeaturedMeteor,
  type ObservationStart,
} from './observer/examples'
import { cometCatalog, cometName, type CometId } from './astronomy/comets'
import type { CometAim } from './observer/cometSuggestion'
import type { Entry } from './simulation/arrivals'
import type { ObservationSetup } from './observer/observationSetup'
import {
  computed,
  defineAsyncComponent,
  nextTick,
  provide,
  reactive,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import SkyTimeline from './components/SkyTimeline.vue'
import {
  Ellipsis,
  SlidersHorizontal,
  Save,
  Share2,
  Eye,
  Check,
  BookmarkPlus,
  EyeOff,
  NotebookText,
  Move,
  Maximize,
  Minimize,
  QuestionMark,
  ScanEye,
} from '@lucide/vue'
import CarbonHeader from './components/carbon/CarbonHeader.vue'
import NotificationCenter, { type NoticeIssue } from './components/carbon/NotificationCenter.vue'
import { useIdleControls } from './components/carbon/idleControls'
import type { PrimaryDestination } from './components/carbon/EssentialsRail.vue'
import type { Travel, Destination as GeographicDestination } from './exploration/places'
import DaylightTimeline from './components/DaylightTimeline.vue'
import LocationExplorer from './components/LocationExplorer.vue'
import ObservationDialog from './components/ObservationDialog.vue'
import SkyPanel from './components/SkyPanel.vue'
import SkyFinder from './components/SkyFinder.vue'
import type { Destination } from './components/carbon/skySearch'
import type { SkyChoice } from './observer/useCelestial'
import EntryPanel from './components/EntryPanel.vue'
import CarbonFooter from './components/carbon/CarbonFooter.vue'
import { skyGestures } from './observer/gestures'
import CloudPlacement from './components/CloudPlacement.vue'
import { useObserver } from './observer/useObserver'
import { provideFirstMeteor } from './observer/firstMeteor'
import {
  type View,
  initialView,
  minFov,
  minInspectionFov,
  wideFov,
  turn,
  stepZoom,
} from './observer/view'

const props = defineProps<{ start?: ObservationStart; manualCheckpoints?: boolean }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const transport = useTemplateRef('transport')
const LunarVisitDock = defineAsyncComponent(
  () => import('./components/discovery/LunarVisitDock.vue'),
)
const celestialCard = useTemplateRef('celestialCard')
const lunarDock = useTemplateRef<{ focusRate: () => void }>('lunarDock')
const settings = ref<InstanceType<typeof ObservationDialog> | null>(null)
const hidden = ref(false)
const shortcuts = provideShortcuts()
const surfaces = provideNavigationSurfaces()
const shortcut = (label: string, key: string) => shortcutTitle(label, key, shortcuts.value)
const { compact, studyHeader, short, narrowRail, rail: sideLayout } = provideActionLayout()
const readingInFront = computed(
  () => compact.value && !!utilities.value?.hasReading && !inspection.inspecting,
)
const narrowSky = useCompactPanel('(max-width:1060px)')
const utilities = useTemplateRef<InstanceType<typeof UtilityShelf>>('utilities')
const moreButton = ref<HTMLButtonElement | null>(null)
const hud = useTemplateRef<HTMLElement>('hud')
const startInDemo = new URLSearchParams(window.location.search).has('demo')
// Temporary examples leave this camera target intact. A new custom
// observation uses the original northward reference again.
const homeView = ref(
  startInDemo
    ? initialView
    : props.start
      ? (props.start.view ?? initialView)
      : research
        ? exampleView
        : initialView,
)
const skyPanelRef = useTemplateRef<InstanceType<typeof SkyPanel>>('skyPanelRef')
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
const reader = useTemplateRef<
  SnapshotReader & {
    workspaceKind: 'flight' | 'train' | 'recovery'
    toggleFold?(): void
    toggleGraph?(): void
    dismissOverlays?(): boolean
    goPeak?(): void
    readFlightEditor?(): FlightEditor
    restoreFlightEditor?(editor: FlightEditor): void
  }
>('reader')
const observer = useObserver(canvas, startInDemo, props.start, {
  guided: !research,
  panels: () => ({
    skyExpanded: skyExpanded.value,
    entriesExpanded: entriesExpanded.value,
    returnLocal,
  }),
  flightEditor: () => reader.value?.readFlightEditor?.(),
  mounted: () => reader.value?.workspaceKind ?? 'observation',
  preload: (kind, guided) => preloadWorkspace(kind, guided),
  restoreEditor: (editor) => reader.value?.restoreFlightEditor?.(editor),
  backupPanels() {
    const prior = {
      savedPanels,
      returnLocal,
      sky: skyExpanded.value,
      entries: entriesExpanded.value,
    }
    return () => {
      savedPanels = prior.savedPanels
      returnLocal = prior.returnLocal
      skyExpanded.value = prior.sky
      entriesExpanded.value = prior.entries
    }
  },
  restorePanels(state) {
    returnLocal = false
    savedPanels = null
    const keepSelectionVisible = (compact.value || narrowSky.value) && !!state?.celestial
    skyExpanded.value = !keepSelectionVisible && !!state?.skyExpanded
    entriesExpanded.value =
      !keepSelectionVisible && !!state?.entriesExpanded && (!compact.value || !skyExpanded.value)
  },
})
provide(meteorActionsKey, observer.authoring)
provideFirstMeteor(observer, {
  practice: (accept) => launch('inspect', accept),
  activity: showActivity,
})
provide(eventFramesKey, observer.thumbnails.request)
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
  holdCamera,
  holdGraphZoom,
  currentTrainSample,
  observationSetup,
  observationRevision,
  scenarioOpening,
  activation,
  captureScenario,
  captureWorkspace,
  restoreWorkspace,
  activateScenario,
  cancelActivation,
  setupDiscardsWork,
  mapPreparation,
  snapshot,
  conditions,
  optics,
  readFlightAssessment,
  terrain,
  scenery,
  marker,
  openMap,
  allSky,
  example,
  opportunity,
  exampleStatus,
  exampleError,
  visitOrigin,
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
  restoreLabel,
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
} = observer
const { travel } = observer
const timePreview = ref<Travel | null>(null)
function previewTravel(value: Travel) {
  timePreview.value = value
  travel.preview(value)
}
watch(
  () => travel.editor,
  async (editor, prior) => {
    if (editor) return
    timePreview.value = null
    await nextTick()
    if (
      !hidden.value &&
      !document.querySelector('dialog[open]') &&
      document.activeElement === document.body
    )
      focusHeader(prior === 'location' ? 'Change location' : 'Change time')
  },
)
const notices = useTemplateRef('notices')
const { feedback: saveMessage, notify: saveAcknowledged } = useFeedback()
function saved(text: string) {
  saveAcknowledged(text)
  notices.value?.record(text)
}
provide(observationContext, observer)
const checkpoints = props.manualCheckpoints
  ? undefined
  : useAutomaticCheckpoints(
      observer,
      () => ({
        sky: skyExpanded.value,
        entries: entriesExpanded.value,
        workspace: reader.value?.workspaceKind,
        editor: reader.value?.readFlightEditor?.(),
      }),
      !research,
    )
const {
  ui: library,
  sync: syncSky,
  explore: discoverWork,
  protect: protectSky,
} = useScenarioLibrary(
  observer,
  saved,
  checkpoints,
  (commit) => rail.protectDrafts(() => commit(rail.dirty.settings)),
  !research,
)
// Keep scenario operations on the mounted component. No route or browser
// global is needed to invoke them from a host.
defineExpose({
  captureScenario,
  captureWorkspace,
  restoreWorkspace,
  activateScenario,
  cancelActivation,
})
provide(fireballCommand, tryFireball)
watch(observationRevision, () => {
  nav.query = ''
  // A guided composition still owns a parked observation and panel layout.
  if (!scenarioOpening.value || visitOrigin.value) return
  savedPanels = null
  returnLocal = false
})

const {
  MeteorReplay,
  FlightInspector,
  TrainInspector,
  RecoveryInspector,
  pending: loadingWorkspace,
  phase: workspacePhase,
  retry: retryWorkspace,
  preload: preloadWorkspace,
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
const guidedReplay = computed(
  () =>
    inspection.inspecting &&
    inspection.replayOnly &&
    !inspection.trainMode &&
    !inspection.recoveryMode,
)
const instruments = computed(() => inspection.inspecting && !guidedReplay.value)
function fromReplay(action: () => void) {
  if (guidedReplay.value) exitFlight('return', () => void nextTick(action))
  else action()
}
const inStudy = computed(() => inspection.trainMode || inspection.recoveryMode)
const returnsHere = computed(() => (inStudy.value ? returnsAtStudyCursor(inspection) : undefined))
const actions = computed(() => destinations(visitOrigin.value, returnsHere.value))
const compactHeader = computed(() => (inStudy.value ? studyHeader.value : compact.value))
// Presentation belongs to the selected meteor. Each workspace keeps its own
// arrangement while an inspector is unmounted. No new scenario fields.
provide(graphPreferences, reactive({ flight: false, train: false, recovery: false }))
const flightDisplay = ref(flightLayout())
const trainDisplay = ref(flightLayout(true))
const recoveryDisplay = ref(flightLayout(true))
function newSelections() {
  return {
    flight: summarySelection('flight'),
    train: summarySelection('train'),
    recovery: summarySelection('recovery'),
  }
}
const selections = ref(newSelections())
watch(
  [() => inspection.inspecting, () => inspection.selected?.id, () => inspection.editorRevision],
  () => {
    Object.assign(flightDisplay.value, flightLayout(!!inspection.panel))
    Object.assign(trainDisplay.value, flightLayout(true))
    Object.assign(recoveryDisplay.value, flightLayout(true))
    selections.value = newSelections()
  },
)

const workspace = computed(() =>
  inspection.recoveryMode
    ? 'Observer recovery'
    : inspection.trainMode
      ? 'Persistent train'
      : inspection.inspecting
        ? guidedReplay.value
          ? 'Meteor replay'
          : 'Flight inspection'
        : 'Observation',
)

// Only the active inspector is mounted. Pull its existing readings on demand
// without loading another workspace or subscribing Help to the frame clock.
const timeHeld = computed(
  () =>
    preparation.value !== 'ready' ||
    !!loadingWorkspace.value ||
    (inspection.recoveryMode && !!recovery.notice),
)
function currentView(cameraHeld = false): ViewSnapshot {
  const reading = observer.currentOptics()
  const { stamp, context } = describeView({
    sky: reading?.clouds ? { ...reading.sky, utcMs: reading.clouds.utcMs } : snapshot.value,
    landscapeName: landscapes[scenery.id].name,
    camera: view,
    playing: playing.value,
    held: timeHeld.value || cameraHeld,
    speed: rate.value,
    elapsed: seconds.value,
    entriesEnabled: entriesEnabled.value,
    referenceAzimuth: conditions.value.azimuthDeg,
    guided: research || instruments.value ? undefined : observer.adjustments.value,
    inspection,
    endMs: inspection.thermal?.endMs ?? null,
    recovery,
  })
  if (snapshot.value) context.push(['Center of view', nav.centerRegion])
  if (snapshot.value && observer.clouds.saved) context.push(['Clouds', observer.clouds.label])
  const aurora = observer.auroraUI
  if (snapshot.value && aurora.config.enabled) {
    const { target, status } = aurora.read()
    context.push([
      'Aurora',
      (aurora.config.placement.kind === 'oval'
        ? 'Simulated Kp ' + aurora.config.kp
        : 'Creative placement') +
        '. ' +
        status +
        (target
          ? ' Strongest region near ' +
            (Math.round(target.azimuthDeg) % 360) +
            '° azimuth and ' +
            Math.round(target.altitudeDeg) +
            '° altitude.'
          : ''),
    ])
  }
  if (inspection.authored.events.length) {
    context.push([
      'Authored meteors',
      String(inspection.authored.events.length) +
        ' in this sky' +
        (!inspection.inspecting && playing.value && rate.value > 1
          ? ' · Hidden during fast playback'
          : ''),
    ])
    if (inspection.applied)
      context.push([
        authoredLabel(inspection.authored, inspection.applied.entry.id),
        inspection.applied.definition.role === 'replacement' ? 'Replacement' : 'Addition',
      ])
  }
  if (restoreLabel.value) {
    const route = restoreRoute(
      inspection,
      entriesEnabled.value,
      inspection.authored.events.length > 0,
    )
    context.push(['Restorable in this tab', restoreLabel.value + '. ' + route + '.'])
  }
  if (
    snapshot.value &&
    !inspection.inspecting &&
    (nav.guides.mode !== 'off' || nav.guides.shower)
  ) {
    context.push(['Sky guides', nav.guides.shower ? 'Shower guide' : nav.guides.mode])
  }
  const sections = inspection.inspecting
    ? (reader.value?.readSnapshot() ?? [])
    : [
        describeSky({
          camera: view,
          center: nav.centerRegion,
          selected: nav.selectedAt(reading),
          sky: snapshot.value,
          optics: reading,
          flights: inspection.flightsEnabled,
          entries: entriesEnabled.value,
        }),
      ]
  let status = ''
  if (preparation.value === 'failed')
    status = 'Sky calculation failed. Time held at the previous sky.'
  else if (preparation.value === 'waiting') status = 'Preparing the sky. Time held.'
  else if (!sections.length) status = 'Preparing measurements. Time held.'
  else if (navigating.value) status = 'Time navigation. Pause to observe meteors.'
  else if (inspection.inspecting && inspection.current !== 'experiment') {
    if (inspection.trialStatus === 'failed')
      status = 'Experiment failed. Readings describe the applied flight.'
    if (inspection.trialStatus === 'calculating')
      status = 'Experiment calculating. Readings describe the applied flight.'
  }
  return { stamp, status, sections, context }
}

const cometTitle = computed(() => cometName(observer.openingComet.value))
const exampleComet = computed(
  () => cometCatalog.find((c) => cometExamples[c.id] === example.value)?.id,
)
const observationName = computed(() => {
  if (opportunity.value) return library.active?.name ?? opportunity.value.title
  if (example.value) return examples[example.value].label
  if (!snapshot.value) return 'Demo shower'
  return (
    library.active?.name ?? library.importedTitle ?? cometTitle.value ?? snapshot.value.shower.name
  )
})
const placeTitle = computed(() =>
  !snapshot.value ||
  example.value ||
  opportunity.value ||
  library.active ||
  library.importedTitle ||
  cometTitle.value
    ? observationName.value
    : travel.place.name,
)
const siteDescription = computed(() =>
  !snapshot.value
    ? 'Fictional sky'
    : visitOrigin.value
      ? travel.place.name + ' · Visit'
      : placeTitle.value !== travel.place.name
        ? travel.place.name
        : landscapes[scenery.id].name,
)

function openTravel(editor: 'time' | 'location', initial?: GeographicDestination) {
  if (!snapshot.value || inspection.inspecting) return
  cancelSearch()
  hidden.value = false
  travel.open(editor, initial)
  if (!travel.editor) {
    message.value =
      'Finish the current change before opening ' +
      (editor === 'time' ? 'the clock.' : 'a location.')
    clearTimeout(messageTimer)
    messageTimer = window.setTimeout(() => {
      message.value = ''
    }, 2600)
  }
}
function chooseDestination(page: PrimaryDestination) {
  if (guidedReplay.value) {
    fromReplay(() => {
      if (page === 'sky') skyPanelRef.value?.openHighlights()
      else chooseDestination(page)
    })
    return
  }
  switch (page) {
    case 'sky':
      if (nav.findOpen || skyPanelRef.value?.folded) skyPanelRef.value?.openHighlights()
      else toggleSky()
      break
    case 'explore':
      return exploreDialog.value?.show()
    case 'find':
      if (nav.findOpen) skyPanelRef.value?.close()
      else skyPanelRef.value?.openFind()
      break
    case 'library':
      return browseSkies()
    case 'settings':
      return showSettings()
  }
}
// Search selection is independent of the celestial camera's own undo.
const foundObject = ref<string | null>(null)
watch([observationRevision, () => nav.selected?.id], ([revision, id], [previous]) => {
  if (revision !== previous || id !== foundObject.value) foundObject.value = null
})
function chooseObject(target: SkyChoice, aim: boolean) {
  skyPanelRef.value?.suspend()
  foundObject.value = target.id
  if (!aim) nav.select(target.id)
  else if (target.canFrame) nav.frame(target.id)
  else nav.center(target.id)
}
function aimAurora() {
  observer.auroraUI.find()
  if (compact.value || narrowSky.value) skyPanelRef.value?.suspend()
}
function returnToResults() {
  foundObject.value = null
  nav.clear()
  skyPanelRef.value?.openFind()
}

function openControl(destination: Destination) {
  switch (destination) {
    case 'settings':
      return showSettings()
    case 'location':
    case 'time':
      return openTravel(destination)
    case 'simulationSeed':
      return showSettings(undefined, 'seed')
    case 'speed':
      return (lunarDock.value ?? transport.value)?.focusRate()
    case 'help':
      return showHelp()
    case 'lastMeteor':
      instant()
      return
    case 'watchAgain':
      if (featured.value) replayFeatured(featured.value)
      return
    case 'replay':
      if (featured.value) (research ? replayFeatured : inspectFeatured)(featured.value)
      return
    case 'camera':
      return showCamera()
    case 'library':
      return browseSkies()
    case 'scenario':
      return compose()
    case 'activity':
      return showActivity()
    default:
      skyPanelRef.value?.openDestination(destination)
  }
}

// When the compact activity report borrows the whole sheet, closing it
// should take the observer back to the control or query that opened it.
let activityReturn: number | null = null
const hasActivity = computed(
  () =>
    !!entryWindow.value &&
    !!(
      (research && (!travel.natural || entryWindow.value.activity)) ||
      travel.season ||
      lastViewed.value ||
      inspection.authored.events.length ||
      restoreLabel.value ||
      inspection.selected ||
      inspection.inspecting
    ),
)
watch(hasActivity, (present) => {
  if (!present && research) entriesExpanded.value = false
})
function openMeteorSettings() {
  activityReturn = null
  entriesExpanded.value = false
  void skyPanelRef.value?.openDestination('meteors')
}
function showActivity() {
  if (research && !hasActivity.value) {
    skyPanelRef.value?.openDestination('meteors')
    return
  }
  if (!research || narrowSky.value || compact.value) {
    activityReturn = skyExpanded.value ? observationRevision.value : null
    skyPanelRef.value?.suspend()
  }
  entriesExpanded.value = true
  void nextTick(() => document.getElementById('entry-heading')?.focus({ preventScroll: true }))
}

function toggleSky() {
  if (skyExpanded.value) skyPanelRef.value?.close()
  else skyPanelRef.value?.openHighlights()
}
function shareSavedSky() {
  cancelSearch()
  syncSky()
  library.shareSaved()
}
function browseSkies() {
  cancelSearch()
  syncSky()
  library.begin('list')
}

function showMore() {
  cancelSearch()
  utilities.value?.show('more', moreButton.value)
}

// Keep an open panel with the focused control when a wide map folds.
// Otherwise prefer the activity panel, including any in-progress search.
watch([compactHeader, compact, short, narrowRail], async ([small], [wasSmall]) => {
  const focused = document.activeElement
  const restore = utilities.value?.beforeReflow(focused)
  if (!small && inspection.inspecting) utilities.value?.closeMore()
  if (small && !wasSmall && skyExpanded.value && entriesExpanded.value) {
    if (focused?.closest('.panel') || (!inspection.flightsEnabled && !entriesEnabled.value))
      entriesExpanded.value = false
    else skyExpanded.value = false
  }
  await nextTick()
  if (hidden.value) return
  restore?.(moreButton.value)
  if (
    small !== wasSmall &&
    focused !== document.body &&
    !document.querySelector('dialog[open]') &&
    (document.activeElement === document.body || !document.activeElement?.getClientRects().length)
  ) {
    focusHeader(small ? 'More' : 'Help')
  }
})
watch(narrowSky, (narrow) => {
  if (narrow && skyExpanded.value && entriesExpanded.value) {
    if (document.activeElement?.closest('.entries-panel')) skyExpanded.value = false
    else entriesExpanded.value = false
  }
})
watch(skyExpanded, (open) => {
  if ((!research || compact.value || narrowSky.value) && open) entriesExpanded.value = false
})
watch(entriesExpanded, (open) => {
  if ((compact.value || narrowSky.value) && open) skyExpanded.value = false
  if (!open && activityReturn !== null) {
    const same = activityReturn === observationRevision.value
    activityReturn = null
    if (same && !inspection.inspecting && !skyExpanded.value && !hidden.value)
      skyPanelRef.value?.resume()
  }
})

function focusFlightTools() {
  const buttons = hud.value?.querySelectorAll<HTMLButtonElement>('.flight-tools > button')
  // A specialist tool can replace the primary controls on a narrow flyout.
  Array.from(buttons ?? [])
    .find(availableFocusTarget)
    ?.focus()
}

function focusHeader(label: string) {
  const selector =
    label === 'Observation settings'
      ? '.observation-title button.settings'
      : 'button[aria-label="' +
        (!inspection.inspecting && ['More', 'Help'].includes(label) ? 'Viewing utilities' : label) +
        '"]'
  const button = Array.from(hud.value?.querySelectorAll<HTMLElement>(selector) ?? []).find(
    availableFocusTarget,
  )
  ;(button ?? hud.value)?.focus({ preventScroll: true })
}

// Disabling the last meteor layer removes the entire entry panel. Respect any
// deliberate move to a new workspace or modal while it is being removed.
watch(
  () => !!entryWindow.value,
  async (present) => {
    if (present || !document.activeElement?.closest('.entries-panel, .entry-point')) return
    await nextTick()
    if (
      !hidden.value &&
      !inspection.inspecting &&
      document.activeElement === document.body &&
      !document.querySelector('dialog[open]')
    )
      focusHeader('Observation settings')
  },
)

watch(
  () => nav.findOpen,
  (open) => {
    if (open) cancelSearch()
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
function focusSkyToolbar() {
  if (relationship.active)
    document
      .querySelector<HTMLButtonElement>('.study-actions button')
      ?.focus({ preventScroll: true })
  else focusHeader(compactHeader.value ? 'More' : 'Hide controls')
}
function restoreSkyFocus(previous: HTMLElement | null) {
  if (previous && availableFocusTarget(previous)) {
    previous.focus({ preventScroll: true })
    return
  }
  if (previous && utilities.value?.focusOnOpen(previous, moreButton.value)) return
  // The expand button is unmounted while the editor is a side rail.
  if (previous?.hasAttribute('data-resize-editor')) {
    const grips = Array.from(document.querySelectorAll<HTMLElement>('[data-resize-editor]')).filter(
      availableFocusTarget,
    )
    const target = grips.find((el) => el.ariaLabel === previous.ariaLabel) ?? grips[0]
    if (target) {
      target.focus({ preventScroll: true })
      return
    }
  }
  focusSkyToolbar()
}
watch(hidden, async (hide) => {
  if (hide) {
    const active = document.activeElement
    hiddenFocus = active instanceof HTMLElement && active !== document.body ? active : null
    await nextTick()
    canvas.value?.focus({ preventScroll: true })
  } else {
    await nextTick()
    if (!document.querySelector('dialog[open]')) restoreSkyFocus(hiddenFocus)
    hiddenFocus = null
  }
})
// A graphics retry can replace the canvas while the interruption owns focus.
watch(
  () => graphics.value.stage,
  async (stage) => {
    if (stage !== 'ready') {
      utilities.value?.reset()
      return
    }
    await nextTick()
    if (document.activeElement !== document.body || document.querySelector('dialog[open]')) return
    if (hidden.value) canvas.value?.focus({ preventScroll: true })
  },
)
watch([workspace, exampleStatus, loadingWorkspace], async ([destination]) => {
  await nextTick()
  if (hidden.value || document.querySelector('dialog[open]') || workspace.value !== destination)
    return
  // A pending guided launch can finish after the workspace switches.
  // Restore focus if the previous workspace or progress dialog lost it.
  if (document.activeElement === document.body || !document.activeElement?.getClientRects().length)
    hud.value?.focus({ preventScroll: true })
})

function visitTitle() {
  return opportunity.value?.title ?? (example.value ? examples[example.value].label : undefined)
}
function launch(id: ExampleId, accept: () => void) {
  const start = () =>
    protectExample(() => {
      accept()
      launchExample(id, () => {
        savedPanels ??= { sky: skyExpanded.value, entries: entriesExpanded.value }
        skyExpanded.value = entriesExpanded.value = false
      })
    }, id)
  if (visitOrigin.value)
    protectSky(start, 'guide', { current: visitTitle(), next: examples[id].label })
  else start()
}
function leave(accept?: () => void) {
  guide.pauseSearch()
  protectSky(
    () =>
      protectExample(() => {
        accept?.()
        leaveExample(finishLeave)
      }),
    'guide',
    { current: visitTitle() },
  )
}
function chooseExit(action: Exit) {
  if (action === 'leave') leave()
  else if (action === 'flight') {
    if (inspection.recoveryMode) leaveRecovery()
    else toggleTrain()
  } else exitFlight(action)
}
function toggleConditions() {
  if (inspection.panel !== 'conditions') inspection.panel = 'conditions'
  else if (!surfaces.reopenTool()) inspection.panel = null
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
const composer = useTemplateRef('composer')
const exploreDialog = useTemplateRef('exploreDialog')
const meteorDialog = useTemplateRef('meteorDialog')
const rail = provideCarbonWorkspace({
  ask: observer.ask,
  get openingMs() {
    const epoch = observationSetup().observation.epochUtcMs
    return scenarioOpening.value ? resolveTime(epoch, scenarioOpening.value.time) : epoch
  },
  get available() {
    return !!snapshot.value && !inspection.inspecting
  },
  heldUtc: observer.authoring.cursor,
  showSky() {
    const selected = rail.selected
    void nextTick(() => {
      if (!snapshot.value || inspection.inspecting || document.querySelector('dialog[open]')) return
      if (selected && observer.authored.value.find(selected))
        skyPanelRef.value?.openMeteor(selected)
      else skyPanelRef.value?.openOverview()
    })
  },
  navigate: navigateWorkspace,
})
function navigateWorkspace(page: CarbonPage) {
  const revision = observationRevision.value
  cancelSearch()
  // Let the previous native dialog restore its opener and release its hold.
  // The next destination takes over in the same turn, before another frame.
  void nextTick(() => {
    if (
      revision !== observationRevision.value ||
      !rail.available ||
      graphics.value.stage !== 'ready'
    )
      return
    switch (page) {
      case 'explore':
        return exploreDialog.value?.show()
      case 'library':
        return browseSkies()
      case 'settings':
        return showSettings()
      case 'scenario':
        return compose()
      case 'edit':
        return compose({ opening: true })
      case 'meteors':
        return meteorDialog.value?.resume()
    }
  })
}
function forgetWorkspace() {
  rail.reset()
  observer.thumbnails.clear()
}
watch(observationRevision, forgetWorkspace, { flush: 'sync' })
function dialogClosed(event: Event) {
  if (
    !(event.target instanceof HTMLDialogElement) ||
    !event.target.classList.contains('carbon-dialog')
  )
    return
  if (graphics.value.stage === 'ready' && !document.querySelector('dialog.carbon-dialog[open]'))
    forgetWorkspace()
}
onMounted(() => document.addEventListener('close', dialogClosed, true))
onBeforeUnmount(() => document.removeEventListener('close', dialogClosed, true))
function compose(request?: CompositionRequest) {
  if (!research && !(request && 'file' in request)) return saveUnderlyingSky()
  cancelSearch()
  syncSky()
  if (!rail.selected) rail.selected = skyPanelRef.value?.compositionMeteor() ?? null
  composer.value?.show(request)
}
provide(composeKey, compose)
const inspectionSaveDescription = computed(() =>
  [library.checkpointIssue || library.checkpointStatus, library.inspectionSaveNote]
    .filter(Boolean)
    .join(' · '),
)
function saveUnderlyingSky() {
  cancelSearch()
  library.begin(library.active ? 'update' : 'create')
}
const guide = provideGuide(observer, {
  show: () => exploreDialog.value?.show(),
  close: () => rail.protectDrafts(() => exploreDialog.value?.close()),
  leave: () => leave(() => exploreDialog.value?.close()),
  notice: (text) => {
    message.value = text
    clearTimeout(messageTimer)
    messageTimer = window.setTimeout(() => {
      message.value = ''
    }, 4500)
  },
  visit: (item, source, play, started) => {
    const start = () =>
      protectExample(() => {
        guide.releasePreview()
        exploreDialog.value?.close()
        observer.launchOpportunity(item, source, play, () => {
          savedPanels ??= { sky: skyExpanded.value, entries: entriesExpanded.value }
          skyExpanded.value = entriesExpanded.value = false
          started()
        })
      })
    if (visitOrigin.value) protectSky(start, 'guide', { current: visitTitle(), next: item.title })
    else rail.protectDrafts(start)
  },
})
watch(
  () =>
    skyExpanded.value ||
    entriesExpanded.value ||
    !!travel.editor ||
    !!library.host ||
    hidden.value ||
    inspection.inspecting,
  (covered) => {
    if (covered && guide.surprising) guide.pauseSearch()
  },
)
const hasVisitControls = computed(
  () =>
    !!opportunity.value &&
    !inspection.inspecting &&
    !skyExpanded.value &&
    !entriesExpanded.value &&
    !travel.editor &&
    !readingInFront.value &&
    !nav.selected &&
    !skyPanelRef.value?.folded,
)
const showLunarClock = computed(
  () => hasVisitControls.value && !!opportunity.value?.eclipse && !guide.folded && !guide.expanded,
)
// While Moon details replaces the dock, let the tracked close-up use the
// space beside or above the card. Free camera movement always takes priority.
watch(
  () =>
    opportunity.value?.eclipse &&
    nav.selected?.id === 'moon' &&
    observer.lunarVisit.following &&
    observer.lunarVisit.close
      ? celestialCard.value?.bounds
      : null,
  (box, previous) => {
    if (showLunarClock.value) return
    const w = innerWidth,
      h = innerHeight
    if (!box?.height || !box.width) {
      if (previous) observer.lunarVisit.setViewport(w, h)
      return
    }
    const offset = box.left + box.width / 2 - w / 2
    if (Math.abs(offset) > 1) {
      observer.lunarVisit.setViewport(
        w,
        h,
        offset < 0 ? { left: box.right + 8 } : { right: w - box.left + 8 },
      )
    } else {
      const below = box.top + box.height / 2 > h / 2
      observer.lunarVisit.setViewport(
        w,
        h,
        below ? { top: 68, bottom: h - box.top + 8 } : { top: box.bottom + 8, bottom: 100 },
      )
    }
  },
  { flush: 'post' },
)
function openExplore() {
  cancelSearch()
  holdExplore(true)
  if (!research && snapshot.value && !inspection.inspecting) guide.open()
  syncSky()
  discoverWork(true)
}
function closeExplore() {
  guide.dismiss()
  discoverWork(false)
  holdExplore(false)
}
function checkWork() {
  library.checkWork()
}
// A successful retry or discard removes its launcher. Don't send keyboard
// users to the document body or steal focus from a new editor or dialog.
watch(
  [() => library.host, () => library.checkpointAction],
  async ([host, action], [prior, oldAction]) => {
    if (
      host ||
      !(
        prior === 'standalone' ||
        (oldAction && !action && document.activeElement?.closest('.sky-status, #more-scenario'))
      )
    )
      return
    await nextTick()
    if (document.activeElement !== document.body || hidden.value) return
    const moreSave = document.querySelector<HTMLButtonElement>('dialog[open] .save-sky')
    if (moreSave) moreSave.focus()
    else if (!document.querySelector('dialog[open]'))
      focusHeader(
        inspection.inspecting ? (compactHeader.value ? 'More' : 'Save underlying sky') : 'Explore',
      )
  },
)
function hideControls() {
  cancelSearch()
  // An open native popover lives in the top layer. Close it before making
  // its trigger inert, so the next Escape restores the sky controls.
  if ('hidePopover' in HTMLElement.prototype)
    document.querySelector<HTMLElement>('.hud :popover-open')?.hidePopover()
  hidden.value = true
}
function showHelp(direct = false, event?: MouseEvent) {
  cancelSearch()
  utilities.value?.show(direct ? 'view' : 'help', event?.currentTarget)
}
function showCamera() {
  cancelSearch()
  utilities.value?.show('camera')
}
function adjustCamera(change: Partial<View>) {
  const turnCamera =
    (change.azimuth !== undefined && change.azimuth !== view.azimuth) ||
    (change.altitude !== undefined && change.altitude !== view.altitude)
  if (!turnCamera && (change.fov === undefined || change.fov === view.fov)) return
  userNavigation()
  if (turnCamera) {
    inspection.follow = false
    nav.centeredRadiant = false
  }
  Object.assign(view, change)
}
function utilityFallback() {
  if (graphics.value.stage !== 'ready' || document.querySelector('dialog[open]')) return
  if (hidden.value) canvas.value?.focus({ preventScroll: true })
  else if (relationship.active)
    document
      .querySelector<HTMLButtonElement>('.study-actions [aria-label="Camera"]')
      ?.focus({ preventScroll: true })
  else focusHeader(compactHeader.value ? 'More' : 'Help')
}
function showSettings(showerId?: string, destination?: 'seed' | CometId) {
  if (!settings.value || settings.value.isOpen()) return
  if (scenery.intent === 'live') scenery.cancel()
  if (!prepareTerrain(() => showSettings(showerId, destination))) return
  cancelSearch()
  holdSettings(true)
  settings.value.show(observationSetup(), scenarioOpening.value, showerId, destination)
}
function configure(setup: ObservationSetup, keepOpening = false, comet?: CometAim) {
  const chosen = keepOpening ? scenarioOpening.value : null
  const apply = () =>
    openMap(
      setup,
      () => {
        savedPanels = null
        returnLocal = false
        homeView.value = initialView
        if (chosen) observer.applyOpening(chosen)
        skyExpanded.value = entriesExpanded.value = false
        settings.value?.dismiss()
      },
      comet,
    )
  // Restarting this same unnamed definition moves the clock and camera.
  // Keep the guard for private drafts, failed writes and experiments.
  const restart =
    !library.active &&
    !library.importedTitle &&
    !observer.links.current.value.openingEdited &&
    !visitOrigin.value &&
    sameSettings(setup, observationSetup())
  protectSky(apply, restart ? 'restart' : 'apply')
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
    (hidden.value ? canvas.value : hud.value)?.focus({ preventScroll: true })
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
    !travel.editor &&
    !entriesEnabled.value &&
    !skyPanelRef.value?.folded &&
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
  hud.value?.focus({ preventScroll: true })
}
watch(ready, (loaded) => {
  if (loaded && demoHint.value)
    demoTimer = window.setTimeout(() => {
      demoHint.value = false
    }, 5500)
})
function interact() {
  demoHint.value = false
}
const cameraMinimum = computed(() =>
  inspection.inspecting ? minInspectionFov : snapshot.value ? minFov : wideFov,
)

const { reset: resetGestures, ...gestures } = skyGestures(
  view,
  (x, y, touch) => {
    if (hidden.value) hidden.value = false
    else pick(x, y, touch)
  },
  () => (relationship.active ? null : inspection.preview),
  () => cameraMinimum.value,
  (intent) => {
    if (intent === 'pan') {
      inspection.follow = false
      if (opportunity.value?.eclipse && !inspection.inspecting) observer.lunarVisit.release()
    }
    userNavigation()
  },
)
const placing = computed(() => !!observer.clouds.aim)
const { enabled: autoHide } = useIdleControls(
  hidden,
  () =>
    !ready.value ||
    !snapshot.value ||
    inspection.inspecting ||
    !!travel.editor ||
    !!skyPanelRef.value?.folded ||
    placing.value ||
    relationship.active ||
    skyExpanded.value ||
    entriesExpanded.value ||
    !!nav.selected ||
    nav.identifying ||
    !!nav.choices.length ||
    !!utilities.value?.hasReading ||
    graphics.value.stage !== 'ready' ||
    exampleStatus.value === 'loading' ||
    !!scenery.pending ||
    preparation.value !== 'ready',
  hideControls,
)
const warnings = computed<NoticeIssue[]>(() => {
  const issues: NoticeIssue[] = []
  if (library.checkpointIssue)
    issues.push({
      id: 'checkpoint',
      message: library.checkpointIssue,
      action: library.checkpointAction,
      resolve: checkWork,
    })
  if (galaxyFallback.value && snapshot.value)
    issues.push({
      id: 'survey',
      message: 'Using the illustrative Milky Way.',
      action: 'Sky display',
      resolve: () => openControl('display'),
    })
  if (scenery.fallback)
    issues.push({
      id: 'landscape-quality',
      message: 'Using a lighter landscape for this device.',
      action: 'Review landscape',
      resolve: () => openControl('landscape'),
    })
  if (scenery.failure)
    issues.push({
      id: 'landscape',
      message: 'Could not load ' + landscapes[scenery.failure].name + '. ' + scenery.failureHint,
      action: 'Retry',
      resolve: scenery.retry,
    })
  if (nav.cometStatus === 'failed')
    issues.push({
      id: 'comet',
      message: 'Comet dust unavailable.',
      action: 'Retry dust',
      resolve: nav.retryComet,
    })
  if (preparation.value === 'failed')
    issues.push({ id: 'sky', message: 'Sky calculation interrupted. Time is held.' })
  return issues
})
watch(
  [
    workspace,
    observationRevision,
    hidden,
    placing,
    () => relationship.active,
    () => inspection.selected?.id,
  ],
  () => utilities.value?.reset(),
)
watch([canvas, workspace, hidden, () => relationship.active, placing], resetGestures)
watch(
  () => observer.clouds.aim,
  async (aim, before) => {
    nav.hidden = !!aim || hidden.value
    if (!aim && before) {
      await nextTick()
      if (graphics.value.stage === 'ready') skyPanelRef.value?.restoreCloudFocus(before.origin)
    }
  },
)

function instant() {
  if (inspection.inspecting) {
    exitFlight('return')
    return
  }
  if (!inspectRecent()) {
    message.value =
      !travel.season && !inspection.authored.events.length
        ? 'No active shower in this observation. Try August or December in Explore.'
        : inspection.flightsEnabled
          ? 'No recent meteor in view. Try Find a meteor in Meteor activity.'
          : 'Turn on meteors in Sky → Meteors first.'
    clearTimeout(messageTimer)
    messageTimer = window.setTimeout(() => {
      message.value = ''
    }, 2600)
  }
}
function look(az: number, alt: number) {
  userNavigation()
  inspection.follow = false
  view.azimuth = az
  view.altitude = alt
}

const defaultView = computed(
  () =>
    opportunity.value?.view ??
    scenarioOpening.value?.view ??
    (example.value ? exampleHomeView(example.value) : homeView.value),
)
const resetDescription = computed(() => {
  const { azimuth, altitude, fov } = defaultView.value
  return (
    'Restore ' +
    azimuth +
    '° azimuth, ' +
    altitude +
    '° altitude and ' +
    fov +
    '° field of view without changing time.'
  )
})
function resetView() {
  if (opportunity.value?.eclipse && !inspection.inspecting) return observer.lunarVisit.reset()
  userNavigation()
  inspection.follow = false
  nav.centeredRadiant = false
  Object.assign(view, defaultView.value)
}

const {
  feedback: fullscreenNotice,
  notify: notifyFullscreen,
  clearFeedback: clearFullscreen,
} = useFeedback()
watch([workspace, hidden], clearFullscreen)
let fullscreenPending = false
function syncFullscreen() {
  const active = !!document.fullscreenElement
  if (fullscreen.value !== active) resetGestures()
  fullscreen.value = active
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

// A held key must not dismiss the next surface after focus moves.
function suppressRepeatedEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && event.repeat && !event.isComposing) {
    event.preventDefault()
    event.stopPropagation()
  }
}
function handleShortcut(event: KeyboardEvent) {
  if (placing.value || travel.editor) return
  if (activation.value === 'preparing') {
    if (event.key === 'Escape') {
      event.preventDefault()
      cancelActivation()
    }
    return
  }
  const key = shortcutKey(event, shortcuts.value, inspection.inspecting)
  if (
    !key ||
    !ready.value ||
    graphics.value.stage !== 'ready' ||
    nativeKey(event.target, key) ||
    document.querySelector('dialog[open]')
  )
    return
  if (event.repeat && !repeatableShortcut(key)) {
    if (key === ' ') event.preventDefault()
    return
  }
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
  if (guidedReplay.value && !relationship.active) {
    if (key === 'p') {
      event.preventDefault()
      reader.value?.goPeak?.()
      return
    }
    if (key === 'n') {
      event.preventDefault()
      hidden.value = false
      chooseDestination('find')
      return
    }
    if (key === 'escape' && !hidden.value && reader.value?.dismissOverlays?.()) {
      event.preventDefault()
      return
    }
    if (['1', '2', '3', '4', 'a', 'b', 'c', 'd', 'e', 'g', 'o', 'm', 'v'].includes(key)) return
    if (key === 't') {
      event.preventDefault()
      inspection.paths = !inspection.paths
      return
    }
  }
  if (!research && !inspection.inspecting && (key === 'g' || (key === 't' && event.shiftKey)))
    return
  if (!inspection.inspecting && snapshot.value && key === 'n') {
    hidden.value = false
    nav.findOpen = true
    event.preventDefault()
    return
  }
  if (!snapshot.value && !inspection.inspecting && key === 'i') return
  if (inspection.inspecting && !relationship.active) {
    if (key === 'g' || key === 'k') {
      hidden.value = false
      if (key === 'g') reader.value?.toggleGraph?.()
      else reader.value?.toggleFold?.()
      event.preventDefault()
      return
    }
    if (inspection.recoveryMode) {
      if (['a', 'd', 'e', 'c', '1', '2', '3', '4', 't', 'm', 'v'].includes(key)) return
      if (['j', 'l', 'b', 'r', 'p', 'o'].includes(key)) {
        if (key === 'o') {
          hidden.value = false
          leaveRecovery()
        } else if (key === 'b') switchObserver(recovery.slot === 'A' ? 'B' : 'A')
        else if (key === 'r') recovery.centerGaze()
        else if (key === 'p') seekFlight(inspection.thermal!.peakMs)
        else
          skip(
            (key === 'j' ? -1 : 1) *
              timelineIncrement('recovery', inspection.recoveryStepMs, event),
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
          skip((key === 'j' ? -1 : 1) * timelineIncrement('train', inspection.trainStepMs, event))
        event.preventDefault()
        return
      }
    }
    const tool =
      !guidedReplay.value && flightTools.find((t) => t.shortcut && t.shortcut.toLowerCase() === key)
    if (tool) {
      hidden.value = false
      const next = toggleTool(inspection.panel, tool)
      if (next || !surfaces.reopenTool()) inspection.panel = next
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
    const model = modelKeys[Number(key) - 1]
    if (model) {
      if (!inspection.unsupportedReason(model)) inspection.activate(model)
      event.preventDefault()
      return
    }
    if (key === 'v' || key === 'm') return
    if (key === 'r' || key === 'c' || key === 'p' || key === 'j' || key === 'l') {
      if (key === 'r') frameFlight()
      else if (key === 'c') {
        if (inspection.canCompare) inspection.compare = !inspection.compare
      } else if (key === 'p') jumpPeak()
      else skip((key === 'j' ? -1 : 1) * timelineIncrement('flight', inspection.flightStep, event))
      event.preventDefault()
      return
    }
  }
  const angle = cameraTurnStep(view.fov, event.shiftKey)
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
      if (hidden.value) {
        hidden.value = false
        // Give the native dialog a visible return target before showModal().
        void nextTick(() => {
          focusHeader('Observation settings')
          showSettings()
        })
      } else showSettings()
      break
    case 'g':
      if (snapshot.value) entriesEnabled.value = !entriesEnabled.value
      break
    case 'v':
      if (snapshot.value) inspection.flightsEnabled = !inspection.flightsEnabled
      break
    case 't':
      if (!inspection.inspecting && !event.shiftKey && snapshot.value) openTravel('time')
      else if (inspection.flightsEnabled) inspection.paths = !inspection.paths
      break
    case 'f':
      void toggleFullscreen()
      break
    case 'h':
      if (hidden.value) hidden.value = false
      else hideControls()
      break
    case 'escape':
      if (utilities.value?.dismissReading()) break
      if (hidden.value) hidden.value = false
      else if (guidedReplay.value) exitFlight('return')
      else if (surfaces.dismiss()) break
      else if (inspection.recoveryMode) leaveRecovery()
      else if (inspection.trainMode) leaveTrain()
      else if (inspection.inspecting) exitFlight('return')
      else if (guide.expanded) guide.expanded = false
      else if (visitOrigin.value) leave()
      break
    case '?':
      showHelp()
      break
    case 's':
      showHelp(true)
      break
    default:
      return
  }
  event.preventDefault()
}

onMounted(() => {
  window.addEventListener('blur', resetGestures)
  window.addEventListener('resize', resetGestures)
  window.addEventListener('pagehide', resetGestures)
  document.addEventListener('visibilitychange', resetGestures)
  document.addEventListener('fullscreenchange', syncFullscreen)
  window.addEventListener('keydown', suppressRepeatedEscape, true)
  window.addEventListener('keydown', handleShortcut)
})
onBeforeUnmount(() => {
  window.removeEventListener('blur', resetGestures)
  window.removeEventListener('resize', resetGestures)
  window.removeEventListener('pagehide', resetGestures)
  document.removeEventListener('visibilitychange', resetGestures)
  clearTimeout(demoTimer)
  clearTimeout(messageTimer)
  document.removeEventListener('fullscreenchange', syncFullscreen)
  window.removeEventListener('keydown', suppressRepeatedEscape, true)
  window.removeEventListener('keydown', handleShortcut)
})
</script>

<template>
  <main
    aria-label="Emberwane · Explore the Sky"
    @pointerdown.capture="interact"
    @wheel.capture.passive="!$event.ctrlKey && !$event.metaKey && interact()"
  >
    <canvas
      ref="canvas"
      :key="canvasKey"
      aria-label="Night sky"
      :data-milky-way="galaxyStatus"
      :aria-busy="preparation === 'waiting' || activation === 'preparing'"
      :inert="placing || activation === 'preparing'"
      :tabindex="hidden ? 0 : undefined"
      :aria-description="
        hidden
          ? 'Tab to Show controls, tap the sky or press Escape to restore controls.'
          : undefined
      "
      v-on="gestures"
    ></canvas>
    <button v-if="hidden" type="button" class="show-controls ui-button" @click="hidden = false">
      Show controls
    </button>
    <CloudPlacement v-if="placing" :clouds="observer.clouds" />
    <CelestialOverlay
      v-if="!placing && !hidden && !travel.editor && (nav.overlay || nav.fieldGuide)"
      :research="research"
      :frame="nav.overlay"
    />
    <div v-show="!hidden"><RadiantStudy @camera="showCamera" /></div>
    <!-- Keep inspector geometry measurable when the sky fills the screen.
         The invisible controls must not take focus, taps or accessibility navigation. -->
    <div
      v-if="ready"
      v-show="!placing && (inspection.inspecting || (!hidden && !relationship.active))"
      :inert="
        placing || hidden || relationship.active || (activation === 'preparing' && !library.host)
      "
      ref="hud"
      role="region"
      tabindex="-1"
      :aria-label="workspace"
      :aria-description="visitOrigin ? 'Leave visit restores ' + visitOrigin.summary : undefined"
      class="hud"
      :class="{
        carbon: !instruments,
        'guided-replay': guidedReplay,
        traveling: !!travel.editor,
        relocating: travel.editor === 'location',
        'carbon-surface flight-hud': instruments,
        'bright-sky': optics && optics.zenith.skyMag < 12,
        'reading-in-front': readingInFront,
        inspecting: instruments,
        training: inspection.trainMode,
      }"
    >
      <button
        v-if="instruments && !inStudy && !flightDisplay.folded && !utilities?.hasReading"
        type="button"
        class="skip-tools ui-button"
        @click="focusFlightTools"
      >
        Skip to flight tools
      </button>
      <CelestialSelection
        ref="celestialCard"
        v-if="snapshot && !inspection.inspecting"
        :active-example="example"
        :covered="nav.findOpen || ((compact || narrowSky) && (skyExpanded || entriesExpanded))"
        :from-find="!!foundObject"
        @results="returnToResults"
        :research="research"
        :last-meteor="!!lastViewed && inspection.flightsEnabled"
        @guide="skyPanelRef?.resume()"
        @last-meteor="instant"
        @visit-comet="launch(cometExamples[$event], () => skyPanelRef?.suspend())"
        @observe-comet="showSettings(undefined, $event)"
      />
      <header>
        <CarbonHeader
          :inspecting="instruments"
          :mapped="!!snapshot"
          :name="placeTitle"
          :description="siteDescription"
          :visiting="!!visitOrigin"
          :origin="visitOrigin?.summary"
          :compact="compact"
          :expanded="!guidedReplay && skyExpanded"
          :finding="!guidedReplay && nav.findOpen"
          @location="fromReplay(() => (snapshot ? openTravel('location') : showSettings()))"
          @choose="chooseDestination"
          @leave="leave()"
        >
          <template #explore>
            <ExploreSky
              ref="exploreDialog"
              :library="library"
              :map="!!snapshot"
              :zone="travel.place.zone"
              :flights="inspection.flightsEnabled"
              :inspecting="instruments"
              :example="example"
              :origin="visitOrigin?.summary ?? ''"
              :status="exampleStatus"
              :error="exampleError"
              :physics-phase="inspection.calculationPhase"
              :sky-phase="preparation === 'waiting' ? skyTiming : 'idle'"
              @restart="
                (which) => (which === 'physics' ? inspection.restartCalculation() : retrySky())
              "
              @settings="showSettings()"
              @aurora="skyPanelRef?.openAurora()"
              @compose="compose()"
              @live="skyPanelRef?.openSection($event)"
              @open="openExplore"
              @close="closeExplore"
              @launch="launch"
              @leave="leave"
              @retry="retryExample"
            />
            <WorkspaceExits
              v-if="instruments"
              :inspecting="instruments"
              :study="inStudy"
              :visiting="!!example && exampleStatus === 'ready'"
              :compact="compactHeader"
              :actions="actions"
              @open="cancelSearch"
              @choose="chooseExit"
            />
            <div v-show="instruments" id="flight-title"></div>
          </template>
          <template #tools>
            <div class="tools">
              <div v-show="instruments" id="flight-commands"></div>
              <button
                v-if="instruments"
                class="glass"
                aria-label="Observing conditions"
                title="Observing conditions"
                :aria-pressed="inspection.panel === 'conditions'"
                :class="{ active: inspection.panel === 'conditions' }"
                @click="toggleConditions"
              >
                <SlidersHorizontal />
              </button>
              <Teleport defer to="#more-scenario" :disabled="!compactHeader">
                <button
                  v-if="!instruments && snapshot && library.canSave"
                  type="button"
                  aria-label="Save observation"
                  :title="saveMessage || 'Save observation'"
                  aria-haspopup="dialog"
                  @click="saveUnderlyingSky"
                >
                  <Check v-if="saveMessage" aria-hidden="true" /><BookmarkPlus
                    v-else
                    aria-hidden="true"
                  /><span v-if="compactHeader">Save observation</span>
                  <span role="status" class="ui-sr-only">{{ saveMessage }}</span>
                </button>
              </Teleport>
              <Teleport defer to="#more-scenario">
                <button
                  v-if="!instruments && library.active"
                  type="button"
                  aria-label="Share saved sky"
                  title="Share saved sky"
                  aria-haspopup="dialog"
                  aria-description="Share the saved version. Save changes first to include your edits."
                  @click="shareSavedSky"
                >
                  <Share2 aria-hidden="true" />Share saved sky
                </button>
              </Teleport>
              <Teleport defer to="#more-scenario" :disabled="instruments && !compactHeader">
                <button
                  v-if="research && snapshot && !inspection.inspecting"
                  type="button"
                  aria-haspopup="dialog"
                  @click="compose()"
                >
                  <NotebookText aria-hidden="true" />Scenario
                </button>
                <button
                  v-if="instruments"
                  type="button"
                  class="save-sky"
                  :class="{ glass: !compactHeader }"
                  :aria-description="inspectionSaveDescription"
                  :title="'Save underlying sky · ' + inspectionSaveDescription"
                  aria-label="Save underlying sky"
                  aria-haspopup="dialog"
                  @click="saveUnderlyingSky"
                >
                  <Save aria-hidden="true" />
                  <span v-if="compactHeader" class="work-label">
                    Save underlying sky
                    <small aria-hidden="true">{{ inspectionSaveDescription }}</small>
                  </span>
                  <span v-if="library.checkpointIssue" class="work-mark" aria-hidden="true">!</span>
                </button>
                <button
                  type="button"
                  v-if="compactHeader && instruments && library.checkpointAction"
                  @click="checkWork"
                >
                  {{ library.canResolve ? 'Resolve conflict' : library.checkpointAction }}
                </button>
              </Teleport>
              <template v-if="!compactHeader">
                <button
                  v-if="inspection.inspecting"
                  type="button"
                  class="glass"
                  aria-label="Camera"
                  aria-haspopup="dialog"
                  title="Camera · Aim and zoom the sky"
                  @click="showCamera"
                >
                  <Move aria-hidden="true" />
                </button>
                <button
                  v-if="!instruments"
                  type="button"
                  class="glass capture-reading"
                  :title="
                    shortcut(
                      utilities?.hasReading ? 'Return to captured reading' : 'Capture current view',
                      'S',
                    )
                  "
                  :aria-label="
                    utilities?.hasReading ? 'Return to captured reading' : 'Capture current view'
                  "
                  :aria-keyshortcuts="shortcuts ? 'S' : undefined"
                  @click="showHelp(true, $event)"
                >
                  <ScanEye aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="glass"
                  v-if="instruments"
                  :title="shortcut('Help', '?')"
                  aria-label="Help"
                  aria-haspopup="dialog"
                  @click="showHelp(false, $event)"
                >
                  <QuestionMark />
                </button>
              </template>
              <NotificationCenter
                :hidden="instruments"
                ref="notices"
                :issues="warnings"
                @quality="fromReplay(() => openControl('cloudQuality'))"
              />
              <Teleport defer to="#more-display" :disabled="!compactHeader">
                <button
                  :class="{ glass: !compactHeader }"
                  :title="shortcut('Hide controls', 'H') + ' · Click sky to restore'"
                  aria-label="Hide controls"
                  @click="hideControls"
                >
                  <EyeOff /><span v-if="compactHeader">Hide controls</span>
                </button>
              </Teleport>
              <Teleport defer to="#more-display" :disabled="instruments && !compactHeader">
                <button
                  v-if="!instruments"
                  type="button"
                  :aria-pressed="autoHide"
                  @click="autoHide = !autoHide"
                  aria-label="Auto-hide controls"
                  aria-description="Hide idle controls after five seconds. Move the pointer or tap to restore."
                >
                  <Eye aria-hidden="true" />Auto-hide controls · {{ autoHide ? 'On' : 'Off' }}
                </button>
                <button
                  v-if="supportsFullscreen"
                  :class="{ glass: !compactHeader }"
                  :title="shortcut(fullscreen ? 'Exit fullscreen' : 'Fullscreen', 'F')"
                  :aria-label="fullscreen ? 'Exit fullscreen' : 'Fullscreen'"
                  @click="toggleFullscreen"
                >
                  <Minimize v-if="fullscreen" />
                  <Maximize v-else />
                  <span v-if="compactHeader || !instruments">{{
                    fullscreen ? 'Exit fullscreen' : 'Fullscreen'
                  }}</span>
                </button>
              </Teleport>
              <button
                v-if="compactHeader || !instruments"
                ref="moreButton"
                class="glass more"
                :aria-label="instruments ? 'More' : 'Viewing utilities'"
                :title="instruments ? 'More' : 'Viewing utilities · Camera, Help and display'"
                aria-haspopup="dialog"
                @click="showMore"
              >
                <Ellipsis :size="18" /><span v-if="instruments">More</span>
              </button>
            </div>
          </template>
        </CarbonHeader>
        <p v-if="fullscreenNotice" role="status" class="fullscreen-notice ui-panel carbon-surface">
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
      <div v-show="!instruments" :key="observationRevision">
        <div v-show="!guidedReplay">
          <SkyPanel
            ref="skyPanelRef"
            :app="observer"
            :title="observationName"
            @settings="showSettings()"
            @activity="showActivity"
            @replay="inspectFeatured"
            @explore="exploreDialog?.show()"
            @travel="openTravel"
            v-if="snapshot && optics"
            :mixed="!!inspection.authored.events.length"
            :composed="
              !!(
                inspection.authored.events.length ||
                observer.auroraUI.saved ||
                observer.clouds.saved ||
                scenarioOpening
              )
            "
            @compose="compose()"
            :visible="!inspection.inspecting && !hidden"
            v-model:expanded="skyExpanded"
            :example="!!visitOrigin"
            :can-return-to-demo="startInDemo"
            :restore-label="restoreLabel"
            v-model:conditions="conditions"
            :optics="optics"
            v-model:entries="entriesEnabled"
            v-model:flights="inspection.flightsEnabled"
            v-model:enhanced="inspection.enhanced"
            v-model:spectral="inspection.skySpectral"
            v-model:sky-optics="inspection.skyOptics"
            v-model:flashes="observer.environmentalFlashes.value"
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
            @demo="protectSky(returnToDemo)"
          >
            <template #find="{ backLabel }">
              <SkyFinder
                :back-label="backLabel"
                :cloud-editing="optics.conditions.atmosphere === 2"
                :featured="!!featured"
                :season="research && !travel.natural ? snapshot.shower.name : travel.season"
                @place="openTravel('location', $event)"
                :opening="!!scenarioOpening"
                @setup="showSettings($event)"
                :clouds="observer.clouds.label"
                :sky="inspection.authored"
                :active="hasActivity && (entriesEnabled || inspection.flightsEnabled)"
                @back="skyPanelRef?.back()"
                @close="skyPanelRef?.close()"
                @object="chooseObject"
                @aim-aurora="aimAurora"
                @control="openControl"
                @meteor="skyPanelRef?.openMeteor($event)"
                @visit="launch($event, () => skyPanelRef?.suspend())"
              />
            </template>
          </SkyPanel>
        </div>
        <CarbonFooter
          ref="transport"
          :replay="guidedReplay"
          :eclipse="showLunarClock"
          :view="view"
          :minimum="cameraMinimum"
          :compact="compact"
          :covered="
            skyExpanded ||
            entriesExpanded ||
            !!skyPanelRef?.folded ||
            (readingInFront && sideLayout)
          "
          :reset-description="resetDescription"
          :numerical="numerical"
          :seconds="seconds"
          :utc-ms="snapshot ? (timePreview?.utcMs ?? travel.utcMs) : null"
          :zone="timePreview?.place.zone ?? travel.place.zone"
          @time="openTravel('time')"
          v-model:playing="playing"
          v-model:rate="rate"
          v-model:fov="view.fov"
          @navigate="userNavigation"
          @reset="resetView"
          @skip="skip"
          @camera="showCamera"
        >
          <template #eclipse>
            <LunarVisitDock
              v-if="showLunarClock && opportunity"
              ref="lunarDock"
              :item="opportunity"
              @details="celestialCard?.showMoonDetails()"
            />
          </template>
          <template #visit>
            <VisitDock v-if="hasVisitControls && !showLunarClock" />
          </template>
        </CarbonFooter>
        <MeteorActivity
          v-if="!research && snapshot && !inspection.inspecting && !showLunarClock"
          :app="observer"
          :available="hasActivity"
          v-model:expanded="entriesExpanded"
          @open="showActivity"
          @explore="exploreDialog?.show(undefined, true)"
          @instant="instant"
          @watch="replayFeatured"
          @settings="openMeteorSettings"
          @restore="restoreExperiment"
        />
        <EntryPanel
          v-if="research && snapshot && entryWindow && optics && terrain && hasActivity"
          :optics="optics"
          :conditions="observer.observing.value"
          :fast="navigating || (playing && rate > 60)"
          :authored-suspended="playing && rate > 1"
          v-model:seed="seed"
          v-model:minimum-mg="minimumMg"
          :window-data="entryWindow"
          :quiet="travel.natural && !travel.season"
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
          :restore-label="restoreLabel"
          @restore="restoreExperiment"
          @skip="skip"
        />
      </div>
      <RecoveryInspector
        ref="reader"
        v-if="
          RecoveryInspector && inspection.recoveryMode && inspection.thermal && optics && terrain
        "
        :terrain="terrain"
        :display="recoveryDisplay"
        :selection="selections.recovery"
        :graph-hidden="hidden || relationship.active || graphics.stage !== 'ready'"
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
        ref="reader"
        :current-train-sample="currentTrainSample"
        v-else-if="TrainInspector && inspection.trainMode && inspection.trainRecord && optics"
        :display="trainDisplay"
        :selection="selections.train"
        :clouds="observer.clouds.label"
        :graph-hidden="hidden || relationship.active || graphics.stage !== 'ready'"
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
      <MeteorReplay
        v-else-if="guidedReplay && MeteorReplay && inspection.selected && optics && terrain"
        ref="reader"
        :key="inspection.editorRevision"
        :inspection="inspection"
        :entry="inspection.selected"
        :read-assessment="readFlightAssessment"
        :optics="optics"
        :terrain="terrain"
        :view="view"
        :graph-hidden="hidden || relationship.active || graphics.stage !== 'ready'"
        :guided-fireball="example === 'fireball'"
        :comparing-landscapes="example === 'landscapes'"
        :example="!!visitOrigin"
        v-model:playing="playing"
        v-model:rate="rate"
        v-model:conditions="conditions"
        @frame="frameFlight"
        @center="centerMeteor"
        @seek="seekFlight"
        @exit="exitFlight"
        @leave="leave()"
      />
      <FlightInspector
        ref="reader"
        v-else-if="
          instruments &&
          FlightInspector &&
          !inStudy &&
          inspection.inspecting &&
          inspection.selected &&
          optics &&
          terrain
        "
        :inspection="inspection"
        :key="inspection.editorRevision"
        :display="flightDisplay"
        :selection="selections.flight"
        :entry="inspection.selected"
        :read-assessment="readFlightAssessment"
        :hold-graph-zoom="holdGraphZoom"
        :graph-hidden="hidden || relationship.active || graphics.stage !== 'ready'"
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
        :restore-label="restoreLabel"
        @restore="restoreExperiment"
        @recovery="beginRecovery"
        @look="look"
        @seek="seekFlight"
        @select="(e: Entry) => inspectEntry(e, true)"
      >
        <template v-if="allSky && entryWindow && inspection.selectedFlight" #navigation>
          <SkyTimeline
            :authored="inspection.authored"
            :site="optics.sky.site"
            :conditions="observer.observing.value"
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
    <template v-if="travel.initial && travel.editor">
      <component
        :is="travel.editor === 'time' ? DaylightTimeline : LocationExplorer"
        :key="travel.editor"
        v-bind="travel.initial"
        :initial="travel.destination"
        :error="travel.error"
        :busy="travel.busy"
        @preview="previewTravel"
        @keep="travel.keep"
        @cancel="travel.cancel"
      />
    </template>
    <div class="sky-feedback" v-show="!travel.editor">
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
        :hidden="hidden || placing"
        :comet-failed="
          !!snapshot &&
          inspection.inspecting &&
          nav.cometStatus === 'failed' &&
          !(nav.selected?.comet && nav.selected.position)
        "
        @retry-comet="nav.retryComet()"
        :message="message || (inspection.inspecting ? galaxyNotice : '')"
        :work-issue="inspection.inspecting ? library.checkpointIssue : ''"
        :work-action="library.checkpointAction"
        @work="checkWork"
        :inspecting="inspection.inspecting"
        :show-waiting="!inspection.trainMode || playing"
        @retry="restartSky"
      />
    </div>
    <MeteorHost ref="meteorDialog" v-if="ready" :inspection="inspection" />
    <ScenarioHost
      v-if="ready"
      ref="composer"
      :app="observer"
      :library="library"
      @settings="showSettings()"
      @aurora="skyPanelRef?.openAurora()"
    />
    <ObservationDialog
      ref="settings"
      :opening-comet="observer.openingComet.value"
      :example-comet="exampleComet"
      :terrain="terrain"
      :saved-name="library.active?.name"
      :has-observation="!!snapshot"
      :clouds="observer.clouds.saved"
      :current-utc-ms="snapshot?.utcMs"
      :example="!!visitOrigin"
      :has-saved-work="setupDiscardsWork"
      :preparation="mapPreparation"
      :meteor-count="observer.authored.value.events.length"
      @cancel-preparation="observer.cancelMap"
      @retry-preparation="observer.retryMap"
      :origin="visitOrigin"
      :playing="playing"
      :featured="!!featured"
      @apply="configure"
      @dismiss="holdSettings(false)"
    />
    <SkyInterruption
      :ready="ready"
      :graphics="graphics"
      :graphics-phase="graphicsPhase"
      :terrain-pending="terrainStatus === 'pending'"
      :terrain-phase="terrainPhase"
      :terrain-failed="terrainStatus === 'failed'"
      :workspace="loadingWorkspace"
      :origin="visitOrigin"
      :workspace-phase="workspacePhase"
      :guided="exampleStatus === 'loading'"
      @retry-graphics="retryGraphics"
      @retry-terrain="retryTerrain"
      @cancel-terrain="cancelTerrain"
      @retry-workspace="retryWorkspace"
      @leave-workspace="leaveWorkspace"
    />
    <!-- Safari 27.2 can omit later dialogs from its accessibility tree
         after More has hosted playback selects. Keep this dialog last.
         Its controls use deferred Teleports so they can mount first. -->
    <UtilityShelf
      v-if="ready"
      ref="utilities"
      :current-view="currentView"
      :playing="playing"
      :held="timeHeld"
      :inspecting="instruments"
      :study="relationship.active"
      :compact="compactHeader"
      @hold="holdCamera"
      @fallback="utilityFallback"
    >
      <template #camera>
        <CameraPanel
          :view="view"
          :minimum="cameraMinimum"
          @adjust="adjustCamera"
          :reset-description="
            inspection.inspecting || relationship.active ? undefined : resetDescription
          "
          @reset="resetView"
        />
      </template>
      <template #help="{ visible }">
        <ObserverHelp
          :out-of-season="!travel.season"
          :visible="visible"
          :featured="!!featured"
          :actions="actions"
          :reset-description="resetDescription"
          :inspection="inspection"
          :map="!!snapshot"
          :example="example"
        />
      </template>
    </UtilityShelf>
  </main>
</template>

<style scoped>
.skip-tools,
.show-controls {
  position: fixed;
  top: var(--top);
  left: max(var(--edge), env(safe-area-inset-left));
  z-index: 2;
  min-height: var(--target);
  background: var(--panel);
}
.skip-tools {
  z-index: 6;
}
.hud:has(.workspace.graph-visit) .skip-tools {
  display: none;
}
.skip-tools:not(:focus-visible),
.show-controls:not(:focus-visible) {
  clip-path: inset(50%);
  pointer-events: none;
}
.save-sky {
  position: relative;
  grid-column: 1 / -1;
}
.work-mark {
  display: grid;
  place-items: center;
  color: var(--accent);
  font-size: var(--size-note);
  font-weight: 600;
  border-radius: 50%;
  width: 17px;
  height: 17px;
  background: var(--panel);
  margin-left: auto;
}
.save-sky.glass .work-mark {
  position: absolute;
  right: -3px;
  bottom: -3px;
  border: 1px solid var(--line-strong);
}
.work-label {
  text-align: left;
}
.work-label small {
  display: block;
  margin-top: 3px;
  color: var(--secondary);
  font-size: var(--size-note);
  overflow-wrap: anywhere;
}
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
.inspecting header {
  left: max(var(--edge), env(safe-area-inset-left));
  right: max(var(--edge), env(safe-area-inset-right));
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
/* Keep the full strip and the save action reachable with expanded text spacing. */
@media (min-width: 1180px) and (max-width: 1559px) {
  .inspecting header,
  .inspecting header .tools {
    gap: var(--space-1);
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
  .tools .more {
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
@media (forced-colors: active) {
  .hud .paths g path {
    forced-color-adjust: none;
    stroke: CanvasText;
    filter: drop-shadow(0 1px 1px Canvas);
  }
}
.hud.traveling
  :deep(
    :is(.entries-panel, .paths, .celestial-card, .entry-point, .marker, .carbon-sky, .sky-folded)
  ) {
  opacity: 0;
}
.hud.relocating :deep(.observation-title) {
  opacity: 0;
}
@media (max-width: 760px), (max-height: 600px) {
  .hud.relocating :deep(:is(footer, .essentials)) {
    opacity: 0;
  }
}
@media (max-height: 480px) {
  .hud.traveling :deep(header) {
    opacity: 0;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .hud.traveling :deep(:is(.bearing, .fov)) {
    visibility: hidden;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .carbon .tools .more {
    padding-inline: 0;
  }
}
</style>
