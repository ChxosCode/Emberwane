<script setup lang="ts">
import { research } from '../exploration/research'
import { hasWorkspaceDrafts } from '../observer/workspaceDrafts'
import PinRange from './PinRange.vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import {
  Dices,
  LocateFixed,
  MapPin,
  RotateCcw,
  ChevronRight,
  Layers,
  Sun,
  Palette,
  AudioLines,
  Wind,
} from '@lucide/vue'
import type { ObserverSite } from '../astronomy/earth'
import { useAurora } from '../observer/useAurora'
import { magnitude } from '../observer/measurements'
import { chanceLabel } from '../observer/flightVisibility'
import { auroraPresets, type AuroraPreset } from '../simulation/aurora/config'
import { magneticCoordinates } from '../simulation/aurora/magnetic'
import type { Environment } from '../simulation/visibility/environment'
import AuroraRange from './AuroraRange.vue'
import LiveLayerHeader from './LiveLayerHeader.vue'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{ site: ObserverSite; optics: Environment; visible: boolean }>()
const emit = defineEmits<{
  back: []
  found: []
  pin: [key: 'brightness' | 'coverage' | 'activity' | 'motion']
}>()
const aurora = useAurora()
const config = computed(() => aurora.config)
const placement = computed(() => config.value.placement)
const latitude = computed(() => magneticCoordinates(props.site).latitudeDeg)
const reading = computed(() => aurora.targetLight ?? props.optics.zenith)
const seedVersion = ref(0)
const restoredSeed = ref(!research && hasWorkspaceDrafts('observation', 'aurora', 'seed'))
const presetField = useTemplateRef('presetField')
function resolveSeed(editing: boolean) {
  if (editing) return
  restoredSeed.value = false
  void nextTick(() => presetField.value?.focus({ preventScroll: true }))
}
const creativeButton = useTemplateRef('creative')
const primary = [
  ['brightness', 'Brightness'],
  ['coverage', 'Coverage'],
  ['activity', 'Activity'],
  ['motion', 'Movement'],
] as const
const structureFields = [
  ['thickness', 'Thickness'],
  ['folds', 'Fold depth'],
  ['foldScale', 'Fold scale'],
  ['variation', 'Structural variation'],
] as const
const structure = research
  ? structureFields
  : structureFields.filter(([key]) => key === 'folds' || key === 'variation')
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
const appearanceFields = [
  ['rays', 'Ray density'],
  ['definition', 'Ray definition'],
  ['saturation', 'Saturation'],
  ['glow', 'Glow'],
] as const
const appearance = research
  ? appearanceFields
  : appearanceFields.filter(([key]) => key === 'saturation' || key === 'glow')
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
    <LiveLayerHeader
      layer="Aurora"
      :enabled="config.enabled"
      :modified="aurora.modified"
      @toggle="aurora.patch({ enabled: !config.enabled })"
    >
      <template #action>
        <button
          type="button"
          class="carbon-button"
          :disabled="!aurora.saved || restoredSeed"
          title="Restore preset values while keeping placement mode, bearing and anchor."
          aria-description="Restores aurora settings including pattern and distance. Placement mode, bearing, anchor and clouds stay unchanged."
          @click="restorePreset"
        >
          <RotateCcw :size="15" aria-hidden="true" />Restore preset
        </button>
      </template>
      <select
        class="ui-field"
        ref="presetField"
        :disabled="restoredSeed"
        aria-label="Aurora preset"
        :value="config.preset"
        @change="changePreset"
      >
        <option v-for="(name, id) in auroraPresets" :key="id" :value="id">{{ name }}</option>
      </select>
    </LiveLayerHeader>
    <div v-if="restoredSeed" class="recovered">
      <p>
        Your previous session includes an unfinished aurora seed. Correct it or press Escape to keep
        the applied pattern before changing presets.
      </p>
      <ValidatedNumber
        inline
        integer
        draft-scope="observation"
        draft-editor="aurora"
        draft-field="seed"
        name="Aurora seed"
        :value="config.seed"
        :min="0"
        :max="999999"
        @draft="resolveSeed"
        @commit="aurora.patch({ seed: $event })"
      />
    </div>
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
        <p :class="{ warning: aurora.outsideOval }">{{ aurora.status }}</p>
        <button
          v-if="aurora.outsideOval"
          type="button"
          class="carbon-primary place"
          aria-description="Switch placement from the oval to Creative and aim the curtains toward this view. Activity stays the same."
          @click="placeHere"
        >
          <MapPin aria-hidden="true" :size="16" />Place here · Creative
        </button>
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
      <div v-if="research" class="seed">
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
      <div class="primary-controls">
        <PinRange
          v-for="[key, name] in primary"
          :key="key"
          :name="'aurora ' + name.toLowerCase()"
          @pin="emit('pin', key)"
        >
          <AuroraRange
            :name="name"
            :value="config[key]"
            :max="key === 'coverage' ? 1 : 2"
            @change="aurora.patch({ [key]: $event })"
          />
        </PinRange>
        <small v-if="!research && !config.motion"
          >Only the aurora is frozen. Increase Movement to resume.</small
        >
        <button
          v-if="!research"
          type="button"
          class="carbon-button regenerate"
          data-aurora-regenerate
          :disabled="restoredSeed"
          aria-label="Regenerate aurora"
          aria-description="Change the curtain pattern and keep placement and settings."
          @click="newSeed"
        >
          <Dices :size="16" aria-hidden="true" /> Regenerate
        </button>
      </div>
      <details>
        <summary>
          <MapPin aria-hidden="true" />Placement details<ChevronRight aria-hidden="true" />
        </summary>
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
            v-if="research"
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
        <summary><Layers aria-hidden="true" />Structure<ChevronRight aria-hidden="true" /></summary>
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
          v-if="research"
          name="Base altitude"
          :value="config.baseKm"
          :min="80"
          :max="200"
          :step="1"
          unit="km"
          @change="aurora.patch({ baseKm: $event })"
        />
        <AuroraRange
          v-if="research"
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
      <details v-if="research">
        <summary>
          <Wind aria-hidden="true" />Movement details<ChevronRight aria-hidden="true" />
        </summary>
        <p>Movement at 0% freezes the current display while the rest of the sky continues.</p>
        <AuroraRange
          v-for="[key, name] in movement"
          :key="key"
          :name="name"
          :value="config[key]"
          @change="aurora.patch({ [key]: $event })"
        />
      </details>
      <details v-if="research">
        <summary>
          <AudioLines aria-hidden="true" />Simulated emission<ChevronRight aria-hidden="true" />
        </summary>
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
        <summary>
          <Palette aria-hidden="true" />Color and appearance<ChevronRight aria-hidden="true" />
        </summary>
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
        <summary>
          <Sun aria-hidden="true" />Environmental effects<ChevronRight aria-hidden="true" />
        </summary>
        <template v-if="research && visible && config.enabled">
          <p>
            {{
              aurora.target ? 'Estimate at the brightest visible band' : 'Estimate at the zenith'
            }}
          </p>
          <dl class="ui-readings">
            <template v-if="aurora.target">
              <dt>Brightest visible band</dt>
              <dd>
                {{ Math.round(aurora.target.azimuthDeg) % 360 }}° azimuth ·
                {{ Math.round(aurora.target.altitudeDeg) }}° altitude
              </dd>
            </template>
            <dt>Sky <small>mag/arcsec²</small></dt>
            <dd>{{ reading.skyMag.toFixed(2) }}</dd>
            <dt>Aurora share</dt>
            <dd>{{ chanceLabel(reading.auroraFraction) }}</dd>
            <dt>Stellar limit</dt>
            <dd>{{ magnitude(reading.limit) }} mag</dd>
          </dl>
        </template>
        <p v-if="research && optics.conditions.limit !== null">
          Manual limit active. The reference observer keeps your selected threshold.
        </p>
        <p v-else>
          Bright bands make faint stars and meteors harder to see. Direct light from each meteor
          stays the same.
        </p>
        <p>Strong displays add a soft glow to exposed ground.</p>
      </details>
    </div>
    <div class="actions">
      <button
        v-if="config.enabled && visible && aurora.target"
        type="button"
        class="carbon-button find-aurora"
        @click="find"
      >
        <LocateFixed aria-hidden="true" />Find aurora
      </button>
      <button type="button" class="carbon-primary" @click="emit('back')">Done</button>
    </div>
  </div>
</template>

<style scoped>
.regenerate {
  width: 100%;
  background: var(--carbon-field);
  margin-block: 5px;
}
.recovered {
  margin-block: 8px;
}
.recovered p {
  color: var(--carbon-warning);
  margin-bottom: 6px;
}

.aurora {
  font-size: 14px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.seed,
.color,
.actions,
summary {
  display: flex;
  align-items: center;
  gap: 8px;
}
.choice {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  column-gap: 8px;
}
.ui-field {
  width: 100%;
  min-height: var(--carbon-row);
}
.choice,
.seed,
.ui-segments,
.notice {
  margin-block: 7px;
}
small,
p {
  color: var(--carbon-soft);
  font-size: 13px;
}
.notice {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.notice p {
  margin: 0;
}
.notice .warning {
  color: var(--carbon-warning);
}
.notice .place {
  width: 100%;
  margin-top: 2px;
}

.seed {
  align-items: flex-start;
}
.seed button {
  background: var(--carbon-field);
  color: var(--carbon-text);
}
.seed :deep(.inline) {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr);
}
.primary-controls {
  padding-block: 6px;
  border-top: 1px solid var(--carbon-line);
}
details > .ui-button {
  width: 100%;
  margin-top: 7px;
}
details > label {
  margin-top: 5px;
}
.color .ui-number {
  margin-left: auto;
  color: var(--carbon-soft);
  font-size: 13px;
}
input[type='color'] {
  width: var(--carbon-row);
  height: var(--carbon-row);
  padding: 3px;
  flex: none;
  cursor: pointer;
}
details {
  border-top: 1px solid var(--carbon-line);
}
details[open] {
  padding-bottom: 8px;
}
summary {
  min-height: var(--carbon-row);
  list-style: none;
  color: var(--carbon-text);
  border-radius: var(--carbon-control);
}
summary::-webkit-details-marker {
  display: none;
}
summary svg {
  width: 17px;
  height: 17px;
  stroke-width: 1.8;
  color: var(--carbon-soft);
}
summary svg:last-child {
  margin-left: auto;
  width: 15px;
  height: 15px;
}
details[open] summary svg:last-child {
  transform: rotate(90deg);
}
summary:hover {
  background: var(--carbon-hover);
}
details p + p,
.ui-readings {
  margin-block: 7px;
}
.actions {
  flex-wrap: wrap;
  padding: 7px 12px;
  border-top: 1px solid var(--carbon-line);
  margin: 0 -15px -10px;
  gap: 6px;
}
.actions .carbon-button {
  padding-inline: 5px;
  font-size: 13px;
}
.actions .find-aurora {
  background: var(--carbon-field);
  padding-inline: 9px;
}
.actions .carbon-primary {
  margin-left: auto;
}
.actions svg {
  width: 16px;
  height: 16px;
}
@media (max-height: 360px) {
  .editor > .ui-segments,
  .editor > .notice {
    margin-block: 2px;
  }
}
@media (max-width: 360px), (max-height: 600px) and (max-width: 640px) {
  .actions {
    gap: 4px;
  }
  .actions button {
    font-size: 13px;
    padding-inline: 6px;
  }
  .actions .carbon-button svg {
    display: none;
  }
  .choice {
    grid-template-columns: minmax(80px, 1fr) minmax(0, 1.4fr);
  }
}
</style>
