<script setup lang="ts">
import GraphVisitBar from './GraphVisitBar.vue'
import FlightMass from './FlightMass.vue'
import { useTrialDrafts } from '../observer/workspaceDrafts'
import MeteorActions from './MeteorActions.vue'
import { authoredLabel } from '../observer/authoredSky'
import { useLandscape } from '../observer/useLandscape'
import { toggleLandscapeView } from '../observer/landscape'
import { exampleEntry } from '../observer/examples'
import { sameSettings } from '../observer/workProtection'
import { landscapes } from '../landscapes/registry'
import FlightTools from './FlightTools.vue'
import ScientificSummary from './ScientificSummary.vue'
import type { SummarySelection } from '../observer/summaryReadings'
import { useFlightLayout } from '../observer/useFlightLayout'
import { toggleDock, toggleGraphSize, type FlightLayout } from '../observer/flightLayout'
import { zoomFlight } from '../observer/flightZoom'
import { editorPeakSide } from '../observer/flightReadout'
import { useShortcutTitle, useShortcuts } from '../observer/shortcuts'
import { stepDuration } from '../observer/timelineSteps'
import PanelClose from './PanelClose.vue'
import { decimal, enhancementDetail, magnitude as mag, standalone } from '../observer/measurements'
import { flightVisibility } from '../observer/flightVisibility'
import { flightModelState, flightSnapshot } from '../observer/flightSnapshot'
import { flightToolFor } from '../observer/flightTools'
import { usePanelFocus } from '../observer/usePanelFocus'
import { computed, nextTick, onBeforeUnmount, ref, toRef, useTemplateRef, watch } from 'vue'
import {
  ChevronDown,
  Maximize2,
  Minimize2,
  ChartSpline,
  Eye,
  Wind,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  StepBack,
  StepForward,
  Repeat,
  Focus,
  Scan,
  Route,
  LocateFixed,
  Play,
  Pause,
  Sun,
  ZoomIn,
} from '@lucide/vue'
import type { Entry } from '../simulation/arrivals'
import type { Model } from '../simulation/solutions'
import { flightSubject, flightSource } from '../observer/flightReadings'
import FlightDetection from './FlightDetection.vue'
import { lastHead } from '../observer/breakup'
import BreakupPanel from './BreakupPanel.vue'
import EmissionPanel from './EmissionPanel.vue'
import AppearancePanel from './AppearancePanel.vue'
import { flightObserver, receivedMagnitude } from '../simulation/flights/observer'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { environmentAtPeak, type Sighting } from '../simulation/visibility/sightings'
import type { Conditions, Environment } from '../simulation/visibility/environment'
import { terrainBlocks, type Terrain } from '../observer/terrain'
import { formatMetric, modelColors, modelLabels } from '../observer/plot'
import { cardQuantity, modelInfo } from '../observer/flightModelInfo'
import type { ElementMetric } from '../observer/elementPlot'
import type { FlightInspection, InspectorPanel } from '../observer/useFlightInspection'
import { wrap, type View } from '../observer/view'
import FlightPlot from './FlightPlot.vue'
import FlightCalculationStatus from './FlightCalculationStatus.vue'
import FlightModels from './FlightModels.vue'
import FlightDetails from './FlightDetails.vue'
import MaterialDetails from './MaterialDetails.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import {
  createFlashGraph,
  surfaceMetrics,
  viewDirection,
  type FlashMetric,
} from '../observer/flashPlot'
import ExperimentPanel from './ExperimentPanel.vue'
import RestoreExperiment from './RestoreExperiment.vue'

const shortcut = useShortcutTitle()
const shortcuts = useShortcuts()
const scenery = useLandscape()
const landscapeChoices = {
  'open-prairie': 'Prairie',
  'mountain-valley': 'Valley',
}
const root = useTemplateRef('root')
const props = defineProps<{
  display: FlightLayout
  selection: SummarySelection
  holdGraphZoom: (active: boolean) => void
  graphHidden: boolean
  restoreLabel: string
  comparingLandscapes: boolean
  guidedFireball: boolean
  restorationFeedback: string
  inspection: FlightInspection
  readAssessment: () => Omit<Sighting, 'flight'> | null
  entry: Entry
  optics: Environment
  terrain: Terrain
  view: View
}>()
const emit = defineEmits<{
  restore: []
  recovery: []
  train: []
  seek: [ms: number, play?: boolean]
  frame: []
  center: []
  peak: [model: Model]
  look: [az: number, alt: number]
  select: [entry: Entry]
}>()
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
const conditions = defineModel<Conditions>('conditions', { required: true })
const ui = props.inspection
const display = props.display
const metric = toRef(display, 'metric')
const folded = toRef(display, 'folded')
const graphToggle = useTemplateRef('graphToggle')
function toggleGraph() {
  display.shown = !display.shown
  display.dismissed = !display.shown
  if (
    !display.shown &&
    root.value?.querySelector('.flight-chart')?.contains(document.activeElement)
  )
    graphToggle.value?.focus({ preventScroll: true })
}
function graphElements(name: ElementMetric | null) {
  if (name) ui.chooseElements(name)
  else ui.elementMetric = null
}
const step = computed({
  get: () => ui.flightStep,
  set: (value) => {
    ui.flightStep = value
  },
})
const drawer = useTemplateRef('drawer')
const feedbackTarget = useTemplateRef('modelFeedback')
const railFeedback = useTemplateRef('railFeedback')
const { graph, compact, rail, narrowRail, editing, layout, size, resize, toggleFold, deckHeight } =
  useFlightLayout(ui, display, root, drawer)
// The active result and its recovery actions can change the usable scroll
// area even when the outer editor and timeline have not moved.
watch(
  [deckHeight, () => ui.trialStatus, () => ui.calculationPhase],
  () => {
    const item = document.activeElement
    if (item instanceof HTMLElement && drawer.value?.contains(item) && item !== drawer.value)
      item.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
usePanelFocus(drawer, () => ui.panel, 'Tools')
const breakupPanel = useTemplateRef('breakupPanel')
const trialDrafts = useTrialDrafts()
const massValue = computed(() => {
  const mass = ui.trial?.massMg ?? ui.originalTrial?.massMg
  return mass === undefined ? 'Unavailable' : Number(mass.toPrecision(7)) + ' mg'
})
const massNotice = computed(() => {
  if (ui.trialStatus === 'failed') return 'Trial failed'
  if (ui.trialStatus === 'calculating') return 'Calculating…'
  // The open field already shows the range and last applied value.
  if (trialDrafts.massInvalid) return graph.expanded ? '' : 'Invalid · last applied'
  if (trialDrafts.any) return 'Unapplied edit'
  return ''
})
function showComposition() {
  ui.setEmissionTab('composition')
  ui.panel = 'emission'
}
async function showHistory() {
  ui.panel = 'breakup'
  resize('reopen')
  await nextTick()
  breakupPanel.value?.showHistory()
  drawer.value?.scrollTo(0, 0)
  drawer.value?.focus({ preventScroll: true })
}
const title = computed(() => flightToolFor(ui.panel)?.label ?? 'Observing conditions')
const experimentSections = [
  ['experiment', 'Physical'],
  ['material', 'Material'],
  ['breakup', 'Breakup'],
] as const
const showingExperiment = computed(() => experimentSections.some(([id]) => ui.panel === id))
const trialEditor = computed(
  () => !folded.value && (ui.panel === 'experiment' || ui.panel === 'breakup'),
)
const showingAppearance = computed(() => ui.panel === 'appearance' || ui.panel === 'illumination')
const site = computed(() => props.optics.sky.site)
const observer = computed(() => flightObserver(site.value))
const fireballGuide = computed(
  () =>
    props.guidedFireball &&
    ui.current === 'experiment' &&
    !!ui.thermal &&
    !!exampleEntry([props.entry]),
)
// After an independent lens edit the two slots may change more than the
// flash. Keep the view control and direct the observer to the full editor.
const pairedFlash = computed(() => {
  const a = ui.appearanceA
  return (
    a.illumination.mode === 'physical' &&
    sameSettings({ ...a, illumination: { ...a.illumination, mode: 'off' } }, ui.appearanceB)
  )
})
function lookAway() {
  const flight = ui.thermal
  if (!flight) return
  const direction = ui.reading ?? observer.value.measureSolution(flight, flight.peakMs)
  toggleLandscapeView(ui, props.view, direction, scenery.id)
}
function graphFlash(key: FlashMetric | null) {
  if (key) {
    ui.elementMetric = null
    display.shown = true
  }
  if (key === 'scattered' && !ui.flashProbe) ui.graphProbe = viewDirection(props.view)
  ui.flashMetric = key
}
// A paused cursor refreshes the instantaneous weather sample. Retain
// whole-flight graphs until the actual optical inputs change.
const graphConditions = computed<Environment['conditions']>((previous) => {
  const next = props.optics.conditions
  return previous && sameSettings(previous, next) ? previous : next
})
const peakEnvironment = computed(
  () => ui.thermal && environmentAtPeak(ui.thermal, site.value, graphConditions.value, ui.shower),
)
const flashGraph = computed(() =>
  ui.thermal && ui.flashMetric
    ? createFlashGraph(
        ui.thermal,
        observer.value,
        props.terrain,
        ui.appearance.illumination,
        conditions.value.extinction,
        site.value.elevationM,
        ui.flashMetric,
        ui.flashProbe,
        Object.hasOwn(surfaceMetrics, ui.flashMetric) && peakEnvironment.value
          ? { settings: ui.appearance.surface, env: peakEnvironment.value }
          : undefined,
        peakEnvironment.value?.clouds,
      )
    : null,
)
// Demand the result only when a reading needs it. Editors can cover the
// facts panel while several successive physical trials finish.
const assessment = computed(props.readAssessment)
// Keep the assessment tied to the whole event, even while a single branch is selected.
const visibility = computed(() =>
  ui.active && assessment.value
    ? flightVisibility(ui.active.peakIntensity, assessment.value)
    : null,
)
const active = computed(() => ui.subject)
const scopeLabel = computed(() => flightSubject(ui))
const sourceLabel = computed(() => flightSource(ui))
const sample = computed(() => active.value?.sample(ui.utcMs))
const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const location = computed(() => {
  const s = site.value
  return s.latitudeDeg === 41.8781 && s.longitudeDeg === -87.6298
    ? 'Chicago'
    : [s.latitudeDeg.toFixed(2) + '°', s.longitudeDeg.toFixed(2) + '°'].join(', ')
})
const phase = computed(() => {
  const f = active.value,
    t = ui.utcMs
  if (!f && ui.current === 'empirical' && ui.empiricalDark) return 'Dark'
  if (!f)
    return ui.activeError ? 'Calculation failed' : ui.pending.length ? 'Calculating' : 'Unavailable'
  if (ui.activeBlocked) return 'Last result'
  if (ui.selectedBranch && t < ui.selectedBranch.startMs) return 'Before release'
  if (t >= ui.stop) return 'Complete'
  if (t > f.endMs) {
    const exposure = ui.appearance.exposure
    if (!f.peakIntensity || !exposure.shutterMs) return 'Ended'
    if (exposure.wake && t < f.endMs + LIGHT_HISTORY_MS) return 'Wake'
    return t < f.endMs + exposure.shutterMs ? 'Exposure' : 'Ended'
  }
  if (
    ui.reading &&
    (ui.reading.occluded || terrainBlocks(props.terrain, ui.reading)) &&
    !Number.isFinite(receivedMag.value)
  )
    return 'Occluded'
  if (f.model === 'empirical') {
    if (t < f.onsetMs) return 'Pre-luminous'
    if (t === f.onsetMs) return 'Onset'
    if (t === f.endMs) return 'Extinction'
  }
  if (!f.light.peak) return 'Dark'
  if (t === f.peakMs) return 'Emission peak'
  if (t === f.endMs && (f.termination === 'split' || f.termination === 'release'))
    return 'Transferred'
  if (t === f.endMs) return 'Terminal'
  if (f.evaporationMs !== null && t < f.evaporationMs) return 'Heating'
  if (f.system?.events.length) return 'In flight'
  return t < f.peakMs ? 'Brightening' : 'Fading'
})
const receivedMag = computed(() =>
  active.value
    ? receivedMagnitude(
        observer.value,
        active.value,
        ui.utcMs,
        conditions.value.extinction,
        (d) => terrainBlocks(props.terrain, d),
        props.optics.clouds?.optics,
      )
    : null,
)
const received = computed(() => mag(receivedMag.value))
const modelState = computed(() => flightModelState(ui))

// The compact editor can hide the facts panel without changing the cursor.
// Read the same model and assessment here, without a second calculation.
function readSnapshot() {
  return flightSnapshot({
    model: ui.current,
    state: modelState.value,
    scope: scopeLabel.value,
    phase: phase.value,
    elapsedMs: ui.utcMs - props.entry.utcMs,
    sample: sample.value ?? null,
    receivedMag: receivedMag.value,
    visibility: visibility.value,
  })
}

const models = computed<Model[]>(() =>
  ui.trial
    ? ['empirical', 'classical', 'thermal', 'experiment']
    : ['empirical', 'classical', 'thermal'],
)
const descriptions = computed(() =>
  models.value.map((model) => ({
    model,
    ...modelInfo(ui.shower, model, props.entry.populationId),
  })),
)
const quantity = computed(() => cardQuantity(metric.value, flashGraph.value, ui.elementGraph))
const cards = computed(() =>
  descriptions.value.map(({ model, reason, confidence }) => {
    const solution = ui.graphSolutions.find((s) => s.model === model)
    const pending = model !== 'empirical' && ui.pending.includes(model)
    const error = model !== 'empirical' && ui.errors[model]
    const s = solution?.sample(ui.utcMs)
    return {
      model,
      confidence,
      scope: model === ui.current ? scopeLabel.value : 'Entire event',
      reason,
      solution,
      error,
      reading: reason
        ? 'Unsupported'
        : model === 'empirical' && ui.empiricalDark
          ? 'Dark'
          : model === 'thermal' && ui.thermalUnapplied
            ? 'Last result'
            : s
              ? formatMetric(
                  quantity.value.metric,
                  s,
                  observer.value,
                  props.optics,
                  props.terrain,
                  'comparison',
                  ui.utcMs,
                )
              : solution
                ? model === ui.current && ui.selectedBranch && ui.utcMs < ui.selectedBranch.startMs
                  ? 'Not started'
                  : 'Ended'
                : pending
                  ? 'Calculating…'
                  : error
                    ? 'Failed'
                    : 'Unavailable',
    }
  }),
)
const marks = computed(() => {
  const w = window.innerWidth
  const h = window.innerHeight
  // A portrait drawer replaces the facts on the left. On short landscape
  // screens it sits beside the meteor instead, leaving only the right clear.
  const rightOnly =
    ((!ui.panel || folded.value) && w < 490) ||
    ((ui.panel === 'emission' || showingAppearance.value) &&
      w < 950 &&
      (w > 760 || (w >= 440 && w > h)))
  const guides = ui.peakPoints
    .filter((p) => ui.compare || p.model === ui.current)
    .map((point, i) => {
      const labelPeak = editing.value && showingExperiment.value
      const side = labelPeak ? editorPeakSide((point.x * w) / 100, ui.preview) : null
      const left = side ? side === 'left' : rightOnly ? point.x > 77 : i % 2 === 1
      const elapsed = ((point.utcMs - ui.start) / 1000).toFixed(3)
      return { ...point, elapsed, left, offset: 0, named: !!side, markerOnly: labelPeak && !side }
    })
  const order = [...guides].sort((a, b) => a.y - b.y)
  const spacing = 26
  // Compare the final, displaced positions too. Up to four peaks can
  // coincide, and independent pairwise nudges can move two labels together.
  for (const [i, mark] of order.entries()) {
    for (const above of order.slice(0, i)) {
      if (
        mark.left !== above.left ||
        (Math.abs(mark.x - above.x) * w) / 100 > (mark.named ? 110 : 80)
      )
        continue
      mark.offset = Math.max(mark.offset, above.offset + spacing - ((mark.y - above.y) * h) / 100)
    }
    if (mark.named && ui.preview) {
      const y = (mark.y * h) / 100 + mark.offset
      if (y < ui.preview.top + 12 || y > ui.preview.top + ui.preview.height - 12) {
        mark.offset = 0
        mark.named = false
        mark.markerOnly = true
      }
    }
  }
  return guides
})
function openExperiment() {
  ui.panel = 'experiment'
  resize('reopen')
}
function open(panel: InspectorPanel) {
  ui.panel = ui.panel === panel ? null : panel
}
function seek(t: number) {
  emit('seek', t)
}
function switchAppearance(slot: 'A' | 'B') {
  seek(ui.utcMs)
  ui.appearanceSlot = slot
}
const windowRange = toRef(display, 'graphRange')
function readFlightEditor() {
  return { metric: metric.value, folded: folded.value, graphRange: windowRange.value }
}
function restoreFlightEditor(saved: ReturnType<typeof readFlightEditor>) {
  metric.value = saved.metric
  const range = saved.graphRange
  windowRange.value =
    range &&
    range[0] >= ui.start &&
    range[1] <= ui.stop &&
    range[0] <= ui.utcMs &&
    range[1] >= ui.utcMs
      ? range
      : null
  resize(saved.folded ? 'collapsed' : 'reopen')
  if (!display.dismissed && (windowRange.value || ui.panel)) display.shown = true
}
defineExpose({
  workspaceKind: 'flight',
  readSnapshot,
  readFlightEditor,
  restoreFlightEditor,
  toggleFold,
  toggleGraph,
})
const from = computed(() => windowRange.value?.[0] ?? ui.start)
const to = computed(() => windowRange.value?.[1] ?? ui.stop)
const zooming = ref(false)
const desktopZoom = useTemplateRef('desktopZoom')
const compactZoom = useTemplateRef('compactZoom')
const advancing = computed(() => playing.value && !zooming.value)

function openZoom() {
  display.shown = true
  props.holdGraphZoom(true)
  zooming.value = true
}

function focusZoom() {
  if (
    !display.shown ||
    props.graphHidden ||
    zooming.value ||
    document.querySelector('dialog[open]')
  )
    return
  const launcher = compact.value ? compactZoom.value : desktopZoom.value
  launcher?.focus({ preventScroll: true })
}

function closeZoom(restoreFocus = false) {
  if (!zooming.value) return
  zooming.value = false
  props.holdGraphZoom(false)
  if (restoreFocus) void nextTick(focusZoom)
}

// Escape can restore focus a frame before the media query changes. Follow
// the focused launcher between the plot header and the desktop transport.
watch(compact, (_, wasCompact) => {
  const previous = wasCompact ? compactZoom.value : desktopZoom.value
  if (previous && document.activeElement === previous) void nextTick(focusZoom)
})

function togglePlayback() {
  const play = !advancing.value
  closeZoom()
  playing.value = play
}

// The hold alone preserves the original playback intent. A real range
// change pauses inspection, even if Full is chosen before leaving Zoom.
function zoom(factor: number | 'full', anchorMs: number, explicit = false) {
  const next = factor === 'full' ? null : zoomFlight(ui, windowRange.value, factor, anchorMs)
  if (next !== windowRange.value) {
    // Direct controls have no preceding zoom hold. Freeze the sampled
    // instant before the playback clock can extrapolate another frame.
    if (explicit && playing.value && !zooming.value) seek(ui.utcMs)
    else if (zooming.value) playing.value = false
  }
  windowRange.value = next
}

// A hidden row must never hold the sky. Let a new editor or dialog keep
// focus rather than sending it back to the departing zoom launcher.
watch([() => display.shown, () => props.graphHidden], ([shown, hidden]) => {
  if (!shown || hidden) closeZoom()
})
watch(playing, (play) => {
  if (play) closeZoom()
})
watch(zooming, (open, _, cleanup) => {
  if (!open) return
  const outside = (event: FocusEvent) => {
    if (event.target instanceof Element && !event.target.closest('.flight-chart, .deck'))
      closeZoom()
  }
  document.addEventListener('focusin', outside)
  cleanup(() => document.removeEventListener('focusin', outside))
})
onBeforeUnmount(() => closeZoom())

watch(
  () => [ui.utcMs, ui.start, ui.stop],
  () => {
    if (
      windowRange.value &&
      (ui.utcMs < from.value || ui.utcMs > to.value || to.value > ui.stop || from.value < ui.start)
    )
      windowRange.value = null
  },
  { immediate: true },
)
const previousIndex = computed(() => ui.entryMinute.findIndex((e) => e.id === props.entry.id))
function neighbor(offset: number) {
  const e = ui.entryMinute[previousIndex.value + offset]
  if (e) emit('select', e)
}
watch(
  () => [ui.panel, ui.emissionTab, ui.appearanceTab, ui.illuminationTab],
  () => drawer.value?.scrollTo(0, 0),
)
watch(
  () => props.entry.id,
  () => closeZoom(),
)
function loopTrial() {
  if (ui.trialStatus !== 'ready') return
  ui.componentId = ''
  ui.activate('experiment')
  ui.panel = null
  loopFlight()
}
function loopFlight() {
  if (ui.activeBlocked) return
  ui.loop = true
  emit('seek', ui.start, true)
}
function goTo(t: number | undefined) {
  if (t !== undefined) seek(t)
}
const empirical = computed(() => active.value?.model === 'empirical')
const rise = computed(() =>
  empirical.value
    ? active.value?.onsetMs
    : active.value?.light.intervals[0]?.startS !== undefined
      ? ui.start + active.value.light.intervals[0].startS * 1000
      : undefined,
)
</script>

<template>
  <div
    ref="root"
    class="workspace ui-controls"
    :class="layout"
    :data-preview="JSON.stringify(ui.preview)"
    :data-graph-size="graph.size"
    :style="{ '--deck': deckHeight + 'px', '--tone': modelColors[ui.current] }"
  >
    <Teleport defer to="#flight-title">
      <div class="flight-identity" :data-model="ui.current">
        <strong>{{ ui.shower.singular }} flight</strong>
        <small v-if="ui.current === 'experiment' && ui.trial && ui.trialStatus === 'ready'">
          {{ standalone(ui.trial.massMg, 'mg') }} ·
          {{ ui.appliedMatch ? 'Applied' : compact ? 'Trial' : 'Private trial' }}
        </small>
        <small v-else>{{ modelLabels[ui.current] }} · {{ location }}</small>
      </div>
    </Teleport>
    <Teleport defer to="#flight-commands">
      <button
        ref="graphToggle"
        data-resize-editor
        class="graph-toggle"
        :aria-keyshortcuts="shortcuts ? 'G' : undefined"
        aria-label="Graph"
        :aria-pressed="display.shown"
        :title="shortcut('Show or hide the scientific graph', 'G')"
        @click="toggleGraph"
      >
        <ChartSpline /> <span>Graph</span>
      </button>
    </Teleport>
    <Teleport :to="compact ? '#more-camera' : '#flight-commands'" defer>
      <div class="sky-actions" v-show="!showingAppearance || folded || compact">
        <button
          aria-label="Frame flight"
          :title="shortcut('Frame flight', 'R')"
          @click="emit('frame')"
        >
          <Scan /><span v-if="compact">Frame flight</span>
        </button>
        <button
          aria-label="Center meteor"
          title="Center meteor"
          :disabled="!ui.reading"
          @click="emit('center')"
        >
          <LocateFixed /><span v-if="compact">Center meteor</span>
        </button>
        <button
          aria-label="Follow"
          title="Follow meteor"
          :aria-pressed="ui.follow"
          @click="ui.follow = !ui.follow"
        >
          <Focus /><span v-if="compact">Follow</span>
        </button>
        <button
          aria-label="Flight paths"
          :title="shortcut('Flight paths', 'T')"
          :aria-pressed="ui.paths"
          @click="ui.paths = !ui.paths"
        >
          <Route /><span v-if="compact">Flight paths</span>
        </button>
        <button
          aria-label="Enhanced"
          :title="enhancementDetail"
          :aria-description="enhancementDetail"
          :aria-pressed="ui.enhanced"
          @click="ui.enhanced = !ui.enhanced"
        >
          <Sun /><span>Enhanced</span><small v-if="ui.enhanced">40×</small>
        </button>
        <span class="camera" :class="{ 'ui-sr-only': !compact }"
          >{{ wrap(Math.round(view.azimuth)) }}° AZ · {{ view.altitude.toFixed(0) }}° ALT ·
          {{ view.fov.toFixed(0) }}° FOV</span
        >
      </div>
    </Teleport>
    <div
      v-if="
        ui.thermal && ui.flashPoint && ui.panel === 'illumination' && ui.illuminationTab === 'sky'
      "
      class="probe-mark"
      aria-label="Pinned sky direction"
      role="img"
      :style="{ left: ui.flashPoint.x + '%', top: ui.flashPoint.y + '%' }"
    ></div>
    <template v-if="ui.paths && ui.showComponents && ui.active?.system">
      <span
        v-for="p in ui.componentPoints"
        :key="p.id"
        class="component-point"
        :class="{ chosen: p.id === ui.componentId }"
        :aria-label="p.name"
        role="img"
        :style="{ left: p.x + '%', top: p.y + '%' }"
      ></span>
    </template>
    <template v-else-if="ui.paths">
      <div
        v-if="ui.head"
        class="head-ring"
        :style="{ left: ui.head.x + '%', top: ui.head.y + '%' }"
      ></div>
      <button
        v-for="p in marks"
        :key="p.model"
        class="peak-guide"
        :disabled="p.model === 'thermal' && ui.thermalUnapplied"
        :inert="editing && compact && !rail"
        :class="{ left: p.left, named: p.named, 'marker-only': p.markerOnly }"
        :style="{
          left: p.x + '%',
          top: 'calc(' + p.y + '% + ' + p.offset + 'px)',
          '--series': modelColors[p.model],
        }"
        :aria-label="
          'Show ' +
          modelLabels[p.model] +
          ' emission peak position · ' +
          (p.named ? 'Peak ' : '') +
          p.elapsed +
          ' s'
        "
        aria-description="Time in seconds after entry"
        @click="emit('peak', p.model)"
      >
        <span v-if="p.named">Peak </span>{{ p.elapsed }} s
      </button>
    </template>

    <div class="flight-stack">
      <div class="flyout" v-show="!graph.visiting">
        <ScientificSummary
          v-if="ui.panel || folded"
          workspace="flight"
          :inspection="ui"
          :selection="selection"
          :folded="folded"
          :reopen-label="compact && ui.panel ? 'Reopen ' + title : 'Open editor'"
          :observer="observer"
          :terrain="terrain"
          :peak-environment="peakEnvironment"
          :sample="sample"
          :received-mag="receivedMag"
          @reopen="resize('reopen')"
        >
          <div
            v-if="ui.panel === 'info' && rail && !folded"
            ref="railFeedback"
            class="rail-feedback"
          ></div>
        </ScientificSummary>
        <FlightTools
          v-show="!folded"
          :inspection="ui"
          :size="size"
          :compact="compact"
          :rail="rail"
          :title="title"
          @resize="resize"
          @train="emit('train')"
          @recovery="emit('recovery')"
        />
        <FlightCalculationStatus
          :inspection="ui"
          @open-experiment="openExperiment"
          :editing="editing"
          :trial-editor="trialEditor"
          :model-feedback="folded ? null : (railFeedback ?? feedbackTarget)"
          :draft="trialDrafts.any"
        />
        <div
          v-if="!ui.panel && !folded"
          class="facts"
          :class="{ 'landscape-example': comparingLandscapes || fireballGuide }"
        >
          <div class="shower">
            <span role="status" v-if="restorationFeedback">{{ restorationFeedback }}</span>
            <span v-else class="stream-name" :title="ui.applied?.definition.name">{{
              ui.applied ? authoredLabel(ui.authored, ui.applied.entry.id) : ui.shower.name
            }}</span>
            <i /> <span data-testid="phase">{{ phase }}</span>
          </div>
          <h2 :aria-description="sourceLabel">
            {{ modelLabels[ui.current] }}
            <small v-if="ui.applied && ui.current === 'experiment'">{{
              ui.appliedMatch ? 'Applied meteor' : 'Private preview'
            }}</small>
            <small v-else-if="ui.current === 'experiment' && ui.active">Modified trial</small>
            <small v-else-if="ui.current !== ui.skyModel"
              >Sky · {{ modelLabels[ui.skyModel] }}</small
            >
            <small v-else-if="ui.thermalPreview && ui.current === 'thermal'">Previous result</small>
          </h2>
          <button v-if="ui.active?.system" class="scope" @click="open('breakup')">
            {{ scopeLabel }}<ChevronDown :size="14" />
          </button>
          <div
            v-else-if="comparingLandscapes"
            class="landscape-switch ui-segments"
            role="group"
            aria-label="Compare landscapes"
          >
            <button
              v-for="(shortName, name) in landscapeChoices"
              :key="name"
              :aria-label="landscapes[name].name"
              :title="landscapes[name].name"
              :aria-pressed="scenery.id === name"
              @click="scenery.switchTo(name)"
            >
              <span class="full-name">{{ landscapes[name].name }}</span>
              <span class="short-name">{{ shortName }}</span>
            </button>
          </div>
          <div
            v-else-if="fireballGuide"
            class="landscape-switch ui-segments"
            role="group"
            aria-label="Compare fireball lighting"
          >
            <button :disabled="ui.activeBlocked" @click="lookAway">
              {{ ui.landscapeBookmark ? 'Restore view' : 'Look away' }}
            </button>
            <button
              v-if="pairedFlash"
              aria-label="Environmental flash"
              :aria-pressed="ui.appearanceSlot === 'A'"
              :title="shortcut('Compare with and without sky and landscape lighting', 'B')"
              @click="switchAppearance(ui.appearanceSlot === 'A' ? 'B' : 'A')"
            >
              Flash {{ ui.appearanceSlot === 'A' ? 'on' : 'off' }}
            </button>
            <button v-else @click="open('illumination')">Lighting</button>
          </div>
          <div v-else class="place">{{ location }} · {{ date.format(ui.utcMs) }}</div>
          <dl class="ui-readings" :aria-label="'At cursor · ' + scopeLabel">
            <dt class="height">{{ active?.system ? 'Lead height' : 'Height' }}</dt>
            <dd>{{ sample ? sample.heightKm.toFixed(compact ? 1 : 2) + ' km' : '—' }}</dd>
            <dt class="speed" aria-label="Air-relative speed">Speed</dt>
            <dd>{{ sample ? decimal(sample.speedKmS, compact ? 1 : 3, true) + ' km/s' : '—' }}</dd>
            <dt class="power">Emitted power</dt>
            <dd>
              {{
                sample
                  ? formatMetric('power', sample, observer, optics, terrain, 'standalone')
                  : '—'
              }}
            </dd>
            <dt v-show="ui.compare" class="extra">Geometric mag</dt>
            <dd v-show="ui.compare" class="extra" data-testid="apparent-mag">
              {{ mag(ui.reading?.apparentMag) }}
            </dd>
            <dt class="received">Received mag</dt>
            <dd data-testid="received-mag">{{ received }}</dd>
          </dl>
          <div
            v-if="visibility"
            class="visibility"
            aria-label="Whole flight visibility"
            role="group"
          >
            <div v-if="!compact" class="chance">
              <span>{{ visibility.summary }}</span>
              <strong class="ui-number" data-testid="detect">{{ visibility.chance }}</strong>
            </div>
            <div class="outcome">
              <span>Reference field<span class="whole"> · whole flight</span></span>
              <span class="field-result"
                ><strong class="ui-number" data-testid="field-chance">{{
                  compact ? visibility.compactField : visibility.fieldChance
                }}</strong>
                <strong data-testid="reference">{{ visibility.reference }}</strong></span
              >
            </div>
          </div>
          <button v-if="sample?.extrapolated" class="caution" @click="open('info')">
            CAMO extrapolated
          </button>
          <button
            v-if="active?.termination === 'step-limit' || active?.termination === 'time-limit'"
            class="caution"
            @click="open('summary')"
          >
            Incomplete flight
          </button>
          <div class="neighbors">
            <slot name="navigation">
              <button
                aria-label="Previous entry"
                :disabled="previousIndex <= 0"
                @click="neighbor(-1)"
              >
                <ChevronLeft />
              </button>
              <span v-if="previousIndex >= 0"
                >Entry {{ previousIndex + 1 }} / {{ ui.entryMinute.length }}</span
              ><span v-else>{{ ui.applied ? 'Authored' : 'In view' }}</span>
              <button
                aria-label="Next entry"
                :disabled="previousIndex < 0 || previousIndex + 1 >= ui.entryMinute.length"
                @click="neighbor(1)"
              >
                <ChevronRight />
              </button>
            </slot>
          </div>
        </div>
        <div
          v-if="ui.panel"
          v-show="!folded"
          ref="drawer"
          role="region"
          aria-labelledby="flight-drawer-title"
          tabindex="-1"
          class="drawer ui-drawer"
          :data-panel="ui.panel"
          :class="{
            spectral: ui.panel === 'emission' || showingAppearance,
            appearance: showingAppearance,
          }"
        >
          <div class="drawer-head ui-heading">
            <span
              id="flight-drawer-title"
              :class="{
                'ui-sr-only': showingExperiment || showingAppearance || ui.panel === 'emission',
              }"
              >{{ title }}</span
            >
            <div
              v-if="showingExperiment"
              class="sections ui-segments"
              role="group"
              aria-label="Experiment sections"
            >
              <button
                v-for="[id, label] in experimentSections"
                :key="id"
                :disabled="!!ui.experimentReason && id === 'breakup'"
                :aria-description="
                  id !== 'material' ? (ui.experimentReason ?? undefined) : undefined
                "
                :aria-pressed="ui.panel === id"
                @click="ui.panel = id"
              >
                {{ label }}
              </button>
            </div>
            <!-- The detailed trial status may be below the desktop scrollport.
             Keep the single live announcement in FlightCalculationStatus. -->
            <small
              v-if="
                trialEditor &&
                ui.calculationModel === 'experiment' &&
                ui.calculationPhase === 'working'
              "
              aria-hidden="true"
              class="trial-progress ui-sr-only"
              >Calculating…</small
            >
            <div
              class="color-mode ui-segments"
              v-if="ui.panel === 'emission'"
              role="group"
              aria-label="Selected meteor color"
            >
              <span class="mode-label">Color</span>
              <button :aria-pressed="!ui.spectral" @click="ui.spectral = false">Classic</button>
              <button :aria-pressed="ui.spectral" @click="ui.spectral = true">Spectral</button>
            </div>
            <div
              class="color-mode ui-segments"
              v-if="showingAppearance"
              role="group"
              aria-label="Appearance comparison"
              aria-description="Switch exposure, optics, lighting and reference surface at this instant. Camera, color and display enhancement stay shared."
            >
              <span class="mode-label">Appearance</span>
              <button
                v-for="slot in ['A', 'B'] as const"
                :key="slot"
                :aria-label="'Appearance ' + slot"
                :aria-pressed="ui.appearanceSlot === slot"
                :title="shortcut('Pause and switch settings', 'B')"
                @click="switchAppearance(slot)"
              >
                {{ slot }}
              </button>
            </div>
            <button
              v-if="compact && !rail"
              data-resize-editor
              class="ui-icon"
              :aria-label="size === 'expanded' ? 'Use half-height editor' : 'Expand editor'"
              @click="resize(size === 'expanded' ? 'intermediate' : 'expanded')"
            >
              <Minimize2 v-if="size === 'expanded'" /><Maximize2 v-else />
            </button>
            <PanelClose label="Close panel" @click="ui.panel = null" />
          </div>
          <template v-if="ui.panel === 'conditions'">
            <p class="model-guide">{{ sourceLabel }} · {{ scopeLabel }} · At cursor</p>
            <dl class="observed-now ui-readings">
              <dt>Geometric magnitude</dt>
              <dd data-testid="apparent-mag">{{ mag(ui.reading?.apparentMag) }}</dd>
              <dt>Received magnitude</dt>
              <dd data-testid="received-mag">{{ received }}</dd>
            </dl>
            <FlightDetection
              v-if="visibility"
              :visibility="visibility"
              :azimuth="conditions.azimuthDeg"
            />
          </template>
          <ConditionsPanel
            v-if="ui.panel === 'conditions'"
            v-model="conditions"
            :optics="optics"
            @back="ui.panel = null"
            @look="(a, b) => emit('look', a, b)"
          />
          <div v-else-if="ui.panel === 'after'" class="after-flight">
            <p v-if="ui.thermalReason">{{ ui.thermalReason }} Both studies require Thermal.</p>
            <template v-else-if="!ui.thermal">
              <p>
                Both studies need a Thermal flight. Switching this entry keeps the current time and
                leaves the sky model unchanged.
              </p>
              <button
                v-if="!ui.errors.thermal && !ui.thermalUnapplied"
                :disabled="!ui.solutions.some((s) => s.model === 'thermal')"
                @click="ui.activate('thermal')"
              >
                {{ ui.pending.includes('thermal') ? 'Calculating Thermal…' : 'Use Thermal' }}
              </button>
            </template>
            <p v-else>{{ modelLabels[ui.current] }} · All branches · Times from flight end</p>
            <button
              class="study-route"
              :disabled="!ui.canStudy"
              @click="emit('train')"
              :aria-label="ui.trainEnabled ? 'Resume train' : 'Simulate persistent train'"
              aria-describedby="train-purpose"
            >
              <Wind aria-hidden="true" />
              <span
                >{{ ui.trainEnabled ? 'Resume train' : 'Simulate persistent train' }}
                <small id="train-purpose"
                  >Follow glowing vapor for 15 minutes and change the winds that shape it.</small
                >
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
            <button
              class="study-route"
              :disabled="!ui.canStudy"
              @click="emit('recovery')"
              aria-label="Study recovery"
              aria-describedby="recovery-purpose"
            >
              <Eye aria-hidden="true" />
              <span
                >Study recovery<small id="recovery-purpose"
                  >Compare two observers at a fixed gaze. Reference sightings stay unchanged.</small
                ></span
              >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          <MaterialDetails
            v-else-if="ui.panel === 'material' && ui.material"
            :material="ui.material"
            :model="ui.current"
            :entry="entry"
            :trial="ui.trial"
            :thermal-reason="ui.experimentReason"
            :composition-reason="ui.thermalReason"
            :can-compose="!!ui.thermal"
            @composition="showComposition"
            @experiment="ui.panel = 'experiment'"
          />
          <fieldset
            class="experiment-fields"
            v-else-if="ui.panel === 'breakup' && !ui.experimentReason"
            :disabled="ui.canRevertThermal && !ui.trial"
          >
            <BreakupPanel
              ref="breakupPanel"
              :inspection="ui"
              @seek="seek"
              @center="emit('center')"
              @replay="loopTrial"
            />
          </fieldset>
          <AppearancePanel
            @recovery="emit('recovery')"
            v-else-if="showingAppearance"
            :inspection="ui"
            :view="view"
            :observer="observer"
            :optics="optics"
            :terrain="terrain"
            :playing="playing"
            :flash="flashGraph"
            :peak-environment="peakEnvironment"
            @flash="graphFlash"
            @seek="seek"
            @center="emit('center')"
            @frame="emit('frame')"
            @peak="emit('peak', ui.current)"
            @pause="playing = false"
            @loop="loopFlight"
          />
          <EmissionPanel
            v-else-if="ui.panel === 'emission'"
            :inspection="ui"
            @plot="display.shown = true"
            :observer="observer"
            :extinction="conditions.extinction"
            :terrain="terrain"
            :playing="playing"
            @peak="emit('peak', ui.current)"
            @seek="seek"
            @pause="playing = false"
            @loop="loopFlight"
          />
          <template v-else-if="showingExperiment">
            <RestoreExperiment v-if="restoreLabel" :label="restoreLabel" @click="emit('restore')" />
            <fieldset class="experiment-fields" :disabled="ui.canRevertThermal && !ui.trial">
              <ExperimentPanel
                :received-mag="receivedMag"
                :read-assessment="readAssessment"
                :optics="optics"
                :terrain="terrain"
                :observer="observer"
                :inspection="ui"
                :entry="entry"
                @replay="loopTrial"
                @peak="emit('peak', $event)"
              />
            </fieldset>
          </template>
          <FlightDetails
            v-else
            :class="{ 'model-body': ui.panel === 'info' }"
            :inspection="ui"
            :optics="optics"
            :terrain="terrain"
            :assessment="assessment"
            :visibility="visibility"
            @seek="seek"
          >
            <template v-if="ui.panel === 'info'">
              <FlightModels
                :inspection="ui"
                :cards="cards"
                :quantity="quantity"
                @peak="emit('peak', $event)"
              />
              <p class="model-guide">
                The shower uses {{ modelLabels[ui.skyModel] }}.
                <template v-if="ui.applied"
                  >This authored meteor uses its applied Thermal trial.</template
                >
                Switching models here keeps the cursor time and leaves the observation unchanged.
                Each emission peak marks maximum emitted power in seconds after entry.
              </p>
              <p class="model-guide">
                Compare overlays available model curves and peak markers. Element and lighting
                graphs show one solution, so model cards compare emitted power at the cursor.
              </p>
              <p v-for="info in descriptions" :key="info.model" class="model-guide">
                <strong>{{ modelLabels[info.model] }}</strong> · {{ info.description }}
              </p>
            </template>
          </FlightDetails>
          <MeteorActions
            v-if="
              (showingExperiment && ui.panel !== 'experiment') ||
              (ui.trial && (ui.panel === 'emission' || ui.panel === 'appearance'))
            "
            :ui="ui"
            :draft="trialDrafts.any"
          />
          <div
            v-if="ui.panel === 'info' && !rail"
            ref="modelFeedback"
            class="model-calculation"
          ></div>
        </div>
        <div id="study-feedback"></div>
      </div>
      <div v-show="display.shown" class="flight-chart">
        <FlightPlot
          v-model:metric="metric"
          :zooming="zooming"
          :inactive="graphHidden || !display.shown"
          :graph-size="graph.size"
          :detached="display.detached"
          @toggle-dock="toggleDock(display)"
          @toggle-size="toggleGraphSize(display, $event)"
          @hide-graph="toggleGraph"
          :full-range="!windowRange"
          @close-zoom="closeZoom(true)"
          :preview="ui.current === 'thermal' || ui.compare ? ui.thermalPreview : ''"
          :model-state="modelState"
          :failed="!!ui.activeError"
          :thermal="!!ui.thermal"
          :elements="ui.elementGraph"
          :flash="flashGraph"
          @flash="graphFlash"
          @elements="graphElements"
          :solutions="ui.graphSolutions"
          :applied="ui.applied?.solution"
          :applied-match="!!ui.appliedMatch"
          :thermal-unapplied="ui.thermalUnapplied"
          :system="ui.active?.system ?? null"
          :total="ui.selectedBranch ? ui.active : null"
          :component-label="ui.selectedBranch ? scopeLabel : ''"
          :active="ui.current"
          :compare="ui.compare"
          :utc-ms="ui.utcMs"
          :from-ms="from"
          :to-ms="to"
          :optics="optics"
          :terrain="terrain"
          @history="showHistory"
          @zoom="zoom"
          @seek="seek"
        >
          <button
            v-if="compact"
            ref="compactZoom"
            class="zoom-button ui-icon"
            aria-label="Zoom graph"
            title="Zoom graph"
            @click="openZoom"
          >
            <ZoomIn :size="16" />
          </button>
        </FlightPlot>
        <GraphVisitBar label="Mass" :value="massValue" :notice="massNotice">
          <FlightMass :ui="ui" compact />
        </GraphVisitBar>
      </div>
    </div>
    <div class="deck ui-deck">
      <div class="bar">
        <div class="playback">
          <button :aria-label="'Back ' + stepDuration(step)" @click="seek(ui.utcMs - step)">
            <StepBack />
          </button>
          <button
            class="play ui-primary"
            :aria-label="advancing ? 'Pause' : 'Play'"
            :disabled="ui.activeBlocked"
            @click="togglePlayback"
          >
            <Pause v-if="advancing" fill="currentColor" /><Play v-else fill="currentColor" /><span
              v-if="!compact"
              >{{ advancing ? 'Pause' : 'Play' }}</span
            >
          </button>
          <button :aria-label="'Forward ' + stepDuration(step)" @click="seek(ui.utcMs + step)">
            <StepForward />
          </button>
          <strong class="edit-stamp ui-number" :title="new Date(ui.utcMs).toISOString()"
            >+{{ ((ui.utcMs - ui.start) / 1000).toFixed(3) }} s</strong
          >
          <Teleport to="#more-playback" :disabled="!compact" defer>
            <button
              aria-label="Replay"
              :disabled="ui.activeBlocked"
              title="Replay from entry"
              @click="emit('seek', ui.start, true)"
            >
              <RotateCcw /><span v-if="compact">Replay</span>
            </button>
            <span class="speed-title" v-if="compact">Step</span
            ><select aria-label="Step size" v-model.number="step">
              <option v-for="n in [1, 10, 100]" :key="n" :value="n">{{ n }} ms</option>
            </select>
          </Teleport>
        </div>
        <Teleport to="#more-playback" defer :disabled="!narrowRail"
          ><span v-if="narrowRail" class="speed-title">Speed</span>
          <select aria-label="Playback speed" v-model.number="rate">
            <option v-for="n in [0.01, 0.05, 0.1, 0.25, 0.5, 1]" :key="n" :value="n">
              {{ n }}×
            </option>
          </select></Teleport
        >

        <Teleport to="#more-playback" :disabled="!compact" defer>
          <div class="play-options">
            <button
              :aria-pressed="ui.loop"
              aria-label="Loop"
              :disabled="ui.activeBlocked"
              @click="ui.loop = !ui.loop"
            >
              <Repeat /><span>Loop</span>
            </button>
            <button
              v-if="!compact"
              ref="desktopZoom"
              aria-label="Zoom graph"
              :aria-expanded="zooming"
              @click="zooming ? closeZoom(true) : openZoom()"
            >
              Zoom
            </button>
          </div>
          <div class="jumps">
            <button @click="seek(ui.start)">Entry</button>
            <button :disabled="ui.activeBlocked || rise === undefined" @click="goTo(rise)">
              {{ empirical ? 'Onset' : compact ? '+6.5 mag onset' : '+6.5 in' }}
            </button>
            <button
              :disabled="ui.activeBlocked"
              @click="goTo(active ? lastHead(active) : undefined)"
            >
              {{ empirical ? 'Extinction' : 'Terminal' }}
            </button>
          </div>
        </Teleport>
        <button
          class="jump-peak"
          aria-label="Emission peak"
          title="Emission peak"
          :disabled="ui.activeBlocked || !ui.active?.light.peak"
          @click="emit('peak', ui.current)"
        >
          <Crosshair /> <span v-if="!compact">Emission peak</span>
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.after-flight .study-route {
  display: grid;
  width: 100%;
  grid-template-columns: 20px 1fr 16px;
  gap: 10px;
  padding: 12px;
  text-align: left;
  white-space: normal;
  align-items: center;
  line-height: 1.4;
}
.study-route small {
  display: block;
  margin-top: 3px;
  font-size: 13px;
  color: inherit;
  font-weight: 400;
}

.landscape-switch {
  margin-block: var(--space-2);
  background: var(--panel);
  pointer-events: auto;
}
.landscape-switch button {
  white-space: normal;
  text-wrap: balance;
  font-size: var(--size-note);
  padding: var(--space-1);
  min-height: 36px;
}
.landscape-switch .short-name {
  display: none;
}
@media (max-width: 760px), (max-height: 600px) {
  .landscape-switch {
    margin-block: var(--space-1);
    gap: 2px;
    padding: 2px;
  }
  .landscape-switch button {
    font-size: var(--size-note);
    padding: 1px;
  }
  .landscape-switch .full-name {
    display: none;
  }
  .landscape-switch .short-name {
    display: inline;
  }
}
@media (max-height: 730px) and (orientation: portrait), (max-height: 445px) {
  .workspace .upper .facts.landscape-example dl {
    display: none;
  }
}
@media (max-height: 370px) {
  .workspace .upper .facts.landscape-example h2 {
    display: none;
  }
  .landscape-switch button {
    min-height: 29px;
  }
}
.experiment-fields {
  border: 0;
  min-width: 0;
  padding: 0;
  margin: 0;
}
.probe-mark {
  position: absolute;
  width: 26px;
  height: 26px;
  border: 1.5px dashed #ffd191;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  box-shadow:
    0 0 3px #0008,
    inset 0 0 3px #0008;
  pointer-events: none;
}
.after-flight {
  display: grid;
  gap: var(--space-2);
  padding-bottom: var(--space-1);
}
.after-flight p,
.model-guide {
  color: var(--secondary);
  line-height: 1.45;
  font-size: var(--size-note);
}
.after-flight button {
  color: var(--mint);
  background: var(--selected);
  border-color: var(--selection-line);
}
.model-guide {
  margin: var(--space-2) 0;
}
.sections {
  margin-bottom: var(--space-3);
}
.visibility {
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
  display: grid;
  gap: var(--space-1);
  font-size: var(--size-note);
}
.visibility > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-1);
}
.visibility strong {
  font-weight: 500;
  color: var(--text);
}
.field-result {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0 var(--space-2);
}
.outcome strong:last-child {
  color: var(--mint);
}
.facts h2 small {
  padding-inline-start: var(--space-1);
  color: var(--secondary);
  font: 450 var(--size-axis)/1.2 var(--font-ui);
}
@media (max-width: 760px), (max-height: 600px) {
  .visibility {
    font-size: var(--size-axis);
    padding-top: var(--space-1);
  }
  .outcome {
    flex-wrap: wrap;
  }
  .field-result {
    width: 100%;
    justify-content: space-between;
  }
  .facts h2 small {
    padding: 0;
    display: block;
  }
}
.workspace {
  --sub: var(--secondary);
  --thin: var(--line);
  --desk: clamp(18px, 2.4vw, 40px);
  position: absolute;
  inset: 0;
  pointer-events: none;
  font-size: var(--size-body);
  color: var(--text);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}
.workspace button svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.neighbors :deep(.timeline) {
  margin: 0;
}
.neighbors :deep(.pager) {
  margin: 0;
  background: #131c2be3;
  border: 1px solid var(--thin);
}
.neighbors :deep(p),
.neighbors :deep(.cancel) {
  position: absolute;
  right: 0;
  bottom: 40px;
  background: var(--panel);
  padding: var(--space-2);
  border-radius: 6px;
  min-width: 185px;
}
.head-ring {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 18px;
  height: 18px;
  border: 1px solid var(--tone);
  border-radius: 50%;
  box-shadow: 0 0 12px #0006;
}
.component-point {
  position: absolute;
  width: 7px;
  height: 7px;
  border: 1px solid #fff;
  box-shadow: 0 0 0 1px #101521b3;
  transform: translate(-50%, -50%) rotate(45deg);
  pointer-events: none;
}
.component-point.chosen {
  border-color: var(--accent);
  width: 11px;
  height: 11px;
  z-index: 1;
}
.workspace .peak-guide {
  position: absolute;
  transform: translate(11px, -50%);
  color: var(--series);
  font: var(--size-axis) var(--font-mono);
  text-shadow: 0 1px 3px black;
  padding: 3px;
  background: var(--label-background);
  min-height: 24px;
  gap: 5px;
}
.peak-guide:before {
  content: '';
  width: 12px;
  height: 1px;
  background: var(--series);
}
.workspace .peak-guide.left {
  transform: translate(calc(-100% - 11px), -50%);
  flex-direction: row-reverse;
}
.edit-stamp span {
  display: block;
  color: var(--secondary);
  font: 500 var(--size-axis)/1.2 var(--font-ui);
}
.workspace .peak-guide.named {
  flex-direction: row;
  background: #0c1424d9;
  border-radius: 6px;
  padding-inline: 6px;
  font-size: var(--size-note);
  white-space: nowrap;
}
.peak-guide.named::before {
  display: none;
}
.peak-guide.named span {
  color: var(--secondary);
  font: 500 var(--size-note) var(--font-ui);
}
.workspace .peak-guide.marker-only {
  font-size: 0;
  padding: 0;
  width: 24px;
}

/* A single plot and editor share a column. display:contents lets the plot
   float without remounting either surface or losing the active input. */
.workspace {
  --desk: var(--carbon-gap);
  --pad-top: max(var(--desk), var(--visible-top));
  --pad-bottom: max(var(--desk), var(--visible-bottom));
  --column: min(436px, 45vw);
  --fly-top: calc(var(--pad-top) + var(--carbon-row) + 30px);
  --base: calc(var(--pad-bottom) + var(--deck) + 12px);
  --room: calc(100% - var(--base) - var(--fly-top));
  --plot: 224px;
  --space: 8px;
}
.flight-stack,
.separate .flyout,
.separate .flight-chart,
.deck {
  position: absolute;
  background: var(--carbon-panel);
  box-shadow: var(--carbon-shadow);
  border-radius: var(--carbon-radius);
  z-index: 2;
  pointer-events: auto;
}
.flight-stack,
.separate .flyout {
  left: var(--desk-left);
  top: var(--fly-top);
  width: var(--column);
  max-height: var(--room);
}
.flight-stack,
.flyout {
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.flyout {
  border-radius: inherit;
}
.flight-chart {
  height: var(--plot);
  flex-shrink: 0;
  border-radius: 0 0 var(--carbon-radius) var(--carbon-radius);
  box-shadow: 0 -1px var(--line);
}
.separate .flight-stack {
  display: contents;
}
.separate .flight-chart {
  bottom: var(--base);
  left: max(calc(var(--desk-left) + var(--column) + 12px), 50% - 368px);
  width: min(736px, 100% - var(--desk-left) - var(--desk-right) - var(--column) - 12px);
}
.workspace[data-graph-size='tiny'] {
  --plot: 100px;
}
.workspace[data-graph-size='large'] {
  --plot: min(305px, 36dvh);
}
.workspace[data-graph-size='large'] .flight-chart {
  width: min(980px, 100% - var(--desk-left) - var(--desk-right));
  left: 50%;
  transform: translateX(-50%);
}
.workspace[data-graph-size='large'].separate .flyout {
  max-height: calc(var(--room) - var(--plot) - var(--space));
}
.drawer,
.facts {
  padding: 0 14px 12px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--carbon-edge) transparent;
  border-top: 1px solid var(--line);
  min-height: 0;
  scroll-padding-block: 8px;
}
.drawer-head,
.neighbors,
.shower,
.facts h2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.drawer-head {
  margin: 6px 0;
  font-size: 14px;
}
#flight-drawer-title {
  margin-right: auto;
}
.drawer-head .ui-icon,
.zoom-button {
  min-width: var(--carbon-row);
  min-height: var(--carbon-row);
}
.drawer .observed-now {
  margin: 8px 0;
}
.sections button,
.color-mode button {
  flex: 1;
}
.color-mode .mode-label {
  align-self: center;
  font-size: 13px;
  padding-inline: 5px;
  color: var(--secondary);
}
.drawer-head .color-mode {
  display: flex;
  margin-right: auto;
}
.drawer-head .color-mode button {
  flex: 1;
}
.facts {
  padding-top: 12px;
}
.facts h2 {
  font-size: 16px;
  margin: 4px 0;
}
.shower {
  color: var(--secondary);
  font-size: var(--size-note);
  justify-content: space-between;
}
.shower i {
  display: none;
}
.stream-name {
  max-width: 60%;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}
.place,
.camera,
.trial-progress {
  font-size: var(--size-note);
  color: var(--secondary);
}
.facts dl {
  margin: 10px 0;
  gap: 4px;
  font-size: var(--size-note);
}
.facts dl dd {
  font-family: var(--font-mono);
  font-weight: 550;
}
.neighbors {
  position: relative;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 13px;
  color: var(--secondary);
}
.neighbors > button,
.scope,
.caution {
  min-height: var(--carbon-row);
  padding: 3px 9px;
}
.neighbors :deep(.timeline) {
  width: 100%;
  min-width: 0;
}
.neighbors :deep(.pager) {
  background: var(--control);
  border: none;
}
.caution {
  color: var(--error);
}
.sky-actions,
.deck,
.bar,
.playback,
.play-options,
.jumps {
  display: flex;
  align-items: center;
  gap: 4px;
}
.deck {
  bottom: var(--pad-bottom);
  left: var(--desk-left);
  right: var(--desk-right);
  max-width: calc(100% - var(--desk-left) - var(--desk-right));
  width: max-content;
  margin: auto;
  padding: 6px;
  background: var(--carbon-deep);
  border: none;
}
.bar {
  flex-wrap: wrap;
  justify-content: center;
}
.bar button,
.sky-actions button,
.graph-toggle {
  border: 0;
  min-height: var(--carbon-row);
  min-width: var(--carbon-row);
  border-radius: var(--carbon-control);
  display: inline-flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  background: transparent;
  padding: 0 7px;
  font-size: 13px;
  font-weight: 550;
}
.bar button:enabled:hover,
.sky-actions button:enabled:hover {
  background: var(--carbon-hover);
}
.bar .play {
  background: var(--carbon-main);
  color: var(--carbon-ink);
  min-width: 76px;
}
.bar .play:enabled:hover {
  background: white;
}
.bar button[aria-label='Replay'] {
  order: -1;
}
.bar .jump-peak {
  background: var(--carbon-field);
}
.bar select {
  border: 0;
  font-size: 13px;
  font-weight: 550;
  padding: 0 4px;
}
.edit-stamp {
  display: inline;
  order: 2;
  min-width: 9ch;
  text-align: center;
  font: 600 14px var(--carbon-mono);
  margin-inline: 7px;
  white-space: nowrap;
}
.sky-actions button svg,
.graph-toggle svg {
  width: 17px;
  height: 17px;
  flex: none;
}
.sky-actions small {
  color: var(--secondary);
}
.bar .play-options span {
  display: none;
}
.graph-toggle[aria-pressed='true']::after,
.sky-actions button[aria-pressed='true']::after {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}

@media (max-width: 1000px) {
  .bar button,
  .sky-actions button {
    padding: 0 3px;
    font-size: 12px;
  }
  .sky-actions button span,
  .sky-actions small {
    display: none;
  }
  .bar .play {
    min-width: 60px;
  }
  .edit-stamp {
    margin-inline: 1px;
  }
}
@media (max-height: 730px) {
  .workspace[data-graph-size='normal'] {
    --plot: 184px;
  }
}
.compact-flight {
  --desk: 12px;
  --fly-top: calc(var(--pad-top) + 64px);
  --column: calc(100% - var(--desk-left) - var(--desk-right));
  --base: calc(var(--pad-bottom) + var(--deck) + 10px);
  --room: calc(100% - var(--base) - var(--fly-top));
}
.workspace.compact-flight[data-graph-size='normal'] {
  --plot: clamp(120px, 21dvh, 190px);
}
.compact-flight .deck {
  width: min(100%, 436px);
  padding: 4px;
}
.compact-flight .bar {
  flex: 1;
  justify-content: space-evenly;
  gap: 2px;
  flex-wrap: nowrap;
}
.compact-flight .bar button {
  min-width: var(--carbon-row);
  padding: 0;
}
.compact-flight .bar .jump-peak {
  background: none;
}
.compact-flight .bar .edit-stamp {
  font-size: 12px;
}
.compact-flight .bar select {
  max-width: 68px;
  min-height: 44px;
}
.compact-flight .playback {
  gap: 2px;
}
.compact-flight .facts,
.compact-flight .drawer {
  padding-inline: 10px;
}
.compact-flight .facts dl {
  grid-template-columns: 1fr auto;
  gap: 3px;
}
.compact-flight .drawer-head {
  margin: 2px 0;
}
.compact-flight:not(.side-editor) {
  --sheet-room: calc(var(--room) - clamp(52px, 15dvh, 156px));
}
.compact-flight:is(.editor-expanded, .graph-visit):not(.side-editor) {
  --sheet-room: var(--room);
}
.compact-flight:not(.side-editor) .flight-stack,
.compact-flight.separate:not(.side-editor) .flyout {
  top: auto;
  bottom: var(--base);
  max-height: var(--sheet-room);
}
.compact-flight.separate:not(.side-editor) .flight-stack {
  display: flex;
  box-shadow: none;
  background: none;
  flex-direction: column-reverse;
  gap: var(--space);
}
.compact-flight.separate:not(.side-editor) .flight-stack > :is(.flyout, .flight-chart) {
  position: static;
  transform: none;
  width: 100%;
  box-shadow: var(--carbon-shadow);
  background: var(--carbon-panel);
  max-height: none;
}
.compact-flight[data-graph-size='large']:not(.side-editor) {
  --plot: clamp(154px, 31dvh, 264px);
}
.side-editor {
  --column: min(380px, 46vw, 100% - var(--desk-left) - var(--desk-right) - 228px);
  --fly-top: var(--pad-top);
  --room: calc(100% - var(--pad-top) - var(--pad-bottom));
}
.workspace.side-editor[data-graph-size='normal'] {
  --plot: clamp(114px, 40dvh, 192px);
}
.side-editor .deck {
  left: calc(var(--desk-left) + var(--column) + 10px);
  max-width: calc(100% - var(--desk-left) - var(--desk-right) - var(--column) - 10px);
}
.side-editor.separate .flight-chart {
  width: calc(100% - var(--desk-left) - var(--desk-right) - var(--column) - 10px);
  left: auto;
  right: var(--desk-right);
  transform: none;
}
.side-editor.separate .flyout {
  max-height: var(--room) !important;
}
.side-editor.separate[data-graph-size='large'] {
  --plot: min(54dvh, var(--room) - 168px);
}
.side-editor.separate[data-graph-size='normal'] {
  --plot: min(38dvh, var(--room) - 192px);
}
.compact-flight[data-graph-size='tiny'] {
  --plot: 94px;
}
@media (max-width: 695px) and (orientation: landscape), (max-width: 360px) {
  .compact-flight .bar button {
    min-width: 36px;
  }
  .compact-flight .bar .edit-stamp {
    font-size: 11px;
    margin-inline: 0;
  }
  .compact-flight .bar select {
    font-size: 12px;
    padding: 0;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .sky-actions,
  .play-options,
  .jumps {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .sky-actions button,
  .play-options button,
  .jumps button {
    flex: auto;
    padding: 4px 8px;
  }
  .sky-actions button span {
    display: inline;
  }
  .camera {
    width: 100%;
    text-align: center;
  }
}
@media (max-height: 500px) {
  .compact-flight:not(.side-editor) {
    --sheet-room: var(--room);
  }
  .compact-flight:not(.side-editor).editor-open:not(.graph-visit) .flight-chart {
    max-height: 100px;
  }
}
:root[data-keyboard='inspection'] .workspace:not(.graph-visit) .flight-chart {
  display: none;
}
:root[data-keyboard='inspection'] .workspace .flyout,
:root[data-keyboard='inspection'] .workspace .flight-stack {
  max-height: var(--room);
}
:root[data-keyboard='inspection'] .workspace .drawer {
  scroll-padding-block: 6px;
}
:root[data-keyboard='inspection'] .workspace .deck {
  bottom: var(--visible-bottom);
}

.drawer-head .sections {
  margin: 0;
  flex: 1;
  min-width: 0;
}
.drawer-head .sections button {
  min-width: 0;
  padding-inline: 4px;
  font-size: 13px;
}
.drawer-head .sections + button {
  margin-left: auto;
}
.drawer-head:has(.sections) {
  flex-wrap: nowrap;
  gap: 2px;
}
.drawer-head :is(.ui-icon, button) {
  flex-shrink: 0;
}
.drawer-head .sections :is(button) {
  flex-shrink: 1;
}
.drawer[data-panel='experiment'] {
  max-height: 390px;
}
.compact-flight .drawer[data-panel='experiment'] {
  max-height: none;
}
@media (min-width: 1100px) and (min-height: 720px) {
  .workspace.separate[data-graph-size='normal'] .flight-chart {
    left: 50%;
    transform: translateX(-50%);
    width: min(736px, 100% - var(--desk-left) - var(--desk-right));
  }
  .workspace.separate[data-graph-size='normal'] .flyout {
    max-height: calc(var(--room) - var(--plot) - var(--space));
  }
}
@media (max-width: 870px) and (min-width: 761px) and (min-height: 601px) {
  .bar button span {
    display: none;
  }
  .bar .play {
    min-width: var(--carbon-row);
  }
  .bar button,
  .bar select {
    padding-inline: 2px;
  }
}
@media (max-width: 360px), (orientation: landscape) and (max-width: 700px) {
  .drawer-head .sections button {
    padding: 0 2px;
    font-size: 12px;
  }
  .drawer-head .ui-icon {
    min-width: 36px;
  }
  .drawer-head .sections {
    gap: 1px;
    padding-inline: 1px;
  }
  .drawer {
    padding-inline: 6px;
  }
}
@media (max-height: 440px) and (max-width: 559px) {
  .compact-flight:not(.side-editor) .flight-stack {
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    pointer-events: auto;
  }
  .compact-flight:not(.side-editor) .flyout {
    min-height: max-content;
  }
  .compact-flight:not(.side-editor) .facts {
    display: flex;
    flex-direction: column;
  }
  .compact-flight:not(.side-editor) .neighbors {
    order: -1;
    margin-top: 0;
  }
}
@media (max-height: 300px) and (max-width: 559px) {
  .workspace.compact-flight {
    --desk: 4px;
    --fly-top: calc(var(--pad-top) + 56px);
    --base: calc(var(--pad-bottom) + var(--deck) + 4px);
  }
  .compact-flight .facts {
    padding-top: 0;
  }
  .compact-flight .neighbors > button {
    min-height: 32px;
  }
}

/* The recovery panel already identifies the last successful solution.
   Do not grow the summary while someone is correcting a model option. */
.compact-flight .flyout:has(.calculation-panel) :deep(.previous) {
  display: none;
}
.rail-feedback:has(.calculation-panel) {
  position: absolute;
  inset: 0;
  overflow: auto;
  scrollbar-width: thin;
  background: var(--carbon-panel);
}
.rail-feedback :deep(.calculation-panel) {
  margin: 0;
  max-height: 100%;
}

/* Keep the plot above playback and let only the editor scroll. At very
   high zoom the outer stack can still scroll to reveal a focused control. */
@media (max-height: 440px), (max-width: 370px) and (max-height: 660px) {
  .workspace .drawer-head .mode-label {
    display: none;
  }
  .workspace.compact-flight.side-editor[data-graph-size='normal']:not(.separate) {
    --plot: clamp(110px, 35dvh, 146px);
  }
  .workspace.side-editor .flight-stack,
  .workspace.compact-flight:not(.side-editor, .graph-visit).editor-open .flight-stack {
    overflow-y: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
  }
  .workspace.side-editor.editor-open .flyout {
    min-height: clamp(184px, 58dvh, 214px);
  }
  .workspace.side-editor .drawer {
    min-height: clamp(64px, 20dvh, 86px);
  }
  .workspace.side-editor .flyout:has(.facts) {
    min-height: 0;
  }
  .workspace.side-editor .flight-tools {
    padding-block: 2px;
  }
  .workspace.side-editor .drawer-head {
    margin: 0;
  }
}
:root[data-keyboard='inspection'] .workspace .flyout .scientific-summary {
  display: none;
}
:root[data-keyboard='inspection'] .workspace .flyout {
  min-height: 0;
  max-height: var(--room);
}
:root[data-keyboard='inspection'] .workspace .flyout .drawer {
  flex: 1 1 auto;
  min-height: 0;
}

/* A compact correction and its Restore action must fit together. Give them
   the summary's space temporarily, keeping the graph, clock and draft. */
@media (max-width: 370px) and (max-height: 660px), (max-height: 370px) {
  .workspace.editor-open .flyout:has(.drawer [aria-invalid='true']) .scientific-summary {
    display: none;
  }
  .workspace.editor-open.side-editor:not(.graph-visit):has(.drawer [aria-invalid='true'])
    .flight-chart {
    max-height: 98px;
  }
}
</style>
