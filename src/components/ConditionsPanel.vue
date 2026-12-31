<script setup lang="ts">
import { quantity } from '../observer/controlSemantics'
import {
  brightnessPresets as presets,
  clarityPresets as clarity,
} from '../observer/conditionPresets'
import { decimal } from '../observer/measurements'
import { research } from '../exploration/research'
import { hasWorkspaceDrafts } from '../observer/workspaceDrafts'
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useGalaxy } from '../observer/useGalaxy'
import { useLunarSurface } from '../observer/useLunarSurface'
import { useStars } from '../observer/useStars'
import { LocateFixed, RotateCcw, Moon, Sun } from '@lucide/vue'
import DiskScale from './DiskScale.vue'
import LandscapeSelect from './LandscapeSelect.vue'
import ValidatedNumber from './ValidatedNumber.vue'
import {
  defaultConditions,
  type Conditions,
  type Environment,
} from '../simulation/visibility/environment'
import { FIELD_ALTITUDE_DEG } from '../simulation/visibility/sightings'
import { fieldDirection, observerSeedHint } from '../observer/activityReadings'
import { moonPhaseName } from '../astronomy/moonPhase'
import { lunarStage, umbralArea } from '../observer/lunarReadings'
import { chanceLabel } from '../observer/flightVisibility'

const props = defineProps<{ optics: Environment | null; staged?: boolean; map?: boolean }>()
const recoveredSeed = ref(
  !research &&
    hasWorkspaceDrafts(
      props.staged || props.map ? 'observation' : 'investigation',
      props.staged ? 'setup' : 'conditions',
      props.staged ? 'raw.conditions.observerSeed' : 'observerSeed',
    ),
)
function finishSeed(editing: boolean) {
  if (research || editing) return
  recoveredSeed.value = false
  emit('seedInvalid', false)
  focusCondition('brightness')
}
const settings = defineModel<Conditions>({ required: true })
const body = useTemplateRef('body')
const destinations = {
  landscape: '[data-landscape] select',
  brightness: '[data-brightness]',
  clarity: '[data-clarity]',
  referenceObserver: '[data-observer-limit]:enabled, [data-observer-sensitivity]',
  observerSeed: '.final .number-field input',
} as const
function focusCondition(name: keyof typeof destinations) {
  const element = body.value?.querySelector<HTMLElement>(destinations[name])
  if (!element || !element.getClientRects().length) return
  element.focus({ preventScroll: true })
  element.scrollIntoView({ block: 'center', inline: 'nearest' })
}
defineExpose({ focusCondition })
const stars = useStars()
const { status: lunarStatus, retry: retryMoon } = useLunarSurface()
const moonToggle = useTemplateRef('moonToggle')
const appearanceHint = useId()
const twinkleHint = useId()
const { status: galaxyStatus, retry: retryGalaxy } = useGalaxy()
const galaxyHint = useId()
const galaxyToggle = useTemplateRef('galaxyToggle')
const showGalaxyStatus = computed(() => stars.milkyWay && galaxyStatus.value !== 'ready')
function retryLunarMap() {
  moonToggle.value?.focus()
  retryMoon()
}
function retryMilkyWay() {
  galaxyToggle.value?.focus()
  retryGalaxy()
}
const emit = defineEmits<{
  back: []
  look: [az: number, alt: number]
  seedInvalid: [invalid: boolean]
}>()
function set(change: Partial<Conditions>) {
  settings.value = { ...settings.value, ...change }
}
const sun = computed(() => props.optics?.sky.sun)
const moon = computed(() => props.optics?.moon)
const moonExpanded = ref(false)
const phase = computed(() => props.optics && moonPhaseName(props.optics.sky.jdTt))
const manual = computed(() => settings.value.limit !== null)
function numberValue(e: Event) {
  return (e.target as HTMLInputElement).valueAsNumber
}
function selectValue(e: Event) {
  return Number((e.target as HTMLSelectElement).value)
}
// Use familiar percentage scales while preserving exact optical values
// from a saved sky until that specific control is moved.
const pollution = computed(() => Math.round(((22 - settings.value.skyMag) * 100) / 6))
const haze = computed(() => Math.round(((settings.value.extinction - 0.05) * 100) / 0.75))
const resetHint = research
  ? 'Restore brightness, clarity, sunlight, moonlight and reference observer defaults. Keep landscape and appearance.'
  : 'Restore natural light, clarity and visibility. Keep landscape and appearance.'
const resetVersion = ref(0)
function reset() {
  emit('seedInvalid', false)
  resetVersion.value++
  settings.value = research
    ? { ...defaultConditions }
    : {
        ...defaultConditions,
        // Restoring visible conditions leaves the private reference field alone.
        observerSeed: settings.value.observerSeed,
        azimuthDeg: settings.value.azimuthDeg,
      }
}
const track = (value: number, min: number, max: number) => ({
  '--level': (100 * (value - min)) / (max - min) + '%',
})
</script>

<template>
  <div
    ref="body"
    class="conditions"
    :class="{ scientific: !staged && !map }"
    role="group"
    :aria-label="map || staged ? 'Sky conditions' : 'Observing conditions'"
  >
    <LandscapeSelect v-if="!staged && !map" :radiant="optics?.sky.radiant ?? null" />
    <div class="heading">
      <small v-if="staged">On restart · At the selected start time</small>
      <strong v-else-if="!map">Observing conditions</strong>
      <small v-else>Applies live</small>
      <button
        type="button"
        :title="resetHint"
        :aria-description="resetHint"
        :disabled="recoveredSeed"
        aria-label="Reset conditions"
        @click="reset"
      >
        <RotateCcw :size="15" aria-hidden="true" />Reset conditions
      </button>
    </div>
    <div
      v-if="map || (research && staged)"
      class="jumps"
      role="group"
      aria-label="Jump to condition group"
    >
      <button type="button" @click="focusCondition('brightness')">Visibility</button>
      <button
        type="button"
        v-if="research"
        aria-label="Reference observer"
        @click="focusCondition('referenceObserver')"
      >
        Observer
      </button>
      <button v-if="map" type="button" @click="focusCondition('landscape')">Appearance</button>
    </div>
    <template v-if="research">
      <h3 class="section">Visibility at zenith</h3>
      <dl v-if="optics" class="ui-readings">
        <dt>Zenith sky <small>mag/arcsec²</small></dt>
        <dd data-testid="zenith-sky">{{ decimal(optics.zenith.skyMag, 2, true) }}</dd>
        <template v-if="optics.conditions.aurora">
          <dt>Aurora at zenith</dt>
          <dd>{{ (100 * optics.zenith.auroraFraction).toFixed(1) }}% of sky light</dd>
        </template>
        <template v-if="optics.clouds">
          <dt>Through clouds at zenith</dt>
          <dd>
            {{ chanceLabel(optics.clouds.optics.ray({ x: 0, y: 1, z: 0 }, optics.clouds.utcMs)) }}
          </dd>
        </template>
        <dt>Stellar limit {{ manual ? '· manual' : '' }}</dt>
        <dd data-testid="zenith-limit">{{ decimal(optics.zenith.limit, 2, true) }}</dd>
      </dl>
      <small v-else>Enter a valid location and UTC start to see sky readings.</small>
      <h3 v-if="!staged && !map" class="section">Sky brightness and clarity</h3>
    </template>
    <template v-else>
      <h3 class="section">Light and clarity</h3>
      <small v-if="manual || settings.sensitivity !== 0"
        >This sky uses a custom visibility threshold. Reset conditions to restore automatic
        visibility.</small
      >
    </template>
    <div class="fields presets">
      <label
        >Sky brightness preset<select
          class="ui-field"
          data-brightness
          aria-label="Sky brightness preset"
          :value="presets.some((p) => p.skyMag === settings.skyMag) ? settings.skyMag : ''"
          @change="set({ skyMag: selectValue($event) })"
        >
          <option disabled value="">Custom</option>
          <option v-for="p in presets" :key="p.name" :value="p.skyMag">{{ p.name }}</option>
        </select></label
      >
      <label
        >Clarity<select
          class="ui-field"
          data-clarity
          aria-label="Atmospheric clarity"
          :value="clarity.some((p) => p.k === settings.extinction) ? settings.extinction : ''"
          @change="set({ extinction: selectValue($event) })"
        >
          <option disabled value="">Custom</option>
          <option v-for="p in clarity" :key="p.name" :value="p.k">{{ p.name }}</option>
        </select></label
      >
    </div>
    <template v-if="research">
      <label class="range"
        >Moonless sky <span>{{ settings.skyMag.toFixed(1) }} mag/arcsec²</span>
        <input
          type="range"
          aria-label="Moonless sky brightness"
          :aria-valuetext="settings.skyMag.toFixed(1) + ' magnitudes per square arcsecond'"
          min="16"
          max="22"
          step="0.1"
          :value="settings.skyMag"
          :style="track(settings.skyMag, 16, 22)"
          @input="set({ skyMag: numberValue($event) })"
        />
      </label>
      <label class="range"
        >Extinction <span>{{ settings.extinction.toFixed(2) }} mag/airmass</span>
        <input
          type="range"
          aria-label="Extinction coefficient"
          :aria-valuetext="settings.extinction.toFixed(2) + ' magnitudes per airmass'"
          min="0.05"
          max="0.8"
          step="0.01"
          :value="settings.extinction"
          :style="track(settings.extinction, 0.05, 0.8)"
          @input="set({ extinction: numberValue($event) })"
        />
      </label>
      <small v-if="optics?.clouds"
        >Clouds reduce direct light even with a manual stellar limit.</small
      >
      <small v-if="optics?.conditions.aurora"
        >Auroral brightness varies across the sky.
        {{
          manual
            ? 'The manual limit keeps the detection threshold fixed.'
            : 'Automatic limits include the local glow.'
        }}
        Adjust Aurora in Sky → Atmosphere.</small
      >
    </template>
    <template v-else>
      <label class="range"
        >Light pollution <span>{{ pollution }}%</span>
        <input
          type="range"
          min="0"
          max="100"
          aria-label="Light pollution"
          :aria-valuetext="pollution + ' percent'"
          :style="track(pollution, 0, 100)"
          :value="pollution"
          @input="set({ skyMag: (2200 - numberValue($event) * 6) / 100 })"
        />
      </label>
      <label class="range"
        >Haze <span>{{ haze }}%</span>
        <input
          type="range"
          min="0"
          max="100"
          aria-label="Haze"
          :aria-valuetext="haze + ' percent'"
          :style="track(haze, 0, 100)"
          :value="haze"
          @input="set({ extinction: (20 + numberValue($event) * 3) / 400 })"
        />
      </label>
      <small>Reduce light pollution and haze to reveal fainter objects.</small>
    </template>
    <div class="celestial">
      <label
        ><input
          type="checkbox"
          ref="moonToggle"
          :checked="settings.moonlight"
          @change="set({ moonlight: !settings.moonlight })"
        /><Moon :size="16" />Moonlight</label
      >
      <span v-if="staged && moon" class="ui-number">{{ moon.altitudeDeg.toFixed(1) }}°</span>
      <button
        v-else-if="!staged && moon"
        :disabled="moon.altitudeDeg < 0 || !settings.moonlight"
        aria-label="Center Moon"
        :aria-description="'Altitude ' + moon.altitudeDeg.toFixed(1) + ' degrees'"
        title="Center Moon"
        @click="$emit('look', moon.azimuthDeg, moon.altitudeDeg)"
      >
        {{ moon.altitudeDeg.toFixed(1) }}°<LocateFixed :size="15" />
      </button>
    </div>
    <details
      v-if="moon"
      class="moon-details"
      @toggle="moonExpanded = ($event.currentTarget as HTMLDetailsElement).open"
    >
      <summary>
        Moon details
        <small>{{
          optics?.eclipse ? lunarStage(optics.eclipse) : (100 * moon.fraction).toFixed(1) + '% lit'
        }}</small>
      </summary>
      <dl class="ui-readings" v-if="moonExpanded">
        <template v-if="optics?.eclipse">
          <dt>In Earth’s umbra</dt>
          <dd>{{ umbralArea(optics.eclipse.coverage) }}</dd>
        </template>
        <dt>{{ optics?.eclipse ? 'Geometric phase' : 'Phase' }}</dt>
        <dd>{{ phase }}</dd>
        <dt>Phase angle</dt>
        <dd>{{ moon.phaseDeg.toFixed(1) }}°</dd>
        <dt>Azimuth</dt>
        <dd>{{ moon.azimuthDeg.toFixed(1) }}°</dd>
        <dt>Angular diameter</dt>
        <dd>{{ moon.diameterDeg.toFixed(3) }}°</dd>
        <dt>Distance</dt>
        <dd>{{ decimal(moon.distanceKm) }} km</dd>
      </dl>
      <DiskScale v-if="moonExpanded && map && !staged" compact />
    </details>
    <small v-if="!settings.moonlight">Moonlight disabled</small>
    <small v-else-if="moon && moon.altitudeDeg < 0">Below horizon</small>
    <div class="galaxy-status" v-else-if="!staged && lunarStatus === 'fallback'">
      <small role="status">Lunar surface unavailable. Phase still shown.</small>
      <button
        type="button"
        class="ui-button"
        aria-label="Retry lunar surface"
        @click="retryLunarMap"
      >
        Retry
      </button>
    </div>
    <small v-else-if="!staged && lunarStatus === 'loading'" role="status"
      >Loading lunar surface…</small
    >
    <div class="celestial">
      <label
        ><input
          type="checkbox"
          :checked="settings.sunlight"
          @change="set({ sunlight: !settings.sunlight })"
        /><Sun :size="16" />Sunlight</label
      >
      <span v-if="staged && sun" class="ui-number">{{ sun.altitudeDeg.toFixed(1) }}°</span>
      <button
        v-else-if="!staged && sun"
        :disabled="sun.altitudeDeg < 0 || !settings.sunlight"
        aria-label="Center Sun"
        :aria-description="'Altitude ' + sun.altitudeDeg.toFixed(1) + ' degrees'"
        title="Center Sun"
        @click="$emit('look', sun.azimuthDeg, sun.altitudeDeg)"
      >
        {{ sun.altitudeDeg.toFixed(1) }}°<LocateFixed :size="15" />
      </button>
    </div>
    <small v-if="!settings.sunlight">Forced night</small>
    <small v-else-if="sun && sun.altitudeDeg > -6">Daylight visibility is experimental.</small>
    <template v-if="research">
      <h3 class="section">Reference observer</h3>
      <small>Sightings use this fixed field, even when you turn the camera.</small>
      <label class="check"
        ><input
          type="checkbox"
          data-observer-limit
          :disabled="!optics && !manual"
          :checked="manual"
          @change="
            set({
              limit: manual
                ? null
                : optics && Math.max(-5, Math.min(8, Number(optics.zenith.limit.toFixed(1)))),
            })
          "
        />Manual stellar limit</label
      >
      <label class="range" v-if="settings.limit !== null"
        >Stellar limit <span>{{ decimal(settings.limit, 1, true) }} mag</span>
        <input
          aria-label="Stellar limit"
          :aria-valuetext="quantity(settings.limit, 'mag')"
          type="range"
          min="-5"
          max="8"
          step="0.1"
          :value="settings.limit"
          :style="track(settings.limit, -5, 8)"
          @input="set({ limit: numberValue($event) })"
        />
      </label>
      <label class="range" v-else
        >Sensitivity <span>{{ decimal(settings.sensitivity, 1, true) }} mag</span>
        <input
          data-observer-sensitivity
          aria-label="Visual sensitivity"
          :aria-valuetext="quantity(settings.sensitivity, 'mag', true)"
          type="range"
          min="-2"
          max="2"
          step="0.1"
          :value="settings.sensitivity"
          :style="track(settings.sensitivity, -2, 2)"
          @input="set({ sensitivity: numberValue($event) })"
        />
      </label>
      <label class="range"
        >Field azimuth <span>{{ settings.azimuthDeg }}°</span>
        <input
          aria-label="Field azimuth"
          :aria-valuetext="fieldDirection(settings.azimuthDeg, true)"
          type="range"
          min="0"
          max="359"
          :value="settings.azimuthDeg"
          :style="track(settings.azimuthDeg, 0, 359)"
          @input="set({ azimuthDeg: numberValue($event) })"
        />
      </label>
      <small>{{ fieldDirection(settings.azimuthDeg) }}</small>
    </template>
    <small v-if="recoveredSeed"
      >Your previous session has an unfinished observer seed. Correct the value or press Escape to
      keep the applied one.</small
    >
    <div v-if="research || recoveredSeed" class="fields final">
      <ValidatedNumber
        :draft-scope="map || staged ? 'observation' : 'investigation'"
        :draft-editor="staged ? 'setup' : 'conditions'"
        :draft-field="staged ? 'raw.conditions.observerSeed' : 'observerSeed'"
        :key="resetVersion"
        name="Observer seed"
        :hint="observerSeedHint"
        integer
        :min="0"
        :max="4294967295"
        :value="settings.observerSeed"
        @invalid-change="emit('seedInvalid', $event)"
        @draft="finishSeed"
        @commit="set({ observerSeed: $event })"
      />
      <button
        v-if="research && !staged"
        class="field ui-button"
        @click="$emit('look', settings.azimuthDeg, FIELD_ALTITUDE_DEG)"
      >
        <LocateFixed :size="15" />View field
      </button>
    </div>
    <h3 v-if="!staged" class="section">Appearance</h3>
    <LandscapeSelect v-if="map" :radiant="optics?.sky.radiant ?? null" />
    <div v-if="!staged" class="stars">
      <div class="fields">
        <div class="appearance">
          <label>
            Sky appearance
            <select
              class="ui-field"
              aria-label="Sky appearance"
              :aria-describedby="appearanceHint"
              v-model="stars.appearance"
            >
              <option value="natural">Natural</option>
              <option value="detailed">Detailed</option>
            </select>
          </label>
          <label class="check"><input type="checkbox" v-model="stars.planets" />Planets</label>
        </div>
        <div>
          <label class="check"
            ><input
              ref="galaxyToggle"
              type="checkbox"
              v-model="stars.milkyWay"
              :aria-describedby="showGalaxyStatus ? galaxyHint : undefined"
            />Milky Way</label
          >
          <label class="check"
            ><input
              type="checkbox"
              v-model="stars.twinkling"
              :aria-describedby="twinkleHint"
            />Twinkling</label
          >
        </div>
      </div>
      <small :id="appearanceHint"
        >Natural keeps colors subtle. Detailed brings out faint stars and Milky Way dust
        lanes.</small
      >
      <small :id="twinkleHint"
        >Watch bright stars low in the sky at 1× for changes in brightness and color.</small
      >
      <div v-if="showGalaxyStatus" class="galaxy-status">
        <small :id="galaxyHint" role="status">{{
          galaxyStatus === 'loading' ? 'Loading Milky Way…' : 'Illustrative Milky Way'
        }}</small>
        <button
          v-if="galaxyStatus === 'fallback'"
          type="button"
          class="ui-button"
          aria-label="Retry Milky Way"
          @click="retryMilkyWay"
        >
          Retry
        </button>
      </div>
    </div>
    <button v-if="!staged" class="done ui-primary" @click="$emit('back')">Done</button>
  </div>
</template>

<style scoped>
.conditions {
  border-top: 1px solid var(--line);
  font-size: var(--size-body);
  color: var(--text);
  padding-bottom: 11px;
}
.conditions > .landscape:first-child {
  margin-top: var(--space-2);
}
.scientific .stars {
  margin-bottom: 0;
  border-bottom: 0;
}
.scientific .range span {
  color: var(--text);
}
.scientific small {
  color: var(--secondary);
}
.scientific .heading button {
  padding-inline: var(--space-2);
  background: var(--control);
  color: var(--text);
}
.heading strong {
  font-size: var(--size-body);
  font-weight: 550;
}
.heading,
.celestial,
.range,
.fields {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.heading {
  padding: 5px 0;
}
button,
label {
  display: flex;
  align-items: center;
  gap: 6px;
}
button {
  min-height: var(--control-height);
  padding-inline: 0;
  background: transparent;
  color: #ccd1df;
  font-size: var(--size-body);
  border-radius: var(--radius-control);
}
button:disabled {
  color: #afb4c1;
  cursor: default;
}
button:hover:enabled,
.section {
  color: var(--accent);
}
.jumps {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.jumps button {
  flex: 1 1 auto;
  overflow-wrap: normal;
  padding: 4px;
  background: var(--control);
  color: var(--text);
  font-size: var(--size-note);
  justify-content: center;
}
.heading {
  gap: 8px;
  flex-wrap: wrap;
}
.heading button {
  color: var(--secondary);
  font-size: var(--size-note);
  margin-left: auto;
}

dl {
  gap: 6px 4px;
  margin: 3px 0 10px;
}
.conditions > small {
  display: block;
  margin-bottom: 4px;
}
small {
  font-size: var(--size-note);
  color: #b7bfcc;
}
.fields {
  gap: var(--space-2);
  margin: 7px 0 10px;
}
.fields label {
  display: grid;
  flex: 1;
  min-width: 0;
}
select {
  width: 100%;
  padding-inline: var(--space-1);
}
.fields.presets {
  align-items: end;
}
.presets label:first-child {
  flex: 1.45;
}
.stars {
  padding-bottom: var(--space-2);
  margin-bottom: var(--space-2);
  border-bottom: 1px solid var(--line);
}
.stars .fields {
  align-items: end;
  margin-block: 0 var(--space-1);
  gap: var(--space-3);
}
.stars > small {
  display: block;
}
.appearance {
  flex: 1;
  min-width: 0;
}
.stars .check {
  display: flex;
  min-width: max-content;
  min-height: var(--control-height);
  gap: var(--space-1);
}
.galaxy-status {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
.galaxy-status button {
  padding-inline: var(--space-2);
  margin-left: auto;
  color: var(--mint);
  background: var(--selected);
}
.range {
  flex-wrap: wrap;
  gap: 0;
  margin-top: 5px;
}
.range span {
  color: #ffbf82;
  font-size: var(--size-note);
  font-family: var(--font-mono);
}
.range input[type='range'] {
  height: 26px;
  width: 100%;
}
input[type='checkbox'] {
  margin: 0 3px 0 0;
  width: 15px;
  height: 15px;
  accent-color: var(--accent);
}
.celestial {
  margin-top: var(--space-1);
}
.moon-details summary {
  cursor: pointer;
  color: var(--secondary);
  padding-block: var(--space-1);
  min-height: var(--control-height);
  align-content: center;
}
.moon-details summary:hover,
.moon-details[open] summary {
  color: var(--text);
}
.moon-details small {
  float: right;
  font-variant-numeric: tabular-nums;
}
.celestial label,
.check {
  cursor: pointer;
  min-height: 28px;
}
.section {
  border-top: 1px solid var(--line);
  padding-top: 9px;
  margin: 7px 0 4px;
  font-size: var(--size-section);
  font-weight: 550;
}
.final {
  align-items: start;
}
.final .field {
  margin-top: 22px;
}
.field {
  color: var(--mint);
  background: var(--selected);
  padding: var(--space-1) var(--space-2);
}
.done {
  width: 100%;
  min-height: var(--target);
  color: var(--action-ink);
  background: var(--action);
  justify-content: center;
}
.done:enabled:hover {
  color: var(--action-ink);
}
@media (pointer: coarse) {
  .conditions {
    --control-height: var(--target);
  }
  .range input[type='range'],
  .celestial label,
  .check {
    min-height: var(--target);
  }
  .fields :deep(.number-field input) {
    font-size: 16px;
  }
}
</style>
