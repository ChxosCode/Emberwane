<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { ArrowLeft, Dices, LocateFixed, MapPin, RotateCcw } from '@lucide/vue'
import type { ObserverSite } from '../astronomy/earth'
import { useAurora } from '../observer/useAurora'
import { magnitude } from '../observer/measurements'
import { chanceLabel } from '../observer/flightVisibility'
import { auroraPresets, type AuroraPreset } from '../simulation/aurora/config'
import { magneticCoordinates } from '../simulation/aurora/magnetic'
import type { Environment } from '../simulation/visibility/environment'
import AuroraRange from './AuroraRange.vue'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{ site: ObserverSite; optics: Environment; visible: boolean }>()
const emit = defineEmits<{ back: []; found: [] }>()
const aurora = useAurora()
const config = computed(() => aurora.config)
const placement = computed(() => config.value.placement)
const latitude = computed(() => magneticCoordinates(props.site).latitudeDeg)
const reading = computed(() => aurora.targetLight ?? props.optics.zenith)
const seedVersion = ref(0)
const creativeButton = useTemplateRef('creative')
const primary = [
  ['activity', 'Activity'],
  ['coverage', 'Coverage'],
  ['brightness', 'Brightness'],
  ['motion', 'Movement'],
] as const
const structure = [
  ['thickness', 'Thickness'],
  ['folds', 'Fold depth'],
  ['foldScale', 'Fold scale'],
  ['variation', 'Structural variation'],
] as const
const movement = [
  ['drift', 'Drift'],
  ['waves', 'Wave speed'],
  ['pulses', 'Local brightening'],
] as const
const emission = [
  ['green', 'Green oxygen'],
  ['red', 'Upper red oxygen'],
  ['violet', 'Violet nitrogen'],
] as const
const appearance = [
  ['rays', 'Ray density'],
  ['definition', 'Ray definition'],
  ['saturation', 'Saturation'],
  ['glow', 'Glow'],
] as const
const colors = [
  ['upperColor', 'Upper emission'],
  ['primaryColor', 'Primary curtain'],
  ['lowerColor', 'Lower edge'],
] as const
function changePreset(event: Event) {
  aurora.select((event.target as HTMLSelectElement).value as AuroraPreset)
  seedVersion.value++
}
function restorePreset() {
  aurora.reset()
  seedVersion.value++
}
function relocate(edit: { bearingDeg: number } | { distanceKm: number }) {
  if (placement.value.kind === 'creative')
    aurora.patch({ placement: { ...placement.value, ...edit } })
}
function newSeed() {
  const random = crypto.getRandomValues(new Uint32Array(1))[0]!
  aurora.patch({ seed: (config.value.seed + 1 + (random % 999999)) % 1000000 })
}
function placeHere() {
  // Place here disappears after switching from the oval. Keep keyboard
  // focus in the editor without scrolling the new result out of view.
  creativeButton.value?.focus({ preventScroll: true })
  aurora.place()
}
function find() {
  aurora.find()
  emit('found')
}
</script>

<template>
  <div class="aurora" role="group" aria-label="Aurora controls">
    <div class="heading">
      <button type="button" class="back" @click="emit('back')">
        <ArrowLeft :size="16" aria-hidden="true" /> Back to sky map
      </button>
      <button type="button" class="ui-button" aria-label="Restore preset" @click="restorePreset">
        <RotateCcw :size="15" aria-hidden="true" />Restore
      </button>
    </div>
    <button
      type="button"
      class="entries enable"
      aria-label="Aurora"
      :aria-pressed="config.enabled"
      @click="aurora.patch({ enabled: !config.enabled })"
    >
      Aurora
      <small>{{ config.enabled ? 'On' : 'Off' }}</small>
      <i aria-hidden="true"></i>
    </button>
    <label class="choice">
      <span>Preset<small v-if="aurora.modified">Modified</small></span>
      <select
        class="ui-field"
        aria-label="Aurora preset"
        :value="config.preset"
        @change="changePreset"
      >
        <option v-for="(name, id) in auroraPresets" :key="id" :value="id">{{ name }}</option>
      </select>
    </label>
    <p v-if="!config.enabled" class="notice">
      Turn on Aurora to use these settings, or choose another preset to start a new display.
    </p>
    <div v-show="config.enabled" class="editor">
      <div class="ui-segments" role="group" aria-label="Aurora placement">
        <button
          type="button"
          :aria-pressed="placement.kind === 'oval'"
          @click="placement.kind !== 'oval' && aurora.patch({ placement: { kind: 'oval' } })"
        >
          Auroral oval
        </button>
        <button
          ref="creative"
          type="button"
          :aria-pressed="placement.kind === 'creative'"
          aria-description="Place curtains at the current site, toward the camera."
          @click="placement.kind !== 'creative' && aurora.place()"
        >
          Creative
        </button>
      </div>
      <div v-if="visible && config.enabled" class="notice">
        <p>{{ aurora.status }}</p>
        <p v-if="aurora.target" class="ui-number">
          {{ Math.round(aurora.target.azimuthDeg) % 360 }}° azimuth ·
          {{ Math.round(aurora.target.altitudeDeg) }}° altitude
        </p>
        <div class="directions">
          <button v-if="aurora.target" type="button" class="ui-button" @click="find">
            <LocateFixed :size="16" aria-hidden="true" />Find aurora
          </button>
          <button
            v-if="placement.kind === 'oval'"
            type="button"
            class="ui-button"
            aria-description="Switch to Creative and place curtains toward this view."
            @click="placeHere"
          >
            <MapPin :size="16" aria-hidden="true" />Place here
          </button>
        </div>
      </div>
      <AuroraRange
        v-if="placement.kind === 'oval'"
        name="Simulated Kp"
        :value="config.kp"
        :max="9"
        :step="1"
        unit=""
        hint="Higher Kp extends the oval toward the equator."
        @change="aurora.patch({ kp: $event })"
      />
      <AuroraRange
        v-else
        name="Bearing"
        :value="placement.bearingDeg"
        :max="360"
        :step="0.1"
        unit="°"
        @change="relocate({ bearingDeg: $event })"
      />
      <AuroraRange
        v-for="[key, name] in primary"
        :key="key"
        :name="name"
        :value="config[key]"
        :max="key === 'coverage' ? 1 : 2"
        @change="aurora.patch({ [key]: $event })"
      />
      <div class="seed">
        <ValidatedNumber
          :key="seedVersion"
          inline
          integer
          draft-scope="observation"
          draft-editor="aurora"
          draft-field="seed"
          name="Aurora seed"
          label="Seed"
          :value="config.seed"
          :min="0"
          :max="999999"
          @commit="aurora.patch({ seed: $event })"
        />
        <button
          type="button"
          class="ui-icon"
          aria-label="Generate aurora seed"
          title="Generate aurora seed"
          @click="newSeed"
        >
          <Dices aria-hidden="true" />
        </button>
      </div>
      <details>
        <summary>Placement details</summary>
        <dl class="ui-readings">
          <dt>Magnetic latitude</dt>
          <dd>{{ Math.abs(latitude).toFixed(1) }}° {{ latitude < 0 ? 'S' : 'N' }}</dd>
        </dl>
        <template v-if="placement.kind === 'creative'">
          <p>
            These curtains stay at their anchor when the observer moves. Shared files include the
            anchor.
          </p>
          <p class="ui-number">
            {{ placement.anchor.latitudeDeg.toFixed(3) }}°,
            {{ placement.anchor.longitudeDeg.toFixed(3) }}°
          </p>
          <button
            type="button"
            class="ui-button"
            aria-description="Move the anchor here and aim the curtains toward the camera."
            @click="aurora.place()"
          >
            <MapPin :size="16" aria-hidden="true" />Relocate here
          </button>
          <AuroraRange
            name="Distance"
            :value="placement.distanceKm"
            :min="10"
            :max="1000"
            :step="1"
            unit="km"
            @change="relocate({ distanceKm: $event })"
          />
          <AuroraRange
            name="Inclination"
            :value="config.inclinationDeg"
            :min="-40"
            :max="40"
            :step="1"
            unit="°"
            @change="aurora.patch({ inclinationDeg: $event })"
          />
        </template>
        <p v-else>
          The oval uses approximate magnetic coordinates and simulated activity. It cannot predict a
          real aurora. An overhead corona requires a view along the rays.
        </p>
      </details>
      <details>
        <summary>Structure</summary>
        <AuroraRange
          name="Band count"
          :value="config.bands"
          :min="1"
          :max="4"
          :step="1"
          unit=""
          @change="aurora.patch({ bands: $event })"
        />
        <AuroraRange
          name="Base altitude"
          :value="config.baseKm"
          :min="80"
          :max="200"
          :step="1"
          unit="km"
          @change="aurora.patch({ baseKm: $event })"
        />
        <AuroraRange
          name="Vertical extent"
          :value="config.extentKm"
          :min="20"
          :max="400"
          :step="1"
          unit="km"
          @change="aurora.patch({ extentKm: $event })"
        />
        <AuroraRange
          v-for="[key, name] in structure"
          :key="key"
          :name="name"
          :value="config[key]"
          :min="key === 'foldScale' ? 0.25 : key === 'thickness' ? 0.1 : 0"
          :max="key === 'foldScale' ? 3 : 2"
          @change="aurora.patch({ [key]: $event })"
        />
      </details>
      <details>
        <summary>Movement details</summary>
        <p>Movement at 0% freezes the current display while the rest of the sky continues.</p>
        <AuroraRange
          v-for="[key, name] in movement"
          :key="key"
          :name="name"
          :value="config[key]"
          @change="aurora.patch({ [key]: $event })"
        />
      </details>
      <details>
        <summary>Simulated emission</summary>
        <p>These contributions change the modeled background light and automatic detection.</p>
        <AuroraRange
          v-for="[key, name] in emission"
          :key="key"
          :name="name"
          :value="config[key]"
          @change="aurora.patch({ [key]: $event })"
        />
      </details>
      <details>
        <summary>Color and appearance</summary>
        <p>Appearance only. These adjustments preserve scientific readings.</p>
        <div class="ui-segments" role="group" aria-label="Color source">
          <button
            type="button"
            :aria-pressed="config.palette === 'simulated'"
            @click="aurora.patch({ palette: 'simulated' })"
          >
            Simulated
          </button>
          <button
            type="button"
            :aria-pressed="config.palette === 'custom'"
            @click="aurora.patch({ palette: 'custom' })"
          >
            Custom palette
          </button>
        </div>
        <template v-if="config.palette === 'custom'">
          <label v-for="[key, label] in colors" :key="key" class="color">
            {{ label }}
            <span class="ui-number">{{ config[key] }}</span>
            <input
              class="ui-field"
              type="color"
              :value="config[key]"
              :aria-label="label"
              @input="aurora.patch({ [key]: ($event.target as HTMLInputElement).value })"
            />
          </label>
        </template>
        <AuroraRange
          v-for="[key, name] in appearance"
          :key="key"
          :name="name"
          :value="config[key]"
          @change="aurora.patch({ [key]: $event })"
        />
        <label class="choice">
          Quality
          <select class="ui-field" aria-label="Aurora quality" v-model="aurora.quality">
            <option value="standard">Standard</option>
            <option value="low">Low</option>
          </select>
        </label>
        <p>Quality is local to this device.</p>
      </details>
      <details>
        <summary>Environmental effects</summary>
        <template v-if="visible && config.enabled">
          <p>
            {{
              aurora.target ? 'Estimate at the brightest visible band' : 'Estimate at the zenith'
            }}
          </p>
          <dl class="ui-readings">
            <dt>Sky <small>mag/arcsec²</small></dt>
            <dd>{{ reading.skyMag.toFixed(2) }}</dd>
            <dt>Aurora share</dt>
            <dd>{{ chanceLabel(reading.auroraFraction) }}</dd>
            <dt>Stellar limit</dt>
            <dd>{{ magnitude(reading.limit) }} mag</dd>
          </dl>
        </template>
        <p v-if="optics.conditions.limit !== null">
          Manual limit active. The reference observer keeps your selected threshold.
        </p>
        <p v-else>
          Bright bands make faint stars and meteors harder to see. Direct light from each meteor
          stays the same.
        </p>
        <p>Strong displays add a soft glow to exposed ground.</p>
      </details>
    </div>
  </div>
</template>

<style scoped>
.aurora {
  border-block-start: 1px solid var(--line);
  padding-block-end: var(--space-2);
  font-size: var(--size-body);
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.heading,
.enable,
.seed,
.color,
.back {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.heading {
  justify-content: space-between;
  flex-wrap: wrap;
  padding-block: var(--space-1);
}
.back {
  font-weight: 550;
  min-height: var(--control-height);
  color: var(--accent);
}
.heading .ui-button {
  padding-inline: var(--space-1);
  background: transparent;
}
.enable {
  width: 100%;
  min-height: var(--target);
  font-size: var(--size-title);
  font-weight: 550;
  border-radius: var(--radius-control);
}
.enable small {
  margin-inline-start: auto;
  font-weight: 400;
}
.enable[aria-pressed='true'] small,
.choice small {
  color: var(--mint);
}
.enable i {
  margin-inline-start: 0;
}
.choice {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  column-gap: var(--space-2);
}
.choice small {
  display: block;
}
.ui-field {
  width: 100%;
}
.choice,
.seed,
.ui-segments,
.notice {
  margin-block: var(--space-2);
}
small,
p {
  color: var(--secondary);
  font-size: var(--size-note);
}
.notice {
  border: 1px solid var(--line);
  background: var(--rest);
  border-radius: var(--radius-control);
  padding: var(--space-2);
}
.notice .ui-number {
  margin-block-start: var(--space-1);
}
.directions {
  display: flex;
  gap: var(--space-1);
  flex-wrap: wrap;
}
.directions button {
  flex: 1 1 auto;
  padding-inline: var(--space-1);
  margin-block-start: var(--space-2);
}
.directions button:first-child,
details > .ui-button {
  margin-block-start: var(--space-2);
  background: var(--selected);
  color: var(--mint);
  border-color: var(--selection-line);
}
details > .ui-button {
  width: 100%;
}
.seed {
  align-items: flex-start;
}
.seed button {
  color: var(--mint);
  background: var(--rest);
}
.seed :deep(.inline) {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
}
.editor > label,
details > label {
  margin-block-start: var(--space-2);
}
.color .ui-number {
  margin-left: auto;
  font-size: var(--size-note);
  color: var(--secondary);
}
input[type='color'] {
  width: var(--target);
  padding: var(--space-1);
  flex: none;
  cursor: pointer;
}
details {
  border-block-start: 1px solid var(--line);
  padding-block: var(--space-1);
}
details[open] {
  padding-block-end: var(--space-3);
}
summary {
  min-height: var(--control-height);
  align-content: center;
  color: var(--secondary);
}
details[open] summary,
summary:hover {
  color: var(--mint);
}
details p + p,
.ui-readings {
  margin-block: var(--space-2);
}
@media (max-width: 360px) {
  .choice {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-1);
  }
  .choice small {
    float: right;
  }
}
</style>
