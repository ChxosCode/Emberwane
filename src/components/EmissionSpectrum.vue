<script setup lang="ts">
import { quantity } from '../observer/controlSemantics'
import { computed, ref, useId } from 'vue'
import { lineGroups } from '../simulation/emission'

const props = defineProps<{ spectrum: Float64Array | null }>()
const gradient = useId()
const cursor = ref(Math.round(lineGroups.magnesium))
const features = [
  { label: 'Mg', nm: Math.round(lineGroups.magnesium) },
  { label: 'Fe', nm: Math.round((lineGroups.iron[0] + lineGroups.iron[1]) / 2) },
  { label: 'Na', nm: Math.round(lineGroups.sodium) },
]
const ticks = [380, 480, 580, 680, 780]
const peak = computed(() => props.spectrum && Math.max(...props.spectrum))
// Keep faint continuum and the wide Fe band legible beside a narrow peak.
// The cursor and tick labels report the original linear ratios.
const curve = computed(() => {
  const top = peak.value
  if (!props.spectrum || !top) return ''
  const points = []
  for (let i = 0; i < props.spectrum.length; i++) {
    points.push(i + ',' + (100 - 100 * Math.sqrt(props.spectrum[i]! / top)).toFixed(2))
  }
  return 'M' + points.join(' ')
})
const relative = computed(() =>
  props.spectrum && peak.value ? props.spectrum[cursor.value - 380]! / peak.value : null,
)
const value = computed(() =>
  relative.value == null ? '—' : Number((relative.value * 100).toPrecision(3)) + '%',
)
function point(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.buttons) return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  cursor.value = Math.round(
    380 + 400 * Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
  )
}
</script>

<template>
  <div class="spectrum">
    <div class="legend">
      <span title="Relative emitted intensity, square root scale">Spectrum</span>
      <div>
        <button
          v-for="f in features"
          :key="f.label"
          :aria-label="'Inspect ' + f.label + ' at ' + f.nm + ' nm'"
          :aria-pressed="cursor === f.nm"
          @click="cursor = f.nm"
        >
          {{ f.label }}
        </button>
      </div>
      <span class="ui-number" data-testid="spectral-bin">{{ cursor }} nm · {{ value }}</span>
    </div>
    <div class="plot ui-focus" @pointermove="point">
      <span
        v-for="v in [100, 25, 0]"
        :key="v"
        class="ytick ui-number"
        :style="{ bottom: Math.sqrt(v) * 10 + '%' }"
        >{{ v }}%</span
      >
      <svg class="ui-chart" preserveAspectRatio="none" viewBox="0 0 400 100" aria-hidden="true">
        <defs>
          <linearGradient :id="gradient">
            <stop stop-color="#aa91f9" />
            <stop offset=".19" stop-color="#69adff" />
            <stop offset=".28" stop-color="#45dcec" />
            <stop offset=".36" stop-color="#7ae691" />
            <stop offset=".46" stop-color="#dbe578" />
            <stop offset=".53" stop-color="#ffbd52" />
            <stop offset=".63" stop-color="#fd815f" />
            <stop offset="1" stop-color="#c5778d" />
          </linearGradient>
        </defs>
        <path d="M0,0H400 M0,50H400 M0,100H400" class="grid-line" stroke="var(--line)" />
        <g v-if="curve" :stroke="'url(#' + gradient + ')'">
          <path
            :d="curve + ' L400,100 H0Z'"
            :fill="'url(#' + gradient + ')'"
            stroke="none"
            opacity=".18"
          />
          <path :d="curve" fill="none" stroke-width="1.65" vector-effect="non-scaling-stroke" />
        </g>
        <rect x="0" y="105" width="400" height="4" :fill="'url(#' + gradient + ')'" />
      </svg>
      <span
        v-for="nm in ticks"
        :key="nm"
        class="xtick ui-number"
        :style="{ left: (nm - 380) / 4 + '%' }"
        >{{ nm }}</span
      >
      <span
        v-if="relative !== null"
        class="cursor chart-cursor"
        :style="{ left: (cursor - 380) / 4 + '%' }"
      >
        <i :style="{ bottom: Math.sqrt(relative) * 100 + '%' }"></i>
      </span>
      <div v-else class="empty">No current emission</div>
      <input
        aria-label="Spectrum wavelength"
        type="range"
        v-model.number="cursor"
        min="380"
        max="780"
        step="1"
        :aria-valuetext="
          quantity(cursor, 'nm') +
          ', ' +
          (relative === null
            ? 'no current emission'
            : quantity(Number((relative * 100).toPrecision(3)), '%') + ' of peak')
        "
      />
    </div>
  </div>
</template>

<style scoped>
.legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-1);
  font-size: var(--size-body);
}
.legend div {
  display: flex;
  gap: var(--space-1);
}
.legend span:last-child {
  color: var(--secondary);
  font-size: var(--size-note);
}
.legend button {
  min-width: var(--control-height);
  padding-inline: var(--space-1);
  font-size: var(--size-note);
}
.plot {
  margin: var(--space-3) var(--space-3) 28px 40px;
  height: clamp(54px, 7.1dvh, 90px);
  position: relative;
  color: var(--muted);
  font-size: var(--size-axis);
}
svg {
  width: 100%;
  height: 100%;
  overflow: visible;
  display: block;
}
.grid-line {
  fill: none;
  vector-effect: non-scaling-stroke;
}
.ytick,
.xtick,
.cursor,
.empty,
.plot input {
  position: absolute;
}
.ytick {
  right: calc(100% + 6px);
  transform: translateY(50%);
}
.xtick {
  top: calc(109% + 2px);
  transform: translateX(-50%);
}
.cursor {
  top: 0;
  bottom: 0;
  width: 1px;
  background: #ffffffab;
}
.cursor i {
  position: absolute;
  width: 6px;
  height: 6px;
  background: white;
  border-radius: 50%;
  transform: translate(-42%, 50%);
  box-shadow:
    0 0 0 1px var(--panel),
    0 0 5px #0009;
}
.empty {
  inset: 0;
  display: grid;
  place-items: center;
  font-size: var(--size-body);
  text-shadow: 0 1px 4px var(--panel);
}
.plot input {
  opacity: 0;
  left: -7px;
  top: -4px;
  width: calc(100% + 14px);
  height: calc(100% + 14px);
  cursor: crosshair;
}
.spectrum {
  container-type: inline-size;
}
@container (max-width: 286px) {
  .legend span:first-child {
    display: none;
  }
}
</style>
