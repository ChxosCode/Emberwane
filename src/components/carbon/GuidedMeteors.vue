<script setup lang="ts">
import { computed } from 'vue'
import {
  Activity,
  ChevronRight,
  Dices,
  LocateFixed,
  Pin,
  RotateCcw,
  Sparkles,
  Undo2,
} from '@lucide/vue'
import type { Observer } from '../../observer/scenarioPreview'
import { useFeedback } from '../../observer/workProtection'
import type { SkySnapshot } from '../../astronomy/observation'
import { meteorKeys, meteorPresets, labels, type MeteorKey } from './adjustments'
import MeteorSlider from './MeteorSlider.vue'
const { app, sky, quiet } = defineProps<{ app: Observer; sky: SkySnapshot; quiet: boolean }>()
defineEmits<{ activity: []; pin: [key: MeteorKey]; center: []; explore: [] }>()
const flights = defineModel<boolean>('flights', { required: true })
const flashes = defineModel<boolean>('flashes', { required: true })
const { feedback, notify } = useFeedback()
const values = app.adjustments
const selected = computed(
  () =>
    Object.entries(meteorPresets).find(([, v]) =>
      meteorKeys.every((k) => v[k] === values.value[k]),
    )?.[0],
)
const changed = computed(
  () => selected.value !== 'Natural' || values.value.originalSeed !== undefined,
)
const active = computed(() => !!app.travel.season)
</script>
<template>
  <section class="guided-meteors" aria-label="Meteor controls">
    <button
      class="carbon-button visibility"
      type="button"
      aria-label="Show meteors"
      :aria-pressed="flights"
      @click="flights = !flights"
    >
      <Sparkles aria-hidden="true" />{{ quiet ? 'Meteors' : sky.shower.name
      }}<span>{{ flights ? 'On' : 'Off' }}</span>
    </button>
    <template v-if="!active">
      <p v-if="quiet">
        No supported shower is active at this time. Settings apply when a shower is in season.
      </p>
      <p v-else>
        This observation uses the {{ sky.shower.name }}. They are out of season on this date.
      </p>
      <button class="carbon-button browse" type="button" @click="$emit('explore')">
        Explore meteor showers <ChevronRight />
      </button>
    </template>
    <p v-else-if="!flights">Show meteors to see your adjustments.</p>
    <div class="scale" role="group" aria-label="Meteor presets">
      <button
        v-for="(preset, label) in meteorPresets"
        :key="label"
        type="button"
        class="carbon-button"
        :aria-pressed="selected === label"
        @click="app.adjustMeteors(preset, () => notify(label + ' rates and brightness applied.'))"
      >
        {{ label }}
      </button>
    </div>
    <div class="slider-row" v-for="key in meteorKeys" :key="key">
      <MeteorSlider :app="app" :field="key" />
      <button
        class="carbon-icon"
        type="button"
        :aria-label="'Pin ' + labels[key].toLowerCase()"
        :title="'Pin ' + labels[key].toLowerCase()"
        @click="$emit('pin', key)"
      >
        <Pin />
      </button>
    </div>
    <div class="meteor-actions">
      <button
        type="button"
        class="carbon-button"
        @click="
          app.adjustMeteors('regenerate', () =>
            notify('New meteor pattern. Weather and aurora are unchanged.'),
          )
        "
      >
        <Dices aria-hidden="true" /> Regenerate
      </button>
      <button
        v-if="app.previousSeed.value !== null"
        type="button"
        class="carbon-icon"
        aria-label="Undo regeneration"
        title="Undo regeneration"
        @click="app.adjustMeteors('undo', () => notify('Previous pattern restored.'))"
      >
        <Undo2 />
      </button>
      <button
        type="button"
        class="carbon-button"
        :disabled="!changed"
        aria-description="Restore the original pattern, activity, fireball frequency and brightness. Keep visibility and weather."
        @click="
          app.adjustMeteors('natural', () =>
            notify('Original pattern, rates and brightness restored.'),
          )
        "
      >
        <RotateCcw aria-hidden="true" />Restore natural
      </button>
    </div>
    <small role="status">{{
      feedback ||
      (values.originalSeed !== undefined
        ? 'Regenerated pattern'
        : changed
          ? 'Adjusted meteors'
          : 'Natural meteors')
    }}</small>
    <details>
      <summary>How adjustments work</summary>
      <p>
        Activity changes how often meteors enter during the season. Fireball frequency adds larger
        particles. They can light the environment when the model supports it. A bright crossing in
        your view is never guaranteed.
      </p>
      <p>
        Brightness changes only the display. Physical magnitudes and illumination stay the same.
        Regenerate changes the pattern of generated meteors. Restore natural brings the original
        pattern back.
      </p>
    </details>
    <label class="flashes"><input type="checkbox" v-model="flashes" /> Environmental flashes</label>
    <button
      class="carbon-button browse"
      v-if="active && sky.radiant && sky.radiant.altitudeDeg >= 0"
      @click="$emit('center')"
    >
      <LocateFixed />Center {{ sky.shower.singular }} radiant
      <small>{{ Math.round(sky.radiant.altitudeDeg) }}° up</small>
    </button>
    <p v-else-if="active && sky.radiant">Radiant below the horizon</p>
    <button class="carbon-button browse" @click="$emit('activity')">
      <Activity />Meteor activity<ChevronRight />
    </button>
  </section>
</template>
<style scoped>
.guided-meteors {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
}
.guided-meteors p,
.guided-meteors small {
  margin: 0;
  color: var(--carbon-soft);
  font: 430 13px/1.4 var(--carbon-sans);
}
.visibility,
.browse,
.flashes,
.slider-row,
.scale,
.meteor-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.visibility {
  font-weight: 580;
  font-size: 15px;
}
.visibility[aria-pressed='true'] span {
  color: var(--carbon-ink);
  background: var(--carbon-main);
}
.visibility span {
  background: var(--carbon-field);
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 13px;
}
.visibility span,
.browse :last-child {
  margin-left: auto;
}
.guided-meteors .browse,
.visibility {
  justify-content: flex-start;
  padding-inline: 4px;
  text-align: left;
}
.scale {
  background: var(--carbon-deep);
  padding: 3px;
  border-radius: 5px;
  gap: 2px;
}
.scale button,
.meteor-actions .carbon-button {
  flex: 1;
  font-size: 13px;
  white-space: nowrap;
  padding-inline: 5px;
  gap: 5px;
}
.scale button[aria-pressed='true'],
.meteor-actions button {
  background: var(--carbon-field);
}
.scale button[aria-pressed='true'] {
  font-weight: 600;
}
.slider-row {
  gap: 12px;
}
.meteor-actions {
  flex-wrap: wrap;
}
.flashes,
summary {
  cursor: pointer;
  font-size: 13px;
  min-height: 32px;
  align-content: center;
}
details p + p {
  margin-top: 6px;
}
@media (forced-colors: active) {
  [aria-pressed='true'] {
    text-decoration: underline;
  }
}
</style>
