<script setup lang="ts">
import { quantity } from '../observer/controlSemantics'
import { significant as number, standalone } from '../observer/measurements'
import { computed } from 'vue'
import { ChartSpline, RotateCcw } from '@lucide/vue'
import type { Horizontal } from '../astronomy/frames'
import { wrap } from '../observer/view'
import { createSurfaceProbe } from '../observer/surfacePlot'
import {
  isSurfaceMetric,
  surfaceMetrics,
  type FlashGraph,
  type SurfaceMetric,
} from '../observer/flashPlot'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { Terrain } from '../observer/terrain'
import type { FlightObserver } from '../simulation/flights/observer'
import type { Environment } from '../simulation/visibility/environment'
import { swatch } from '../simulation/emission'
import {
  defaultSurface,
  materials,
  type MaterialId,
  type SurfaceSettings,
} from '../simulation/surfaces'

const props = defineProps<{
  inspection: FlightInspection
  observer: FlightObserver
  terrain: Terrain
  env: Environment
  direction: Horizontal | null
  graph: FlashGraph | null
  normalLux: number
  horizontalLux: number
}>()
const emit = defineEmits<{ flash: [key: SurfaceMetric]; seek: [utcMs: number] }>()
const ui = props.inspection
const plane = computed(() => ui.appearance.surface)
const graphKey = computed(() => (isSurfaceMetric(ui.flashMetric) ? ui.flashMetric : null))
const probe = computed(
  () =>
    ui.thermal &&
    createSurfaceProbe(
      ui.thermal,
      props.observer,
      props.terrain,
      ui.appearance.illumination,
      props.env.conditions.extinction,
      props.env.sky.site.elevationM,
      { settings: plane.value, env: props.env, emission: ui.selectedEmission },
    ),
)
const reading = computed(() => probe.value?.(ui.utcMs))
const tint = computed(() => {
  const c = reading.value?.addedColor
  return c?.[3] ? swatch([c[0] / c[3], c[1] / c[3], c[2] / c[3]]) : null
})
const quantities = computed(() => {
  const v = reading.value
  return (
    v &&
    ({
      surfaceDirect: ['Direct beam', v.directLux],
      surfaceSky: ['Scattered flash', v.scatteredLux],
      surfaceAdded: ['Added on surface', v.addedLux],
      surfaceTotal: ['Including ambient', v.totalLux],
      surfaceReflected: ['Added reflection', v.addedCdM2],
    } as const)
  )
})
function chooseMaterial(e: Event) {
  const id = (e.target as HTMLSelectElement).value as MaterialId
  ui.editSurface({ material: id, reflectance: materials[id].reflectance })
}
const sliders = [
  ['tiltDeg', 'Slope', 90, '°', 1],
  ['azimuthDeg', 'Facing', 359, '°', 1],
  ['reflectance', 'Reflectance', 100, '%', 100],
  ['skyExposure', 'Sky exposure', 100, '%', 100],
] as const
function edit(
  key: keyof Pick<SurfaceSettings, 'tiltDeg' | 'azimuthDeg' | 'reflectance' | 'skyExposure'>,
  e: Event,
  scale: number,
) {
  ui.editSurface({ [key]: (e.target as HTMLInputElement).valueAsNumber / scale })
}
function face(away: boolean) {
  if (!props.direction) return
  ui.editSurface({
    tiltDeg: plane.value.tiltDeg || 45,
    azimuthDeg: wrap(Math.round(props.direction.azimuthDeg) + (away ? 180 : 0)),
  })
}
</script>
<template>
  <div class="receiver" v-if="reading && quantities">
    <div class="line">
      <strong>Surface illumination</strong>
      <span>Physical · At cursor</span>
    </div>
    <dl class="ui-readings">
      <dt>Direct normal</dt>
      <dd>{{ number(normalLux * 1e6) }} µlx</dd>
      <dt>Horizontal</dt>
      <dd>{{ number(horizontalLux * 1e6) }} µlx</dd>
    </dl>
    <div class="line rule">
      <strong
        >{{ materials[plane.material].name }} · {{ Math.round(plane.reflectance * 100) }}%</strong
      >
      <span
        >Incidence
        {{ reading.incidenceDeg === null ? '—' : reading.incidenceDeg.toFixed(1) + '°' }}</span
      >
    </div>
    <div class="line ambient">
      <span>Baseline</span
      ><span class="ui-number" data-testid="surface-base"
        >{{ number(reading.baselineLux * 1e6) }} µlx</span
      >
    </div>
    <div class="rows" role="group" aria-label="Graph surface measurements">
      <button
        v-for="([title, value], key) in quantities"
        :key="key"
        :aria-pressed="graphKey === key"
        :aria-label="'Graph ' + surfaceMetrics[key][0]"
        :title="'Plot ' + surfaceMetrics[key][0]"
        @click="emit('flash', key)"
      >
        <ChartSpline :size="13" />{{ title }}
        <i
          v-if="key === 'surfaceReflected' && tint"
          :style="{ background: tint }"
          title="Reflected tint at normalized brightness"
        ></i>
        <span class="ui-number" :data-testid="key"
          >{{ number(value * 1e6) }} {{ surfaceMetrics[key][1] }}</span
        >
      </button>
    </div>
    <button
      v-if="graphKey && graph"
      class="jump"
      aria-label="Jump to surface peak"
      :disabled="ui.activeBlocked || !graph.peak"
      @click="emit('seek', graph.peak!.utcMs)"
    >
      {{ surfaceMetrics[graphKey][2] }} peak
      {{
        graph.peak ? '+' + ((graph.peak.utcMs - ui.start) / 1000).toFixed(3) + ' s' : 'unavailable'
      }}
    </button>
    <p v-else>Choose a surface reading to plot it across the flight.</p>
    <div class="line rule">
      <strong>Reference surface</strong>
      <button
        aria-label="Reset reference surface"
        @click="ui.editSurface({ ...defaultSurface, mode: plane.mode })"
      >
        <RotateCcw :size="13" />Reset
      </button>
    </div>
    <p>Local matte sample, independent of the panorama.</p>
    <label class="material"
      >Material
      <select aria-label="Surface material" :value="plane.material" @change="chooseMaterial">
        <option v-for="(mat, key) in materials" :value="key" :key="key">
          {{ mat.name }} · {{ Math.round(100 * mat.reflectance) }}%
        </option>
      </select>
    </label>
    <label v-for="[key, title, max, unit, scale] in sliders" :key="key" class="slider">
      {{ title }}
      <input
        type="range"
        :aria-label="title"
        min="0"
        :max="max"
        step="1"
        :value="Math.round(plane[key] * scale)"
        :style="{ '--level': ((plane[key] * scale) / max) * 100 + '%' }"
        :aria-valuetext="quantity(Math.round(plane[key] * scale), unit)"
        @input="edit(key, $event, scale)"
      />
      <span class="ui-number">{{ Math.round(plane[key] * scale) }}{{ unit }}</span>
    </label>
    <div class="aim">
      <button :aria-pressed="plane.tiltDeg === 0" @click="ui.editSurface({ tiltDeg: 0 })">
        Level
      </button>
      <button
        title="Face the source at this instant"
        aria-label="Toward"
        aria-description="Face the source at this instant"
        :disabled="!direction"
        @click="face(false)"
      >
        Toward
      </button>
      <button
        title="Turn the plane away from the source"
        aria-label="Away"
        aria-description="Turn the plane away from the source"
        :disabled="!direction"
        @click="face(true)"
      >
        Away
      </button>
    </div>
    <details>
      <summary>Contrast and reflection</summary>
      <div class="line">
        <span>Above baseline</span>
        <span class="ui-number" data-testid="surface-increase">{{
          reading.baselineLux > 0
            ? '+' + number((100 * reading.addedLux) / reading.baselineLux) + '%'
            : 'No baseline'
        }}</span>
      </div>
      <div class="line">
        <span>Total reflection</span>
        <span class="ui-number" data-testid="surface-reflection">{{
          standalone(reading.reflectedCdM2 * 1e6, 'µcd/m²')
        }}</span>
      </div>
      <p>
        Zero slope is level. Facing is the bearing of the surface normal, clockwise from north.
        Toward and Away fix that bearing now, using 45° for a level sample.
      </p>
      <p>
        Presets set the initial reflectance. Adjust it to override the percentage. Sky exposure
        scales diffuse light. The direct beam uses the local horizon and the terrain mask.
      </p>
      <p>
        The background is held at the flight’s peak conditions. µlx measures incident light. µcd/m²
        measures light reflected by the plane. The color chip shows tint at a fixed brightness.
        Display mode and gain never change measurements.
      </p>
    </details>
  </div>
</template>
<style scoped>
.receiver {
  display: grid;
  gap: var(--space-1);
  grid-template-columns: minmax(0, 1fr);
  font-size: var(--size-body);
}
.line,
.material,
.aim {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.line,
.material {
  justify-content: space-between;
}
.line {
  flex-wrap: wrap;
}
strong {
  color: var(--text);
  font-size: var(--size-section);
  font-weight: 550;
}
p,
.line span,
.rows button,
summary {
  font-size: var(--size-note);
}
p {
  line-height: 1.45;
}
.jump {
  color: var(--mint);
}
select {
  flex: 1;
  max-width: 70%;
  font-size: var(--size-note);
}
.material {
  margin: var(--space-1) 0;
}
.slider {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr) 44px;
  gap: var(--space-2);
  align-items: center;
}
.slider span {
  text-align: right;
  color: var(--mint);
  font-size: var(--size-note);
}
.slider input {
  width: 100%;
  min-width: 0;
  height: 28px;
  --accent: var(--mint);
}
.aim button {
  flex: 1;
  padding-inline: var(--space-1);
}
.rule {
  margin-top: var(--space-1);
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
.ambient {
  padding: var(--space-1) var(--space-2) var(--space-1) 24px;
}
.ui-readings {
  gap: var(--space-1) var(--space-2);
}
.ui-readings dd {
  text-align: right;
  overflow-wrap: anywhere;
}
.rows {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-1);
}
.rows button {
  background: var(--carbon-deep);
  padding-inline: var(--space-1) var(--space-2);
  justify-content: flex-start;
  text-align: left;
  display: flex;
  min-width: 0;
}
.rows button:hover {
  background: var(--hover);
}
.rows button svg {
  flex-shrink: 0;
}
.rows span {
  margin-left: auto;
  text-align: right;
  min-width: 0;
  overflow-wrap: anywhere;
}
.rows i {
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  border-radius: 50%;
}
@media (forced-colors: active) {
  .rows i {
    forced-color-adjust: none;
    border: 1px solid ButtonText;
  }
}
summary {
  cursor: pointer;
  padding-block: var(--space-1);
}
details p {
  margin: var(--space-2) 0;
}
@container (max-width: 285px) {
  .slider {
    grid-template-columns: 80px minmax(0, 1fr) 40px;
    gap: var(--space-1);
  }
  .rows button {
    gap: var(--space-1);
    padding-inline: var(--space-1);
  }
}
@media (pointer: coarse) {
  .slider input {
    min-height: var(--control-height);
  }
  .jump {
    min-height: var(--target);
  }
}
</style>
