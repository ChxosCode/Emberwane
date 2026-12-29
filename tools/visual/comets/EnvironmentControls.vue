<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  brightnessPresets,
  clarityPresets,
  conditionsSummary,
} from '../../../src/observer/conditionPresets'
import { cloudPreset, cloudPresets } from '../../../src/simulation/clouds/config'
import { regionLimit } from '../../../src/simulation/clouds/weather'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import type { Horizontal } from '../../../src/astronomy/frames'
import type { Study } from './study'
import type { EnvironmentStudy } from './environmentStudy'
const props = defineProps<{ study: Study; experiment: EnvironmentStudy; head: Horizontal | null }>()
const clouds = props.study.clouds
const skyHeld = computed(() => props.study.settings.hold?.kind === 'sky')
const weather = computed(() => (clouds.enabled ? cloudPreset(clouds.current) : 'off'))
const target = ref<'head' | 'view'>('head')
const point = computed(() =>
  target.value === 'head'
    ? props.head
    : { azimuthDeg: props.study.view.azimuth, altitudeDeg: props.study.view.altitude },
)
const problem = computed(() => {
  if (clouds.current.regions.length >= regionLimit) return 'Remove placements to add another.'
  if (!point.value || point.value.altitudeDeg <= 0) return 'Aim above the horizon.'
  if (props.study.terrain && terrainBlocks(props.study.terrain, point.value))
    return 'Choose a target above the landscape.'
  return ''
})
function selected(e: Event) {
  return (e.target as HTMLSelectElement).value
}
function changeWeather(event: Event) {
  const choice = selected(event)
  if (
    choice === 'off' ||
    choice === 'sparse' ||
    choice === 'clear' ||
    choice === 'scattered' ||
    choice === 'broken' ||
    choice === 'heavy'
  )
    void clouds.change(choice)
}
function place(type: 'cloud' | 'clearing') {
  const d = point.value
  if (!d || problem.value || clouds.pending) return
  if (props.study.playing || props.study.replaying) props.study.seek(props.study.elapsedMs)
  void clouds.edit(
    { kind: 'place', type, drift: false, radius: type === 'cloud' ? 0.65 : 1.3, direction: d },
    type === 'cloud' ? 'Cloud pinned.' : 'Gap pinned.',
  )
}
</script>

<template>
  <section class="environment" aria-label="Environment">
    <h3>Environment</h3>
    <p v-if="skyHeld" class="caution">Release Hold sky to change the surroundings.</p>
    <fieldset class="sky-conditions" :disabled="skyHeld || clouds.pending">
      <div class="gap">
        <button v-if="!experiment.showing" class="carbon-button" @click="experiment.save">
          {{ experiment.reference ? 'Update reference' : 'Save reference' }}
        </button>
        <button v-if="experiment.reference" class="carbon-button" @click="experiment.toggle">
          {{ experiment.showing ? 'Show working sky' : 'Show reference' }}
        </button>
      </div>
      <p role="status" v-if="experiment.reference">
        <b>{{ experiment.showing ? 'Viewing reference' : 'Reference saved' }}</b>
        · {{ conditionsSummary(experiment.reference.saved.conditions) }} ·
        {{ experiment.reference.saved.clouds?.enabled ? 'Clouds on' : 'Clouds off' }} ·
        {{
          experiment.reference.saved.landscapeId === 'open-prairie'
            ? 'Open Prairie'
            : 'Mountain Valley'
        }}
      </p>
      <p v-else>
        Save these conditions for this site and comet. Switching pauses at the current time and
        framing.
      </p>
    </fieldset>
    <fieldset class="sky-conditions" :disabled="skyHeld || clouds.pending || experiment.showing">
      <label class="select-row"
        >Clarity<select
          aria-label="Atmospheric clarity"
          :value="study.conditions().extinction"
          @change="study.setConditions({ extinction: Number(selected($event)) })"
        >
          <option v-for="p in clarityPresets" :key="p.name" :value="p.k">
            {{ p.name }} · {{ p.k.toFixed(2) }}
          </option>
        </select></label
      >
      <label class="select-row"
        >Light pollution<select
          aria-label="Sky brightness preset"
          :value="study.conditions().skyMag"
          @change="study.setConditions({ skyMag: Number(selected($event)) })"
        >
          <option v-for="p in brightnessPresets" :key="p.name" :value="p.skyMag">
            {{ p.name }} · {{ p.skyMag.toFixed(1) }}
          </option>
        </select></label
      >
      <p>Clarity in mag/airmass. Moonless zenith brightness in mag/arcsec².</p>
      <div class="switches">
        <label
          ><input
            type="checkbox"
            :checked="study.sunlight"
            @change="study.setSource('sunlight', !study.sunlight)"
          />Sunlight</label
        >
        <label
          ><input
            type="checkbox"
            :checked="study.moonlight"
            @change="study.setSource('moonlight', !study.moonlight)"
          />Moonlight</label
        >
      </div>
      <label class="select-row"
        >Terrain<select
          aria-label="Terrain"
          :value="study.landscape"
          @change="study.setLandscape(selected($event) as 'open-prairie' | 'mountain-valley')"
        >
          <option value="open-prairie">Open Prairie</option>
          <option value="mountain-valley">Mountain Valley</option>
        </select></label
      >
      <label class="select-row"
        >Clouds<select aria-label="Clouds" :value="weather" @change="changeWeather">
          <option value="off">Off</option>
          <option v-for="(preset, id) in cloudPresets" :key="id" :value="id">
            {{ preset.name }}
          </option>
        </select></label
      >
      <template v-if="clouds.enabled">
        <label class="select-row"
          >Cloud target<select aria-label="Cloud target" v-model="target">
            <option value="head">Head</option>
            <option value="view">Camera center</option>
          </select></label
        >
        <div class="gap">
          <button class="carbon-button" :disabled="!!problem" @click="place('cloud')">
            Add cloud
          </button>
          <button class="carbon-button" :disabled="!!problem" @click="place('clearing')">
            Clear a gap
          </button>
        </div>
        <p v-if="problem" class="caution">{{ problem }}</p>
        <p>
          Placement pauses playback. Clouds and gaps stay pinned to the local sky. Gaps take
          priority.
        </p>
        <div class="gap" v-if="clouds.current.regions.length">
          <button
            class="carbon-button"
            @click="clouds.edit({ kind: 'clear' }, 'Placements removed.')"
          >
            Remove placements
          </button>
          <span>{{ clouds.current.regions.length }} / {{ regionLimit }}</span>
        </div>
        <p role="status" v-if="clouds.notice">{{ clouds.notice }}</p>
      </template>
      <div class="gap">
        <button class="carbon-button" @click="experiment.reset">Reset environment</button>
        <button class="carbon-button" @click="experiment.restoreScene">Restore scene</button>
      </div>
    </fieldset>
  </section>
</template>
<style scoped>
.environment .select-row,
.environment .gap {
  flex-wrap: wrap;
  font-size: 13px;
}
.environment .select-row select {
  flex: 1 0 min(100%, 155px);
  min-width: 0;
}
.environment .gap button {
  padding-inline: 6px;
  white-space: normal;
}
.environment .gap span {
  font: 12px var(--carbon-mono);
}
.environment h3 {
  margin-top: 14px;
}
</style>
