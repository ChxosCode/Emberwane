<script setup lang="ts">
import { computed, useId } from 'vue'
import type { Horizontal } from '../astronomy/frames'
import { decimal } from '../observer/measurements'
import { horizonProfile, type Terrain } from '../observer/terrain'
import { useLandscape } from '../observer/useLandscape'
import { wrap } from '../observer/view'

const props = defineProps<{ mask: Terrain; radiant: Horizontal | null }>()
const landscape = useLandscape()
const hint = useId()
const heading = (angle: number) => wrap(Math.round(angle))
const bearing = computed(() => heading(landscape.view.azimuth))

// The display traces the highest obstruction at each bearing. Scientific
// visibility always samples the full mask, including gaps in vegetation.
const skyline = computed(() => {
  const profile = horizonProfile(props.mask, 360)
  const scale = Math.max(5, Math.ceil(Math.max(...profile) / 5) * 5)
  const elevations = [...profile, profile[0]!]
  return {
    profile,
    scale,
    path:
      'M0,60' +
      elevations.map((v, i) => 'L' + i + ',' + (60 - (60 * v) / scale).toFixed(1)).join('') +
      'V60Z',
  }
})
const cameraLabel = computed(
  () =>
    bearing.value +
    ' degrees azimuth, highest obstruction ' +
    decimal(skyline.value.profile[bearing.value], 1) +
    ' degrees',
)
</script>

<template>
  <div class="horizon">
    <div class="heading">
      <strong>Horizon profile</strong>
      <span>0–{{ skyline.scale }}° elevation</span>
    </div>
    <div class="chart ui-focus">
      <svg class="ui-chart" viewBox="0 0 360 60" preserveAspectRatio="none" aria-hidden="true">
        <path
          class="grid-line"
          d="M90 0V60 M180 0V60 M270 0V60 M0 30H360"
          stroke="var(--line)"
          fill="none"
        />
        <path
          class="tint"
          :d="skyline.path"
          fill="#8096b94a"
          stroke="#a1b8dc"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-if="radiant"
          :x1="radiant.azimuthDeg"
          :x2="radiant.azimuthDeg"
          y1="0"
          y2="60"
          stroke="#a7bcff"
          stroke-dasharray="8 4"
          stroke-width="2"
        />
        <line
          v-if="landscape.meteor"
          :x1="landscape.meteor.azimuthDeg"
          :x2="landscape.meteor.azimuthDeg"
          y1="0"
          y2="60"
          stroke="var(--action)"
          stroke-dasharray="2 4"
          stroke-width="3"
        />
        <line :x1="bearing" :x2="bearing" y1="0" y2="60" stroke="var(--mint)" stroke-width="2" />
        <path :transform="'translate(' + bearing + ' 0)'" d="M-6 0H6L0 7Z" fill="var(--mint)" />
      </svg>
      <input
        type="range"
        min="0"
        max="359"
        :value="bearing"
        :aria-valuetext="cameraLabel"
        aria-label="Horizon bearing"
        :aria-describedby="hint"
        @input="landscape.aim(($event.target as HTMLInputElement).valueAsNumber)"
      />
    </div>
    <div class="ticks" aria-hidden="true">
      <span v-for="(letter, i) in ['N', 'E', 'S', 'W', 'N']" :key="i">{{ letter }}</span>
    </div>
    <div class="legend">
      <span>Camera {{ bearing }}°</span>
      <span v-if="radiant" class="radiant">Radiant {{ heading(radiant.azimuthDeg) }}°</span>
      <span v-if="landscape.meteor" class="meteor"
        >Meteor {{ heading(landscape.meteor.azimuthDeg) }}°</span
      >
    </div>
    <p :id="hint">
      Tap or use arrow keys to turn the camera. The outline omits gaps between branches.
    </p>
  </div>
</template>

<style scoped>
.horizon {
  margin-top: var(--space-2);
}
.heading,
.legend,
.ticks {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  flex-wrap: wrap;
}
.heading strong {
  color: var(--text);
  font-weight: 550;
}
.chart {
  position: relative;
  background: var(--background);
  border-radius: var(--radius-control);
  padding-inline: 6px;
  margin-top: var(--space-1);
  border: 1px solid var(--line);
}
.chart svg {
  display: block;
  width: 100%;
  height: 60px;
  overflow: visible;
}
.chart input[type='range'] {
  position: absolute;
  inset: 0;
  margin: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  touch-action: pan-y pinch-zoom;
  cursor: ew-resize;
}
.ticks {
  font-size: var(--size-axis);
  padding: 2px 2px var(--space-1);
  color: var(--muted);
}
.legend {
  justify-content: flex-start;
  gap: var(--space-1) var(--space-3);
  color: var(--mint);
  font-variant-numeric: tabular-nums;
  margin-bottom: var(--space-1);
}
.legend span::before {
  content: '';
  display: inline-block;
  vertical-align: middle;
  margin-right: var(--space-1);
  width: 14px;
  border-top: 2px solid;
}
.legend .radiant::before {
  border-top-style: dashed;
}
.legend .meteor::before {
  border-top-style: dotted;
}
.radiant {
  color: #a7bcff;
}
.meteor {
  color: var(--action);
}
p {
  margin: 0;
}
</style>
