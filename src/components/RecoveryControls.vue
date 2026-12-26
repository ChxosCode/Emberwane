<script setup lang="ts">
import { useWorkspaceDrafts } from '../observer/workspaceDrafts'
import { timeFromFlightEnd } from '../observer/timelineSteps'
import { quantity } from '../observer/controlSemantics'
import {
  compactRetentionHint,
  retentionHint,
  useFeedback,
  useProtection,
} from '../observer/workProtection'

import { decimal, standalone } from '../observer/measurements'
import { chanceLabel } from '../observer/flightVisibility'
import { computed, ref, watch } from 'vue'
import { Copy, Crosshair, RotateCcw, LocateFixed, Orbit } from '@lucide/vue'
import type { Horizontal } from '../astronomy/frames'
import type { View } from '../observer/view'
import { viewDirection } from '../observer/flashPlot'
import type { FlightInspection } from '../observer/useFlightInspection'
import {
  oppositeDirection,
  suggestedStars,
  type Recovery,
  type RecoveryTab,
} from '../observer/useRecovery'
import { ageLabel, eyeValue, signed, targetCrossing } from '../observer/recoveryPlot'
import { perceptionProbability } from '../simulation/visibility/perception'
import type { Terrain } from '../observer/terrain'
import RecoveryReadings from './RecoveryReadings.vue'

const props = defineProps<{
  inspection: FlightInspection
  study: Recovery
  view: View
  terrain: Terrain
  compact: boolean
}>()
const emit = defineEmits<{ seek: [ms: number]; reset: [] }>()
const s = props.study
const settings = computed(() => s.requested)
const history = computed(() => s.history!)
const v = computed(() => s.state!)
const tabs: Record<RecoveryTab, string> = {
  gaze: 'Gaze',
  response: 'Recovery',
  target: 'Stars',
  readings: 'Data',
}
const modes = { reference: 'Reference', adaptation: 'Adaptation', diagnostic: 'Diagnostic' }
const { ask } = useProtection()
const { feedback, notify, clearFeedback } = useFeedback()
watch(() => [s.slot, s.tab], clearFeedback, { flush: 'sync' })
function copy() {
  const to = s.other
  const from = s.slot
  ask(
    s.overwrites,
    {
      title: 'Replace observer ' + to + '?',
      detail:
        'Copy observer ' +
        from +
        '’s gaze and response settings over ' +
        to +
        '. The target stays the same.',
      action: 'Replace observer ' + to,
    },
    () => {
      s.copy()
      notify('Copied observer ' + from + ' to ' + to)
    },
  )
}
function resetStudy() {
  ask(
    s.edited,
    {
      title: 'Reset this study?',
      detail:
        'Reset both observers, their gaze, the target and the timeline to the original study at the flight peak.',
      action: 'Reset study',
    },
    () => {
      emit('reset')
      notify('Study reset at the flight peak')
    },
  )
}
const parameters = [
  ['initialMag', 'Initial loss', 0, 5, 0.05, ' mag', 1],
  ['strength', 'Response', 0, 3, 0.05, '×', 1],
  ['fastS', 'Fast decay', 0.1, 5, 0.1, ' s', 1],
  ['slowS', 'Slow decay', 5, 120, 1, ' s', 1],
  ['slowShare', 'Slow fraction', 0, 100, 1, '%', 100],
] as const
function number(e: Event) {
  return (e.target as HTMLInputElement).valueAsNumber
}
function gaze(direction: Horizontal) {
  s.edit({ gaze: direction })
}
const initial = {
  dark: 'Fully adapted',
  partial: 'Partial',
  bright: 'Recent light',
  custom: 'Custom',
}
const start = computed(
  () => ({ 0: 'dark', 1: 'partial', 3: 'bright' })[settings.value.initialMag] ?? 'custom',
)
function preset(e: Event) {
  const k = (e.target as HTMLSelectElement).value
  s.edit({ initialMag: k === 'dark' ? 0 : k === 'partial' ? 1 : k === 'bright' ? 3 : 1.5 })
}
const target = computed(() => s.readings?.target)
const hip = ref('')
const take = useWorkspaceDrafts('investigation', () => {
  const selected = s.target.hip
  return hip.value === (selected === null ? '' : String(selected))
    ? []
    : [{ editor: 'recovery', field: 'hip', text: hip.value }]
})
const error = ref(false)
watch(
  () => s.target,
  ({ hip: id }) => {
    hip.value = id ? String(id) : ''
    error.value = false
  },
  { immediate: true },
)
hip.value = take('recovery', 'hip') ?? hip.value
// Read the native text before numeric coercion. Only Find star applies it.
function editHip(event: Event) {
  hip.value = (event.target as HTMLInputElement).value
  error.value = false
}
function selectStar(id: number | null) {
  error.value = !s.setTarget(id)
  if (!error.value) {
    hip.value = id ? String(id) : ''
    s.metric = 'margin'
    s.showTarget = true
  }
}
const crossing = computed(() => targetCrossing(props.inspection, s, props.terrain))

const crossingSummary = computed(() => {
  const result = crossing.value
  switch (result.kind) {
    case 'blocked':
      return 'Search stopped at an obstruction. Later visibility is unknown.'
    case 'none':
      return 'Below threshold throughout the 10 minutes after flight end.'
    case 'already':
      return 'Already above threshold at flight end.'
    case 'recovered':
      return (
        'First above threshold at ' +
        ageLabel(result.utcMs - history.value.endMs) +
        ' from flight end.'
      )
  }
})
const crossingDescription = computed(() => {
  const result = crossing.value
  if (result.kind !== 'recovered') return crossingSummary.value
  return 'First above threshold ' + timeFromFlightEnd(result.utcMs - history.value.endMs) + '.'
})
function seekCrossing() {
  const { utcMs } = crossing.value
  if (utcMs !== null) emit('seek', utcMs)
}
const chance = computed(() => perceptionProbability(v.value.effectiveLimitMag - s.nextMag))
const glareRange = computed(() => v.value.separationDeg !== null && v.value.separationDeg < 1)
function resetWithFeedback() {
  s.reset()
  notify('Reset observer ' + s.slot)
}
</script>
<template>
  <div class="eye-controls">
    <p>{{ compact ? compactRetentionHint : retentionHint }}</p>
    <strong v-if="compact" class="response-title">Observer response</strong>
    <div
      class="modes ui-segments"
      role="group"
      :aria-label="compact ? 'Observer response' : 'Observer mode'"
    >
      <button
        v-for="(title, key) in modes"
        :key="key"
        :aria-pressed="settings.mode === key"
        @click="s.edit({ mode: key })"
      >
        {{ title }}
      </button>
    </div>
    <p v-if="settings.mode === 'reference'">Sky contrast only. No delayed loss or eye glare.</p>
    <p v-else-if="settings.mode === 'diagnostic'" class="warn">
      Only the displayed sensitivity loss is tripled. Readings keep the modeled values.
    </p>
    <p v-else>Illustrative sensitivity and glare at a fixed gaze.</p>
    <p v-if="inspection.trainEnabled">Visible train light is excluded from this flash study.</p>
    <div class="tabs ui-segments" role="group" aria-label="Observer tools">
      <button
        v-for="(title, key) in tabs"
        :key="key"
        :aria-pressed="s.tab === key"
        @click="s.tab = key"
      >
        {{ title }}
      </button>
    </div>
    <template v-if="s.tab === 'gaze'">
      <div class="heading">
        <strong>Fixed gaze</strong
        ><span
          >{{ settings.gaze.azimuthDeg.toFixed(1) }}° AZ ·
          {{ settings.gaze.altitudeDeg.toFixed(1) }}° ALT</span
        >
      </div>
      <div class="row group">
        <button @click="gaze(s.face)">Face meteor</button>
        <button @click="gaze(oppositeDirection(s.face))">Look away</button>
      </div>
      <div class="row group">
        <button aria-label="Use camera direction" @click="gaze(viewDirection(view))">
          <Crosshair />Use camera
        </button>
        <button aria-label="Center gaze" @click="s.centerGaze"><LocateFixed />Center gaze</button>
      </div>
      <label
        v-for="[key, name, max] in [
          ['azimuthDeg', 'Gaze azimuth', 359.9],
          ['altitudeDeg', 'Gaze elevation', 90],
        ] as const"
        :key="key"
        class="slider"
      >
        {{ name }}
        <input
          type="range"
          :aria-label="name"
          :aria-valuetext="quantity(Number(settings.gaze[key].toFixed(1)), '°')"
          min="0"
          :max="max"
          step=".1"
          :value="settings.gaze[key]"
          :style="{ '--level': (100 * settings.gaze[key]) / max + '%' }"
          @input="s.adjust({ gaze: { ...settings.gaze, [key]: number($event) } })"
          @change="s.flush"
        />
        <b class="ui-number">{{ settings.gaze[key].toFixed(1) }}°</b>
      </label>
      <p>
        Moving the camera leaves gaze fixed. A gaze edit recalculates the whole flight. Reference
        sightings stay unchanged.
      </p>
      <div class="heading rule">
        <strong>Light at the eye</strong
        ><span>{{
          v.separationDeg === null ? 'No beam' : v.separationDeg.toFixed(1) + '° from gaze'
        }}</span>
      </div>
      <dl class="ui-readings">
        <dt>Direct illuminance</dt>
        <dd data-testid="eye-direct">{{ eyeValue(v.directLux * 1e6) }} µlx</dd>
        <dt>Scattered illuminance</dt>
        <dd>{{ eyeValue(v.scatteredLux * 1e6) }} µlx</dd>
        <dt>Accumulated exposure</dt>
        <dd data-testid="eye-dose">
          {{ standalone(v.exposureLuxS * 1e6, 'µlx·s', { significantDigits: 4 }) }}
        </dd>
        <dt>Glare veil</dt>
        <dd>{{ eyeValue(v.glareCdM2 * 1e6) }} µcd/m²</dd>
      </dl>
      <label class="check"><input type="checkbox" v-model="s.showGaze" />Show gaze field</label>
      <div class="row group peaks">
        <button
          aria-label="Jump to peak illuminance"
          :disabled="!!s.notice || !inspection.thermal?.light.peak"
          @click="emit('seek', history.peakExposureMs)"
        >
          Peak illuminance
        </button>
        <button
          aria-label="Jump to peak sensitivity loss"
          :disabled="!!s.notice || !history.peakDeficitMag"
          @click="emit('seek', history.peakDeficitMs)"
        >
          Peak sensitivity loss
        </button>
      </div>
      <p>Illuminance is instantaneous. Exposure accumulates through the cursor time.</p>
    </template>
    <template v-else-if="s.tab === 'response'">
      <template v-if="settings.mode === 'reference'">
        <p>Reference has no delayed loss or eye glare. Select Adaptation to edit the response.</p>
      </template>
      <template v-else>
        <label class="heading"
          >Starting state
          <select aria-label="Starting state" :value="start" @change="preset">
            <option v-for="(title, key) in initial" :key="key" :value="key">{{ title }}</option>
          </select>
        </label>
        <label
          v-for="[key, title, min, max, step, unit, scale] in parameters"
          :key="key"
          class="slider"
        >
          {{ title }}
          <input
            type="range"
            :aria-label="title"
            :aria-valuetext="quantity(Number((settings[key] * scale).toFixed(2)), unit)"
            :min="min"
            :max="max"
            :step="step"
            :value="settings[key] * scale"
            :style="{ '--level': (100 * (settings[key] * scale - min)) / (max - min) + '%' }"
            @input="s.adjust({ [key]: number($event) / scale })"
            @change="s.flush"
          />
          <b class="ui-number">{{ Number((settings[key] * scale).toFixed(2)) }}{{ unit }}</b>
        </label>
        <label class="check"
          ><input
            type="checkbox"
            aria-label="Eye glare"
            :checked="settings.glare"
            @change="s.edit({ glare: !settings.glare })"
          />Eye glare</label
        >
        <p>
          {{ glareRange && settings.glare ? 'Within 1°, glare is capped. ' : '' }}Starting loss is
          assumed at entry. Decay times and strength are illustrative.
        </p>
      </template>
      <div class="heading rule">
        <strong>Peak sensitivity loss</strong
        ><span>{{ eyeValue(history.peakDeficitMag) }} mag</span>
      </div>
      <button
        aria-label="Within 0.05 mag · Jump to observer recovery"
        :aria-description="
          history.recoveredMs === null
            ? 'Within 0.05 magnitudes of baseline sensitivity throughout'
            : 'Return to within 0.05 magnitudes of baseline sensitivity, ' +
              timeFromFlightEnd(history.recoveredMs - history.endMs)
        "
        :disabled="!!s.notice || history.recoveredMs === null"
        @click="emit('seek', history.recoveredMs!)"
      >
        Within 0.05 mag
        {{
          history.recoveredMs === null
            ? 'throughout'
            : ageLabel(history.recoveredMs - history.endMs)
        }}
      </button>
      <p>This measures sensitivity recovery. A particular star can return earlier or later.</p>
    </template>
    <template v-else-if="s.tab === 'target'">
      <div class="heading">
        <strong>Test star</strong>
        <button :aria-pressed="s.target.hip === null" @click="selectStar(null)">
          Custom at gaze
        </button>
      </div>
      <div class="row group">
        <button
          v-for="id in suggestedStars"
          :key="id"
          :aria-pressed="s.target.hip === id"
          @click="selectStar(id)"
        >
          HIP {{ id }}
        </button>
      </div>
      <form class="row search" @submit.prevent="selectStar(Number(hip))">
        <label for="recovery-hip">Catalog ID</label>
        <input
          type="number"
          class="ui-number ui-field"
          min="1"
          required
          id="recovery-hip"
          :value="hip"
          @input="editHip"
          aria-label="Catalog ID"
          aria-description="Hipparcos identifier"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="error ? 'catalog-error' : undefined"
          placeholder="HIP"
        />
        <button>Find star</button>
      </form>
      <p v-if="error" id="catalog-error" role="status">
        No match in the local catalog through V +6.5. Try a suggested HIP number or a custom star.
      </p>
      <label v-if="s.target.hip === null" class="slider"
        >Magnitude V
        <input
          type="range"
          aria-label="Magnitude V"
          aria-description="Test star"
          :aria-valuetext="quantity(s.target.magnitude, 'mag')"
          min="0"
          max="8"
          step=".01"
          :value="s.target.magnitude"
          :style="{ '--level': (s.target.magnitude / 8) * 100 + '%' }"
          @input="s.target = { hip: null, magnitude: number($event) }"
        />
        <b class="ui-number">{{ s.target.magnitude.toFixed(2) }}</b>
      </label>
      <template v-if="target">
        <div class="heading rule">
          <strong
            >{{ target.hip ? 'HIP ' + target.hip : 'Custom star' }} · V
            {{ decimal(target.magnitude, 2, true) }}</strong
          ><span>{{
            target.blocked ? 'Blocked' : target.inField ? 'In field' : 'Outside field'
          }}</span>
        </div>
        <dl class="ui-readings">
          <dt>From gaze</dt>
          <dd>{{ target.separationDeg.toFixed(1) }}°</dd>
          <template v-if="target.cloudTransmission !== undefined">
            <dt>Through clouds</dt>
            <dd>{{ chanceLabel(target.cloudTransmission) }}</dd>
          </template>
          <dt>Baseline margin</dt>
          <dd>{{ target.blocked ? '—' : signed(target.baselineLimitMag - target.magnitude) }}</dd>
          <dt>Effective limit</dt>
          <dd>{{ target.blocked ? '—' : signed(target.effectiveLimitMag) }}</dd>
          <dt>Margin at cursor</dt>
          <dd data-testid="target-margin">
            {{ target.blocked ? '—' : signed(target.marginMag) + ' mag' }}
          </dd>
        </dl>
        <p v-if="target.blocked">
          The target is obscured at this time. Try a different star or time.
        </p>
        <p
          v-else-if="
            target.cloudTransmission !== undefined &&
            target.baselineLimitMag < target.magnitude &&
            target.cloudTransmission < 0.95
          "
        >
          The target is below threshold even without the flash. Clouds reduce the light reaching
          you.
        </p>
        <div class="row group">
          <button :disabled="target.blocked" @click="s.aim(target.direction)">
            <LocateFixed />Center star
          </button>
          <button :aria-pressed="s.showTarget" @click="s.showTarget = !s.showTarget">
            Mark star
          </button>
        </div>
        <p>{{ crossingSummary }}</p>
        <button
          :disabled="!!s.notice || crossing.utcMs === null"
          :aria-description="crossingDescription"
          @click="seekCrossing"
        >
          Jump to star recovery
        </button>
        <p>
          A margin of zero or higher meets the model threshold. Custom stars are excluded from the
          catalog count.
        </p>
      </template>
    </template>
    <template v-else>
      <RecoveryReadings :study="s" class="mobile-data" />
      <div class="heading"><strong>Light at fixed gaze</strong><span>At cursor</span></div>
      <dl class="ui-readings">
        <dt>Ambient</dt>
        <dd>{{ eyeValue(v.ambientLux * 1e6) }} µlx</dd>
        <dt>Flash at eye</dt>
        <dd>{{ eyeValue((v.directLux + v.scatteredLux) * 1e6) }} µlx</dd>
        <dt>From peak illuminance</dt>
        <dd>{{ ageLabel(v.utcMs - history.peakExposureMs) }}</dd>
        <dt>From peak sensitivity loss</dt>
        <dd>{{ history.peakDeficitMag ? ageLabel(v.utcMs - history.peakDeficitMs) : '—' }}</dd>
        <dt>Direct exposure</dt>
        <dd>{{ eyeValue(v.accumulatedDirectLuxS * 1e6) }} µlx·s</dd>
        <dt>Sky exposure</dt>
        <dd>{{ eyeValue(v.accumulatedSkyLuxS * 1e6) }} µlx·s</dd>
        <dt>Sky flash</dt>
        <dd>{{ eyeValue(v.scatterCdM2 * 1e6) }} µcd/m²</dd>
        <dt>Glare veil</dt>
        <dd>{{ eyeValue(v.glareCdM2 * 1e6) }} µcd/m²</dd>
      </dl>
      <div class="heading rule"><strong>What if another meteor appeared?</strong></div>
      <label class="slider"
        >Test magnitude<input
          type="range"
          aria-label="Test magnitude"
          aria-description="Hypothetical meteor"
          :aria-valuetext="quantity(s.nextMag, 'mag', true)"
          min="-5"
          max="8"
          step=".1"
          v-model.number="s.nextMag"
          :style="{ '--level': (100 * (s.nextMag + 5)) / 13 + '%' }"
        /><b class="ui-number">{{ signed(s.nextMag) }}</b></label
      >
      <dl class="ui-readings">
        <dt>Fully adapted baseline</dt>
        <dd>{{ chanceLabel(perceptionProbability(v.baselineLimitMag - s.nextMag)) }}</dd>
        <dt>At current time</dt>
        <dd>{{ chanceLabel(chance) }}</dd>
      </dl>
      <p>
        Illustrative detection chance at gaze, using magnitude before extinction. The baseline
        excludes the flash and any starting loss. Reference sightings stay unchanged.
      </p>
    </template>
    <div class="row group rule">
      <button
        aria-label="Reset observer"
        :title="'Reset observer ' + s.slot"
        @click="resetWithFeedback"
      >
        <RotateCcw />Reset
      </button>
      <button
        :aria-label="'To ' + s.other + ' · Copy observer'"
        :aria-description="'From ' + s.slot + ' to ' + s.other"
        @click="copy"
      >
        <Copy />{{ 'To ' + s.other }}
      </button>
      <button
        aria-label="Wide"
        aria-description="Fit the gaze field at 108 degrees"
        @click="view.fov = 108"
      >
        <Orbit />Wide
      </button>
    </div>
    <button
      class="ui-danger"
      title="Reset both observers, target and timeline to the flight peak"
      @click="resetStudy"
    >
      Reset study
    </button>
    <p v-if="feedback" class="action-feedback" role="status">{{ feedback }}</p>
  </div>
</template>
<style scoped>
.eye-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
  color: var(--secondary);
}
.heading,
.check {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.heading {
  justify-content: space-between;
}
.slider b {
  color: var(--mint);
}
.heading strong {
  font-size: var(--size-section);
  font-weight: 500;
  color: var(--text);
}
.group button {
  flex: 1;
}
.eye-controls button {
  padding-inline: var(--space-1);
  white-space: nowrap;
}
.peaks button {
  white-space: normal;
}
.heading span {
  font-size: var(--size-note);
  text-align: right;
}
.slider {
  display: grid;
  grid-template-columns: 100px minmax(0, 1fr) 68px;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--size-body);
}
.slider b {
  text-align: right;
  font-weight: 500;
  font-size: var(--size-note);
}
.slider input {
  width: 100%;
  height: var(--control-height);
  --accent: var(--mint);
}
p {
  font-size: var(--size-note);
  line-height: 1.4;
  color: var(--muted);
}
.rule {
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
.warn {
  color: var(--action-hover);
}
p[role='status'] {
  color: var(--error);
}
.check {
  cursor: pointer;
  min-height: var(--control-height);
}
.check input {
  width: 16px;
  height: 16px;
  margin: 0;
}
.search input {
  min-width: 0;
  flex: 1;
}
@media (max-width: 365px), (max-height: 450px) {
  .eye-controls button {
    padding-inline: 3px;
    font-size: var(--size-note);
  }
  .row {
    gap: var(--space-1);
  }
  .slider {
    grid-template-columns: 94px minmax(0, 1fr) 62px;
  }
}
.compact-inspector .eye-controls {
  gap: 6px;
}
.response-title {
  font-size: var(--size-body);
  font-weight: 550;
  margin-top: var(--space-1);
}
.compact-inspector .tabs {
  margin-block: var(--space-1);
  padding: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--line);
  background: transparent;
}
.compact-inspector .tabs button {
  border-radius: 0;
  border: 0;
  border-bottom: 2px solid transparent;
}
.compact-inspector .tabs button[aria-pressed='true'] {
  border-color: var(--mint);
  background: transparent;
}
@media (pointer: coarse) and (min-height: 601px) {
  .ui-segments button {
    min-height: var(--control-height);
  }
}
@media (max-height: 540px), (max-width: 365px) {
  .compact-inspector .eye-controls {
    gap: var(--space-1);
  }
  .compact-inspector .tabs,
  .response-title {
    margin-block: 0;
  }
}
@media (max-height: 540px) {
  .heading button,
  .group button {
    min-height: calc(var(--control-height) - var(--space-1));
  }
}
</style>
