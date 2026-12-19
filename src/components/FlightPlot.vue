<script setup lang="ts">
import { useShortcuts } from '../observer/shortcuts'
import { createPointerGesture } from '../observer/pointerGesture'
import { graphZoomStep, minimumSpanMs } from '../observer/flightZoom'
import { useNavigationSurface } from '../observer/navigationSurfaces'
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import ChartReadings from './ChartReadings.vue'
import { flightInterpretation, flightReadings, selectedFirst } from '../observer/chartReadings'
import type { FlightSystem } from '../simulation/fragmentation/types'
import { releaseName } from '../observer/breakup'
import { ChevronDown } from '@lucide/vue'
import { flightObserver } from '../simulation/flights/observer'
import type { FlightSolution, Model } from '../simulation/solutions'
import type { Environment } from '../simulation/visibility/environment'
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

const shortcuts = useShortcuts()
const props = defineProps<{
  solutions: readonly FlightSolution[]
  active: Model
  system: FlightSystem | null
  total: FlightSolution | null
  componentLabel: string
  compare: boolean
  utcMs: number
  fromMs: number
  toMs: number
  zooming: boolean
  inactive: boolean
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
  zoom: [factor: number | 'full', anchorMs: number]
  closeZoom: []
  elements: [metric: ElementMetric | null]
  flash: [metric: FlashMetric | null]
}>()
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
// so the scientific units and synchronized UTC stay visible on phones.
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
  const name = width.value < 460 ? (compactNames[metric.value] ?? label) : label
  return name + ' (' + unit + ')'
})
let resize: ResizeObserver | undefined
onMounted(() => {
  resize = new ResizeObserver(([entry]) => {
    if (!entry?.contentRect.width || !entry.contentRect.height) return
    width.value = entry.contentRect.width
    height.value = entry.contentRect.height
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
  props.toMs - entryMs.value >= 10000 ? 32 : width.value < 500 ? 21 : 27,
)
const innerWidth = computed(() => Math.max(1, width.value - left.value - right.value))
const top = 8
const bottom = computed(() => height.value - 21)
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
// Vue keeps this dependency stable even if the parent constructs a fresh
// array of the same solutions each frame. No clock dependency for curves.
const visible = computed<readonly FlightSolution[]>((old) => {
  const next = props.compare
    ? props.solutions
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
      : visible.value.map((solution) =>
          plotSeries(
            solution,
            metric.value,
            props.fromMs,
            props.toMs,
            innerWidth.value,
            observer.value,
            extinction.value,
            props.terrain,
          ),
        ),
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
const times = computed(() => timeTicks(entryMs.value, props.fromMs, props.toMs, innerWidth.value))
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
  return flightReadings(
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
}
const current = computed(() => readingsAt(props.utcMs))
const displayed = computed(() => selectedFirst(current.value, props.active))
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
watch(() => props.inactive, resetGesture)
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
  <div class="flight-plot">
    <div class="plot-head" :class="{ zooming }">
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
      <button
        v-if="
          flash ||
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
          ].includes(chosen)
        "
        class="scale"
        aria-label="Logarithmic scale"
        :aria-pressed="logarithmic"
        @click="toggleScale"
      >
        Log
      </button>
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
      <slot />
      <div v-if="elements" class="metals" role="group" aria-label="Element curves">
        <button
          v-for="key in graphMetals(elements.metric)"
          :key="key"
          :style="{ color: elementColors[key] }"
          :aria-pressed="!hidden.has(key)"
          :aria-label="elementLabel(key, elements.metric) + ' curve'"
          @click="toggleMetal(key)"
        >
          <svg width="16" height="6" aria-hidden="true">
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
      <span v-if="flash" class="component-label"
        >{{ modelLabels[active] }} ·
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
      <span class="component-label" v-else-if="componentLabel || elements"
        >{{ elements ? modelLabels[active] + (componentLabel ? ' · ' : '') : ''
        }}{{ componentLabel }} <span v-if="totalSeries"> · ┄ Event total</span></span
      >
      <div class="clock">
        <span>{{ formatTime(utcMs) }} UTC</span><span>{{ formatElapsed(utcMs) }}</span>
      </div>
      <div
        v-if="zooming"
        ref="zoomRow"
        class="graph-zoom"
        role="group"
        aria-label="Graph zoom"
        aria-description="Zoom around the cursor from the full flight to a 20 millisecond window."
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
    <div ref="wrap" class="plot ui-focus" @wheel="wheel">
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
        <g v-for="tick in axes.ticks" :key="tick.value">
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
          :y="height - 3"
          text-anchor="middle"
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
        <g v-for="c in ordered" :key="c.model" :data-curve="c.model" :color="colors[c.model]">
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
        <g v-if="utcMs >= fromMs && utcMs <= toMs">
          <line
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
  </div>
</template>

<style scoped>
.metals,
.metals button {
  display: flex;
  gap: 5px;
  align-items: center;
}
.metals {
  gap: 3px;
  white-space: nowrap;
}
.metals button {
  padding: 3px 6px;
  min-height: 29px;
  border-radius: 6px;
}
.metals button[aria-pressed='false'] {
  text-decoration: line-through;
}
.metals button:hover {
  background: #ffffff10;
}
@media (max-width: 880px) {
  .metals + .component-label {
    display: none;
  }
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
  border-radius: 3px;
}
.event-marker:hover {
  background: #ffc58844;
}
.component-label {
  color: #c1d4f2;
  margin-left: 5px;
  font-size: var(--size-note);
  overflow-wrap: anywhere;
}
.flight-plot {
  container-type: inline-size;
  min-width: 0;
  pointer-events: auto;
  font-size: var(--size-body);
}
.plot-head,
.picker,
.clock,
.preview div {
  display: flex;
  align-items: center;
}
.plot-head {
  position: relative;
  gap: 6px;
  min-height: var(--control-height);
  margin-bottom: 6px;
}
/* Preserve the measured deck and projection, even when the regular
   header has two rows of element controls. */
.plot-head.zooming {
  visibility: hidden;
}
.graph-zoom {
  position: absolute;
  inset: 0;
  visibility: visible;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  white-space: nowrap;
}
.graph-zoom button {
  min-width: var(--control-height);
  min-height: min(var(--control-height), 100%);
  padding-inline: 6px;
  border-color: var(--line);
  font-size: var(--size-note);
}
.graph-zoom .zoom-step {
  font-size: 18px;
  line-height: 1;
}
.graph-zoom button[aria-disabled='true'] {
  opacity: 0.52;
  cursor: default;
}
.graph-zoom .done {
  color: var(--mint);
  border-color: var(--selection-line);
}
.zoom-time {
  display: flex;
  gap: var(--space-3);
  margin-left: auto;
  align-items: center;
  color: var(--action-hover);
  font-size: var(--size-note);
}
.zoom-time output {
  color: var(--secondary);
  font: inherit;
}
@container (max-width: 520px) {
  .zoom-time {
    flex-direction: column;
    align-items: end;
    gap: 0;
    line-height: 1.1;
    font-size: var(--size-axis);
  }
}
.picker {
  position: relative;
  min-width: 0;
}
.picker svg {
  position: absolute;
  right: 9px;
  pointer-events: none;
}
.picker,
.scale {
  appearance: none;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  color: #eef3fc;
  background: #ffffff09;
  font: inherit;
  min-height: var(--control-height);
  padding: 0 10px;
}
.picker select {
  min-height: 0;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  font: inherit;
}
.picker {
  padding-right: 30px;
  border-color: var(--field-line);
  justify-content: space-between;
  gap: var(--space-1);
  flex: none;
  max-width: 49%;
  line-height: 1.2;
}
.picker span {
  overflow-wrap: anywhere;
}
.picker option,
.picker optgroup {
  background: #131a27;
}
.scale[aria-pressed='true'] {
  background: #85e5da19;
  color: var(--mint);
  border-color: #85e5da45;
}
.clock {
  gap: 14px;
  margin-left: auto;
  white-space: nowrap;
  color: var(--secondary);
  font: var(--size-note) var(--font-mono);
}
.clock span:last-child {
  font-size: var(--size-section);
  color: var(--action-hover);
}
.plot {
  height: var(--plot-height, 140px);
  position: relative;
  isolation: isolate;
}
.graph {
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  overflow: visible;
}
.graph text {
  font-size: var(--size-axis);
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
.preview,
.empty {
  position: absolute;
  pointer-events: none;
  background: #0b101cf5;
  border: 1px solid var(--line);
  border-radius: 10px;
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
  top: 0;
  display: grid;
  gap: 3px;
  width: min(186px, 100%);
  padding: 8px 10px;
  font-size: var(--size-note);
  color: #d0d8e6;
  box-shadow: 0 3px 16px #0005;
}
.preview strong {
  color: #ffb466;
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
@container (max-width: 1024px) {
  .clock {
    gap: 3px;
    flex-direction: column-reverse;
    align-items: flex-end;
    font-size: var(--size-axis);
  }
  .clock span:last-child {
    font-size: var(--size-note);
  }
}
@container (max-width: 695px) {
  .plot-head {
    min-height: 30px;
    margin-bottom: var(--space-1);
  }
  .picker,
  .scale {
    min-height: 30px;
    font-size: var(--size-note);
    padding-left: 7px;
  }
  .scale {
    padding-right: 7px;
  }
  .preview {
    font-size: var(--size-axis);
    padding: 5px 9px;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  /* Long comparisons can grow taller than a compact plot. Keep the
     playback row clear even when the last value wraps to its own line. */
  .preview {
    top: auto;
    bottom: 0;
  }
}
@media (max-height: 500px) {
  .plot-head {
    min-height: 26px;
    margin-bottom: var(--space-1);
  }
  .picker,
  .scale {
    min-height: 26px;
  }
}

@container (max-width: 610px) {
  .plot-head {
    gap: var(--space-1);
  }
  .component-label {
    display: none;
  }
  .picker {
    flex: 0 1 auto;
    min-width: min(96px, 38%);
    padding-right: 22px;
  }
  .picker svg {
    right: 4px;
  }
  .plot-head:has(.metals) {
    flex-wrap: wrap;
  }
  .plot-head:has(.metals) .picker {
    flex: 1;
    min-width: 0;
  }
  .metals {
    order: 5;
    flex: 1 0 100%;
    gap: var(--space-1);
    font-size: var(--size-note);
  }
  .metals button {
    flex: 1;
    min-width: 24px;
  }
}
@container (max-width: 345px) {
  .clock span:first-child {
    display: none;
  }
}
@media (pointer: coarse) {
  .graph-zoom button {
    min-width: var(--target);
    min-height: var(--target);
  }
  .picker,
  .scale {
    min-height: var(--target);
  }
}
@media (pointer: coarse) and (min-height: 540px) {
  .metals button {
    min-height: var(--target);
  }
}
</style>
