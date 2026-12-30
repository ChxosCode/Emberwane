<script setup lang="ts">
import { quantity } from '../observer/controlSemantics'
import { useShortcutTitle } from '../observer/shortcuts'
import { decimal, magnitude, significant as format, standalone } from '../observer/measurements'
import { computed, inject } from 'vue'
import {
  Eye,
  LocateFixed,
  Pin,
  PinOff,
  RotateCcw,
  Sunset,
  Mountain,
  Undo2,
  SunDim,
  Layers,
} from '@lucide/vue'
import SurfacePanel from './SurfacePanel.vue'
import { landscapes } from '../landscapes/registry'
import { useLandscape } from '../observer/useLandscape'
import { toggleLandscapeView } from '../observer/landscape'
import type { SurfaceMode } from '../simulation/surfaces/types'
import type { Horizontal } from '../astronomy/frames'
import {
  flashMetrics,
  separation,
  skyIncrease,
  scatterAt,
  viewDirection,
  type FlashGraph,
  type FlashMetric,
} from '../observer/flashPlot'
import { terrainBlocks, type Terrain } from '../observer/terrain'
import type { FlightInspection } from '../observer/useFlightInspection'
import { fireballCommand } from '../observer/flightTools'
import { wrap, type View } from '../observer/view'
import type { FlightObserver } from '../simulation/flights/observer'
import { fieldAt, sampleFlash, type FlashSettings } from '../simulation/illumination'
import { ZERO_LUX, type Environment } from '../simulation/visibility/environment'

const shortcut = useShortcutTitle()
const props = defineProps<{
  inspection: FlightInspection
  view: View
  terrain: Terrain
  observer: FlightObserver
  peakEnvironment: Environment | null
  optics: Environment
  graph: FlashGraph | null
}>()
const emit = defineEmits<{
  recovery: []
  flash: [metric: FlashMetric | null]
  seek: [utcMs: number]
}>()
const ui = props.inspection
const landscape = useLandscape()
const modes = { off: 'Off', physical: 'Physical', inspect: 'Inspect' }
const sections = { sky: 'Sky', landscape: 'Landscape', surface: 'Surface' }
const lighting: Record<SurfaceMode, string> = {
  sky: 'Sky only',
  both: 'Sky + landscape',
  direct: 'Direct only',
  scattered: 'Scattered only',
}
const mode = computed(() => ui.appearance.surface.mode)
const settings = computed(() => ui.appearance.illumination)
const k = computed(() => props.optics.conditions.extinction)
const instant = computed(
  () =>
    ui.thermal &&
    sampleFlash(
      ui.thermal,
      ui.utcMs,
      props.observer,
      settings.value,
      k.value,
      undefined,
      null,
      (d) => terrainBlocks(props.terrain, d),
      undefined,
      props.optics.clouds?.optics.beam,
    ),
)
const peakDirection = computed(
  () =>
    ui.thermal &&
    sampleFlash(ui.thermal, ui.thermal.peakMs, props.observer, settings.value, k.value).direction,
)
const direction = computed(() => instant.value?.direction ?? peakDirection.value)
const probe = computed(() => ui.flashProbe ?? viewDirection(props.view))
const blocked = computed(() => terrainBlocks(props.terrain, probe.value))
const sky = computed(() => {
  if (blocked.value || !instant.value) return null
  const d = probe.value
  const added = scatterAt(
    instant.value.sources,
    d,
    settings.value,
    k.value,
    props.optics.sky.site.elevationM,
    ui.utcMs,
    props.optics.clouds,
  )
  const base = props.optics.sample(d, ui.utcMs).skyMag
  return { added, base, ...skyIncrease(base, added) }
})
const separationDeg = computed(() =>
  instant.value?.direction ? separation(instant.value.direction, probe.value) : null,
)
const controls = [
  ['aerosolShare', 'Aerosol fraction', 0, 1, 0.001, '%', 100],
  ['directionality', 'Directionality', 0, 0.85, 0.01, '', 1],
  ['scaleHeightKm', 'Aerosol height', 0.5, 3, 0.05, ' km', 1],
  ['visualOffsetMag', 'V offset', -2, 2, 0.05, ' mag', 1],
] as const
function set(key: keyof Omit<FlashSettings, 'mode'>, e: Event) {
  ui.editFlash({ [key]: (e.target as HTMLInputElement).valueAsNumber })
}
function mag(lux: number) {
  if (!lux) return '—'
  return magnitude(-2.5 * Math.log10(lux / ZERO_LUX))
}
function aim(target: Horizontal, away = false) {
  ui.follow = false
  props.view.azimuth = wrap(target.azimuthDeg + (away ? 180 : 0))
  props.view.altitude = Math.max(0, away ? Math.min(40, target.altitudeDeg) : target.altitudeDeg)
}
function lightLandscape(value: SurfaceMode) {
  if (settings.value.mode === 'off') ui.editFlash({ mode: 'physical' })
  ui.editSurface({ mode: value })
}
function frameLandscape() {
  toggleLandscapeView(ui, props.view, direction.value, landscape.id)
}
function pin() {
  if (ui.flashProbe) {
    ui.pinnedProbe = ui.graphProbe = null
    if (ui.flashMetric === 'scattered') emit('flash', null)
  } else {
    ui.pinnedProbe = viewDirection(props.view)
    emit('flash', 'scattered')
  }
}
const tryFireball = inject(fireballCommand)!
</script>
<template>
  <div v-if="ui.thermalReason" class="flash">
    <p>{{ ui.thermalReason }} Atmospheric illumination requires Thermal.</p>
  </div>
  <div v-else-if="!ui.thermal" class="flash">
    <p>
      Switch this entry to Thermal to calculate atmospheric illumination. The original sky model
      stays in place.
    </p>
    <button
      v-if="!ui.errors.thermal && !ui.thermalUnapplied"
      :disabled="!ui.solutions.some((s) => s.model === 'thermal')"
      @click="ui.activate('thermal')"
    >
      {{ ui.pending.includes('thermal') ? 'Calculating Thermal…' : 'Use Thermal' }}
    </button>
  </div>
  <div v-else-if="instant" class="flash">
    <div class="buttons sections ui-segments" role="group" aria-label="Illumination views">
      <button
        v-for="(title, key) in sections"
        :key="key"
        :aria-pressed="ui.illuminationTab === key"
        @click="ui.illuminationTab = key"
      >
        <SunDim v-if="key === 'sky'" /><Mountain v-else-if="key === 'landscape'" /><Layers
          v-else
        />{{ title }}
      </button>
    </div>
    <div class="modes ui-segments" role="group" aria-label="Atmospheric illumination">
      <button
        v-for="(name, id) in modes"
        :key="id"
        :aria-pressed="settings.mode === id"
        @click="ui.editFlash({ mode: id })"
      >
        {{ name }}
      </button>
    </div>
    <div class="mode-note">
      <div v-if="settings.mode === 'inspect'" class="gain">
        <label for="flash-gain">Flash display gain</label>
        <select
          :value="settings.gain"
          id="flash-gain"
          aria-label="Illumination gain"
          @change="ui.editFlash({ gain: Number(($event.target as HTMLSelectElement).value) })"
        >
          <option v-for="g in [10, 100, 1000, 10000]" :key="g" :value="g">{{ decimal(g) }}×</option>
        </select>
      </div>
      <p v-else-if="settings.mode === 'off'">Estimates only · lighting off</p>
      <p v-else>Physical light · natural gain</p>
      <p v-if="settings.mode === 'inspect'">Readings stay at physical gain.</p>
    </div>
    <template v-if="ui.illuminationTab === 'landscape'">
      <div class="heading">
        <strong>{{ landscapes[landscape.id].name }}</strong>
        <button
          v-if="landscape.id !== 'open-sky' || ui.landscapeBookmark"
          class="frame"
          :data-active="!!ui.landscapeBookmark"
          :aria-description="ui.landscapeBookmark ? 'Landscape framed' : 'Current camera view'"
          @click="frameLandscape"
        >
          <Undo2 v-if="ui.landscapeBookmark" /><Mountain v-else />
          {{ ui.landscapeBookmark ? 'Restore view' : 'Frame landscape' }}
        </button>
      </div>
      <div class="lighting" role="group" aria-label="Landscape lighting">
        <button
          v-for="(title, key) in lighting"
          :key="key"
          :aria-pressed="mode === key"
          @click="lightLandscape(key)"
        >
          {{ title }}
        </button>
      </div>
      <p v-if="landscape.id === 'open-sky'">
        Open Sky has no ground to illuminate. Choose a panorama in Observing conditions to see
        reflected light.
      </p>
      <p v-else-if="settings.mode === 'off'">Choose a lighting option to enable the flash.</p>
      <p
        v-else-if="
          !ui.flashActive && ui.utcMs >= ui.thermal.endMs + ui.appearance.exposure.shutterMs
        "
      >
        Flash ended. The shutter holds no more light from this flight.
      </p>
      <p v-else-if="!k && (mode === 'sky' || mode === 'scattered')">
        No scattered light at zero extinction.
      </p>
      <p v-else-if="!ui.flashActive">No flash in this exposure.</p>
      <p v-else-if="!k">Only direct light reaches the landscape at zero extinction.</p>
      <p v-else-if="mode === 'sky'">The sky brightens. Ground lighting stays unchanged.</p>
      <p v-else-if="mode === 'both'">Direct and scattered light illuminate the landscape.</p>
      <p v-else-if="mode === 'direct'">Direct light falls on surfaces facing the meteor.</p>
      <p v-else>Scattered sky light reaches the shaded terrain.</p>
      <div class="orientation">
        <svg
          class="ui-chart"
          viewBox="0 0 80 80"
          role="img"
          aria-label="Viewing direction and meteor bearing, north up"
        >
          <circle class="tint" cx="40" cy="40" r="31" fill="#090f1b" stroke="#ffffff36" />
          <path d="M40 9v5M40 71v-5M9 40h5M71 40h-5" stroke="#ffffff80" />
          <g :transform="'rotate(' + view.azimuth + ' 40 40)'">
            <path class="tint" d="M40 40L25 13Q40 5 55 13Z" fill="#78e4d930" />
            <path d="M40 40V13" stroke="var(--mint)" stroke-width="1.5" />
          </g>
          <circle cx="40" cy="40" r="2.8" fill="var(--mint)" />
          <circle
            v-if="instant.direction"
            cx="40"
            cy="10"
            r="4"
            fill="var(--accent)"
            :transform="'rotate(' + instant.direction.azimuthDeg + ' 40 40)'"
          />
        </svg>
        <dl class="ui-readings">
          <dt>View</dt>
          <dd data-testid="landscape-bearing">{{ wrap(view.azimuth).toFixed(1) }}° AZ</dd>
          <dt>Meteor</dt>
          <dd>{{ instant.direction ? instant.direction.azimuthDeg.toFixed(1) + '° AZ' : '—' }}</dd>
          <dt>Elevation</dt>
          <dd>{{ instant.direction ? instant.direction.altitudeDeg.toFixed(1) + '°' : '—' }}</dd>
          <dt>Shutter</dt>
          <dd>{{ ui.appearance.exposure.shutterMs }} ms</dd>
        </dl>
      </div>
      <p v-if="landscape.id !== 'open-sky'">
        Both A/B slots share the landscape. Ground lighting is estimated from the panorama. Surface
        measures a separate reference plane.
      </p>
    </template>
    <SurfacePanel
      v-else-if="ui.illuminationTab === 'surface' && peakEnvironment"
      :inspection="ui"
      :observer="observer"
      :terrain="terrain"
      :env="peakEnvironment"
      :direction="direction"
      :graph="graph"
      :normal-lux="instant.normalLux"
      :horizontal-lux="instant.horizontalLux"
      @flash="(key) => emit('flash', key)"
      @seek="(ms) => emit('seek', ms)"
    />
    <p v-else-if="ui.illuminationTab === 'surface'" role="status">Preparing surface readings…</p>
    <template v-else>
      <div class="buttons">
        <button :disabled="!direction" title="Center the whole meteor" @click="aim(direction!)">
          Face meteor
        </button>
        <button
          :disabled="!direction"
          title="Turn 180° in azimuth at the same UTC"
          @click="aim(direction!, true)"
        >
          <RotateCcw />Look away
        </button>
        <button
          :aria-pressed="view.fov === 72"
          aria-label="Wide 72°"
          aria-description="Set the field of view to 72 degrees"
          @click="view.fov = 72"
        >
          Wide 72°
        </button>
      </div>
      <div class="heading">
        <strong>{{ ui.flashProbe ? 'Pinned sky probe' : 'View center' }}</strong>
        <span>{{ probe.azimuthDeg.toFixed(1) }}° AZ · {{ probe.altitudeDeg.toFixed(1) }}° ALT</span>
      </div>
      <div class="reading" v-if="sky">
        <strong class="ui-number" data-testid="flash-increase">+{{ format(sky.percent) }}%</strong>
        <span>sky luminance</span>
        <button
          :data-active="!!ui.flashProbe"
          :aria-description="ui.flashProbe ? 'Probe pinned' : 'Probe follows the view center'"
          @click="pin"
        >
          <PinOff v-if="ui.flashProbe" /><Pin v-else />{{ ui.flashProbe ? 'Unpin' : 'Pin probe' }}
        </button>
      </div>
      <div class="buttons" v-else>
        <p>Terrain blocks this direction. Aim higher to measure sky light.</p>
        <button
          v-if="ui.flashProbe"
          data-active="true"
          aria-description="Probe pinned"
          @click="pin"
        >
          Unpin
        </button>
      </div>
      <dl class="ui-readings" v-if="sky">
        <dt>Sky · mag/arcsec²</dt>
        <dd>{{ decimal(sky.base, 2, true) }} → {{ decimal(sky.totalMag, 2, true) }}</dd>
        <dt>Added light · instant</dt>
        <dd data-testid="flash-added">{{ format(sky.added * 1e6) }} µcd/m²</dd>
        <template v-if="settings.mode !== 'off'">
          <dt>Shutter · {{ ui.appearance.exposure.shutterMs }} ms</dt>
          <dd data-testid="flash-exposure">
            {{ format(ui.flashField ? fieldAt(ui.flashField, probe) * 1e6 : 0) }} µcd/m²
          </dd>
        </template>
        <dt>Separation</dt>
        <dd>{{ separationDeg === null ? '—' : separationDeg.toFixed(1) + '°' }}</dd>
      </dl>
      <div v-if="ui.flashProbe || graph" class="buttons">
        <button v-if="ui.flashProbe" aria-label="Center pinned probe" @click="aim(ui.flashProbe)">
          <LocateFixed />Center
        </button>
        <button
          v-if="graph"
          :disabled="ui.activeBlocked || !graph.peak"
          aria-label="Jump to illumination peak"
          @click="emit('seek', graph.peak!.utcMs)"
        >
          {{ flashMetrics[graph.metric][2] }} peak
          {{ graph.peak ? '+' + ((graph.peak.utcMs - ui.start) / 1000).toFixed(3) + ' s' : '' }}
        </button>
        <button v-else @click="emit('flash', 'scattered')">Graph probe</button>
      </div>
      <div class="heading">
        <strong>Whole event · At cursor</strong>
        <span v-if="ui.thermal.experiment"
          >{{ standalone(ui.thermal.experiment.massMg, 'mg') }} trial</span
        >
        <span v-else>Thermal</span>
      </div>
      <dl class="ui-readings">
        <dt>Emitted power</dt>
        <dd data-testid="flash-power">{{ standalone(instant.opticalW, 'W', 0) }}</dd>
        <dt>Received · V estimate</dt>
        <dd data-testid="flash-mag">{{ mag(instant.normalLux) }}</dd>
        <dt>Direct normal</dt>
        <dd data-testid="flash-normal">{{ format(instant.normalLux * 1e6) }} µlx</dd>
        <dt>Horizontal</dt>
        <dd data-testid="flash-ground">{{ format(instant.horizontalLux * 1e6) }} µlx</dd>
      </dl>
      <details>
        <summary>Atmospheric assumptions</summary>
        <p v-if="optics.air" role="status">
          Slot {{ ui.appearanceSlot }} ·
          {{
            settings.localAir ? 'Private atmosphere override' : 'Following observing conditions'
          }}. Aerosol edits affect this experiment only.
        </p>
        <p>
          Extinction is {{ k.toFixed(2) }} mag per air mass. Aerosols account for
          {{ Number((100 * settings.aerosolShare).toFixed(1)) }}% of it. Molecules account for the
          rest.
        </p>
        <label
          class="slider"
          v-for="[key, name, min, max, step, unit, scale] in controls"
          :key="key"
        >
          {{ name }}
          <input
            type="range"
            :min="min"
            :max="max"
            :step="step"
            :value="settings[key]"
            :aria-label="name"
            :aria-valuetext="
              quantity(Number((scale * settings[key]).toFixed(3)), unit, key === 'visualOffsetMag')
            "
            :style="{ '--level': (100 * (settings[key] - min)) / (max - min) + '%' }"
            @input="set(key, $event)"
          />
          <strong>{{ decimal(scale * settings[key], 3) }}{{ unit }}</strong>
        </label>
        <button aria-label="Reset atmosphere" @click="ui.resetAtmosphere">
          <RotateCcw />Reset atmosphere
        </button>
        <p>
          Higher directionality concentrates light near the source. V offset adds magnitudes to the
          camera estimate. Positive offsets reduce illuminance. Ground readings include direct light
          only.
        </p>
        <p>
          Pin a direction to plot its instantaneous luminance increase. Enhanced changes meteor
          display gain only. The probe excludes the meteor head. Shutter values average the sky
          flash without the short wake, persistent train or display gain. µlx means microlux.
        </p>
      </details>
    </template>
    <div class="actions">
      <div class="source-row">
        <button
          v-if="!ui.trial"
          aria-label="Try 1 kg fireball"
          :disabled="!ui.canStudy || !!ui.experimentReason"
          :aria-description="ui.experimentReason ?? undefined"
          :title="
            ui.experimentReason ??
            (ui.illuminationTab === 'landscape'
              ? 'Pause a 1 kg trial at peak and light the landscape'
              : 'Pause at the peak of a temporary 1 kg trial with a 72° view')
          "
          @click="tryFireball"
        >
          <Sunset />Try 1 kg
        </button>
        <span v-else-if="ui.pending.includes('experiment')">Solving…</span>
        <button v-else @click="ui.panel = 'experiment'">Edit trial</button>
      </div>
      <button
        class="recovery"
        aria-label="Study recovery"
        :disabled="!ui.canStudy"
        :title="shortcut('Explore how this flight affects night vision', 'O')"
        @click="emit('recovery')"
      >
        <Eye />Study recovery<span>O</span>
      </button>
    </div>
  </div>
</template>
<style scoped>
.actions {
  display: grid;
  gap: var(--space-2);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
.source-row button {
  width: 100%;
}
.mode-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
}
.recovery {
  color: var(--mint);
  border-color: var(--selection-line);
}
.recovery span {
  border: 1px solid var(--line);
  color: var(--secondary);
  padding: 0 var(--space-1);
  border-radius: var(--space-1);
  font-size: var(--size-axis);
}
.buttons,
.gain,
.heading,
.reading,
.source-row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.buttons button {
  flex: 1;
  padding-inline: var(--space-1);
  gap: var(--space-1);
}
.sections button:nth-child(2) {
  flex: 1.35;
}
.lighting {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1);
}
.frame {
  border-color: var(--selection-line);
  color: var(--mint);
}
.orientation {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  gap: var(--space-3);
  align-items: center;
  padding-block: var(--space-1);
}
.orientation svg {
  width: 100%;
  height: auto;
}
.orientation dt:first-child {
  color: var(--mint);
}
.orientation dt:nth-of-type(2) {
  color: var(--action);
}
.flash {
  display: grid;
  gap: var(--space-2);
  font-size: var(--size-note);
  color: var(--secondary);
  grid-template-columns: minmax(0, 1fr);
}
.flash p {
  font-size: inherit;
  line-height: 1.45;
}
button,
select {
  font-size: var(--size-note);
}
button svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}
.heading,
.source-row {
  justify-content: space-between;
  flex-wrap: wrap;
}
.heading {
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
strong {
  font-weight: 550;
  color: var(--text);
}
.heading strong {
  font-size: var(--size-section);
}
.source-row button {
  color: var(--mint);
}
.gain {
  gap: var(--space-2);
}
.gain label {
  color: var(--action);
}
.reading {
  gap: var(--space-2);
  flex-wrap: wrap;
}
.reading strong {
  font-size: var(--size-value);
  color: var(--mint);
  letter-spacing: -0.02em;
}
.reading button {
  margin-left: auto;
}
.ui-readings {
  gap: var(--space-1) var(--space-2);
}
dd {
  max-width: 18ch;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  padding-block: var(--space-1);
}
details p {
  margin-block: var(--space-2);
}
.slider {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) 64px;
  gap: var(--space-2);
  align-items: center;
}
.slider input {
  width: 100%;
  min-width: 0;
  height: 28px;
  --accent: var(--mint);
}
.slider strong {
  font: var(--size-note) var(--font-mono);
  text-align: right;
  color: var(--mint);
}
@container (max-width: 300px) {
  button,
  select {
    padding-inline: var(--space-1);
  }
  .reading span {
    display: none;
  }
  .buttons button svg {
    display: none;
  }
  .actions .recovery span {
    display: none;
  }
  .slider {
    grid-template-columns: 84px minmax(0, 1fr) 56px;
    gap: var(--space-1);
  }
}
@container (max-width: 250px) {
  .orientation {
    grid-template-columns: 54px minmax(0, 1fr);
    gap: var(--space-1);
  }
  .orientation dl,
  .orientation dd {
    font-size: var(--size-dense);
  }
  .reading strong {
    font-size: var(--size-title);
  }
  .buttons button {
    font-size: var(--size-dense);
  }
  .actions {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (pointer: coarse) {
  .slider input,
  .ui-segments button {
    min-height: var(--control-height);
  }
  .recovery,
  .frame {
    min-height: var(--target);
  }
}
</style>
