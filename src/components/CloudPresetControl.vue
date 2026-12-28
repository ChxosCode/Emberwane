<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Cloud } from '@lucide/vue'
import type { Observer } from '../observer/scenarioPreview'
import { cloudPresets, cloudPreset, type CloudPreset } from '../simulation/clouds/config'

const { clouds, available } = defineProps<{ clouds: Observer['clouds']; available: boolean }>()
const preset = computed(() => (clouds.saved ? cloudPreset(clouds.saved) : 'scattered'))
const confirming = ref(false)
watch(
  () => clouds.saved,
  () => {
    confirming.value = false
  },
)
function choose(e: Event) {
  const control = e.target as HTMLSelectElement
  const choice = control.value as CloudPreset
  // Leave the applied value in the native control until the sky has drawn.
  control.value = preset.value
  void clouds.change(choice)
}
</script>

<template>
  <section class="weather-control" aria-label="Cloud cover" :aria-busy="clouds.pending">
    <label class="toggle">
      <Cloud :size="17" aria-hidden="true" /> Clouds
      <small aria-hidden="true">{{ clouds.enabled ? 'On' : 'Off' }}</small>
      <input
        type="checkbox"
        aria-label="Clouds"
        :checked="clouds.enabled"
        :disabled="!available"
        @change="clouds.pending ? clouds.cancel() : clouds.change(clouds.enabled ? 'off' : 'on')"
      />
    </label>
    <small v-if="!available"
      >Clouds require the new atmosphere. Save this sky, then choose Save a copy → Use new
      atmosphere.</small
    >
    <template v-else-if="clouds.saved">
      <label v-if="clouds.saved.enabled" class="choice"
        >Preset
        <select class="ui-field" aria-label="Cloud preset" :value="preset" @change="choose">
          <option v-if="!preset" value="" disabled>Custom</option>
          <option v-for="(option, key) in cloudPresets" :key="key" :value="key">
            {{ option.name }}
          </option>
        </select>
      </label>
      <small v-else>{{ preset ? cloudPresets[preset].name : 'Custom' }} retained</small>
      <small v-if="clouds.saved.regions.length"
        >{{ clouds.saved.regions.length }} local placements retained across presets.</small
      >
      <small v-else-if="clouds.saved.enabled && preset === 'clear'"
        >No generated clouds or local placements.</small
      >
      <div v-if="confirming" class="reset">
        <small
          >Remove cloud settings and placements? This also restores the original flash
          behavior.</small
        >
        <button type="button" class="carbon-button" @click="clouds.change('reset')">
          Remove settings
        </button>
        <button type="button" class="carbon-button" @click="confirming = false">Cancel</button>
      </div>
      <button
        v-else-if="!clouds.saved.enabled"
        type="button"
        class="carbon-button"
        :disabled="clouds.pending"
        @click="confirming = true"
      >
        Reset clouds
      </button>
    </template>
    <div class="reset" v-if="clouds.pending" role="status">
      Preparing clouds…
      <button type="button" class="carbon-button" @click="clouds.cancel">Cancel</button>
    </div>
    <div class="reset" v-if="clouds.error">
      <small role="alert">{{ clouds.error }}</small>
      <button v-if="clouds.canRetry" type="button" class="carbon-button" @click="clouds.retry">
        Retry
      </button>
      <button type="button" class="carbon-button" @click="clouds.cancel">Dismiss</button>
    </div>
  </section>
</template>

<style scoped>
.weather-control {
  display: grid;
  gap: 6px;
  padding: 4px 4px 8px;
  color: var(--carbon-text);
  font-size: 14px;
}
.toggle,
.choice,
.reset {
  display: flex;
  gap: 10px;
  align-items: center;
  min-height: var(--carbon-row);
  flex-wrap: wrap;
}
.toggle {
  cursor: pointer;
}
.toggle small {
  margin-left: auto;
}
.toggle input {
  margin: 0;
}
.choice {
  color: var(--carbon-soft);
  padding-inline-start: 27px;
}
.choice select {
  flex: 1;
  min-width: 7em;
  height: var(--carbon-row);
  padding-block: 0;
  min-height: var(--carbon-row);
  width: auto;
  max-width: 100%;
}
small {
  color: var(--carbon-soft);
  font-size: 13px;
  line-height: 1.4;
  display: block;
}
small[role='alert'] {
  color: var(--carbon-warning);
}
.reset small {
  flex-basis: 100%;
}
</style>
