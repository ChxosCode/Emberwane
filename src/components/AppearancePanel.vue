<script setup lang="ts">
import StudyFeedback from './StudyFeedback.vue'
import { quantity } from '../observer/controlSemantics'
import { enhancementDetail } from '../observer/measurements'
import { useFeedback, useProtection } from '../observer/workProtection'

import { useShortcutTitle } from '../observer/shortcuts'
import { computed, watch } from 'vue'
import { Copy, Crosshair, Focus, Pause, Repeat, RotateCcw, Scan, Sun } from '@lucide/vue'
import { branchName } from '../observer/breakup'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { AppearanceTab } from '../observer/useAppearance'
import { angleLabel, focalLengthPx, profileSlice } from '../observer/appearanceProfile'
import { maxFov, minInspectionFov, zoom, type View } from '../observer/view'
import { obstructionFor, type Terrain } from '../observer/terrain'
import { exposurePresets, trainOptics, type ExposurePreset } from '../simulation/appearance'
import { appearanceReading } from '../simulation/appearance/diagnostics'
import { opticalProfile } from '../simulation/appearance/optics'
import type { FlightObserver } from '../simulation/flights/observer'
import type { Environment } from '../simulation/visibility/environment'
import IlluminationPanel from './IlluminationPanel.vue'
import type { FlashMetric, FlashGraph } from '../observer/flashPlot'
import { skyIncrease } from '../observer/flashPlot'
import { fieldAt } from '../simulation/illumination'

const shortcut = useShortcutTitle()
const props = defineProps<{
  inspection: FlightInspection
  view: View
  observer: FlightObserver
  optics: Environment
  terrain: Terrain
  playing: boolean
  peakEnvironment: Environment | null
  flash: FlashGraph | null
}>()
const emit = defineEmits<{
  center: []
  frame: []
  peak: []
  loop: []
  recovery: []
  pause: []
  flash: [metric: FlashMetric | null]
  seek: [utcMs: number]
}>()
const ui = props.inspection
const tab = computed(() => (ui.panel === 'illumination' ? 'illumination' : ui.appearanceTab))
const tabs: Record<AppearanceTab, string> = {
  exposure: 'Exposure',
  optics: 'Optics',
  inspect: 'Measure',
}
const modes: Record<ExposurePreset, string> = {
  observation: 'Observation',
  instant: 'Instant',
  speed: '1 ms',
  video: '16 ms',
}
const lens = computed(() => ui.appearance)
function percent(fraction: number) {
  return Number((100 * fraction).toFixed(2)) + '%'
}
const coreShare = computed(() => percent(1 - lens.value.envelope - lens.value.glare))
const trainGlare = computed(() => percent(trainOptics(lens.value).glare))
const exposure = computed(() => lens.value.exposure)
const system = computed(() => ui.active?.system)
const instantaneous = computed(() => !exposure.value.shutterMs)
const preset = computed(() =>
  Object.keys(modes).find((key) => {
    const option = exposurePresets[key as ExposurePreset]
    const e = exposure.value
    return (
      option.shutterMs === e.shutterMs &&
      (!e.shutterMs ||
        (option.taper === e.taper &&
          option.wake === e.wake &&
          (!e.wake || option.decayMs === e.decayMs)))
    )
  }),
)
function setPreset(key: ExposurePreset) {
  ui.editExposure({
    ...exposurePresets[key],
    tracking: key !== 'instant' && exposure.value.tracking,
  })
}
function setDuration(v: number) {
  if (!v) setPreset('instant')
  else ui.editExposure({ shutterMs: v })
}
const opticalFields = [
  { key: 'corePx', label: 'Core width', unit: 'px', scale: 1, min: 0.45, max: 2, step: 0.01 },
  { key: 'envelope', label: 'Envelope', unit: '%', scale: 100, min: 0, max: 45, step: 1 },
  { key: 'glare', label: 'Glare', unit: '%', scale: 100, min: 0, max: 25, step: 0.5 },
] as const
const halfWidth = computed(
  () => (opticalProfile(lens.value, ui.resolutionScale).sigma[0] * 2.35482) / ui.resolutionScale,
)
const other = computed(() => (ui.appearanceSlot === 'A' ? 'B' : 'A'))
const { ask } = useProtection()
const { feedback, notify, clearFeedback } = useFeedback()
watch(
  () => [ui.appearanceSlot, ui.selected?.id, ui.appearanceTab, ui.illuminationTab],
  clearFeedback,
)
function copy() {
  const to = other.value
  const from = ui.appearanceSlot
  ask(
    ui.overwritesAppearance,
    {
      title: 'Replace appearance ' + to + '?',
      detail:
        'Copy ' +
        from +
        ' over ' +
        to +
        ', including exposure, optics, sky and landscape lighting, and the reference surface.',
      action: 'Replace appearance ' + to,
    },
    () => {
      ui.copyAppearance()
      notify('Copied appearance ' + from + ' to ' + to)
    },
  )
}
const focal = computed(() => focalLengthPx(ui.viewportHeight, props.view.fov))
const reading = computed(
  () =>
    ui.subject &&
    appearanceReading(
      ui.subject,
      props.observer,
      ui.utcMs,
      props.optics.conditions.extinction,
      exposure.value,
      obstructionFor(props.terrain),
      ui.active ?? undefined,
      props.optics.clouds?.optics.beam,
    ),
)
const background = computed(() => {
  const head = ui.reading
  if (!head) return 21.6
  const base = props.optics.sample(head, ui.utcMs).skyMag
  return ui.flashField
    ? skyIncrease(base, fieldAt(ui.flashField, head) * ui.flashField.gain).totalMag
    : base
})
const slice = computed(
  () =>
    reading.value &&
    profileSlice(
      reading.value.samples,
      lens.value,
      focal.value,
      ui.resolutionScale,
      ui.enhanced,
      background.value,
    ),
)
const plot = computed(() => {
  const profile = slice.value
  if (!profile || !profile.peak) return ''
  const peak = Math.min(1, profile.peak)
  return profile.levels
    .map(
      (v, i) =>
        (i ? 'L' : 'M') +
        ((100 * i) / (profile.levels.length - 1)).toFixed(2) +
        ',' +
        (100 - (100 * Math.min(1, v)) / peak).toFixed(2),
    )
    .join('')
})
function pixels(degrees: number | null) {
  if (degrees === null) return '—'
  const px = ((degrees * Math.PI) / 180) * focal.value
  return (px > 0 && px < 0.01 ? '<0.01' : px.toFixed(2)) + ' px'
}
function adjustField(degrees: number, lock = false) {
  zoom(props.view, degrees, minInspectionFov)
  if (lock) {
    ui.follow = true
    emit('center')
  }
}
function changeTarget() {
  ui.follow = true
  emit('center')
}
function toggleMarkers() {
  ui.showComponents = !(ui.showComponents && ui.paths)
  ui.paths = ui.showComponents
}
function control(e: Event) {
  return (e.target as HTMLInputElement).valueAsNumber
}
const fill = (x: number, lo: number, hi: number) => ({
  '--level': ((x - lo) / (hi - lo)) * 100 + '%',
})
const fovLabel = computed(() => Number(props.view.fov.toFixed(1)) + '°')
function resetWithFeedback() {
  ui.resetAppearance()
  notify('Reset appearance ' + ui.appearanceSlot)
}
</script>

<template>
  <div class="appearance-controls" :class="{ measuring: tab === 'inspect' }">
    <p class="slot-scope">
      <strong>Appearance {{ ui.appearanceSlot }}</strong> · Exposure, optics, lighting and reference
      surface
    </p>
    <div
      v-if="tab !== 'illumination'"
      class="tabs ui-segments"
      role="group"
      aria-label="Appearance controls"
    >
      <button
        v-for="(title, id) in tabs"
        :key="id"
        :aria-pressed="tab === id"
        @click="ui.appearanceTab = id"
      >
        {{ title }}
      </button>
    </div>
    <template v-if="tab === 'exposure'">
      <div class="title">
        <strong>Shutter{{ preset ? '' : ' · Custom' }}</strong>
        <span class="ui-number">{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span>
      </div>
      <div class="modes ui-segments" role="group" aria-label="Exposure preset">
        <button
          v-for="(title, id) in modes"
          :key="id"
          :aria-pressed="preset === id"
          @click="setPreset(id)"
        >
          {{ title }}
        </button>
      </div>
      <label class="slider"
        >Duration
        <input
          type="range"
          aria-label="Shutter duration"
          :aria-valuetext="quantity(exposure.shutterMs, 'ms')"
          min="0"
          max="180"
          step=".1"
          :value="exposure.shutterMs"
          :style="fill(exposure.shutterMs, 0, 180)"
          @input="setDuration(control($event))"
        />
        <strong>{{ exposure.shutterMs }} ms</strong>
      </label>
      <div class="row shape">
        <label
          ><input
            type="checkbox"
            :checked="exposure.taper"
            :disabled="instantaneous"
            @change="ui.editExposure({ taper: !exposure.taper })"
          />Taper shutter</label
        >
        <label title="Align the leader at every instant of the exposure"
          ><input
            type="checkbox"
            :checked="exposure.tracking"
            :disabled="instantaneous"
            @change="ui.editExposure({ tracking: !exposure.tracking })"
          />Track motion</label
        >
      </div>
      <div class="title rule">
        <strong>Immediate wake</strong>
        <button
          :aria-pressed="exposure.wake > 0"
          aria-label="Immediate wake"
          :disabled="instantaneous"
          @click="ui.editExposure({ wake: exposure.wake ? 0 : 0.12 })"
        >
          {{ exposure.wake ? 'On' : 'Off' }}
        </button>
      </div>
      <label class="slider"
        >Light share
        <input
          type="range"
          aria-label="Light share"
          aria-description="Contribution of the immediate wake"
          :aria-valuetext="quantity(Math.round(exposure.wake * 100), '%')"
          min="0"
          max="60"
          :disabled="instantaneous"
          :value="exposure.wake * 100"
          :style="fill(exposure.wake, 0, 0.6)"
          @input="ui.editExposure({ wake: control($event) / 100 })"
        />
        <strong>{{ Math.round(100 * exposure.wake) }}%</strong>
      </label>
      <label class="slider"
        >Decay
        <input
          type="range"
          aria-label="Wake decay"
          :aria-valuetext="quantity(exposure.wake ? exposure.decayMs : null, 'ms')"
          min="5"
          max="100"
          :disabled="!exposure.wake"
          :value="exposure.decayMs"
          :style="fill(exposure.decayMs, 5, 100)"
          @input="ui.editExposure({ decayMs: control($event) })"
        />
        <strong>{{ exposure.wake ? exposure.decayMs + ' ms' : '—' }}</strong>
      </label>
      <p>
        {{
          instantaneous
            ? 'Only material emitting at this instant is visible.'
            : exposure.tracking
              ? 'The shutter follows the leading body. Grain lag remains visible.'
              : 'The shutter collects light from the preceding interval at fixed sky positions.'
        }}
      </p>
    </template>
    <template v-else-if="tab === 'optics'">
      <div class="title"><strong>Optical profile</strong><span>All visible meteors</span></div>
      <div class="modes ui-segments" role="group" aria-label="Optical profile">
        <button
          v-for="id in ['refined', 'reference'] as const"
          :key="id"
          :aria-pressed="lens.optics === id"
          @click="ui.editAppearance({ optics: id })"
        >
          {{ id === 'refined' ? 'Refined' : 'Reference' }}
        </button>
      </div>
      <template v-if="lens.optics === 'refined'">
        <label class="slider" v-for="field in opticalFields" :key="field.key"
          >{{ field.label }}
          <input
            type="range"
            :min="field.min"
            :max="field.max"
            :step="field.step"
            :aria-label="field.label"
            :aria-describedby="field.key === 'glare' ? 'train-glare-note' : undefined"
            :aria-valuetext="
              quantity(Number((lens[field.key] * field.scale).toFixed(2)), field.unit)
            "
            :value="lens[field.key] * field.scale"
            :style="fill(lens[field.key] * field.scale, field.min, field.max)"
            @input="ui.editAppearance({ [field.key]: control($event) / field.scale })"
          />
          <strong>{{ Number((lens[field.key] * field.scale).toFixed(2)) }}{{ field.unit }}</strong>
        </label>
        <div
          class="shares"
          role="img"
          :aria-label="`Head and wake light allocation. Core ${coreShare}, envelope ${percent(lens.envelope)}, glare ${percent(lens.glare)}.`"
        >
          <i /><i :style="{ width: lens.envelope * 100 + '%' }" /><i
            :style="{ width: lens.glare * 100 + '%' }"
          />
        </div>
        <div class="title">
          <span>Core {{ coreShare }}</span
          ><span>Core FWHM {{ halfWidth.toFixed(2) }} px</span>
        </div>
        <p id="train-glare-note">
          <template v-if="lens.trainGlare === undefined">
            Train glare defaults to {{ trainGlare }}. Adjusting Glare changes the head, wake and
            train together.
          </template>
          <template v-else
            >Train glare is set to {{ trainGlare }}. Reset this slot to restore separate
            defaults.</template
          >
        </p>
      </template>
      <p v-else>
        The original brightness-dependent point profile uses the same shutter as Refined. Train
        glare stays at {{ trainGlare }} while Reference is active.
      </p>
    </template>
    <IlluminationPanel
      @recovery="emit('recovery')"
      v-else-if="tab === 'illumination'"
      :inspection="ui"
      :view="view"
      :observer="observer"
      :optics="optics"
      :terrain="terrain"
      :graph="flash"
      :peak-environment="peakEnvironment"
      @flash="(name) => emit('flash', name)"
      @seek="(ms) => emit('seek', ms)"
    />
    <template v-else>
      <div class="title" aria-live="polite">
        <strong>Exposure {{ ui.appearanceSlot }}</strong>
        <span v-if="instantaneous">Instant</span>
        <span v-else
          >{{ exposure.shutterMs }} ms · {{ exposure.tracking ? 'Tracked' : 'Fixed' }}</span
        >
      </div>
      <div class="row shape" v-if="system">
        <select aria-label="Appearance component" v-model="ui.componentId">
          <option value="">Entire event</option>
          <option
            v-for="b in system.branches.filter((b) => b.endMs > b.startMs)"
            :key="b.id"
            :value="b.id"
          >
            {{ branchName(b, system) }}
          </option>
        </select>
        <button
          aria-label="Mark groups"
          :aria-pressed="ui.showComponents && ui.paths"
          @click="toggleMarkers"
        >
          Mark groups
        </button>
      </div>
      <div class="row shape target">
        <select
          v-if="system && !ui.selectedBranch"
          aria-label="Camera target"
          v-model="ui.tracking"
          @change="changeTarget"
        >
          <option value="leader">Leading body</option>
          <option value="remnant">Main remnant</option>
          <option value="centroid">Brightness center</option>
        </select>
        <button :disabled="!ui.reading" aria-label="Center meteor" @click="emit('center')">
          <Crosshair :size="14" />Center
        </button>
        <button aria-label="Frame flight" @click="emit('frame')"><Scan :size="14" />Frame</button>
      </div>
      <template v-if="reading">
        <div class="title">
          <strong>Central 90% of light</strong><span>Before optical blur</span>
        </div>
        <div v-for="key in ['instantDeg', 'exposureDeg'] as const" :key="key" class="extent">
          <span>{{ key === 'instantDeg' ? 'Instant' : 'Exposure' }}</span>
          <span :data-testid="key">{{ angleLabel(reading[key]) }}</span>
          <span>{{ pixels(reading[key]) }}</span>
        </div>
        <div class="title rule">
          <span>Angular speed</span
          ><strong>{{
            reading.angularDegS === null ? '—' : reading.angularDegS.toFixed(2) + '°/s'
          }}</strong>
        </div>
        <div class="title">
          <span>Exposure centroid lag</span><strong>{{ angleLabel(reading.meanLagDeg) }}</strong>
        </div>
        <div class="title">
          <span>Wake in exposure</span
          ><strong>{{
            reading.wakeFraction === null ? '—' : (100 * reading.wakeFraction).toFixed(1) + '%'
          }}</strong>
        </div>
        <template v-if="slice && plot">
          <div class="title rule">
            <strong>Estimated profile</strong
            ><span>{{ slice.widthPx.toFixed(1) }} px along track</span>
          </div>
          <svg
            class="profile ui-chart"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-label="Relative display response from the leading body toward trailing light"
          >
            <path class="tint" :d="plot + ' L100 100H0Z'" fill="#81dfd71a" />
            <path
              :d="plot"
              fill="none"
              stroke="var(--mint)"
              stroke-width="1.6"
              vector-effect="non-scaling-stroke"
            />
            <line
              :x1="100 * slice.anchor"
              :x2="100 * slice.anchor"
              y1="0"
              y2="100"
              stroke="#ffbe7d"
              stroke-dasharray="3 3"
              vector-effect="non-scaling-stroke"
            />
          </svg>
          <div class="title">
            <span>Peak lag {{ angleLabel(slice.brightestDeg) }}</span
            ><span
              >{{ slice.coarse ? 'Coarse · ' : ''
              }}{{
                slice.peak >= 1 ? 'Clipped' : (slice.peak * 100).toFixed(1) + '% of white'
              }}</span
            >
          </div>
        </template>
        <p v-else>
          {{
            reading.flux
              ? lens.optics === 'reference'
                ? 'Use Refined optics for the display profile.'
                : 'Outside the profile projection.'
              : 'No visible light in this exposure.'
          }}
        </p>
      </template>
    </template>
    <div class="title rule"><strong>Preview</strong><span>Shared by A and B</span></div>
    <div class="row preview">
      <button
        aria-label="Clean preview"
        :title="shortcut('Hide the path, ring and annotations', 'T')"
        :aria-pressed="!ui.paths"
        @click="ui.paths = !ui.paths"
      >
        Clean preview
      </button>
      <button
        aria-label="Follow"
        title="Keep the current target centered"
        :aria-pressed="ui.follow"
        @click="ui.follow = !ui.follow"
      >
        <Focus :size="14" />Follow
      </button>
      <button
        aria-label="Enhanced"
        :title="enhancementDetail"
        :aria-description="enhancementDetail"
        :aria-pressed="ui.enhanced"
        @click="ui.enhanced = !ui.enhanced"
      >
        <Sun :size="14" />{{ ui.enhanced ? 'Enhanced · 40×' : 'Enhanced' }}
      </button>
    </div>
    <p v-if="ui.enhanced">
      {{ enhancementDetail }} Clipping and percent of display white reflect this gain.
    </p>
    <div v-if="tab !== 'illumination'" class="row field">
      <label for="inspect-fov"
        ><span>Field of view</span>
        <strong class="ui-number" data-testid="inspection-fov">{{ fovLabel }}</strong></label
      >
      <button
        v-for="f in [30, 10, 5, 2, 1]"
        :key="f"
        :aria-label="'Inspect at ' + f + (f === 1 ? ' degree' : ' degrees')"
        :aria-pressed="view.fov === f"
        title="Set the field of view and follow the meteor"
        @click="adjustField(f, true)"
      >
        {{ f }}°
      </button>
    </div>
    <input
      v-if="tab !== 'illumination'"
      id="inspect-fov"
      aria-label="Inspection field of view"
      type="range"
      :min="minInspectionFov"
      :max="maxFov"
      step="0.1"
      :value="view.fov"
      :style="fill(view.fov, minInspectionFov, maxFov)"
      :aria-valuetext="quantity(Number(view.fov.toFixed(1)), '°')"
      @input="adjustField(control($event))"
    />
    <div class="row actions">
      <button aria-label="Reset appearance" @click="resetWithFeedback">
        <RotateCcw :size="13" />Reset
      </button>
      <button
        :aria-label="'To ' + other + ' · Copy appearance'"
        :aria-description="'From ' + ui.appearanceSlot + ' to ' + other"
        :title="'Copy exposure, optics, lighting and reference surface to ' + other"
        @click="copy"
      >
        <Copy :size="13" />{{ 'To ' + other }}
      </button>
      <button
        aria-label="Inspect emission peak"
        :disabled="ui.activeBlocked || !ui.subject?.light.peak"
        @click="emit('peak')"
      >
        Emission peak
      </button>
      <button v-if="playing" aria-label="Pause preview" @click="emit('pause')">
        <Pause :size="13" />Pause
      </button>
      <button v-else :disabled="ui.activeBlocked" aria-label="Loop preview" @click="emit('loop')">
        <Repeat :size="13" />Loop
      </button>
    </div>
    <p>
      Reset restores {{ ui.appearanceSlot }}. Copy replaces {{ other }} with this slot’s settings.
    </p>
    <StudyFeedback :message="feedback" />
    <details>
      <summary>Comparing views and measurements</summary>
      <p>
        Switch A and B to pause at the same UTC. A starts with your sky optics and B starts with an
        instant exposure. Copy replaces the other slot. The camera, color, meteor gain, pinned
        direction and landscape are shared. Each slot keeps its own lighting and reference surface
        settings.
      </p>
      <p>
        Field presets center and follow the target. Drag the sky to release it. Track motion
        compensates only the inspected meteor during exposure. The synthetic wake extends up to 180
        ms.
      </p>
      <p>
        Lengths use the center scale of the view. The estimated brightness slice assumes the leader
        is centered. The dashed line marks the leader and lag increases to the right. Sky contrast
        is sampled at the target. This excludes unrelated sources and background pixels.
      </p>
    </details>
  </div>
</template>

<style scoped>
.appearance-controls {
  container-type: inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
  color: var(--secondary);
  font-size: var(--size-body);
}
.slot-scope strong {
  color: var(--text);
  font-weight: 550;
}
.measuring {
  gap: var(--space-1);
}
.measuring .title,
.measuring .extent {
  font-size: var(--size-note);
}
.measuring .rule,
.measuring .actions {
  padding-top: var(--space-1);
}
.measuring .profile {
  height: 41px;
}
.row,
.title,
.shape label,
.shares {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.title,
.shape {
  justify-content: space-between;
  flex-wrap: wrap;
}
.row button {
  flex: 1;
}
.row button,
.ui-segments button {
  gap: var(--space-1);
  padding-inline: var(--space-1);
  font-size: var(--size-note);
}
.title button {
  min-width: 48px;
}
.actions button:last-child {
  color: var(--mint);
}
.preview button:first-child {
  flex: 1.22;
}
.modes button:first-child {
  flex: 1.45;
}
.field label {
  margin-right: auto;
}
.field button {
  min-width: 35px;
  flex: none;
}
.field strong,
.slider strong {
  color: var(--mint);
  font-weight: 500;
}
.field strong {
  margin-left: var(--space-1);
}
.title strong {
  font-weight: 550;
  color: var(--text);
  font-size: var(--size-section);
}
.title span {
  font-size: var(--size-note);
}
.title span + strong,
.slider strong,
.extent span + span {
  font: var(--size-note) var(--font-mono);
  text-align: right;
}
.rule,
.actions {
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
}
.slider {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr) 9ch;
  align-items: center;
  gap: var(--space-2);
}
input[type='range'] {
  width: 100%;
  min-width: 0;
  height: 28px;
  --accent: var(--mint);
}
#inspect-fov {
  margin-block: -4px;
}
input[type='checkbox'] {
  accent-color: var(--mint);
  margin: 0;
}
.shape label {
  cursor: pointer;
  min-height: 28px;
}
.shape select {
  min-width: 0;
  flex: 1.8;
  width: 100%;
}
.shape button {
  flex: 1 0 auto;
}
.target select {
  flex: 1 1 120px;
}
.target button {
  flex: 0 0 auto;
  min-width: 61px;
}
.shares {
  height: 6px;
  border-radius: var(--radius-control);
  overflow: hidden;
  gap: 0;
  margin-block: var(--space-1);
}
.shares i {
  height: 100%;
  background: var(--mint);
  flex: 1;
}
.shares i + i {
  background: #86aff3;
  flex: none;
}
.shares i:last-child {
  background: #ffbe7d;
}
.extent {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: var(--space-1);
}
.extent span + span {
  color: var(--text);
}
.extent span:last-child {
  color: var(--mint);
}
.profile {
  width: 100%;
  height: 46px;
  overflow: visible;
  background: var(--carbon-deep);
}
details,
p {
  font-size: var(--size-note);
  color: var(--secondary);
  line-height: 1.45;
}
summary {
  cursor: pointer;
}
details p {
  margin-top: var(--space-2);
}
@container (max-width: 334px) {
  .field label span {
    display: none;
  }
  .field label::before {
    content: 'FOV';
  }
  .tabs button,
  .modes button {
    padding-inline: 2px;
  }
  .tabs button:nth-child(3) {
    flex: 1.25;
  }
}
@container (max-width: 292px) {
  .field button {
    min-width: 30px;
  }
  .preview svg,
  .actions svg,
  .target svg {
    display: none;
  }
  .slider {
    grid-template-columns: 70px minmax(0, 1fr) 9ch;
    gap: var(--space-1);
  }
  .shape {
    font-size: var(--size-note);
  }
}
@container (max-width: 245px) {
  .target button {
    min-width: 42px;
  }
  .field,
  .modes,
  .actions,
  .preview,
  .tabs {
    flex-wrap: wrap;
  }
  .field label {
    flex-basis: 100%;
  }
  .field button {
    flex: 1;
  }
  .modes button,
  .modes button:first-child,
  .actions button,
  .tabs button,
  .tabs button:nth-child(3) {
    flex: 1 0 44%;
  }
}
@media (pointer: coarse) {
  input[type='range'],
  .shape label,
  .ui-segments button {
    min-height: var(--control-height);
  }
  .actions button {
    min-height: var(--target);
  }
}
</style>
