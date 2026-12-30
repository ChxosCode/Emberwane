<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import {
  ArrowLeft,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Ellipsis,
  Focus,
  Info,
  LocateFixed,
  Move,
  Orbit,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  Route,
  Scan,
  Sparkles,
  StepBack,
  StepForward,
  X,
} from '@lucide/vue'
import type { Entry } from '../simulation/arrivals'
import type { Environment } from '../simulation/visibility/environment'
import { flightObserver } from '../simulation/flights/observer'
import type { FlightInspection } from '../observer/useFlightInspection'
import { useRadiantStudy } from '../observer/useRadiantStudy'
import { useLandscape } from '../observer/useLandscape'
import { toggleLandscapeView } from '../observer/landscape'
import { terrainBlocks, type Terrain } from '../observer/terrain'
import { createInspectorPreview, type View } from '../observer/view'
import { decimal, magnitude, standalone } from '../observer/measurements'
import { sameSettings } from '../observer/sameSettings'
import { stepDuration } from '../observer/timelineSteps'
import { spokenMeasurement, type ReadingRow, type ReadingSection } from '../observer/readingSummary'
import {
  relativeLight,
  replayCurve,
  replayMagnitude,
  replayNarrative,
  replayTiming,
  type ReplayAssessment,
} from '../observer/meteorReplay'
import LandscapeSelect from './LandscapeSelect.vue'

const props = defineProps<{
  inspection: FlightInspection
  entry: Entry
  optics: Environment
  terrain: Terrain
  view: View
  readAssessment: () => ReplayAssessment | null
  graphHidden: boolean
  example?: boolean
  comparingLandscapes?: boolean
  guidedFireball?: boolean
}>()
const conditions = defineModel<import('../simulation/visibility/environment').Conditions>(
  'conditions',
  { required: true },
)
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
const emit = defineEmits<{
  seek: [utcMs: number, play?: boolean]
  center: []
  frame: []
  exit: [destination: 'return' | 'continue']
  leave: []
}>()
const ui = props.inspection
const relationship = useRadiantStudy()
const scenery = useLandscape()
const card = ref(true)
const details = ref(false)
const options = ref(false)
const root = useTemplateRef('root')
const deck = useTemplateRef('deck')
const info = useTemplateRef('info')
const panel = useTemplateRef('panel')
const optionsBox = useTemplateRef('optionsBox')
const more = useTemplateRef('more')
const reopen = useTemplateRef('reopen')
const gradient = useId()
const cardId = useId()
const optionsId = useId()
const flight = computed(() => (ui.activeBlocked ? null : ui.active))
const assessment = computed(() => (flight.value ? props.readAssessment() : null))
const observer = computed(() => flightObserver(props.optics.sky.site))

// Atmospheric frames change with the cursor. Keep the optical input functions
// while their underlying weather configuration remains the same. Each ray
// still samples the moving cloud at its own UTC, even on a backward seek.
const weather = computed<{ clouds: Environment['clouds'] }>((previous) => {
  const clouds = props.optics.clouds
  return previous && sameSettings(previous.clouds?.weather, clouds?.weather) ? previous : { clouds }
})
const extinction = computed(() => props.optics.conditions.extinction)
const read = computed(
  () =>
    flight.value &&
    replayMagnitude(
      flight.value,
      observer.value,
      props.terrain,
      extinction.value,
      weather.value.clouds?.optics,
    ),
)
const curve = computed(
  () => flight.value && read.value && replayCurve(flight.value, assessment.value, read.value),
)
const mag = computed(() => read.value?.(ui.utcMs) ?? Infinity)
const sample = computed(() => flight.value?.sample(ui.utcMs))
const first = computed(() => flight.value?.sample(props.entry.utcMs))
const speed = computed(() => first.value?.speedKmS ?? props.entry.relativeKmS)
const mass = computed(() => first.value?.massMg ?? props.entry.massMg)
const timing = computed(() => (flight.value ? replayTiming(flight.value, ui.utcMs) : null))
const light = computed(() => relativeLight(mag.value, curve.value?.peak ?? Infinity))
const peak = computed(() =>
  assessment.value && Number.isFinite(assessment.value.receivedMag) ? assessment.value : null,
)
const blocked = computed(
  () => ui.reading && (ui.reading.occluded || terrainBlocks(props.terrain, ui.reading)),
)
const phase = computed(() => {
  if (!flight.value || !timing.value) return ''
  if (timing.value.before) return 'Before onset'
  if (timing.value.after)
    return ui.appearance.exposure.wake && ui.utcMs < ui.stop ? 'Wake' : 'Ended'
  if (!flight.value.peakIntensity) return 'No light'
  if (!Number.isFinite(mag.value)) return blocked.value ? 'Obscured' : 'Dark'
  if (assessment.value?.cloudObscured) return 'Clouds'
  return ''
})
const magnitudeLabel = computed(() =>
  Number.isFinite(mag.value) ? magnitude(mag.value) : phase.value || '—',
)
const isFireball = computed(
  () => !!props.guidedFireball && ui.current === 'experiment' && ui.trial?.massMg === 1e6,
)
const narrative = computed(() => {
  const f = flight.value
  if (!f)
    return ui.activeError
      ? 'Unable to calculate this crossing.'
      : ui.empiricalDark
        ? 'This particle produces no visible streak.'
        : 'Preparing this crossing…'
  return replayNarrative(
    ui.shower,
    f,
    relationship.geometry?.peakRegion ?? null,
    isFireball.value,
    !!ui.applied,
  )
})
const summary = computed(() => {
  if (!flight.value) return narrative.value
  if (assessment.value?.cloudObscured) return 'Clouds block the direct light from this crossing.'
  if (flight.value.peakIntensity && assessment.value && !peak.value)
    return 'The entire path is hidden by the horizon or landscape.'
  return narrative.value
})
const breakup = computed(() => {
  const system = flight.value?.system
  if (!system?.events.length)
    return flight.value?.model === 'empirical' ? 'Single light pulse' : 'Single body'
  const count = system.branches
    .filter((b) => b.kind === 'fragment')
    .reduce((sum, b) => sum + b.multiplicity, 0)
  const dust = system.events.some((e) => e.kind !== 'split')
  return (
    [count ? count + ' fragments' : '', dust ? 'Grain release' : ''].filter(Boolean).join(' · ') ||
    'Split'
  )
})
const name = computed(() =>
  isFireball.value
    ? 'Hypothetical fireball'
    : ui.applied?.definition.name || ui.shower.singular + ' meteor',
)
const detailsRows = computed<ReadingRow[]>(() => {
  const f = flight.value,
    t = timing.value
  if (!f || !t) return []
  const reading = ui.reading,
    region = relationship.region
  const rows: ReadingRow[] = [
    ['Parent body', ui.shower.parentBody ?? 'Unknown'],
    [
      'Peak at site',
      peak.value
        ? magnitude(peak.value.receivedMag) + ' mag'
        : assessment.value
          ? 'No direct light'
          : '—',
    ],
    [f.model === 'empirical' ? 'Light duration' : 'Flight duration', t.duration + ' ms'],
    ['Range', reading ? decimal(reading.rangeKm, 1, true) + ' km' : '—'],
    [isFireball.value ? 'Initial mass' : 'Initial mass estimate', standalone(mass.value, 'mg')],
    ['Breakup', breakup.value],
  ]
  if (region) rows.push(['Constellation', region.name])
  if (region?.distance != null) rows.push(['From radiant', decimal(region.distance, 1, true) + '°'])
  if (reading) {
    rows.push(
      ['Absolute magnitude', magnitude(reading.absoluteMag)],
      ['Geometric magnitude', magnitude(reading.apparentMag)],
    )
    if (Number.isFinite(mag.value) && Number.isFinite(reading.apparentMag))
      rows.push(['Light loss', decimal(mag.value - reading.apparentMag, 2, true) + ' mag'])
  }
  if (sample.value) rows.push(['Emitted optical power', standalone(sample.value.opticalW, 'W')])
  rows.push(
    ['Time since entry', decimal(ui.utcMs - props.entry.utcMs, 1) + ' ms'],
    ['UTC', new Date(ui.utcMs).toISOString().slice(11, 23)],
  )
  return rows
})
function readSnapshot(): readonly ReadingSection[] {
  const rows: ReadingRow[] = []
  if (flight.value && timing.value) {
    rows.push(
      ['Time from onset', timing.value.label],
      [
        'Received magnitude',
        Number.isFinite(mag.value) ? magnitude(mag.value) + ' mag' : phase.value,
      ],
    )
    if (sample.value)
      rows.push([
        sample.value.components ? 'Lead altitude' : 'Altitude',
        decimal(sample.value.heightKm, 2, true) + ' km',
      ])
    rows.push(
      ['Air-relative entry speed', decimal(speed.value, 3, true) + ' km/s'],
      ...detailsRows.value,
    )
  }
  return [{ title: name.value, summary: summary.value, rows }]
}
const cursorDescription = computed(() =>
  timing.value
    ? spokenMeasurement(timing.value.label) +
      ' of ' +
      timing.value.duration +
      ' milliseconds, ' +
      (Number.isFinite(mag.value)
        ? 'received magnitude ' + spokenMeasurement(magnitude(mag.value))
        : phase.value) +
      (sample.value ? ', altitude ' + sample.value.heightKm.toFixed(2) + ' kilometers' : '')
    : '',
)
function scrub(event: Event) {
  const f = flight.value,
    t = timing.value
  if (!f || !t) return
  const elapsed = (event.target as HTMLInputElement).valueAsNumber
  emit('seek', elapsed >= t.duration ? f.endMs : Math.min(f.endMs, f.onsetMs + elapsed))
}
function restart(normal = false) {
  if (!flight.value) return
  if (normal) rate.value = 1
  emit('seek', flight.value.onsetMs, true)
}
function watchAgain() {
  toggleOptions()
  restart(true)
}
function togglePlayback() {
  if (!playing.value && ui.utcMs >= ui.stop) restart()
  else playing.value = !playing.value
}
function toggleFold() {
  card.value = !card.value
  details.value = false
  options.value = false
  void nextTick(() => (card.value ? info.value : reopen.value)?.focus({ preventScroll: true }))
}
function toggleOptions(focus = true) {
  options.value = !options.value
  if (focus)
    void nextTick(() =>
      (options.value ? optionsBox.value : more.value)?.focus({ preventScroll: true }),
    )
}
function dismissOverlays() {
  if (options.value) {
    toggleOptions()
    return true
  }
  if (details.value) {
    details.value = false
    info.value?.focus({ preventScroll: true })
    return true
  }
  return false
}
function closeOutside(event: Event) {
  if (!options.value || !(event.target instanceof Node)) return
  if (!panel.value?.contains(event.target) && !more.value?.contains(event.target))
    toggleOptions(false)
}
function toggleLandscape() {
  const solution = flight.value
  if (solution)
    toggleLandscapeView(
      ui,
      props.view,
      ui.reading ?? observer.value.measureSolution(solution, solution.peakMs),
      scenery.id,
    )
}
function retry() {
  if (ui.current !== 'empirical') ui.request(ui.current)
}
function goPeak() {
  if (peak.value) emit('seek', peak.value.receivedMs)
}
const preview = createInspectorPreview()
const viewport = ref({ width: 0, height: 0 })
const bottom = ref(0)
function measure() {
  if (!root.value || !deck.value || !ui.inspecting || !deck.value.offsetHeight) return
  const { width, height } = root.value.getBoundingClientRect()
  if (!width || !height) return
  const occupied = height - deck.value.getBoundingClientRect().top
  bottom.value = occupied
  viewport.value = { width, height }
  const portrait = (width <= 760 && height >= width) || width < 560
  // Reserve stable sky space while the card or its details are toggled.
  const margin = portrait ? Math.min(198, Math.max(0, (height - occupied - 62) * 0.4)) : 0
  ui.preview = preview(width, height, occupied, {
    header: Math.min(74, height * 0.16),
    leftInset: 0,
    bottomInset: occupied + margin,
  })
}
const resize = new ResizeObserver(measure)
onMounted(() => {
  if (root.value && deck.value) {
    resize.observe(root.value)
    resize.observe(deck.value)
    measure()
  }
  document.addEventListener('pointerdown', closeOutside, true)
  document.addEventListener('focusin', closeOutside, true)
})
watch(() => props.graphHidden, measure, { flush: 'post' })
onBeforeUnmount(() => {
  resize.disconnect()
  document.removeEventListener('pointerdown', closeOutside, true)
  document.removeEventListener('focusin', closeOutside, true)
})
const badge = computed(() => {
  if (card.value || options.value || !ui.head || phase.value || !Number.isFinite(mag.value))
    return null
  const { width: w, height: h } = viewport.value,
    x = (ui.head.x * w) / 100,
    y = (ui.head.y * h) / 100
  if (y < 55 || y > h - bottom.value - 4 || x < 4 || x > w - 4) return null
  const left = x + 126 < w ? x + 20 : x - 120
  if (left < 0) return null
  return { left: left + 'px', top: Math.max(55, Math.min(h - bottom.value - 51, y - 22)) + 'px' }
})
defineExpose({
  workspaceKind: 'flight' as const,
  readSnapshot,
  toggleFold,
  dismissOverlays,
  goPeak,
})
</script>

<template>
  <section
    ref="root"
    class="meteor-replay carbon-surface"
    :data-preview="JSON.stringify(ui.preview)"
    role="group"
    aria-label="Replay controls"
  >
    <button
      v-if="badge"
      class="carbon-box meteor-badge"
      :style="badge"
      :aria-label="'View ' + name + ' details'"
      :aria-controls="cardId"
      @click="toggleFold"
    >
      <strong>{{ ui.shower.singular }}</strong><span>{{ magnitudeLabel }} mag</span>
    </button>
    <div class="replay-layout">
      <div
        v-show="card || options"
        :id="cardId"
        ref="panel"
        class="replay-card carbon-box"
        :class="{ options }"
        data-guide-obstacle
      >
        <div v-if="options" class="replay-title">
          <strong>Replay options</strong>
          <button
            ref="optionsBox"
            type="button"
            class="carbon-icon"
            aria-label="Close replay options"
            @click="toggleOptions()"
          >
            <X />
          </button>
        </div>
        <template v-else>
          <div class="replay-title">
            <Sparkles :size="16" aria-hidden="true" /><strong>{{ name }}</strong>
            <button
              ref="info"
              class="carbon-icon"
              :aria-expanded="details"
              aria-label="About this crossing"
              title="About this crossing"
              @click="details = !details"
            >
              <ChevronUp v-if="details" /><Info v-else />
            </button>
            <button
              aria-label="Hide meteor card"
              class="carbon-icon"
              title="Hide meteor card"
              @click="toggleFold"
            >
              <X />
            </button>
          </div>
          <p :role="!flight ? 'status' : undefined">{{ summary }}</p>
          <button v-if="ui.activeError" class="carbon-button" @click="retry">Retry</button>
          <div v-if="flight" class="replay-values">
            <div>
              <strong>{{ magnitudeLabel }}</strong><small>Magnitude</small>
            </div>
            <div>
              <strong>{{
                sample ? decimal(sample.heightKm, 1, true) + ' km' : '—'
              }}</strong><small>{{ sample?.components ? 'Lead altitude' : 'Altitude' }}</small>
            </div>
            <div>
              <strong>{{ decimal(speed, 1, true) }} km/s</strong
              ><small title="Speed relative to air at entry">Entry speed</small>
            </div>
          </div>
          <template v-if="details && flight">
            <p>
              Magnitude is the light reaching this site. Smaller numbers are brighter. Entry speed
              is relative to the air.
            </p>
            <dl>
              <template v-for="[label, value] in detailsRows" :key="label">
                <dt>{{ label }}</dt>
                <dd>{{ value }}</dd>
              </template>
            </dl>
            <p>
              Absolute magnitude assumes a distance of 100 km. Geometric magnitude uses the actual
              distance before light loss.
            </p>
          </template>
          <template v-if="comparingLandscapes">
            <p>Switch landscapes to see how the same crossing can disappear behind a ridge.</p>
            <LandscapeSelect />
          </template>
          <button v-if="isFireball && flight" class="carbon-button" @click="toggleLandscape">
            <Move />{{ ui.landscapeBookmark ? 'Restore view' : 'Look toward the ground' }}
          </button>
        </template>
        <div class="replay-tools">
          <button
            class="carbon-button"
            :disabled="!flight"
            title="Frame the path"
            aria-label="Frame path"
            @click="emit('frame')"
          >
            <Scan />Frame
          </button>
          <button
            class="carbon-button"
            :disabled="!flight"
            :aria-pressed="ui.follow"
            @click="ui.follow = !ui.follow"
          >
            <Focus />Follow
          </button>
          <button
            class="carbon-button"
            :disabled="!flight"
            :aria-pressed="ui.paths"
            @click="ui.paths = !ui.paths"
          >
            <Route />Path
          </button>
          <button
            class="carbon-button"
            :disabled="!relationship.geometry"
            aria-label="Radiant relationship"
            title="Trace the path back to its radiant"
            @click="relationship.open"
          >
            <Orbit />Radiant
          </button>
        </div>
        <div v-if="options" :id="optionsId" class="replay-options">
          <span>Step interval</span>
          <div role="group" aria-label="Step interval" class="replay-tools">
            <button
              v-for="n in [1, 10, 100] as const"
              :key="n"
              class="carbon-button"
              :aria-pressed="ui.flightStep === n"
              @click="ui.flightStep = n"
            >
              {{ n }} ms
            </button>
          </div>
          <button
            class="carbon-button loop-small"
            :aria-pressed="ui.loop"
            @click="ui.loop = !ui.loop"
          >
            <Repeat2 />Loop
          </button>
          <button class="carbon-button peak-small" :disabled="!peak" @click="goPeak">
            <ChartNoAxesCombined />Jump to brightest moment
          </button>
          <button class="carbon-button" :disabled="!ui.reading" @click="emit('center')">
            <LocateFixed />Center meteor
          </button>
          <details class="compare-sky">
            <summary>Compare viewing conditions</summary>
            <p>Back restores the original sky. Continue from here keeps these conditions.</p>
            <label v-for="key in ['moonlight', 'sunlight'] as const" :key="key">
              <input
                type="checkbox"
                :checked="conditions[key]"
                @change="conditions = { ...conditions, [key]: !conditions[key] }"
              />
              {{ key === 'moonlight' ? 'Moonlight' : 'Sunlight' }}
            </label>
            <label
              >Haze
              <input
                type="range"
                aria-label="Haze"
                min="0.05"
                max="0.8"
                step="0.0075"
                :value="conditions.extinction"
                :aria-valuetext="conditions.extinction.toFixed(3) + ' magnitudes per airmass'"
                @input="
                  conditions = {
                    ...conditions,
                    extinction: ($event.target as HTMLInputElement).valueAsNumber,
                  }
                "
              />
            </label>
            <LandscapeSelect v-if="!comparingLandscapes" />
          </details>
          <button class="carbon-button" :disabled="!flight" @click="emit('seek', ui.start)">
            <StepBack />Jump to entry
          </button>
          <button class="carbon-button" :disabled="!flight" @click="watchAgain">
            <Play />Watch again at 1×
          </button>
          <button class="carbon-button" @click="emit('exit', 'continue')">
            <CornerDownRight />Continue from here<span>Paused</span>
          </button>
          <button v-if="example" class="carbon-button" @click="emit('leave')">
            <ArrowLeft />Leave example
          </button>
        </div>
      </div>
      <div ref="deck" class="replay-deck carbon-box" data-guide-obstacle>
        <div class="chart-label">
          <button
            v-if="!card && !options"
            ref="reopen"
            class="carbon-button"
            aria-label="Open meteor information"
            :aria-controls="cardId"
            @click="toggleFold"
          >
            {{ ui.shower.singular }} <ChevronUp />
          </button>
          <span>Received brightness</span>
          <span v-if="timing"
            ><strong>{{ timing.label }}</strong
            ><template v-if="!timing.after && !timing.before">
              / {{ timing.duration }} ms</template
            ></span
          >
        </div>
        <div
          v-if="timing && curve"
          class="brightness"
          :style="{ '--position': timing.progress * 100 + '%', '--intensity': light * 100 + '%' }"
        >
          <div class="plot" aria-hidden="true">
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
              <defs>
                <linearGradient :id="gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop stop-color="currentColor" stop-opacity=".46" />
                  <stop offset="1" stop-color="currentColor" stop-opacity=".04" />
                </linearGradient>
              </defs>
              <polygon
                :points="'0,100 ' + curve.points + ' 1000,100'"
                :fill="'url(#' + gradient + ')'"
              />
              <polyline
                :points="curve.points"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <i />
          </div>
          <input
            type="range"
            aria-label="Meteor replay cursor"
            min="0"
            :max="timing.duration"
            step="1"
            :aria-valuetext="cursorDescription"
            :value="timing.cursor"
            @input="scrub"
            @pointerdown="playing = false"
          />
        </div>
        <div class="replay-bar">
          <button
            class="carbon-button replay-back"
            aria-label="Back to observation"
            @click="emit('exit', 'return')"
          >
            <ArrowLeft />Back<span>to observation</span>
          </button>
          <button
            class="carbon-icon"
            :disabled="!flight"
            :aria-label="'Back ' + stepDuration(ui.flightStep)"
            title="Step back"
            @click="emit('seek', ui.utcMs - ui.flightStep)"
          >
            <StepBack />
          </button>
          <button
            class="carbon-primary carbon-icon"
            :disabled="!flight"
            :aria-label="playing ? 'Pause' : 'Play'"
            @click="togglePlayback"
          >
            <Pause v-if="playing" fill="currentColor" /><Play v-else fill="currentColor" />
          </button>
          <button
            class="carbon-icon"
            :disabled="!flight"
            :aria-label="'Forward ' + stepDuration(ui.flightStep)"
            title="Step ahead"
            @click="emit('seek', ui.utcMs + ui.flightStep)"
          >
            <StepForward />
          </button>
          <span class="replay-rate">
            <select v-model.number="rate" aria-label="Replay speed">
              <option v-for="n in [0.01, 0.05, 0.1, 0.25, 0.5, 1]" :key="n" :value="n">
                {{ n }}×
              </option>
            </select>
            <ChevronDown :size="13" aria-hidden="true" />
          </span>
          <button
            class="carbon-icon loop"
            aria-label="Loop"
            :aria-pressed="ui.loop"
            title="Loop replay"
            @click="ui.loop = !ui.loop"
          >
            <Repeat2 />
          </button>
          <button
            class="carbon-icon"
            aria-label="Replay from onset"
            title="Replay from onset"
            :disabled="!flight"
            @click="restart()"
          >
            <RotateCcw />
          </button>
          <button
            class="carbon-icon peak"
            :disabled="!peak"
            aria-label="Jump to brightest moment"
            title="Brightest received light"
            @click="goPeak"
          >
            <ChartNoAxesCombined />
          </button>
          <button
            ref="more"
            class="carbon-icon"
            aria-label="Replay options"
            title="Replay options"
            :aria-expanded="options"
            :aria-controls="options ? optionsId : undefined"
            @click="toggleOptions()"
          >
            <Ellipsis />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped src="./meteorReplay.css"></style>
