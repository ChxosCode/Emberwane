<script setup lang="ts">
import GraphTools from './GraphTools.vue'
import { useGraphVisit } from '../observer/graphVisit'
import { useShortcuts } from '../observer/shortcuts'
import { createPointerGesture } from '../observer/pointerGesture'
import { graphZoomStep, minimumSpanMs } from '../observer/flightZoom'
import type { GraphSize } from '../observer/flightLayout'
import { useNavigationSurface } from '../observer/navigationSurfaces'
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import ChartReadings from './ChartReadings.vue'
import { flightInterpretation, flightReadings, selectedFirst } from '../observer/chartReadings'
import type { FlightSystem } from '../simulation/fragmentation/types'
import { releaseName } from '../observer/breakup'
import {
  ChevronDown,
  PanelBottomOpen,
  Minimize2,
  Minus,
  MoveUpRight,
  PanelLeftOpen,
  Pin,
  Scan,
  X,
  ZoomIn,
  ZoomOut,
} from '@lucide/vue'
import { standalone } from '../observer/measurements'
import { flightObserver } from '../simulation/flights/observer'
import type { FlightSolution, Model } from '../simulation/solutions'
import type { Environment } from '../simulation/visibility/environment'
import { createCloudOptics } from '../simulation/clouds/direct'
import type { Terrain } from '../observer/terrain'
import {
  flashMetrics,
  skyMetrics,
  surfaceMetrics,
  type FlashMetric,
  type FlashGraph,
} from '../observer/flashPlot'
import {
  elementColors,
  elementDashes,
  elementLabel,
  elementMetrics,
  graphMetals,
  plotElements,
  type ElementGraph,
  type ElementMetric,
  type Metal,
} from '../observer/elementPlot'
import {
  metrics,
  modelColors,
  modelDashes,
  modelLabels,
  plotSeries,
  timeTicks,
  valueScale,
  type Metric,
  type PlotSeries,
} from '../observer/plot'

const graph = useGraphVisit()
const shortcuts = useShortcuts()
const props = defineProps<{
  solutions: readonly FlightSolution[]
  active: Model
  applied: FlightSolution | undefined
  appliedMatch: boolean
  thermalUnapplied: boolean
  system: FlightSystem | null
  total: FlightSolution | null
  componentLabel: string
  compare: boolean
  utcMs: number
  fromMs: number
  toMs: number
  zooming: boolean
  inactive: boolean
  graphSize: GraphSize
  detached: boolean
  fullRange: boolean
  optics: Environment
  terrain: Terrain
  elements: ElementGraph | null
  flash: FlashGraph | null
  thermal: boolean
  failed: boolean
  preview: string
  modelState: string
}>()
const metric = defineModel<Metric>('metric', { required: true })
const emit = defineEmits<{
  history: []
  seek: [utcMs: number]
  zoom: [factor: number | 'full', anchorMs: number, explicit?: boolean]
  closeZoom: []
  toggleDock: []
  toggleSize: [size: 'tiny' | 'large']
  hideGraph: []
  elements: [metric: ElementMetric | null]
  flash: [metric: FlashMetric | null]
}>()
const minimized = computed(() => props.graphSize === 'tiny')
const expanded = computed(() => props.graphSize === 'large')
const shrinkAction = computed(() => (minimized.value ? 'Restore timeline' : 'Minimize timeline'))
const expandAction = computed(() => (expanded.value ? 'Restore graph size' : 'Expand timeline'))
const dockAction = computed(() =>
  props.detached ? 'Attach' : expanded.value ? 'Keep detached' : 'Detach',
)
const chosen = computed<Metric | ElementMetric | FlashMetric>({
  get: () => props.flash?.metric ?? props.elements?.metric ?? metric.value,
  set: (name) => {
    if (Object.hasOwn(flashMetrics, name)) {
      emit('flash', name as FlashMetric)
      return
    }
    emit('flash', null)
    if (Object.hasOwn(elementMetrics, name)) emit('elements', name as ElementMetric)
    else {
      emit('elements', null)
      metric.value = name as Metric
    }
  },
})
const colors = { ...modelColors, ...elementColors }
const dashes = { ...modelDashes, ...elementDashes }
const hidden = ref(new Set<Metal>())
watch(chosen, () => hidden.value.clear())
function toggleMetal(key: Metal) {
  if (hidden.value.has(key)) hidden.value.delete(key)
  else if (props.elements && hidden.value.size < graphMetals(props.elements.metric).length - 1)
    hidden.value.add(key)
  else hidden.value.clear()
}
const groups = new Map<string, Metric[]>()
for (const name of Object.keys(metrics) as Metric[]) {
  const [group] = metrics[name]
  if (!groups.has(group)) groups.set(group, [])
  groups.get(group)!.push(name)
}
const logMetrics = ref(new Set<Metric | ElementMetric | FlashMetric>(['density']))
const supportsLog = computed(
  () =>
    props.flash ||
    [
      'density',
      'mass',
      'massLoss',
      'deceleration',
      'solid',
      'released',
      'rate',
      'signal',
      'ratios',
    ].includes(chosen.value),
)
const logarithmic = computed(() => logMetrics.value.has(chosen.value))
function toggleScale() {
  if (logarithmic.value) logMetrics.value.delete(chosen.value)
  else logMetrics.value.add(chosen.value)
}
const wrap = useTemplateRef('wrap')
const scrubber = useTemplateRef('scrubber')
const width = ref(680),
  height = ref(120)
// The native menu keeps the complete names. Compact only the closed picker
// so the units and cursor measurement stay together in the flyout.
const compactNames: Partial<Record<Metric, string>> = {
  power: 'Power',
  absolute: 'Absolute',
  received: 'Received',
  efficiency: 'Efficiency',
  mass: 'Mass',
  massLoss: 'Loss rate',
  deceleration: 'Decel.',
  lag: 'Lag',
  angular: 'Angular',
  dissipation: 'Dissipation',
  density: 'Density',
  range: 'Range',
  core: 'Core temp.',
  pressure: 'Pressure',
  separation: 'Separation',
  vaporized: 'Vaporized',
}
const quantity = computed(() => {
  if (props.flash) {
    const [label, unit, short] = flashMetrics[props.flash.metric]
    return (width.value < (props.flash.surface ? 780 : 550) ? short : label) + ' (' + unit + ')'
  }
  if (props.elements) {
    const [label, unit, short] = elementMetrics[props.elements.metric]
    return width.value < 500
      ? short + ' · ' + (unit === 'relative' ? 'rel.' : unit)
      : label + ' (' + unit + ')'
  }
  const [, label, unit] = metrics[metric.value]
  const name = width.value < 580 ? (compactNames[metric.value] ?? label) : label
  return name + ' (' + unit + ')'
})
let resize: ResizeObserver | undefined
onMounted(() => {
  resize = new ResizeObserver(([entry]) => {
    if (!entry?.contentRect.width) return
    width.value = entry.contentRect.width
    if (entry.contentRect.height) height.value = entry.contentRect.height
    resetGesture()
  })
  resize.observe(wrap.value!)
  window.addEventListener('blur', resetGesture)
  window.addEventListener('resize', resetGesture)
  document.addEventListener('fullscreenchange', resetGesture)
})
onBeforeUnmount(() => {
  resize?.disconnect()
  window.removeEventListener('blur', resetGesture)
  window.removeEventListener('resize', resetGesture)
  document.removeEventListener('fullscreenchange', resetGesture)
})

const entryMs = computed(() => props.solutions[0]?.entry.utcMs ?? props.fromMs)
const span = computed(() => Math.max(0.001, props.toMs - props.fromMs))
const atMinimum = computed(() => span.value <= minimumSpanMs)
const zoomRow = useTemplateRef('zoomRow')
const zoomIn = useTemplateRef('zoomIn')
const zoomOut = useTemplateRef('zoomOut')
useNavigationSurface(() => zoomRow.value, {
  overlay: true,
  dismiss: () => emit('closeZoom'),
})
watch(
  zoomRow,
  (row) => {
    if (row) (atMinimum.value ? zoomOut.value : zoomIn.value)?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)
function zoomKey(e: KeyboardEvent) {
  // Keep arrows in the graph instead of steering the camera. Enter and
  // Space still activate native buttons even with letter shortcuts off.
  if (e.key.startsWith('Arrow')) e.stopPropagation()
  if (['+', '=', '-'].includes(e.key)) key(e)
}
const left = computed(() => (width.value < 500 ? 42 : 52))
const right = computed(() =>
  props.toMs - entryMs.value >= 10000 ? 32 : span.value < 200 ? 28 : width.value < 500 ? 21 : 27,
)
const innerWidth = computed(() => Math.max(1, width.value - left.value - right.value))
const top = 8
// Very short landscape panels use a tighter time axis. Reserve enough
// height between the first and last labels to keep both readable.
const shortPlot = computed(() => height.value < 52)
const bottom = computed(() => Math.max(top + 1, height.value - (shortPlot.value ? 15 : 21)))
const x = (ms: number) => left.value + ((ms - props.fromMs) / span.value) * innerWidth.value
const yAt = (fraction: number) => top + fraction * (bottom.value - top)
const releases = computed(() => {
  const events = props.system?.events ?? []
  return events.map((event, i) => ({
    time: entryMs.value + event.elapsedS * 1000,
    kind: event.kind,
    name: releaseName(event),
    id: i,
  }))
})
const visibleReleases = computed(() =>
  releases.value.filter((e) => e.time >= props.fromMs && e.time <= props.toMs),
)
const erosion = computed(() => {
  const points = releases.value.filter((r) => r.kind === 'erosion')
  if (points.length < 2) return null
  const a = Math.max(props.fromMs, points[0]!.time),
    b = Math.min(props.toMs, points.at(-1)!.time)
  return a < b ? { start: x(a), width: x(b) - x(a) } : null
})
const formatTime = (ms: number) => new Date(ms).toISOString().slice(11, 23)
const formatElapsed = (ms: number) => '+' + ((ms - entryMs.value) / 1000).toFixed(3) + ' s'
const site = computed(() => props.optics.sky.site)
const observer = computed(() => flightObserver(site.value))
const extinction = computed(() => props.optics.conditions.extinction)
// The graph owns one field sampler across cursor changes. Each point
// still queries its own time, independent of the currently drawn frame.
const weather = computed(() => props.optics.conditions.weather)
const column = computed(() => weather.value && createCloudOptics(weather.value))
const trial = computed(() => props.solutions.find((s) => s.model === 'experiment'))
// Match the experiment summary. A re-edit compares against the exact
// version in the sky. Compare, fragment and specialized plots keep their
// own series, and a stale Thermal result is never an implicit reference.
const original = computed(() => {
  if (
    props.compare ||
    props.active !== 'experiment' ||
    !trial.value ||
    props.componentLabel ||
    props.flash ||
    props.elements
  )
    return undefined
  if (props.applied) return props.appliedMatch ? undefined : props.applied
  if (!props.thermalUnapplied) return props.solutions.find((s) => s.model === 'thermal')
  return undefined
})
const paired = computed(() => !!original.value)
const appliedReference = computed(() => paired.value && !!props.applied)
// Vue keeps this dependency stable even if the parent constructs a fresh
// array of the same solutions each frame. No clock dependency for curves.
const visible = computed<readonly FlightSolution[]>((old) => {
  const next = props.compare
    ? props.solutions
    : original.value && trial.value
      ? [original.value, trial.value]
      : props.solutions.filter((s) => s.model === props.active)
  return old && old.length === next.length && next.every((s, i) => s === old[i]) ? old : next
})
const series = computed<PlotSeries<Model | Metal>[]>(() =>
  props.flash
    ? [props.flash.series(props.fromMs, props.toMs, innerWidth.value)]
    : props.elements
      ? plotElements(props.elements, props.fromMs, props.toMs, innerWidth.value).filter(
          (s) => !hidden.value.has(s.model),
        )
      : visible.value.map((solution, index) => {
          const trace = plotSeries(
            solution,
            metric.value,
            props.fromMs,
            props.toMs,
            innerWidth.value,
            observer.value,
            extinction.value,
            props.terrain,
            metric.value === 'received' ? column.value : undefined,
          )
          // Both the applied and edited versions are experiment solutions.
          // Reuse the otherwise free Thermal paint key for the baseline only.
          return appliedReference.value && !index ? { ...trace, model: 'thermal' as const } : trace
        }),
)
const totalSeries = computed(() =>
  !props.flash && !props.elements && props.total && props.compare
    ? plotSeries(
        props.total,
        metric.value,
        props.fromMs,
        props.toMs,
        innerWidth.value,
        observer.value,
        extinction.value,
        props.terrain,
        metric.value === 'received' ? column.value : undefined,
      )
    : null,
)
const totalPath = computed(() => (totalSeries.value ? path(totalSeries.value).line : ''))
const axes = computed(() =>
  valueScale(
    totalSeries.value ? [...series.value, totalSeries.value] : series.value,
    props.flash
      ? 'elements'
      : props.elements
        ? props.elements.metric === 'fraction'
          ? 'percent'
          : 'elements'
        : metric.value,
    logarithmic.value,
    Math.min(4, Math.max(2, Math.floor((bottom.value - top) / 21))),
  ),
)
const times = computed(() => {
  const ticks = timeTicks(entryMs.value, props.fromMs, props.toMs, innerWidth.value)
  // At narrow widths a 350 ms peak study may contain only one round
  // tick. Label its endpoints so the duration can still be read.
  if (ticks.length < 2 && props.fromMs < props.toMs)
    return [props.fromMs, props.toMs].map((ms, fraction) => ({
      fraction,
      label: Number(((ms - entryMs.value) / 1000).toFixed(3)) + ' s',
    }))
  const last = ticks.at(-1)
  if (props.fullRange && last && (1 - last.fraction) * innerWidth.value > 54)
    ticks.push({
      label: Number(((props.toMs - entryMs.value) / 1000).toFixed(3)) + ' s',
      fraction: 1,
    })
  return ticks
})
const axisTicks = computed(() => {
  const { ticks } = axes.value
  const gap = (bottom.value - top) / Math.max(1, ticks.length - 1)
  return gap >= 15 ? ticks : ticks.filter((_, index) => !index || index === ticks.length - 1)
})
function path({ model, points }: PlotSeries<Model | Metal>) {
  let line = '',
    fill = '',
    startX = '',
    lastX = ''
  function close() {
    if (startX !== '')
      fill += 'L' + lastX + ' ' + bottom.value + 'L' + startX + ' ' + bottom.value + 'Z'
    startX = ''
  }
  for (const { utcMs, value } of points) {
    if (value === null || (logarithmic.value && value <= 0)) {
      close()
      continue
    }
    const px = x(utcMs).toFixed(2)
    const command = (startX ? 'L' : 'M') + px + ' ' + yAt(axes.value.fraction(value)).toFixed(2)
    line += command
    fill += command
    if (!startX) startX = px
    lastX = px
  }
  close()
  return { model, line, fill }
}
const curves = computed(() => series.value.map(path))
// Draw the selected trace last, including at coincident positions.
const ordered = computed(() =>
  [...curves.value].sort(
    (a, b) => Number(a.model === props.active) - Number(b.model === props.active),
  ),
)
const readingsId = useId()
const heading = computed(() => {
  if (props.flash) {
    const [label, unit] = flashMetrics[props.flash.metric]
    return label + ' (' + unit + ') · Whole flight'
  }
  if (props.elements) {
    const [label, unit] = elementMetrics[props.elements.metric]
    return [
      label + ' (' + unit + ')',
      modelLabels[props.active],
      props.componentLabel || 'Entire event',
    ].join(' · ')
  }
  const [, label, unit] = metrics[metric.value]
  return label + ' (' + unit + ')'
})
const explanation = computed(() => {
  if (props.flash || props.elements) return 'Model cards show emitted power at the cursor.'
  if (metric.value === 'absolute') return 'Standardized to 100 km. Lower magnitudes are brighter.'
  if (metric.value === 'received')
    return 'Includes distance and atmospheric loss. Lower magnitudes are brighter.'
  return ''
})
function readingsAt(ms: number) {
  const rows = flightReadings(
    {
      active: props.active,
      componentLabel: props.componentLabel,
      total: props.compare ? props.total : null,
      visible: visible.value,
      elements: props.elements,
      hidden: hidden.value,
      flash: props.flash,
      metric: metric.value,
      observer: observer.value,
      optics: props.optics,
      terrain: props.terrain,
    },
    ms,
  )
  if (props.applied && !props.compare && !props.elements && !props.flash) {
    for (const [index, row] of rows.entries()) {
      if (row.model !== 'experiment') continue
      if (appliedReference.value && index === 0) {
        row.model = 'thermal'
        row.color = colors.thermal
        row.dash = dashes.thermal
        row.name = 'Applied'
      } else {
        row.name =
          (props.appliedMatch ? 'Applied' : 'Trial') +
          (props.componentLabel ? ' · ' + props.componentLabel : '')
      }
    }
  }
  return rows
}
const current = computed(() => readingsAt(props.utcMs))
const displayed = computed(() => selectedFirst(current.value, props.active))
// Avoid promoting another model's reading to the cursor when the selected
// solution is missing. Element traces have no active model curve.
const cursorLabel = computed(() => {
  if (props.elements) {
    const first = current.value[0]
    return first ? first.name + ' ' + first.label : '—'
  }
  return current.value.find((item) => item.model === props.active)?.label ?? '—'
})
function legendLabel({ model, name }: ReturnType<typeof readingsAt>[number]) {
  if (
    current.value.length > 2 &&
    (width.value < 325 || (current.value.length > 4 && width.value < 450))
  ) {
    if (model === 'total') return 'Total'
    return name.slice(0, 3)
  }
  if (!paired.value) return name
  if (model === 'thermal') return appliedReference.value ? 'Applied' : 'Original'
  if (model === 'experiment' && trial.value) {
    if (width.value < 252 || (supportsLog.value && width.value < 450)) return 'Trial'
    return 'Trial · ' + standalone(trial.value.entry.massMg, 'mg')
  }
  return name
}
const legend = computed(() =>
  minimized.value ? current.value.filter((item) => item.model === props.active) : current.value,
)
// Peak detail operates in UTC and leaves the cursor in place. Fit both
// emission peaks, including large shifts in unconstrained experiments.
const peakWindow = computed(() => {
  if (
    !paired.value ||
    !trial.value?.light.peak ||
    !original.value?.light.peak ||
    props.preview ||
    props.failed
  )
    return null
  const a = original.value.peakMs
  const b = trial.value.peakMs
  const mid = (a + b) / 2
  const duration = Math.max(350, Math.abs(a - b) + 40, Math.abs(props.utcMs - mid) * 2 + 40)
  if (duration >= span.value - 0.001) return null
  const start = Math.max(props.fromMs, Math.min(props.toMs - duration, mid - duration / 2))
  // zoomFlight holds the anchor at its fractional position in the old
  // range. Solve for the anchor that puts the desired left edge at start.
  const factor = duration / span.value
  return { factor, anchor: props.fromMs + (start - props.fromMs) / (1 - factor) }
})
function focusPeaks() {
  if (!props.fullRange) {
    if (!paired.value && document.activeElement?.matches(':focus-visible'))
      scrubber.value?.focus({ preventScroll: true })
    emit('zoom', 'full', props.utcMs, true)
  } else if (peakWindow.value) emit('zoom', peakWindow.value.factor, peakWindow.value.anchor, true)
}
const peakMarker = computed(() => {
  if (!paired.value || !trial.value?.light.peak || metric.value !== 'power') return null
  const ms = trial.value.peakMs
  if (ms < props.fromMs || ms > props.toMs) return null
  const value = trial.value.sample(ms)?.opticalW
  return value ? { x: x(ms), y: yAt(axes.value.fraction(value)) } : null
})
function interpret() {
  return flightInterpretation(displayed.value, metric.value, props)
}
const status = computed(() => {
  const previous =
    props.active !== 'thermal' && !props.flash && !props.elements ? props.preview : ''
  return [props.modelState, previous].filter(Boolean).join(' ')
})
const dots = computed(() => {
  const points: { model: Model | Metal; y: number }[] = []
  for (const { model, value } of current.value) {
    if (model === 'total' || value === null || (logarithmic.value && value <= 0)) continue
    const fraction = axes.value.fraction(value)
    if (fraction >= 0 && fraction <= 1) points.push({ model, y: yAt(fraction) })
  }
  return points.sort((a, b) => Number(a.model === props.active) - Number(b.model === props.active))
})
const empty = computed(() => {
  if (props.flash?.masked) return 'Sky probe blocked by terrain'
  if (!visible.value.length)
    return props.failed ? modelLabels[props.active] + ' calculation failed' : 'Preparing flight…'
  if (logarithmic.value) return 'No positive values in this interval'
  if (props.flash) return 'No illumination samples in this interval'
  if (props.elements)
    return props.elements.metric === 'ratios'
      ? 'No Mg signal in this interval'
      : 'No samples in this interval'
  if (metric.value === 'received') return 'No received light in this interval'
  if (metric.value === 'absolute') return 'No emitted light in this interval'
  if (visible.value.every((s) => s.endMs < props.fromMs)) return 'Flight complete'
  return props.compare ? 'Unavailable for these models' : 'Unavailable for this model'
})
const hover = ref<number | null>(null)
const hoverMs = computed(() =>
  hover.value === null ? null : props.fromMs + span.value * hover.value,
)
const readings = computed(() => (hoverMs.value === null ? [] : readingsAt(hoverMs.value)))
const note = computed(() => {
  if (props.utcMs < props.fromMs || props.utcMs > props.toMs)
    return 'Current time outside the visible range'
  if (!current.value.length) return props.modelState ? '' : empty.value
  if (logarithmic.value)
    return current.value.some((row) => row.value === 0)
      ? 'Zero is not shown on the logarithmic scale.'
      : 'Logarithmic scale shows positive values only.'
  return ''
})
const gesture = createPointerGesture()
function resetGesture() {
  gesture.reset()
  hover.value = null
}
watch([() => props.inactive, () => props.graphSize, () => props.detached], resetGesture)
function ratio(clientX: number) {
  const rect = scrubber.value!.getBoundingClientRect()
  return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
}
function at(clientX: number) {
  return props.fromMs + ratio(clientX) * span.value
}
function down(e: PointerEvent) {
  if (e.button !== 0) return
  hover.value = null
  // Keep pointer scrubbing separate from keyboard focus, so the app's
  // playback shortcuts work again as soon as the gesture ends.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  scrubber.value!.setPointerCapture(e.pointerId)
  const intent = gesture.down(e)
  // Wait for a finger drag or release so a two-finger zoom never seeks
  // to the first touch. Mouse and pen selections pause immediately.
  if (intent === 'tap' && e.pointerType !== 'touch') emit('seek', at(e.clientX))
}
function move(e: PointerEvent) {
  if (props.inactive) return
  const motion = gesture.move(e)
  if (motion?.kind === 'pinch') {
    const { before, after, centerX } = motion
    if (Math.min(before, after) > 4) emit('zoom', before / after, at(centerX))
  } else if (motion?.kind === 'drag') emit('seek', at(e.clientX))
  else if (!gesture.active && e.pointerType === 'mouse') hover.value = ratio(e.clientX)
}
function up(e: PointerEvent) {
  const intent = gesture.up(e)
  if (intent === 'drag' || (intent === 'tap' && e.pointerType === 'touch')) {
    const destination = at(e.clientX)
    if (intent === 'tap' || destination !== props.utcMs) emit('seek', destination)
  }
}
function wheel(e: WheelEvent) {
  if (e.ctrlKey || e.metaKey) return
  e.preventDefault()
  e.stopPropagation()
  hover.value = null
  const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
  emit('zoom', Math.exp(Math.min(0.5, Math.max(-0.5, delta * 0.0025))), at(e.clientX))
}
function key(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (shortcuts.value && ['+', '=', '-'].includes(e.key)) {
    e.preventDefault()
    emit('zoom', e.key === '-' ? graphZoomStep : 1 / graphZoomStep, props.utcMs)
    return
  }
  let ms = props.utcMs
  const step = e.shiftKey ? 10 : 1
  switch (e.key) {
    case 'Home':
      ms = props.fromMs
      break
    case 'End':
      ms = props.toMs
      break
    case 'PageUp':
      ms += 100
      break
    case 'PageDown':
      ms -= 100
      break
    case 'ArrowUp':
    case 'ArrowRight':
      ms += step
      break
    case 'ArrowDown':
    case 'ArrowLeft':
      ms -= step
      break
    default:
      return
  }
  e.preventDefault()
  e.stopPropagation()
  emit('seek', Math.max(props.fromMs, Math.min(props.toMs, ms)))
}
</script>

<template>
  <section class="flight-plot carbon-surface" :class="{ minimized }" aria-label="Scientific graph">
    <div class="plot-head" :class="{ zooming }">
      <div class="plot-actions">
        <label class="picker ui-focus">
          <span aria-hidden="true">{{ quantity }}</span>
          <select
            v-model="chosen"
            aria-label="Graph quantity"
            :aria-description="explanation || undefined"
            @keydown.stop
          >
            <optgroup v-if="thermal" label="Illumination · whole flight">
              <option v-for="([label, unit], key) in skyMetrics" :key="key" :value="key">
                {{ label }} ({{ unit }})
              </option>
            </optgroup>
            <optgroup v-if="thermal" label="Reference surface">
              <option v-for="([label, unit], key) in surfaceMetrics" :key="key" :value="key">
                {{ label }} ({{ unit }})
              </option>
            </optgroup>
            <optgroup v-if="thermal" label="Elements">
              <option v-for="([label, unit], key) in elementMetrics" :key="key" :value="key">
                {{ label }} ({{ unit }})
              </option>
            </optgroup>
            <optgroup v-for="[group, items] in groups" :key="group" :label="group">
              <option v-for="name in items" :key="name" :value="name">
                {{ metrics[name][1] }} ({{ metrics[name][2] }})
              </option>
            </optgroup>
          </select>
          <ChevronDown :size="15" />
        </label>
        <span class="cursor-reading" :title="cursorLabel">{{ cursorLabel }}</span>
        <ChartReadings
          :description-id="readingsId"
          :quantity="heading"
          :time="formatTime(utcMs) + ' UTC · ' + formatElapsed(utcMs)"
          :readings="displayed"
          :interpret="interpret"
          :status="status"
          :scale-note="note"
          :note="explanation"
          :releases="releases.length"
          @history="emit('history')"
        />
        <div class="plot-controls">
          <button
            class="direct-zoom"
            aria-label="Zoom into time range"
            title="Zoom into time range"
            :aria-disabled="atMinimum"
            @click="!atMinimum && emit('zoom', 1 / graphZoomStep, utcMs, true)"
          >
            <ZoomIn :size="16" aria-hidden="true" />
          </button>
          <button
            class="direct-zoom"
            aria-label="Zoom out of time range"
            title="Zoom out of time range"
            :aria-disabled="fullRange"
            @click="!fullRange && emit('zoom', graphZoomStep, utcMs, true)"
          >
            <ZoomOut :size="16" aria-hidden="true" />
          </button>
          <slot />
          <GraphTools v-if="!graph.visiting" />
          <button
            data-resize-editor
            v-if="!graph.visiting"
            class="plot-size"
            :aria-label="shrinkAction"
            :title="shrinkAction"
            @click="emit('toggleSize', 'tiny')"
          >
            <component :is="minimized ? ChevronDown : Minus" :size="16" aria-hidden="true" />
          </button>
          <button
            data-resize-editor
            v-if="!graph.visiting"
            class="plot-size"
            :aria-label="expandAction"
            :title="expandAction"
            @click="emit('toggleSize', 'large')"
          >
            <component :is="expanded ? Minimize2 : PanelBottomOpen" :size="16" aria-hidden="true" />
          </button>
          <button
            v-if="!graph.visiting"
            class="close-graph"
            data-resize-editor
            aria-label="Close graph"
            title="Close graph"
            @click="emit('hideGraph')"
          >
            <X :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="plot-info">
        <div v-if="elements" class="metals" role="group" aria-label="Element curves">
          <button
            v-for="key in graphMetals(elements.metric)"
            :key="key"
            :style="{ color: elementColors[key] }"
            :aria-pressed="!hidden.has(key)"
            :aria-label="elementLabel(key, elements.metric) + ' curve'"
            @click="toggleMetal(key)"
          >
            <svg width="16" height="6" class="ui-chart" aria-hidden="true">
              <path
                d="M0 3H16"
                stroke="currentColor"
                stroke-width="2"
                :stroke-dasharray="elementDashes[key]"
              />
            </svg>
            {{ elementLabel(key, elements.metric) }}
          </button>
        </div>
        <div
          v-else
          class="legend"
          :class="{ many: legend.length > 2, paired, total: legend.length > 4 }"
        >
          <span
            v-for="item in legend"
            :key="item.model"
            class="series"
            :title="item.name + ' · ' + item.label"
          >
            <i :class="item.model" :style="{ '--series': item.color }" aria-hidden="true"></i>
            <span>{{ legendLabel(item) }}</span>
            <span class="series-value">{{ item.label }}</span>
          </span>
        </div>
        <span v-if="flash" class="component-label">
          {{
            flash.surface
              ? flash.surface.tiltDeg + '° tilt · ' + flash.surface.azimuthDeg + '° AZ'
              : flash.metric === 'scattered' && flash.probe
                ? 'Pinned ' +
                  flash.probe.azimuthDeg.toFixed(1) +
                  '° / ' +
                  flash.probe.altitudeDeg.toFixed(1) +
                  '°'
                : 'Whole flight'
          }}
          · Instant</span
        >
        <span class="component-label" v-else-if="elements"
          >{{ modelLabels[active] }}{{ componentLabel ? ' · ' + componentLabel : '' }}</span
        >
        <span v-if="minimized" class="elapsed">{{ formatElapsed(utcMs) }}</span>
        <span v-else class="clock">{{ formatTime(utcMs) }} UTC</span>
        <div class="chart-actions">
          <button
            v-if="supportsLog"
            class="scale"
            aria-label="Logarithmic scale"
            title="Logarithmic scale"
            :aria-pressed="logarithmic"
            @click="toggleScale"
          >
            Log
          </button>
          <button
            v-if="!minimized && (!fullRange || paired)"
            class="peak-detail"
            :aria-disabled="fullRange && !peakWindow"
            :title="
              fullRange
                ? 'Zoom around the ' +
                  (appliedReference ? 'applied' : 'original') +
                  ' and trial emission peaks'
                : 'Show the full flight'
            "
            @click="focusPeaks"
          >
            <Scan :size="14" aria-hidden="true" />
            {{ fullRange ? 'Peak detail' : 'Full flight' }}
          </button>
          <span v-if="expanded && !detached" class="temporary">Temporary</span>
          <button
            v-if="!graph.visiting"
            class="dock-switch"
            data-resize-editor
            :aria-label="dockAction + ' graph'"
            :title="dockAction + ' graph'"
            @click="emit('toggleDock')"
          >
            <component
              :is="detached ? PanelLeftOpen : expanded ? Pin : MoveUpRight"
              :size="15"
              aria-hidden="true"
            />
            <span>{{ dockAction }}</span>
          </button>
        </div>
      </div>
      <!-- A WebKit press can focus the surrounding HUD before click.
           Keep focus in the zoom toolbar until Done, Escape or a real exit. -->
      <div
        v-if="zooming"
        ref="zoomRow"
        class="graph-zoom"
        role="group"
        aria-label="Graph zoom"
        aria-description="Zoom around the cursor from the full flight to a 20 millisecond window."
        @mousedown.prevent
        @keydown="zoomKey"
      >
        <button
          class="zoom-step"
          ref="zoomOut"
          :aria-disabled="fullRange"
          aria-label="Zoom out"
          @click="!fullRange && emit('zoom', graphZoomStep, utcMs)"
        >
          −
        </button>
        <button
          class="zoom-step"
          ref="zoomIn"
          :aria-disabled="atMinimum"
          aria-label="Zoom in"
          @click="!atMinimum && emit('zoom', 1 / graphZoomStep, utcMs)"
        >
          +
        </button>
        <button
          :aria-disabled="fullRange"
          aria-label="Full flight"
          @click="!fullRange && emit('zoom', 'full', utcMs)"
        >
          Full
        </button>
        <button class="done" @click="emit('closeZoom')">Done</button>
        <div class="zoom-time ui-number">
          <span>{{ formatElapsed(utcMs) }}</span>
          <output aria-label="Time shown" aria-atomic="true">Span {{ Math.round(span) }} ms</output>
        </div>
      </div>
    </div>
    <div ref="wrap" class="plot" @wheel="wheel">
      <svg
        class="graph ui-chart"
        role="img"
        :aria-description="preview || undefined"
        :aria-label="heading + ' by seconds since entry'"
      >
        <rect
          v-if="erosion"
          data-erosion
          :x="erosion.start"
          :width="erosion.width"
          :y="top"
          :height="bottom - top"
          fill="#8eead8"
          opacity=".09"
        />
        <g v-for="tick in axisTicks" :key="tick.value">
          <line
            class="grid-line"
            :x1="left"
            :x2="width - right"
            :y1="yAt(tick.fraction)"
            :y2="yAt(tick.fraction)"
            stroke="#ffffff20"
          />
          <text
            v-if="!axes.empty"
            fill="var(--secondary)"
            :x="left - 7"
            :y="yAt(tick.fraction)"
            dy=".32em"
            text-anchor="end"
          >
            {{ tick.label }}
          </text>
        </g>
        <text
          v-for="tick in times"
          fill="var(--secondary)"
          :key="tick.label"
          :x="left + tick.fraction * innerWidth"
          :y="height - (shortPlot ? 1 : 3)"
          :text-anchor="
            shortPlot && tick.fraction === 0
              ? 'start'
              : tick.fraction === 1 && times.length === 2
                ? 'end'
                : 'middle'
          "
        >
          {{ tick.label }}
        </text>
        <path
          v-if="totalPath"
          data-event-total
          :d="totalPath"
          fill="none"
          stroke="#d5dce7"
          stroke-width="1.5"
          stroke-dasharray="3 3"
          opacity=".9"
        />
        <g
          v-for="c in ordered"
          :key="c.model"
          :data-curve="appliedReference && c.model === 'thermal' ? 'applied' : c.model"
          :color="colors[c.model]"
        >
          <path v-if="c.model === active" :d="c.fill" fill="currentColor" opacity=".11" />
          <path
            :d="c.line"
            fill="none"
            stroke="currentColor"
            :stroke-width="c.model === active ? 2.6 : 1.8"
            :stroke-dasharray="dashes[c.model]"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </g>
        <g
          v-for="r in visibleReleases"
          :key="r.id"
          :data-release="r.kind"
          :transform="'translate(' + x(r.time) + ',0)'"
        >
          <line
            :y1="top"
            :y2="bottom"
            stroke="#ffc588"
            stroke-width="1"
            stroke-dasharray="3 4"
            opacity=".8"
          />
          <path d="M -4 2 H 4 L 0 8 Z" fill="#ffc588" />
        </g>
        <g
          v-if="peakMarker"
          :transform="'translate(' + peakMarker.x + ',0)'"
          :color="colors.experiment"
          aria-hidden="true"
        >
          <line
            :y1="peakMarker.y"
            :y2="bottom"
            stroke="currentColor"
            stroke-dasharray="2 4"
            opacity=".7"
          />
          <path
            :transform="'translate(0,' + peakMarker.y + ')'"
            d="M0 -4L4 0L0 4L-4 0Z"
            stroke="var(--carbon-deep)"
            fill="currentColor"
          />
        </g>
        <g v-if="utcMs >= fromMs && utcMs <= toMs">
          <line
            class="cursor-line"
            :x1="x(utcMs)"
            :x2="x(utcMs)"
            y1="2"
            :y2="bottom"
            stroke="#f5f7ff"
            stroke-width="1.3"
          />
          <circle
            v-for="dot in dots"
            :key="dot.model"
            class="knockout"
            :cx="x(utcMs)"
            :cy="dot.y"
            :r="dot.model === active ? 4.5 : 3"
            stroke="#101622"
            stroke-width="1.3"
            :fill="colors[dot.model]"
          />
        </g>
        <line
          v-if="hoverMs !== null"
          :x1="x(hoverMs)"
          :x2="x(hoverMs)"
          y1="2"
          :y2="bottom"
          stroke="#bbc5da"
          stroke-dasharray="3 4"
        />
      </svg>
      <span v-if="axes.empty" class="empty">{{ empty }}</span>
      <input
        ref="scrubber"
        type="range"
        :min="fromMs - entryMs"
        :max="toMs - entryMs"
        step="any"
        :value="utcMs - entryMs"
        aria-label="Flight time"
        :aria-describedby="readingsId"
        :aria-valuetext="formatTime(utcMs) + ' UTC'"
        :style="{ left: left + 'px', width: innerWidth + 'px' }"
        @touchstart.prevent.stop
        @touchmove.prevent.stop
        @pointerdown.prevent.stop="down"
        @pointermove.stop="move"
        @pointerup.stop="up"
        @pointerleave="hover = null"
        @pointercancel="gesture.cancel"
        @lostpointercapture="gesture.cancel"
        @input="emit('seek', entryMs + ($event.target as HTMLInputElement).valueAsNumber)"
        @keydown="key"
      />
      <button
        v-for="r in visibleReleases.filter((v, i, a) => !i || x(v.time) - x(a[i - 1]!.time) >= 24)"
        :key="r.id"
        class="event-marker"
        :aria-label="'Jump to ' + r.name + ' ' + (r.id + 1)"
        :title="r.name + ' · ' + formatElapsed(r.time)"
        :style="{ left: x(r.time) + 'px' }"
        @click="emit('seek', r.time)"
      ></button>
      <div
        v-if="hoverMs !== null"
        class="preview"
        aria-hidden="true"
        :style="{
          left:
            Math.max(0, Math.min(width - 186, x(hoverMs) + ((hover ?? 0) > 0.5 ? -196 : 10))) +
            'px',
        }"
      >
        <strong>{{ formatElapsed(hoverMs) }}</strong>
        <div v-for="r in readings" :key="r.model">
          <svg width="17" height="6" class="ui-chart">
            <path d="M0 3H17" :stroke="r.color" :stroke-dasharray="r.dash" stroke-width="2" />
          </svg>
          {{ r.name }}
          <span>{{ r.label }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.flight-plot {
  container-type: size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
  min-width: 0;
  pointer-events: auto;
  border-radius: inherit;
  background: var(--carbon-deep);
  font-size: var(--size-note);
}
.plot-head {
  --row: min(var(--carbon-row), 48cqh);
  --action: min(34px, 42cqh);
  --inset: clamp(5px, 2.6cqw, 12px);
  position: relative;
  min-width: 0;
  margin: clamp(2px, 100cqh - 176px, 9px) var(--inset) 0;
  padding-bottom: 4px;
}
.plot-actions,
.picker,
.plot-controls,
.plot-info,
.legend,
.series,
.metals,
.chart-actions,
.graph-zoom,
.zoom-time,
.preview div {
  display: flex;
  align-items: center;
}
.plot-actions,
.plot-info {
  gap: 6px;
  min-width: 0;
}
.plot-info {
  margin-top: 3px;
  color: var(--secondary);
  font-size: var(--size-axis);
}
.plot-head :is(.plot-controls, .plot-info, .graph-zoom) button,
.plot-head :slotted(.zoom-button),
.plot-head :deep(.readings-button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0;
  border: 0;
  border-radius: var(--carbon-control);
  font-size: var(--size-note);
  font-weight: 550;
  line-height: 1.2;
  white-space: nowrap;
  background: transparent;
  color: var(--text);
}
.plot-controls,
.chart-actions {
  margin-left: auto;
  flex: none;
}
.plot-controls button,
.plot-head :slotted(.zoom-button),
.plot-head :deep(.readings-button) {
  flex: none;
  width: var(--row);
  height: var(--row);
  min-width: 0;
  min-height: 0;
}
.plot-head :deep(.readings-button span) {
  display: none;
}
/* The same reading can open near the top of a short flyout or near
   playback. Keep the complete list scrollable in either position. */
.plot-head :deep(.readings-panel) {
  --edge-y: clamp(
    min(260px, 100dvh - var(--safe-bottom)),
    var(--space),
    100dvh - var(--safe-bottom)
  );
}
.plot-head .plot-info button {
  min-height: var(--action);
  padding-inline: 8px;
  background: var(--carbon-field);
}
.plot-head .plot-info .scale[aria-pressed='true']::before {
  content: '';
  border-radius: 50%;
  width: 5px;
  height: 5px;
  background: currentColor;
  forced-color-adjust: none;
}
.plot-head button[aria-disabled='true'] {
  opacity: 0.52;
  cursor: default;
}
.picker {
  position: relative;
  min-height: var(--row);
  min-width: min(98px, 23cqw);
  flex: 0 1 max-content;
  justify-content: space-between;
  padding: 3px 8px;
  gap: 4px;
  line-height: 1.15;
  font-weight: 550;
  border-radius: var(--carbon-control);
  background: var(--carbon-field);
}
.picker svg {
  flex: none;
  pointer-events: none;
}
.picker span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.picker select {
  position: absolute;
  inset: 0;
  width: 100%;
  min-height: 0;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  font: inherit;
}
.picker option,
.picker optgroup {
  background: var(--carbon-panel);
  color: var(--text);
}
.cursor-reading,
.elapsed,
.clock,
.series-value {
  font: 500 var(--size-axis)/1.2 var(--font-mono);
  white-space: nowrap;
}
.cursor-reading {
  font-weight: 600;
  margin-left: 3px;
  max-width: 27%;
  min-width: 7.2ch;
  white-space: normal;
  overflow-wrap: anywhere;
}
.elapsed {
  margin-left: 6px;
}
.series > span,
.component-label,
.elapsed,
.clock {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.legend,
.series {
  min-width: 0;
  gap: 5px;
}
.legend {
  margin-left: 2px;
  gap: 3px 11px;
}
.series i {
  flex: none;
  width: 8px;
  height: 8px;
  background: var(--series);
  forced-color-adjust: none;
}
.series .thermal {
  border-radius: 50%;
}
.series .experiment {
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
}
.series .classical {
  transform: rotate(45deg);
}
.series .total {
  height: 2px;
}
.series-value {
  color: var(--text);
}
.metals,
.chart-actions {
  gap: 5px;
}
.plot-head .metals button {
  padding-inline: 6px;
  min-width: 32px;
}
.metals button[aria-pressed='false'] {
  text-decoration: line-through;
}
.clock,
.temporary {
  margin-inline: 6px;
}
@media (hover: hover) {
  .plot-head :is(.plot-controls, .plot-info, .graph-zoom) button:hover:not([aria-disabled='true']),
  .plot-head :deep(.readings-button:hover),
  .picker:hover {
    background: var(--carbon-hover);
  }
}
@media (forced-colors: active) {
  .series i {
    background: CanvasText;
  }
}
/* The held zoom toolbar occupies exactly the same space as both rows.
   No quantity, clock, camera or graph geometry change on open/close. */
.plot-head.zooming > :not(.graph-zoom) {
  visibility: hidden;
}
.graph-zoom {
  position: absolute;
  inset: 0;
  gap: 4px;
  flex-wrap: wrap;
  align-content: center;
}
.plot-head .graph-zoom button {
  min-width: var(--row);
  min-height: var(--row);
  background: var(--carbon-field);
  padding-inline: 7px;
}
.plot-head .graph-zoom .zoom-step {
  font-size: 18px;
}
.plot-head .graph-zoom .done {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.zoom-time {
  gap: 8px;
  margin-left: auto;
  color: var(--secondary);
  font-size: var(--size-axis);
}
.zoom-time output {
  font: inherit;
}
.plot {
  margin: 2px 9px clamp(4px, 100cqh - 176px, 10px);
  position: relative;
  min-width: 0;
  isolation: isolate;
  min-height: 0;
  border-radius: var(--carbon-control);
}
.minimized .plot {
  visibility: hidden;
  overflow: hidden;
  height: 0;
  margin-block: 0;
}
.minimized {
  grid-template-rows: 1fr 0;
}
.minimized .plot-head {
  align-self: center;
  margin-block: 0;
  padding-bottom: 0;
}
.plot:has(input:focus-visible) {
  background: var(--carbon-selected);
}
.plot:has(input:focus-visible) .cursor-line {
  stroke-width: 3;
}
.graph {
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  overflow: visible;
}
.graph text {
  font: 500 var(--size-axis) var(--font-mono);
  font-variant-numeric: tabular-nums;
}
.plot input[type='range'] {
  position: absolute;
  top: 0;
  margin: 0;
  height: 100%;
  opacity: 0;
  cursor: ew-resize;
  touch-action: none;
}
.event-marker {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  width: 24px;
  min-height: 24px;
  padding: 0;
  height: 24px;
  background: transparent;
  border: none;
  border-radius: var(--carbon-control);
}
.event-marker:hover {
  background: #ffc58844;
}
.preview,
.empty {
  position: absolute;
  pointer-events: none;
  background: var(--carbon-panel);
  border-radius: var(--carbon-control);
  box-shadow: var(--carbon-shadow);
  text-shadow: none;
}
.empty {
  left: 50%;
  top: 45%;
  transform: translate(-50%, -50%);
  padding: 5px 10px;
  width: max-content;
  max-width: 100%;
  text-align: center;
  font-size: var(--size-note);
}
.preview {
  bottom: 0;
  display: grid;
  gap: 3px;
  width: min(186px, 100%);
  padding: 6px 9px;
  font-size: var(--size-axis);
  color: var(--secondary);
}
.preview strong {
  font: var(--size-axis) var(--font-mono);
}
.preview div {
  gap: 5px;
  flex-wrap: wrap;
}
.preview span {
  font-family: var(--font-mono);
  margin-left: auto;
  color: var(--text);
}
@container (min-width: 700px) {
  .cursor-reading {
    font-size: var(--size-note);
  }
  .picker span {
    min-width: 164px;
  }
}
@container (max-width: 900px) {
  .many .series-value {
    display: none;
  }
}
@container (max-width: 680px) {
  .series-value,
  .temporary,
  .clock {
    display: none;
  }
  .legend.many {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, max-content));
    line-height: 1.2;
    row-gap: 2px;
  }
  .legend.total {
    grid-template-columns: repeat(3, minmax(0, max-content));
  }
}
@container (max-width: 510px) {
  .plot-head:not(:has(.zoom-button)) {
    --row: min(36px, var(--carbon-row));
  }
  .picker {
    flex-basis: 118px;
  }
  .plot-actions,
  .plot-info {
    gap: 4px;
  }
  .component-label {
    display: none;
  }
  .zoom-time {
    flex-direction: column;
    align-items: end;
    gap: 0;
  }
  .plot-head .plot-controls:has(.zoom-button) .direct-zoom {
    display: none;
  }
}
@container (max-width: 405px) {
  .plot-head .plot-controls .close-graph,
  .peak-detail svg,
  .metals svg {
    display: none;
  }
  .plot-head .plot-info button {
    padding-inline: 6px;
    font-size: var(--size-axis);
  }
  .cursor-reading,
  .picker {
    font-size: var(--size-axis);
  }
  .picker {
    min-width: 80px;
    padding-inline: 5px;
  }
  .metals,
  .legend,
  .chart-actions {
    gap: 4px;
  }
  .plot-head .plot-info:has(.paired) button {
    padding-inline: 4px;
  }
}
@container (max-width: 362px) {
  .plot-head {
    --row: min(36px, var(--carbon-row));
  }
  /* At tablet widths the attached plot has two direct zoom controls
     in place of the single compact launcher. Allow for both buttons. */
  .plot-head:not(:has(.zoom-button)) {
    --row: 32px;
    --inset: 6px;
  }
  .picker {
    min-width: 86px;
  }
  .cursor-reading {
    margin-left: 0;
  }
  .legend.paired {
    flex-direction: column;
    align-items: start;
    line-height: 1.2;
    gap: 2px;
  }
  .legend.paired .series {
    max-width: 100%;
    gap: 2px;
  }
}
@container (max-width: 342px) {
  .cursor-reading,
  .dock-switch svg {
    display: none;
  }
  .picker {
    flex: 1;
    min-width: 80px;
    padding-inline: 5px;
  }
  .picker span {
    min-width: 0;
  }
}
@container (max-width: 277px) {
  .dock-switch span,
  .zoom-time span {
    display: none;
  }
  .plot-head .dock-switch svg {
    display: block;
  }
  .plot-head .chart-actions .dock-switch {
    min-width: 34px;
  }
}
@container (max-height: 145px) {
  .flight-plot:not(.minimized) .plot-head {
    --row: 34px;
    --action: 28px;
    margin-top: 2px;
    padding-bottom: 0;
  }
  .plot-info {
    margin-top: 1px;
  }
  .plot {
    margin-block: 2px;
  }
}
@container (max-height: 116px) {
  .flight-plot:not(.minimized) .plot-head {
    --row: 28px;
    --action: 26px;
  }
  .picker {
    padding-block: 0;
  }
  .legend.paired,
  .legend.many {
    row-gap: 1px;
    line-height: 1.1;
  }
}
/* The compact pair replaces the desktop size controls. Keep native
   quantity, readings and zoom operable next to the curve. */
.plot-head .plot-controls :deep(:is(.pin-graph, [data-visit-graph])) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--row);
  height: var(--row);
  min-width: 0;
  min-height: 0;
  background: transparent;
  border: 0;
  color: var(--carbon-text);
  padding: 0;
  border-radius: var(--carbon-control);
}
.plot-head .plot-controls :deep(.pin-graph[aria-pressed='true']) {
  background: #283c38;
  color: #acebd9;
}
.plot-head .plot-controls .plot-size {
  display: none;
}
@media (min-width: 761px) and (min-height: 601px) {
  .plot-head .plot-controls .plot-size {
    display: inline-flex;
  }
}
@container (max-width: 510px) {
  .plot-head:not(:has(.zoom-button)) {
    --row: 30px;
  }
  .plot-head:not(:has(.zoom-button)) .picker {
    min-width: 74px;
    padding-inline: 4px;
  }
}
@container (max-width: 421px) {
  .plot-head:not(:has(.zoom-button)) .cursor-reading {
    display: none;
  }
}
@container (max-height: 119px) {
  /* Make the second line a single dock action in a strip. The visit
     restores the full legend and analytical controls with the curve. */
  .flight-plot:not(.minimized) .plot-info:not(:has(.dock-switch)) {
    display: none;
  }
  .flight-plot:not(.minimized) .plot-info:has(.dock-switch) {
    position: absolute;
    right: 0;
    top: 0;
    margin: 0;
  }
  .flight-plot:not(.minimized) .plot-info > :not(.chart-actions),
  .flight-plot:not(.minimized) .chart-actions > :not(.dock-switch),
  .flight-plot:not(.minimized) .dock-switch span {
    display: none;
  }
  .flight-plot:not(.minimized) .plot-head .plot-info .dock-switch {
    width: 30px;
    min-width: 30px;
    height: 30px;
    padding: 0;
  }
  .flight-plot:not(.minimized) .dock-switch svg {
    display: block;
  }
  .flight-plot:not(.minimized) .plot-head:has(.dock-switch) .plot-actions {
    padding-right: 32px;
  }

  .flight-plot:not(.minimized) .plot-head {
    --row: 30px;
    margin-top: 2px;
  }
  .flight-plot:not(.minimized) .picker span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}
@container (max-height:119px) and (max-width:465px) {
  .plot-head:has(.dock-switch) .cursor-reading {
    display: none;
  }
  .plot-head:has(.dock-switch) .plot-actions {
    gap: 1px;
  }
  .plot-head:has(.dock-switch) .picker {
    min-width: 60px;
    flex: 1;
  }
}
</style>
