<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { RotateCcw } from '@lucide/vue'
import { defaults, profiles, rulerMm, type Calibration } from './calibration'
const config = defineModel<Calibration>({ required: true })
const props = defineProps<{
  density: number
  height: number
  matched: number
  automatic: { name: string; distance: number }
}>()
const slider = useTemplateRef('length')
const calibrate = useTemplateRef('calibrate')
function start() {
  config.value.rulerPx = Math.max(20, Math.min(240, Math.round(props.density * rulerMm)))
  void nextTick(() => {
    slider.value?.focus({ preventScroll: true })
    slider.value?.scrollIntoView({ block: 'center' })
  })
}
function estimate() {
  config.value.rulerPx = null
  void nextTick(() => calibrate.value?.focus())
}
</script>
<template>
  <p>
    <b>D · Adaptive</b> uses the screen and eye distance below. These settings also calibrate the
    millimeter readouts.
  </p>
  <p>
    <b>E · Enhanced</b> stays automatic ({{ automatic.name.toLowerCase() }},
    {{ automatic.distance }} cm).
  </p>
  <div class="profile choices" role="group" aria-label="Display preset">
    <button
      type="button"
      v-for="(p, id) in profiles"
      :key="id"
      class="carbon-button"
      :aria-pressed="config.profile === id"
      @click="config = defaults(id)"
    >
      {{ p.name }}
    </button>
  </div>
  <label class="setting">
    <span
      >Screen diagonal <b>{{ config.inches.toFixed(1) }} in</b></span
    >
    <input
      type="range"
      aria-label="Screen diagonal in inches"
      min="4"
      max="42"
      step="0.1"
      :disabled="config.rulerPx !== null"
      v-model.number="config.inches"
    />
  </label>
  <label class="setting">
    <span
      >Viewing distance <b>{{ config.distance }} cm</b></span
    >
    <input
      aria-label="Viewing distance in centimeters"
      type="range"
      min="20"
      max="120"
      step="1"
      v-model.number="config.distance"
    />
  </label>
  <div class="rule"></div>
  <button
    v-if="config.rulerPx === null"
    ref="calibrate"
    type="button"
    class="carbon-button field wide"
    @click="start"
  >
    Calibrate with a ruler
  </button>
  <template v-else>
    <p>
      Hold a ruler against the screen. Adjust the line until the end ticks are exactly
      <b>20 mm</b> apart.
    </p>
    <div class="ruler-box" aria-hidden="true">
      <div class="ruler" :style="{ width: config.rulerPx + 'px' }"><i></i></div>
    </div>
    <label class="setting"
      ><span
        >Line length <b>{{ config.rulerPx }} px</b></span
      >
      <input
        type="range"
        ref="length"
        aria-label="20 mm calibration line length in pixels"
        min="20"
        max="240"
        step="0.5"
        v-model.number="config.rulerPx"
      />
    </label>
    <button type="button" class="carbon-button field wide" @click="estimate">
      Use diagonal estimate instead
    </button>
  </template>
  <dl>
    <dt>{{ config.rulerPx !== null ? 'Ruler setting' : 'Estimated density' }}</dt>
    <dd>{{ density.toFixed(2) }} px/mm</dd>
    <dt>Visible sky height</dt>
    <dd>{{ (height / density / 10).toFixed(1) }} cm</dd>
    <dt>Matching vertical field</dt>
    <dd>{{ matched.toFixed(1) }}°</dd>
  </dl>
  <p class="subtle">
    Use the ruler again after moving to another display or changing browser zoom. Settings last
    until reload.
  </p>
  <button class="carbon-button" type="button" @click="config = defaults(config.profile)">
    <RotateCcw />Reset preset
  </button>
</template>
<style scoped>
.profile {
  margin: 12px 0 15px;
}
.profile button {
  padding-inline: 6px;
  font-size: 13px;
  flex: 1;
}
.setting {
  display: grid;
  gap: 5px;
  margin-block: 9px;
}
.setting span {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.setting b {
  font: 13px var(--carbon-mono);
}
.setting input {
  width: 100%;
}
.wide {
  width: 100%;
}
.ruler-box {
  display: flex;
  justify-content: center;
  padding: 16px 0;
}
.ruler {
  height: 22px;
  position: relative;
  background: linear-gradient(currentColor, currentColor) center/100% 2px no-repeat;
}
.ruler::before,
.ruler::after,
.ruler i {
  content: '';
  position: absolute;
  top: 0;
  background: currentColor;
  width: 1px;
  height: 100%;
  left: 0;
}
.ruler::after {
  left: 100%;
}
.ruler i {
  left: 50%;
  height: 12px;
  top: 5px;
}
@container (width < 300px) {
  .profile {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
</style>
