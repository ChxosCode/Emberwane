<script setup lang="ts">
import StudyFeedback from './StudyFeedback.vue'
import { quantity } from '../observer/controlSemantics'
import { useFeedback } from '../observer/workProtection'

import { standalone } from '../observer/measurements'
import { computed, watch } from 'vue'
import { Pause, Repeat, RotateCcw } from '@lucide/vue'
import { branchName } from '../observer/breakup'
import { modelLabels } from '../observer/plot'
import type { EmissionTab, FlightInspection } from '../observer/useFlightInspection'
import { obstructionFor, type Terrain } from '../observer/terrain'
import { emissionProfiles, swatch, type EmissionSettings } from '../simulation/emission'
import { emissionReading, visibleExposureWeight } from '../simulation/emission/diagnostics'
import { geminidLines } from '../simulation/emission/observations'
import type { FlightObserver } from '../simulation/flights/observer'
import EmissionSpectrum from './EmissionSpectrum.vue'
import CompositionEditor from './CompositionEditor.vue'
import CompositionEvolution from './CompositionEvolution.vue'

const { feedback, notify, clearFeedback } = useFeedback()
const props = defineProps<{
  inspection: FlightInspection
  observer: FlightObserver
  extinction: number
  terrain: Terrain
  playing: boolean
}>()
defineEmits<{ plot: []; peak: []; loop: []; pause: []; seek: [ms: number] }>()
const ui = props.inspection
watch(() => [ui.emissionTab, ui.selected?.id], clearFeedback, { flush: 'sync' })
const tabs: Record<EmissionTab, string> = {
  spectrum: 'Spectrum',
  composition: 'Composition',
  evolution: 'Evolution',
}
const material = computed(() => ui.useMaterial && !!ui.thermal)
function enableThermal() {
  ui.activate('thermal')
}
const measurements = geminidLines.map(({ id, na, mg, fe }) => ({
  id,
  sodium: na / mg,
  iron: fe / mg,
}))
const controls = [
  { key: 'sodium', label: 'Na / Mg', name: 'Sodium to magnesium', max: 2 },
  { key: 'iron', label: 'Fe / Mg', name: 'Iron to magnesium', max: 2 },
  { key: 'lines', label: 'Line share', name: 'Line contribution', max: 1 },
] as const
const colors = [
  ['intrinsic', 'Emitted', 'At the source now'],
  ['received', 'Received', 'After distance, obstruction and atmospheric loss now'],
  ['exposure', 'Exposure', 'Visible light over the shutter and wake history'],
] as const
const settings = computed(() => ui.emissionSettings)
const system = computed(() => ui.active?.system)
const preview = computed(
  () =>
    ui.subject &&
    emissionReading(
      ui.subject,
      props.observer,
      ui.utcMs,
      props.extinction,
      ui.source,
      obstructionFor(props.terrain),
      ui.appearance.exposure,
      ui.active ?? undefined,
    ),
)
const trackExposure = computed(() => {
  if (!ui.active || !ui.selectedBranch || !preview.value) return null
  const weight = visibleExposureWeight(
    ui.active,
    props.observer,
    ui.utcMs,
    props.extinction,
    obstructionFor(props.terrain),
    ui.appearance.exposure,
  )
  return weight > 0 ? ((100 * preview.value.exposureWeight) / weight).toFixed(2) + '%' : '—'
})
const palette = computed(() =>
  colors.map(([key, label, hint]) => {
    const color = preview.value?.[key]
    return { key, label, hint, hex: color ? swatch(color) : null }
  }),
)
const power = computed(() => {
  const p = ui.subject?.sample(ui.utcMs)?.opticalW
  return standalone(p, 'W', 0)
})
const lineShare = computed(() => {
  const share = preview.value?.lineShare
  return share == null ? '—' : (100 * share).toFixed(1) + '%'
})
const profile = computed(() => {
  const { sodium, iron, lines } = settings.value
  if (!lines) return 'neutral'
  const match = (s: Pick<EmissionSettings, 'sodium' | 'iron'>) =>
    sodium === s.sodium && iron === s.iron
  return (
    measurements.find(match)?.id ??
    Object.entries(emissionProfiles).find(([, s]) => match(s))?.[0] ??
    'custom'
  )
})
function edit(change: Partial<EmissionSettings>) {
  ui.emissionSettings = { ...settings.value, ...change }
  ui.spectral = true
}
function choose(event: Event) {
  const target = event.target as HTMLSelectElement
  const id = target.value
  const preset =
    measurements.find((row) => row.id === id) ??
    emissionProfiles[id as keyof typeof emissionProfiles]
  // Keep the independently assumed line fraction fixed between measured ratios.
  edit({
    sodium: preset.sodium,
    iron: preset.iron,
    lines: id === 'neutral' ? 0 : settings.value.lines || ('lines' in preset ? preset.lines : 0.5),
  })
}
function level(key: (typeof controls)[number]['key']) {
  const v = settings.value[key]
  return key === 'lines' ? Math.round(100 * v) + '%' : v.toFixed(3)
}
function resetWithFeedback() {
  ui.resetEmission()
  notify('Emission and composition reset')
}
</script>

<template>
  <div class="emission">
    <div role="group" class="views ui-segments" aria-label="Emission views">
      <button
        v-for="(title, tab) in tabs"
        :key="tab"
        :aria-pressed="ui.emissionTab === tab"
        @click="ui.setEmissionTab(tab)"
      >
        {{ title }}
      </button>
    </div>
    <div v-if="ui.thermalReason && ui.emissionTab !== 'spectrum'" class="unavailable">
      <p>{{ ui.thermalReason }} Element inventories require Thermal.</p>
    </div>
    <div v-else-if="!ui.thermal && ui.emissionTab !== 'spectrum'" class="unavailable">
      <p>
        Element inventories need a Thermal flight or a thermal experiment. Switch models at the same
        time to inspect this entry.
      </p>
      <button
        v-if="!ui.errors.thermal && !ui.thermalUnapplied"
        :disabled="!ui.solutions.some((s) => s.model === 'thermal')"
        @click="enableThermal"
      >
        Use Thermal
      </button>
    </div>
    <template v-else>
      <label v-if="system" class="setting"
        >Inspect
        <select aria-label="Inspect emission component" v-model="ui.componentId">
          <option value="">Entire event</option>
          <option
            v-for="b in system.branches.filter((b) => b.endMs > b.startMs)"
            :key="b.id"
            :value="b.id"
          >
            {{ branchName(b, system) }} · +{{ ((b.startMs - ui.start) / 1000).toFixed(3) }} s
          </option>
        </select>
      </label>
      <CompositionEditor
        v-if="ui.emissionTab === 'composition'"
        :inspection="ui"
        @plot="$emit('plot')"
      />
      <div class="readout">
        <span
          v-if="trackExposure"
          data-testid="component-exposure"
          title="This track’s share of the whole event’s visible exposure"
          >Exposure {{ trackExposure }}</span
        >
        <span v-else>{{ modelLabels[ui.current] }}</span>
        <span class="ui-number">{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span>
        <strong class="ui-number" data-testid="emission-power">{{ power }}</strong>
      </div>
      <div class="color-source">
        <span>{{ material ? 'Material composition' : 'Spectral profile' }}</span>
        <span>{{ ui.spectral ? 'Spectral color active' : 'Preview · Classic active' }}</span>
      </div>
      <div
        class="swatches"
        role="group"
        :class="{ compact: ui.emissionTab !== 'spectrum' }"
        aria-label="Normalized spectral colors"
      >
        <div v-for="item in palette" :key="item.key" :title="item.hint">
          <div
            :class="{ missing: !item.hex }"
            :style="{ backgroundColor: item.hex ?? undefined }"
          ></div>
          {{ item.label }}
          <span class="ui-number" :data-testid="'color-' + item.key">{{ item.hex ?? '—' }}</span>
        </div>
      </div>
      <CompositionEvolution
        v-if="ui.emissionTab === 'evolution'"
        @plot="$emit('plot')"
        :inspection="ui"
        @seek="$emit('seek', $event)"
      />
      <template v-else-if="ui.emissionTab === 'spectrum'">
        <EmissionSpectrum :spectrum="preview?.spectrum ?? null" />
        <div class="controls">
          <label v-if="ui.thermal" class="setting"
            >Source
            <select
              aria-label="Emission source"
              :value="material ? 'material' : 'profile'"
              @change="ui.setSource(($event.target as HTMLSelectElement).value === 'material')"
            >
              <option value="profile">Spectral profile</option>
              <option value="material">Material composition</option>
            </select>
          </label>
          <label v-if="!material" class="setting"
            >Profile
            <select aria-label="Emission profile" :value="profile" @change="choose">
              <option value="custom" disabled>Custom ratios</option>
              <optgroup label="Geminid comparisons">
                <option value="geminid">Survey median</option>
                <option value="normal">Normal class · Na change</option>
              </optgroup>
              <optgroup label="Observed line ratios">
                <option v-for="row in measurements" :key="row.id" :value="row.id">
                  Geminid {{ row.id }}
                </option>
              </optgroup>
              <optgroup label="Controls">
                <option value="depleted">Zero sodium</option>
                <option value="neutral">Neutral broadband</option>
              </optgroup>
            </select>
          </label>
          <label
            v-for="{ key, name, label, max } in material ? controls.slice(2) : controls"
            :key="key"
            class="slider"
          >
            {{ material ? 'Line limit' : label }}
            <input
              type="range"
              min="0"
              :max="max"
              step=".01"
              :aria-label="material ? 'Line limit' : label"
              :aria-description="name"
              :value="settings[key]"
              :aria-valuetext="
                key === 'lines' ? quantity(Math.round(settings[key] * 100), '%') : level(key)
              "
              :style="{ '--level': (100 * settings[key]) / max + '%' }"
              @input="edit({ [key]: ($event.target as HTMLInputElement).valueAsNumber })"
            />
            <span>{{ level(key) }}</span>
          </label>
          <label class="evolve">
            <input
              type="checkbox"
              :aria-label="
                settings.evolution && ui.current === 'empirical'
                  ? 'Speed stays constant'
                  : 'Fade with speed'
              "
              aria-description="Emission evolution"
              :checked="settings.evolution"
              @change="edit({ evolution: ($event.target as HTMLInputElement).checked })"
            />
            {{
              settings.evolution && ui.current === 'empirical'
                ? 'Speed stays constant'
                : 'Fade with speed'
            }}
            <span data-testid="actual-lines">{{ lineShare }} now</span>
          </label>
        </div>
      </template>
      <div class="actions">
        <button aria-label="Reset emission" @click="resetWithFeedback">
          <RotateCcw :size="14" /> Reset
        </button>
        <button
          aria-label="Inspect emission peak"
          :disabled="ui.activeBlocked || !ui.subject?.light.peak"
          @click="$emit('peak')"
        >
          Emission peak
        </button>
        <button v-if="playing" aria-label="Pause flight" @click="$emit('pause')">
          <Pause :size="14" /> Pause
        </button>
        <button v-else :disabled="ui.activeBlocked" @click="$emit('loop')">
          <Repeat :size="14" /> Loop flight
        </button>
      </div>
      <StudyFeedback :message="feedback" />
      <details v-if="ui.emissionTab === 'spectrum'">
        <summary>How to read this spectrum</summary>
        <p>
          Edits turn on Spectral for this entry and its fragments. Choose a track to isolate its
          readings at the same UTC. Reset restores the sky’s color mode.
        </p>
        <p>
          Swatches use equal luminance. Received light includes atmospheric reddening. Exposure uses
          the current shutter and wake in Appearance. For individual tracks, the exposure percentage
          shows the track’s share of all visible light in that interval. A dash means no light.
        </p>
        <p>
          Each wavelength shows a percentage of the brightest 1 nm bin on a square root scale. Mg
          and Na mark narrow groups. Fe represents a band from 526.9 to 544.1 nm.
        </p>
        <p>
          Na and Fe are line strengths relative to Mg. The normal class comparison changes only Na.
          SX profiles use three integrated line measurements per meteor. All profiles assume a
          neutral background and an adjustable share of luminance from lines.
        </p>
        <p v-if="ui.thermal">
          With Material composition, the assumed light yields use the Geminid survey median for a
          uniform CI analogue. Relative evaporation rates drive changes in the lines. The limit caps
          their share of luminance. No metallic vapor gives a neutral spectrum.
        </p>
        <p>
          The experimental fade multiplies that share by the squared fraction of entry speed
          remaining. The model leaves power, magnitude and detection unchanged.
        </p>
      </details>
      <details v-else>
        <summary>About composition and release</summary>
        <p>
          Higher preferences favor earlier evaporation. Other material stays at 1×. Edits apply to
          this entry and its fragments.
        </p>
        <p>
          The Orgueil CI meteorite supplies a comparison mixture. Sodium variants and relative
          release preferences are experiments. Each fragment inherits its parent’s remaining
          composition.
        </p>
        <p>
          Fractions refer to entry mass or the mass inherited at birth. Group inventories include
          every piece. Vapor is cumulative since birth. Time to 50% compares half of each metal’s
          total vapor or its integrated line emission. Missing values appear as dashes.
        </p>
        <p>
          The model keeps the Thermal flight’s total mass, heat and brightness history. Open
          Spectrum to compare the calculated colors with a fixed profile. Reset discards local
          emission and composition edits.
        </p>
      </details>
    </template>
  </div>
</template>

<style scoped>
.emission {
  color: var(--text);
  font-size: var(--size-body);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
  container-type: inline-size;
}
.actions,
.swatches {
  display: flex;
  gap: var(--space-1);
}
.actions button,
.views button {
  flex: 1;
  padding-inline: var(--space-1);
  font-size: var(--size-note);
}
.views button:nth-child(2) {
  flex: 1.25;
}
.unavailable p {
  color: var(--secondary);
  font-size: var(--size-body);
  line-height: 1.45;
  margin: var(--space-2) 0;
}
.unavailable button {
  width: 100%;
  color: var(--mint);
}
.actions button:last-child {
  color: var(--mint);
  flex: 1.35;
}
.color-source,
.readout {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-1) var(--space-2);
  font-size: var(--size-note);
  color: var(--secondary);
}
.color-source span:last-child {
  color: var(--text);
}
.editor + .readout {
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
}
.readout span:first-child {
  color: var(--mint);
}
.readout strong {
  font-size: var(--size-body);
  color: var(--text);
}
.swatches > div {
  flex: 1;
  display: grid;
  gap: var(--space-1);
  font-size: var(--size-note);
}
.swatches > div > div {
  height: 24px;
  border-radius: var(--space-1);
}
/* The sample itself is data. Leave its name and hex value in system colors. */
@media (forced-colors: active) {
  .swatches > div > div:not(.missing) {
    forced-color-adjust: none;
    border: 1px solid CanvasText;
  }
}
.swatches.compact > div {
  grid-template-columns: 22px minmax(0, 1fr);
  align-items: center;
  column-gap: var(--space-1);
}
.swatches.compact > div > div {
  grid-row: 1/3;
  height: 32px;
}
.swatches span {
  font-size: var(--size-note);
  color: var(--secondary);
}
.missing {
  background: repeating-linear-gradient(135deg, transparent 0 4px, var(--line) 4px 8px);
}
.controls {
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
.setting,
.slider {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr);
  gap: var(--space-2);
  align-items: center;
}
.setting select {
  min-width: 0;
  width: 100%;
}
.controls .setting {
  margin-bottom: var(--space-1);
}
.slider {
  grid-template-columns: 70px minmax(0, 1fr) 46px;
}
.slider span {
  font: var(--size-note) var(--font-mono);
  text-align: right;
  color: var(--mint);
}
.slider input {
  width: 100%;
  min-width: 0;
  height: 28px;
  --accent: var(--mint);
}
.evolve {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  cursor: pointer;
  min-height: 28px;
}
.evolve input {
  margin: 0;
  accent-color: var(--mint);
}
.evolve span {
  margin-left: auto;
  color: var(--secondary);
  font-size: var(--size-note);
}
details,
details p {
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
@container (max-width: 280px) {
  .swatches.compact > div {
    grid-template-columns: 14px minmax(0, 1fr);
    min-width: 0;
  }
  .swatches.compact span {
    font-size: var(--size-dense);
  }
  .actions button,
  .views button {
    padding-inline: 2px;
    gap: 2px;
  }
  .evolve {
    flex-wrap: wrap;
  }
}
@media (pointer: coarse) {
  .slider input,
  .evolve,
  .views button {
    min-height: var(--control-height);
  }
  .actions button {
    min-height: var(--target);
  }
}
</style>
