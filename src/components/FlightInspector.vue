<script setup lang="ts">
import MeteorActions from './MeteorActions.vue'
import { authoredLabel } from '../observer/authoredSky'
import { useLandscape } from '../observer/useLandscape'
import { toggleLandscapeView } from '../observer/landscape'
import { exampleEntry } from '../observer/examples'
import { sameSettings } from '../observer/workProtection'
import { landscapes } from '../landscapes/registry'
import EditorHandle from './EditorHandle.vue'
import { useInspectorLayout } from '../observer/useInspectorLayout'
import { useGrip } from '../observer/useGrip'
import { useFlightReadout } from '../observer/useFlightReadout'
import { zoomFlight, type FlightRange } from '../observer/flightZoom'
import { editorPeakSide } from '../observer/flightReadout'
import { useShortcutTitle } from '../observer/shortcuts'
import { stepDuration } from '../observer/timelineSteps'
import PanelClose from './PanelClose.vue'
import { decimal, enhancementDetail, magnitude as mag } from '../observer/measurements'
import { flightVisibility } from '../observer/flightVisibility'
import { flightModelState, flightSnapshot } from '../observer/flightSnapshot'
import { flightToolFor } from '../observer/flightTools'
import { usePanelFocus } from '../observer/usePanelFocus'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import {
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Layers,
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
import { formatMetric, modelColors, modelLabels, type Metric } from '../observer/plot'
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
const scenery = useLandscape()
const landscapeChoices = {
  'open-prairie': 'Prairie',
  'mountain-valley': 'Valley',
}
const root = useTemplateRef('root')
const props = defineProps<{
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
const facts = useTemplateRef('facts')
const metric = ref<Metric>('power')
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
const collapsed = ref(false)
const drawer = useTemplateRef('drawer')
const feedbackTarget = useTemplateRef('modelFeedback')
const { compact, short, rail, editing, layout, folded, size, resize, deckHeight } =
  useInspectorLayout(
    ui,
    'flight',
    root,
    drawer,
    () => ui.panel,
    () => {
      ui.panel = null
    },
  )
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
usePanelFocus(drawer, () => ui.panel, 'Overview', 'Tools')
const breakupPanel = useTemplateRef('breakupPanel')
const experimentPanel = useTemplateRef('experimentPanel')
async function showHistory() {
  ui.panel = 'breakup'
  if (folded.value) resize('reopen')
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
  if (key) ui.elementMetric = null
  if (key === 'scattered' && !ui.flashProbe) ui.graphProbe = viewDirection(props.view)
  ui.flashMetric = key
}
const peakEnvironment = computed(
  () => ui.thermal && environmentAtPeak(ui.thermal, site.value, props.optics.conditions, ui.shower),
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
useFlightReadout(
  ui,
  facts,
  playing,
  () => !!(props.restorationFeedback || sample.value?.extrapolated || ui.thermalPreview),
)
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
    ? receivedMagnitude(observer.value, active.value, ui.utcMs, conditions.value.extinction, (d) =>
        terrainBlocks(props.terrain, d),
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
              ? formatMetric(quantity.value.metric, s, observer.value, props.optics, props.terrain)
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
const windowRange = shallowRef<FlightRange>(null)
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
  if (compact.value && ui.panel && saved.folded !== folded.value)
    resize(saved.folded ? 'collapsed' : 'reopen')
}
defineExpose({ workspaceKind: 'flight', readSnapshot, readFlightEditor, restoreFlightEditor })
const from = computed(() => windowRange.value?.[0] ?? ui.start)
const to = computed(() => windowRange.value?.[1] ?? ui.stop)
const zooming = ref(false)
const desktopZoom = useTemplateRef('desktopZoom')
const compactZoom = useTemplateRef('compactZoom')
const advancing = computed(() => playing.value && !zooming.value)

function openZoom() {
  props.holdGraphZoom(true)
  zooming.value = true
}

function focusZoom() {
  if (editing.value || props.graphHidden || zooming.value || document.querySelector('dialog[open]'))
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
function zoom(factor: number | 'full', anchorMs: number) {
  const next = factor === 'full' ? null : zoomFlight(ui, windowRange.value, factor, anchorMs)
  if (zooming.value && next !== windowRange.value) playing.value = false
  windowRange.value = next
}

// A hidden row must never hold the sky. Let a new editor or dialog keep
// focus rather than sending it back to the departing zoom launcher.
watch([editing, () => props.graphHidden, () => props.entry.id, () => ui.panel], () => closeZoom())
watch(playing, (play) => {
  if (play) closeZoom()
})
watch(zooming, (open, _, cleanup) => {
  if (!open) return
  const outside = (event: FocusEvent) => {
    if (
      event.target instanceof Element &&
      !root.value?.querySelector('.deck')?.contains(event.target)
    )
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
)
const previousIndex = computed(() => ui.entryMinute.findIndex((e) => e.id === props.entry.id))
function neighbor(offset: number) {
  const e = ui.entryMinute[previousIndex.value + offset]
  if (e) emit('select', e)
}
const showCamera = computed(
  () =>
    !showingAppearance.value &&
    !showingExperiment.value &&
    ui.panel !== 'emission' &&
    ui.panel !== 'after',
)

watch(
  () => [ui.panel, ui.emissionTab, ui.appearanceTab, ui.illuminationTab],
  () => drawer.value?.scrollTo(0, 0),
)
watch(
  () => props.entry.id,
  () => {
    windowRange.value = null
    collapsed.value = false
  },
)
const { cue, events: gripEvents } = useGrip(
  () => false,
  (delta) => {
    const fold = delta === 'tap' ? !collapsed.value : delta > 0
    return fold === collapsed.value ? null : fold
  },
  (fold) => (collapsed.value = fold),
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
    :class="[layout, { fold: collapsed }]"
    :style="{ '--deck': deckHeight + 'px', '--tone': modelColors[ui.current] }"
  >
    <div class="upper" :inert="editing">
      <div
        v-if="!ui.panel || (folded && !rail)"
        ref="facts"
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
          <small v-else-if="ui.current !== ui.skyModel">Sky · {{ modelLabels[ui.skyModel] }}</small>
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
              sample ? formatMetric('power', sample, observer, optics, terrain, 'standalone') : '—'
            }}
          </dd>
          <dt v-show="ui.compare" class="extra">Geometric mag</dt>
          <dd v-show="ui.compare" class="extra" data-testid="apparent-mag">
            {{ mag(ui.reading?.apparentMag) }}
          </dd>
          <dt class="received">Received mag</dt>
          <dd data-testid="received-mag">{{ received }}</dd>
        </dl>
        <div v-if="visibility" class="visibility" aria-label="Whole flight visibility" role="group">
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
      </div>
      <Teleport to="#more-camera" defer :disabled="!short || !compact">
        <div class="sky-actions" v-show="showCamera || folded || short">
          <button
            aria-label="Frame flight"
            :title="shortcut('Frame flight', 'R')"
            @click="emit('frame')"
          >
            <Scan /><span v-if="short">Frame flight</span>
          </button>
          <button
            aria-label="Center meteor"
            title="Center meteor"
            :disabled="!ui.reading"
            @click="emit('center')"
          >
            <LocateFixed /><span v-if="short">Center meteor</span>
          </button>
          <button
            aria-label="Follow"
            title="Follow meteor"
            :aria-pressed="ui.follow"
            @click="ui.follow = !ui.follow"
          >
            <Focus /><span>Follow</span>
          </button>
          <button
            aria-label="Flight paths"
            :title="shortcut('Flight paths', 'T')"
            :aria-pressed="ui.paths"
            @click="ui.paths = !ui.paths"
          >
            <Route /><span v-if="short">Flight paths</span>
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
          <span class="camera"
            >{{ wrap(Math.round(view.azimuth)) }}° AZ · {{ view.altitude.toFixed(0) }}° ALT ·
            {{ view.fov.toFixed(0) }}° FOV</span
          >
        </div>
      </Teleport>
      <div class="neighbors">
        <slot name="navigation">
          <button aria-label="Previous entry" :disabled="previousIndex <= 0" @click="neighbor(-1)">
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
        :inert="editing"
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
    <div class="deck ui-deck">
      <div class="sheet">
        <button
          :aria-label="ui.shower.name"
          :aria-expanded="!collapsed"
          class="grip"
          :data-grip-direction="cue"
          v-on="gripEvents"
        >
          <component :is="collapsed ? ChevronUp : ChevronDown" />{{
            collapsed ? modelLabels[ui.current] : ui.shower.name
          }}
        </button>
        <button
          :aria-pressed="ui.compare"
          :disabled="!ui.canCompare"
          @click="ui.compare = !ui.compare"
        >
          <Layers />Compare
        </button>
      </div>
      <div class="model-space">
        <aside class="models ui-panel" :aria-label="ui.shower.singular + ' entry inspector'">
          <FlightModels
            :inspection="ui"
            :cards="cards"
            :quantity="quantity"
            @peak="emit('peak', $event)"
          />
        </aside>
      </div>
      <FlightCalculationStatus
        :inspection="ui"
        :editing="editing"
        :trial-editor="trialEditor"
        :model-feedback="folded ? null : feedbackTarget"
        :draft="!!(experimentPanel?.hasDraft || breakupPanel?.hasDraft)"
      />
      <FlightPlot
        v-model:metric="metric"
        :zooming="zooming"
        :inactive="graphHidden || editing"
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
      <div class="bar">
        <div class="playback">
          <button :aria-label="'Back ' + stepDuration(step)" @click="seek(ui.utcMs - step)">
            <StepBack />{{ step }} ms
          </button>
          <button class="play ui-primary" :disabled="ui.activeBlocked" @click="togglePlayback">
            <Pause v-if="advancing" fill="currentColor" /><Play v-else fill="currentColor" />{{
              advancing ? 'Pause' : 'Play'
            }}
          </button>
          <button :aria-label="'Forward ' + stepDuration(step)" @click="seek(ui.utcMs + step)">
            {{ step }} ms<StepForward />
          </button>
          <strong class="edit-stamp ui-number"
            ><span v-if="showingExperiment">Cursor</span>+{{
              ((ui.utcMs - ui.start) / 1000).toFixed(3)
            }}
            s</strong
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
        <Teleport to="#more-playback" :disabled="!compact" defer>
          <div class="play-options">
            <span class="speed-title" v-if="compact">Speed</span>
            <select aria-label="Playback speed" v-model.number="rate">
              <option v-for="n in [0.01, 0.05, 0.1, 0.25, 0.5, 1]" :key="n" :value="n">
                {{ n }}×
              </option>
            </select>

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
              :disabled="ui.activeBlocked || !ui.active?.light.peak"
              @click="emit('peak', ui.current)"
            >
              Emission peak
            </button>
            <button
              :disabled="ui.activeBlocked"
              @click="goTo(active ? lastHead(active) : undefined)"
            >
              {{ empirical ? 'Extinction' : 'Terminal' }}
            </button>
          </div>
        </Teleport>
      </div>
    </div>
    <div
      v-if="ui.panel"
      ref="drawer"
      role="region"
      aria-labelledby="flight-drawer-title"
      tabindex="-1"
      class="drawer ui-panel ui-drawer"
      :class="{
        spectral: ui.panel === 'emission' || showingAppearance,
        appearance: showingAppearance,

        'with-camera': showCamera,
      }"
    >
      <EditorHandle
        v-if="compact"
        :title="title"
        close-label="Close panel"
        :size="size"
        :rail="rail"
        @resize="resize"
        @close="ui.panel = null"
      />
      <div class="drawer-head ui-heading">
        <span id="flight-drawer-title">{{ title }}</span>
        <!-- The detailed trial status may be below the desktop scrollport.
             Keep the single live announcement in FlightCalculationStatus. -->
        <small
          v-if="
            trialEditor && ui.calculationModel === 'experiment' && ui.calculationPhase === 'working'
          "
          aria-hidden="true"
          class="trial-progress"
          >Calculating…</small
        >
        <div
          class="color-mode ui-segments"
          v-if="ui.panel === 'emission'"
          role="group"
          aria-label="Selected meteor color"
        >
          <button :aria-pressed="!ui.spectral" @click="ui.spectral = false">Classic</button>
          <button :aria-pressed="ui.spectral" @click="ui.spectral = true">Spectral</button>
        </div>
        <div
          class="color-mode ui-segments"
          v-if="showingAppearance"
          role="group"
          aria-label="Appearance comparison"
        >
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
        <PanelClose v-if="!compact" label="Close panel" @click="ui.panel = null" />
      </div>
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
          :aria-description="id !== 'material' ? (ui.experimentReason ?? undefined) : undefined"
          :aria-pressed="ui.panel === id"
          @click="ui.panel = id"
        >
          {{ label }}
        </button>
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
        <p v-else>{{ modelLabels[ui.current] }} · All branches</p>
        <h3>Persistent train</h3>
        <p>
          Follow the glowing vapor for 15 minutes. Synthetic winds and relative light illustrate how
          it moves and fades.
        </p>
        <button :disabled="!ui.canStudy" @click="emit('train')">
          {{ ui.trainEnabled ? 'Resume train' : 'Simulate persistent train' }}
        </button>
        <h3>Observer recovery</h3>
        <p>
          Compare how a flash affects sensitivity and star visibility at a fixed gaze. These
          experimental estimates leave reference sightings unchanged.
        </p>
        <button :disabled="!ui.canStudy" @click="emit('recovery')">Study recovery</button>
      </div>
      <MaterialDetails
        v-else-if="ui.panel === 'material' && ui.material"
        :material="ui.material"
        :model="ui.current"
        :entry="entry"
        :trial="ui.trial"
        :thermal-reason="ui.experimentReason"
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
            ref="experimentPanel"
            :inspection="ui"
            :entry="entry"
            @replay="loopTrial"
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
          <!-- The compact drawer covers the original model controls in the timeline. -->
          <FlightModels
            v-if="editing"
            :inspection="ui"
            :cards="cards"
            :quantity="quantity"
            @peak="emit('peak', $event)"
            embedded
          />
          <p class="model-guide">
            The shower uses {{ modelLabels[ui.skyModel] }}.
            <template v-if="ui.applied"
              >This authored meteor uses its applied Thermal trial.</template
            >
            Switching models here keeps the cursor time and leaves the observation unchanged. Each
            emission peak marks maximum emitted power in seconds after entry.
          </p>
          <p class="model-guide">
            Compare overlays available model curves and peak markers. Element and lighting graphs
            show one solution, so model cards compare emitted power at the cursor.
          </p>
          <p v-for="info in descriptions" :key="info.model" class="model-guide">
            <strong>{{ modelLabels[info.model] }}</strong> · {{ info.description }}
          </p>
        </template>
      </FlightDetails>
      <MeteorActions
        v-if="
          showingExperiment || (ui.trial && (ui.panel === 'emission' || ui.panel === 'appearance'))
        "
        :ui="ui"
        :draft="!!(experimentPanel?.hasDraft || breakupPanel?.hasDraft)"
      />
      <div v-if="ui.panel === 'info'" ref="modelFeedback" class="model-calculation"></div>
    </div>
  </div>
</template>
<style scoped>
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
.after-flight h3 {
  margin: var(--space-1) 0 0;
  padding-top: var(--space-3);
  font-size: var(--size-section);
  font-weight: 550;
  border-top: 1px solid var(--line);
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
  /* The timeline owns its intrinsic height. CSS sizes the editor in
     the remaining row before ResizeObserver reads either rectangle. */
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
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
.upper {
  container: flight-sky / size;
  position: absolute;
  inset: max(60px, 48px + env(safe-area-inset-top)) var(--desk-right) calc(var(--deck) + 12px)
    var(--desk-left);
}
.workspace button svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.facts {
  position: absolute;
  top: 45%;
  left: 0;
  transform: translateY(-50%);
  text-shadow:
    0 1px 5px #000,
    0 0 18px #040715;
  width: 232px;
  color: var(--secondary);
  isolation: isolate;
}
.facts::before {
  content: '';
  position: absolute;
  inset: -12px -8px -12px -12px;
  z-index: -1;
  background: color-mix(in srgb, var(--panel) 86%, transparent);
  border-radius: var(--radius-panel);
}
.shower {
  font-size: var(--size-note);
  text-transform: uppercase;
  letter-spacing: 0.115em;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.shower i {
  width: 3px;
  height: 3px;
  background: #a5afc4;
  border-radius: 50%;
}
.stream-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.shower span:not(.stream-name) {
  font-size: var(--size-note);
  letter-spacing: 0;
  text-transform: none;
  color: var(--tone);
}
h2 {
  color: var(--text);
  margin: 5px 0;
  font-size: var(--size-value);
  font-weight: 550;
}
.whole {
  display: none;
}
.place {
  font-size: var(--size-body);
}
dl {
  margin: 16px 0 11px;
  font-size: var(--size-body);
  gap: 7px 14px;
  width: 100%;
  min-width: 178px;
  grid-template-columns: auto 1fr;
}
dd {
  color: var(--text);
  font: var(--size-note) var(--font-mono);
}
.sky-actions,
.neighbors {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.workspace .sky-actions button,
.neighbors > button {
  background: #131c2bce;
  border-color: var(--thin);
  padding: 6px 8px;
}
.workspace .sky-actions button[aria-pressed='true'] {
  background: #103031e8;
  color: var(--mint);
}
.sky-actions,
.neighbors {
  position: absolute;
  bottom: 0;
  max-width: 50%;
  color: #d9e0ef;
}
.sky-actions {
  left: 0;
}
.neighbors {
  right: 0;
  pointer-events: auto;
  font-size: var(--size-body);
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
.camera {
  font: var(--size-axis) var(--font-mono);
  margin-left: var(--space-2);
}
.camera,
.neighbors > span {
  background: var(--label-background);
  border-radius: var(--radius-control);
  box-shadow: 0 0 0 2px var(--label-background);
}
.workspace .caution {
  color: #ffba7c;
  padding-left: 0;
  font-size: var(--size-note);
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
.model-space {
  display: contents;
}
.models,
.drawer {
  pointer-events: auto;
}
.models {
  position: absolute;
  right: var(--desk-right);
  bottom: calc(100% + (100dvh - var(--deck) - 20px) / 2);
  transform: translateY(50%);
  width: clamp(260px, 20vw, 288px);
  padding: var(--space-3);
  max-height: calc(100dvh - var(--deck) - 123px);
  overflow: auto;
}
.drawer .observed-now {
  width: 100%;
  font-size: var(--size-body);
  gap: 6px;
  margin: 0 0 12px;
  color: var(--sub);
}
.drawer-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  color: var(--sub);
}
.drawer {
  z-index: 4;
  grid-row: 1 / 2;
  position: absolute;
  --drawer-top: max(62px, 48px + env(safe-area-inset-top));
  top: var(--drawer-top);
  left: var(--desk-left);
  width: min(336px, 100vw - var(--desk-left) - var(--desk-right));
  max-height: calc(100% - var(--drawer-top) - 16px);
  scroll-padding-top: calc(var(--control-height) + var(--space-4));
  overflow-y: auto;
  padding: 0 var(--panel-pad) var(--panel-pad);
  overscroll-behavior: contain;
}
/* Keep camera actions accessible below the drawers which leave them visible. */
@media (min-width: 761px) {
  .drawer.with-camera {
    max-height: calc(100% - var(--drawer-top) - 16px - var(--control-height));
  }
}
/* Keep model feedback in the editor without covering the focused option.
   On very short screens let the entire editor scroll below its handle. */
@media (min-width: 560px) and (min-height: 300px), (min-height: 550px) {
  .workspace:not(.editor-folded) .drawer:has(.model-body) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(44px, 1fr) auto;
  }
  .model-body {
    overflow-y: auto;
    scrollbar-width: thin;
    scroll-padding-block: var(--space-1);
  }
}
.model-calculation:has(.calculation-panel) {
  margin-top: var(--space-1);
}
.drawer-head {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: var(--space-2) var(--panel-pad);
  margin: 0 calc(-1 * var(--panel-pad));
  background: var(--panel);
  color: var(--tone);
}
.drawer-head .ui-icon {
  color: var(--text);
}
.trial-progress {
  margin-left: auto;
  color: var(--secondary);
  font-size: var(--size-note);
}
.color-mode button {
  padding: 3px clamp(6px, 1.05vw, 15px);
  font-size: var(--size-note);
}
.appearance .color-mode button {
  min-width: 43px;
}
.drawer.spectral {
  padding-bottom: 10px;
}
@media (min-width: 761px) {
  .drawer.spectral {
    width: min(380px, 38vw);
  }
}
.deck {
  --plot-height: clamp(114px, 20dvh, 215px);
  grid-row: 2;
  position: relative;
  min-width: 0;
  pointer-events: auto;
  padding: var(--space-3) var(--desk-right) max(var(--space-3), env(safe-area-inset-bottom))
    var(--desk-left);
}
.zoom-button {
  border-color: var(--line);
}
@media (pointer: coarse) {
  .zoom-button {
    width: var(--target);
    min-height: var(--target);
  }
}
.bar button:not(.play, [aria-pressed='true']),
.sheet button:not([aria-pressed='true']) {
  background: transparent;
}
.bar button:enabled:not(.play):hover {
  background: var(--hover);
}
.sheet {
  display: none;
}
.bar {
  border-top: 1px solid var(--thin);
  padding-top: 10px;
  margin-top: var(--space-2);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
}
.bar > div {
  display: flex;
  align-items: center;
  gap: 3px;
}
.playback .play {
  border-radius: 22px;
  min-width: 96px;
  min-height: 38px;
  font-weight: 550;
  font-size: var(--size-body);
}
.bar button {
  white-space: nowrap;
}
.jumps button {
  color: var(--sub);
}
@media (min-width: 881px) and (min-height: 600px) and (max-height: 685px) {
  .workspace .deck {
    --plot-height: 22dvh;
  }
}
@media (max-height: 820px) {
  .models {
    padding: 8px 10px;
  }
  dl {
    margin: 10px 0;
    row-gap: var(--space-1);
    font-size: var(--size-body);
  }
}
@media (max-height: 685px) {
  .deck {
    --plot-height: 108px;
    padding-block: var(--space-2) max(var(--space-2), env(safe-area-inset-bottom));
  }
  .bar {
    padding-top: 6px;
    margin-top: var(--space-1);
  }
  .extra {
    display: none;
  }
  .models {
    max-height: calc(100dvh - var(--deck) - 136px);
  }
}
@media (max-width: 1000px) {
  .bar button {
    padding-inline: 6px;
  }
  .camera,
  .sky-actions span {
    display: none;
  }
  .playback .play {
    min-width: 79px;
  }
}
@media (max-width: 880px) {
  .bar button {
    padding-inline: var(--space-1);
    font-size: var(--size-note);
    gap: 3px;
  }
  .bar select {
    font-size: var(--size-note);
    padding-inline: 2px;
  }

  .workspace {
    --desk: 14px;
  }
}
@media (max-width: 760px) and (orientation: portrait), (max-width: 439px) {
  .deck {
    padding: 0 12px max(9px, env(safe-area-inset-bottom));
    --plot-height: clamp(78px, 14dvh, 138px);
  }
  .sheet {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-block: 2px;
  }
  .sheet button {
    padding: 4px 6px;
    font-size: var(--size-note);
  }
  .sheet .grip {
    touch-action: pan-x pinch-zoom;
    cursor: ns-resize;
    color: var(--tone);
    padding-left: 0;
    gap: 2px;
  }
  .models {
    position: static;
    transform: none;
    width: auto;
    padding: 0;
    margin: 0 0 9px;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    background: none;
    overflow: visible;
    max-height: none;
    backdrop-filter: none;
  }
  .extra {
    display: none;
  }
  .bar {
    flex-wrap: wrap;
    gap: var(--space-1);
    justify-content: center;
  }
  .bar button {
    padding-inline: 5px;
  }
  .playback,
  .play-options {
    flex: 1;
    justify-content: space-between;
  }
  .jumps {
    justify-content: space-between;
    width: 100%;
  }
  .bar .play {
    min-height: var(--control-height);
  }
  .bar .play-options {
    flex: 0;
  }
  .facts::before {
    inset: -6px -4px -6px -6px;
    border-radius: var(--radius-control);
  }
  .upper {
    top: 56px;
  }
  .facts {
    width: min(146px, 39vw);
  }
  .facts h2 {
    font-size: var(--size-title);
    margin: 4px 0;
  }
  .shower {
    font-size: var(--size-axis);
    gap: 3px;
    letter-spacing: 0.05em;
  }
  .shower span,
  .place {
    font-size: var(--size-axis);
  }
  dl {
    min-width: 0;
    gap: 5px 8px;
    font-size: var(--size-note);
  }
  dd {
    font-size: var(--size-axis);
  }
  .workspace .peak-guide {
    font-size: var(--size-axis);
  }
  .workspace .peak-guide:before {
    width: 6px;
  }
  .sky-actions {
    gap: 1px;
  }
  .neighbors {
    max-width: 49%;
  }
  .workspace .sky-actions button {
    padding: 3px 5px;
  }
  .neighbors :deep(.pager button) {
    font-size: 0;
    padding: 0;
    gap: 1px;
  }
  .neighbors :deep(.pager) {
    gap: 1px;
    padding: 0 4px;
  }
  .neighbors :deep(.pager button:nth-child(2)) {
    width: 32px;
  }
  .neighbors :deep(.pager button:last-child) {
    padding: 0;
    width: 36px;
  }
  .neighbors > span {
    font-size: var(--size-axis);
  }
  .fold .models,
  .fold .jumps,
  .fold .play-options,
  .fold .sheet > button:not(.grip) {
    display: none;
  }
  .fold .sheet {
    justify-content: center;
  }
  .fold .deck {
    --plot-height: 72px;
  }
  .fold .playback {
    justify-content: center;
  }
}
@media (max-width: 479px) and (orientation: portrait) {
  .bar {
    column-gap: 6px;
  }
  .bar .playback {
    flex-basis: 100%;
    justify-content: center;
    gap: 7px;
  }
  .bar .play-options,
  .bar .jumps {
    justify-content: center;
    gap: var(--space-1);
  }

  .bar .play-options {
    flex: 0 1 auto;
  }
  .bar .jumps {
    width: auto;
    flex: 1;
  }
  .bar .jumps button {
    padding: 2px;
    font-size: var(--size-axis);
  }
  .bar .play-options button {
    font-size: var(--size-axis);
    padding: 3px;
  }
  .bar select {
    padding-inline: 1px;
  }
}
@media (max-width: 369px) {
  .sheet button {
    font-size: var(--size-axis);
    padding: 3px;
  }
  .bar .jumps {
    width: 100%;
    flex: auto;
  }
  .bar .play-options {
    flex: 1;
  }
  .neighbors > span {
    font-size: 0;
  }
}
@media (max-height: 665px) and (orientation: portrait) {
  .deck {
    --plot-height: 75px;
  }
  .facts .place {
    display: none;
  }
  .models {
    margin-bottom: 3px;
  }
  .upper {
    top: 48px;
  }
  .facts {
    top: 36%;
  }
  .facts .visibility {
    margin: 0;
    padding-top: 2px;
  }
  .facts h2 {
    margin-block: 2px;
  }
  .facts dl {
    margin-block: var(--space-1);
    row-gap: 2px;
  }
}
@media (max-height: 555px) and (orientation: landscape) and (min-width: 440px) {
  .workspace {
    --desk: 12px;
  }
  .upper {
    top: 41px;
    bottom: calc(var(--deck) + 4px);
  }
  /* Browser bars and cutouts change the available card space without
     necessarily changing the layout breakpoint. */
  .model-space {
    display: block;
    position: absolute;
    inset: auto var(--desk-right) calc(100% + 4px) var(--desk-left);
    height: calc(100dvh - var(--deck) - var(--editor-top) - 4px);
    container: flight-models / size;
    pointer-events: none;
  }
  .models {
    width: 208px;
    padding: 4px 7px;
    max-height: 100%;
    bottom: 50%;
    right: 0;
  }
  .deck {
    --plot-height: clamp(64px, 19dvh, 94px);
    padding: 4px 10px;
  }
  .bar {
    margin-top: 2px;
    padding-top: 3px;
  }
  .bar button {
    padding: 2px 3px;
    min-height: 27px;
  }
  .bar select {
    min-height: 27px;
    padding: 2px;
  }
  .playback .play {
    min-width: 60px;
  }
  .camera,
  .place {
    display: none;
  }
  .bar .jumps {
    gap: 0;
  }
  .jumps button {
    font-size: var(--size-axis);
  }
  .facts {
    width: 218px;
    top: 39%;
  }
  .facts .extra {
    display: none;
  }
  .facts dl {
    font-size: var(--size-axis);
    row-gap: 2px;
    margin: 3px 0;
  }
  .facts h2 {
    font-size: var(--size-title);
    margin: 2px 0;
  }
  .facts dd {
    font-size: var(--size-axis);
  }
  .neighbors {
    right: 50%;
    transform: translateX(50%);
    bottom: 0;
  }
  .neighbors :deep(.pager button) {
    font-size: 0;
    padding: 0;
    gap: 0;
  }
  .neighbors :deep(.pager) {
    margin: 0;
    gap: 6px;
  }
}

@media (min-width: 761px) and (max-height: 700px) {
  .models:has(.trial) {
    padding-block: 6px;
  }
}
@media (max-width: 820px) {
  .bar .playback {
    gap: 2px;
  }
}
@media (max-width: 380px) {
  .bar .playback button {
    padding-inline: 3px;
    gap: 3px;
  }
  .bar .playback .play {
    min-width: 65px;
  }
}
@media (min-width: 440px) and (max-width: 760px) and (orientation: landscape) {
  .bar {
    display: grid;
    grid-template-columns: auto auto auto;
    justify-content: space-between;
  }
  .bar button,
  .bar select {
    font-size: var(--size-axis);
    padding: 3px 2px;
    gap: 3px;
  }
  .bar .playback .play {
    min-width: 44px;
    font-size: 0;
    gap: 0;
  }
  .workspace .neighbors :deep(.pager button) {
    font-size: 0;
    gap: 0;
  }
  .workspace .neighbors :deep(.pager) {
    padding: 0 4px;
  }
}
@media (min-width: 440px) and (max-height: 350px) {
  .models {
    padding-block: 3px;
  }
  .facts dl {
    min-width: 130px;
  }
  .workspace .sky-actions button {
    padding: 1px 5px;
    min-height: 24px;
  }
  .facts {
    top: 38%;
  }
  .workspace .peak-guide {
    font-size: var(--size-axis);
    min-height: 24px;
  }
}
@media (max-width: 439px) and (max-height: 500px) {
  .deck {
    --plot-height: 62px;
  }
  /* Let Teleport move the camera and playback controls into More.
     Hiding them first would discard keyboard focus before the handoff. */
  .place,
  .facts dl {
    display: none;
  }
  .workspace .sheet {
    display: flex;
    justify-content: space-between;
  }
  .upper {
    top: 40px;
  }
  .facts {
    top: 45%;
  }
}
@media (orientation: landscape) and (max-height: 415px) and (min-width: 440px) {
  .models {
    width: clamp(166px, 33vw, 208px);
    padding: var(--space-1);
    border-radius: 10px;
  }
  .facts {
    top: 37%;
  }
  .facts dl,
  .workspace .sky-actions button,
  .workspace .neighbors > button {
    margin-block: 3px;
    font-size: var(--size-axis);
    row-gap: 3px;
    min-width: 0;
  }
  .facts dd {
    font-size: var(--size-axis);
  }
  .sky-actions {
    gap: 2px;
  }
  .workspace .sky-actions button,
  .workspace .neighbors > button {
    padding: 3px 4px;
    min-height: 24px;
  }
  .bar .playback .play {
    min-height: 29px;
  }
  .upper {
    top: 45px;
    bottom: calc(var(--deck) + 2px);
  }
}
@media (orientation: landscape) and (min-width: 440px) and (max-height: 350px) {
  .facts dl {
    display: none;
  }
  .facts {
    top: 35%;
  }
  .workspace .neighbors {
    bottom: 2px;
  }
}
@media (max-height: 350px) {
  .workspace .peak-guide,
  .workspace .peak-guide.named {
    font-size: 0;
    gap: 0;
    padding: 0;
    width: 24px;
    min-height: 24px;
  }
  .peak-guide.named span {
    display: none;
  }
  .workspace .peak-guide:before {
    display: block;
    height: 2px;
  }
}
@media (orientation: landscape) and (min-width: 440px) and (max-width: 565px) {
  .bar {
    display: flex;
  }
  .bar .playback button {
    gap: 1px;
    padding: 1px;
  }
  .bar .playback .play {
    min-width: 28px;
  }
  .bar .playback button:nth-child(4) {
    display: none;
  }
  .bar .jumps button {
    font-size: var(--size-axis);
    padding: 1px;
  }
  .workspace .neighbors {
    right: 56%;
  }
}
@media (min-width: 440px) and (max-width: 760px) and (min-height: 556px) and (orientation: landscape) {
  .bar .playback .play {
    min-width: 28px;
  }
  .deck {
    --plot-height: 90px;
  }
  .models {
    width: 208px;
  }
  .upper .facts {
    width: 165px;
  }
  .upper .facts dl {
    min-width: 125px;
  }
}
.workspace .scope {
  display: flex;
  gap: var(--space-1);
  padding: 3px 6px;
  font-size: var(--size-note);
  color: var(--tone);
  background: #10192ac9;
  white-space: nowrap;
}
@media (max-width: 380px) {
  .sheet button {
    padding-inline: 3px;
    font-size: var(--size-axis);
  }
}
@media (max-height: 415px) and (orientation: landscape) {
  .workspace .scope {
    font-size: var(--size-axis);
    padding-block: 0;
    min-height: 16px;
  }
}
@media (max-width: 760px) {
  .workspace .scope {
    min-height: 18px;
    font-size: var(--size-axis);
    padding-block: 0;
  }
}
@media (max-width: 360px) {
  .facts dl {
    margin-block: var(--space-1);
    font-size: var(--size-axis);
    gap: var(--space-1);
  }
  .facts dd {
    font-size: var(--size-axis);
  }
  .facts .scope {
    font-size: var(--size-axis);
  }
}
@media (pointer: coarse) and (min-height: 601px) {
  .bar .play,
  .drawer-head .ui-icon {
    min-height: var(--target);
    min-width: var(--target);
  }
  .bar .play {
    min-width: 76px;
  }
}
/* Leave the projected head and navigation clear when retry actions share a
   short screen. The detailed values and models remain accessible in Tools. */
@media (max-height: 680px) and (max-width: 760px), (max-height: 465px) {
  .workspace:has(.calculation-panel) .facts :is(dl, .place, .visibility, .caution) {
    display: none;
  }
  .workspace:has(.calculation-panel) .facts {
    top: 0;
    transform: none;
  }
}
@media (max-height: 465px) and (orientation: landscape) {
  .workspace:has(.calculation-panel) .models {
    display: none;
  }
  .workspace:has(.calculation-panel) .upper .neighbors {
    top: 0;
    bottom: auto;
    right: 0;
    transform: none;
  }
  .workspace .deck:has(.calculation-panel) {
    --plot-height: 56px;
  }
}
/* Keep the fixed-field result legible above the camera row on short screens. */
@media (orientation: landscape) and (max-height: 600px) {
  .facts .field-result {
    width: auto;
  }

  .facts h2 small {
    padding-inline-start: var(--space-1);
    display: inline;
  }
  .upper .facts {
    top: 4px;
    transform: none;
  }
  .upper .facts::before {
    inset: -4px -6px;
  }
}
/* Size the readout to the actual gap between the header and measured deck.
   A trial, folded editor or multi-line model name can change that gap. */
@container flight-sky (max-height: 272px) and (min-height: 256px) {
  .upper .facts dl {
    margin-block: var(--space-1);
    row-gap: 2px;
  }
  .upper .facts .visibility {
    padding-top: var(--space-1);
  }
}
@container flight-sky (max-height: 255px) {
  .upper .facts {
    top: 5px;
    transform: none;
  }
  .upper .facts :is(.speed, .speed + dd, .place) {
    display: none;
  }
  .upper .facts:has(.scope, .landscape-switch, .caution) dl {
    display: none;
  }
}
@container flight-sky (max-height: 210px) and (max-width: 730px) {
  .upper .facts :is(.height, .height + dd, .power, .power + dd) {
    display: none;
  }
}
@container flight-sky (max-height: 145px) {
  .upper .facts dl {
    display: none;
  }
}
@media (orientation: portrait) and (max-width: 760px) {
  .facts dl {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .facts .shower {
    flex-wrap: wrap;
  }
}
@media (max-width: 360px) and (orientation: portrait) {
  .facts .shower {
    display: grid;
    gap: 0;
  }
  .facts .shower i {
    display: none;
  }
}

/* Model choices and comparison remain available under Tools → Models.
   At narrow landscape sizes the three cards would occupy the graph itself. */
@media (max-width: 439px) and (max-height: 500px), (max-width: 559px) and (max-height: 350px) {
  .workspace .deck :is(.sheet, .models) {
    display: none;
  }
}
@media (orientation: landscape) and (max-height: 420px) {
  /* Two cutouts can leave less space than the nominal screen width.
     Reserve the right edge for entry navigation in the narrow layout. */
  @container flight-models (max-width: 536px) {
    .workspace .deck .models {
      display: none;
    }
  }
  @container flight-sky (max-height: 141px) {
    .upper:has(.sky-actions) .facts:has(button) h2 {
      display: none;
    }
  }
  @container flight-sky (max-height: 110px) {
    .upper:has(.sky-actions) .facts[data-readout='magnitude'] dl,
    .upper:has(.sky-actions) .facts:has(button) .visibility {
      display: none;
    }
  }
  /* Keep the reference result clear of the camera row when browser
     controls leave only two lines above it. */
  @container flight-sky (max-height: 96px) and (min-height: 65px) {
    .upper:has(.sky-actions) .facts:has(button) .shower,
    .upper:has(.sky-actions) .facts h2 small {
      display: none;
    }
    .upper:has(.sky-actions) .facts:not(:has(button)) {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      flex-wrap: wrap;
      width: min(38cqw, 272px);
    }
    .upper:has(.sky-actions) .facts :is(h2, .landscape-switch) {
      margin: 0;
    }
    .upper:has(.sky-actions) .facts .visibility {
      width: 100%;
    }
  }
}
/* Leave space for the camera row when increased text spacing wraps the
   model and speed. Full details remain in Overview. */
@container flight-sky (min-width: 731px) and (max-height: 310px) {
  .upper .facts {
    top: 6px;
    transform: none;
  }
  .upper .facts :is(.place, .speed, .speed + dd) {
    display: none;
  }
  .upper .facts dl {
    margin-block: var(--space-1);
  }
  .upper .facts:has(.scope, .landscape-switch, .caution) dl {
    display: none;
  }
}
@container flight-sky (max-height: 120px) and (max-width: 525px) {
  .upper .facts {
    top: 0;
    transform: none;
  }
  .upper .facts :is(.visibility, .place, dl),
  .upper .facts:has(button) :is(h2, .shower) {
    display: none;
  }
  .upper .neighbors {
    right: 0;
    transform: none;
    z-index: 1;
  }
}
@container flight-sky (max-height: 64px) {
  .upper .facts:not(:has(button)) {
    display: none;
  }
}
@container flight-sky (max-height: 24px) {
  .upper .neighbors,
  .upper .facts {
    display: none;
  }
}
/* When there is only space for one cursor quantity, keep site brightness
   distinct from the whole-flight reference result. */
.upper .facts[data-readout='magnitude'] {
  width: min(33vw, 200px);
}
.upper .facts[data-readout='magnitude'] h2 {
  font-size: var(--size-section);
  margin: 1px 0 3px;
}
.upper .facts[data-readout='magnitude'] dl {
  display: grid;
  margin: 0 0 4px;
  font-size: var(--size-note);
  grid-template-columns: 1fr auto;
}
.facts[data-readout='magnitude'] dl > :not(.received, .received + dd) {
  display: none;
}
.facts[data-readout='magnitude'] .received + dd {
  font-size: var(--size-section);
  font-weight: 600;
}
@media (orientation: portrait) and (min-width: 382px) and (max-width: 760px) {
  .upper .facts[data-readout='strip'] {
    display: grid;
    grid-template-columns: max-content max-content 1fr max-content;
    align-items: baseline;
    width: 100%;
    top: auto;
    bottom: 50px;
    transform: none;
    border-radius: 12px;
    background: #101521ed;
    border: 1px solid var(--line);
    padding: 8px 10px 7px;
    text-shadow: none;
    white-space: nowrap;
    font-size: var(--size-note);
  }
  .facts[data-readout='strip']::before,
  .facts[data-readout='strip'] .shower i {
    display: none;
  }
  .facts[data-readout='strip'] .shower {
    display: contents;
  }
  .facts[data-readout='strip'] .stream-name,
  .facts[data-readout='strip'] h2 {
    font: 600 var(--size-body) var(--font-ui);
    margin: 0;
    text-transform: none;
    letter-spacing: normal;
    color: var(--text);
  }
  .facts[data-readout='strip'] .stream-name::after {
    content: ' · ';
    white-space: pre;
  }
  .facts[data-readout='strip'] .shower span:last-child {
    grid-area: 1 / 3;
    justify-self: center;
    padding-inline: 6px;
    font-size: var(--size-note);
    font-weight: 500;
  }
  .facts[data-readout='strip'] .place {
    display: block;
    font-size: var(--size-note);
  }
  .upper .facts[data-readout='strip'] dl {
    grid-column: 1/-1;
    margin: 7px 0 6px;
    grid-auto-flow: column;
    grid-template-columns: repeat(4, max-content);
    grid-template-rows: auto 16px;
    justify-content: space-between;
    gap: 2px 8px;
    line-height: 1.2;
  }
  .facts[data-readout='strip'] dd {
    font-size: var(--size-note);
    font-weight: 600;
    text-align: left;
  }
  .facts[data-readout='strip'] dd:last-child {
    font-size: 15px;
    text-align: right;
  }
  .facts[data-readout='strip'] .visibility {
    grid-column: 1/-1;
    font-size: var(--size-note);
    padding-top: 5px;
  }
  .facts[data-readout='strip'] .outcome {
    flex-wrap: nowrap;
  }
  .facts[data-readout='strip'] .whole {
    display: inline;
  }
  .facts[data-readout='strip'] .field-result {
    width: auto;
    flex-wrap: nowrap;
  }
  .upper:has([data-readout='strip']) .sky-actions {
    max-width: none;
    gap: var(--space-1);
  }
  .upper:has([data-readout='strip']) :is(.sky-actions, .neighbors) > button {
    width: 39px;
    height: 40px;
  }
}
</style>
