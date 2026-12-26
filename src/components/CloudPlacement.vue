<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { Crosshair, Cloud, ZoomIn, ZoomOut, Check } from '@lucide/vue'
import type { Observer } from '../observer/scenarioPreview'
import { skyProjection } from '../observer/celestialGeometry'
import { aimDirection } from '../observer/cloudAim'
import { skyGestures } from '../observer/gestures'
import { turn, stepZoom } from '../observer/view'
import { cameraTurnStep } from '../observer/cameraControls'
import { DEG } from '../astronomy/frames'
import CloudRange from './CloudRange.vue'

const { clouds: c } = defineProps<{ clouds: Observer['clouds'] }>()
const a = c.aim!
const surface = useTemplateRef('surface')
const w = ref(1),
  h = ref(1)
const ro = new ResizeObserver(measure)
function measure() {
  const rect = surface.value?.getBoundingClientRect()
  if (!rect) return
  w.value = rect.width || 1
  h.value = rect.height || 1
}
function focus() {
  surface.value?.focus({ preventScroll: true })
}
function center() {
  a.target = null
  focus()
}
const { reset, ...gestures } = skyGestures(
  a.view,
  (x, y) => {
    const r = surface.value!.getBoundingClientRect()
    a.target = aimDirection(a.view, x - r.left, y - r.top, r.width, r.height)
    focus()
  },
  undefined,
  undefined,
  (intent) => {
    if (intent === 'pan') a.target = null
  },
)

const projected = computed(() => {
  const dir = c.target
  if (!dir) return null
  const p = skyProjection(a.view, dir, w.value / h.value)
  if (!p || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null
  const x = ((1 + p.x) * w.value) / 2,
    y = ((1 - p.y) * h.value) / 2
  const r =
    (h.value * 0.5 * Math.tan((c.footprint?.radiusDeg ?? 0) * DEG)) /
    Math.tan(0.5 * a.view.fov * DEG)
  return { x, y, r: Math.min(r, 2 * Math.hypot(w.value, h.value)) }
})
const message = computed(() => {
  if (c.invalid) return c.invalid
  if (!projected.value) return 'Target outside view. Aim at center to reposition.'
  if (!c.previewing) return c.pending ? 'Applying…' : 'Preparing preview…'
  if (c.footprint?.cleared) return 'A clearing covers this cloud’s center.'
  if (
    a.type === 'clearing' &&
    !c.current.coverage &&
    !c.current.regions.some((r) => r.kind === 'cloud')
  )
    return 'This sky is already clear. The gap will apply to future clouds.'
  return ''
})
const direction = computed(() =>
  c.target
    ? Math.round(c.target.azimuthDeg * 10) / 10 +
      '° az · ' +
      Math.round(c.target.altitudeDeg * 10) / 10 +
      '° alt'
    : '',
)
// Announce the final bearing after a pan, not every pointermove.
const announcement = ref('')
watch(
  direction,
  (next, _, cleanup) => {
    const timeout = setTimeout(() => {
      announcement.value = next
    }, 300)
    cleanup(() => clearTimeout(timeout))
  },
  { immediate: true },
)
const canPlace = computed(
  () => !!projected.value && !!c.footprint && !c.invalid && c.previewing && !c.pending,
)
function key(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Escape') {
    e.preventDefault()
    if (!e.repeat) c.cancel()
    return
  }
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return
  const step = cameraTurnStep(a.view.fov, e.shiftKey)
  switch (e.key) {
    case 'ArrowLeft':
      a.target = null
      turn(a.view, -step, 0)
      break
    case 'ArrowRight':
      a.target = null
      turn(a.view, step, 0)
      break
    case 'ArrowUp':
      a.target = null
      turn(a.view, 0, step)
      break
    case 'ArrowDown':
      a.target = null
      turn(a.view, 0, -step)
      break
    case '-':
      stepZoom(a.view, 3)
      break
    case '+':
    case '=':
      stepZoom(a.view, -3)
      break
    case 'Enter':
      if (canPlace.value && !e.repeat) void c.confirmPlacement()
      break
    default:
      return
  }
  e.preventDefault()
}
onMounted(() => {
  measure()
  ro.observe(surface.value!)
  focus()
  window.addEventListener('keydown', key)
})
onBeforeUnmount(() => {
  ro.disconnect()
  reset()
  window.removeEventListener('keydown', key)
})
</script>

<template>
  <section class="placement carbon-surface" role="region" aria-label="Cloud placement">
    <div
      ref="surface"
      class="aim-sky"
      role="group"
      tabindex="0"
      aria-label="Aim placement"
      aria-description="Tap the sky to target a point or pan to aim at center. Use arrows to aim, plus or minus to zoom, Enter to place and Escape to cancel."
      v-on="gestures"
    ></div>
    <svg v-if="projected" class="ring" aria-hidden="true">
      <g :transform="'translate(' + projected.x + ' ' + projected.y + ')'">
        <circle
          v-if="projected.r > 0"
          :r="projected.r"
          fill="none"
          stroke-dasharray="4 8"
          opacity=".72"
        />
        <path d="M-13 0h9 M4 0h9 M0 -13v9 M0 4v9" />
        <circle r="1.25" />
      </g>
    </svg>
    <div class="top surface">
      <component :is="a.type === 'cloud' ? Cloud : Crosshair" :size="17" aria-hidden="true" />
      <strong>{{ a.id ? 'Move' : 'Place' }} {{ a.type }}</strong>
      <span class="numbers">{{ direction }}</span>
      <span role="status" class="ui-sr-only">{{ announcement }}</span>
      <span class="held">Time held</span>
    </div>
    <div class="cloud-actions surface">
      <p class="tip" :class="{ warn: message }" role="status">
        {{ message || 'Tap to aim, or drag the sky to position at center.' }}
      </p>
      <div class="adjust">
        <CloudRange
          name="Size"
          :value="a.radius"
          :min="0.01"
          :max="12"
          :step="0.01"
          nonlinear
          :text="a.radius.toFixed(2) + ' km radius'"
          :disabled="c.pending"
          @preview="a.radius = $event"
        />
        <label>Follow wind<input type="checkbox" v-model="a.drift" :disabled="c.pending" /></label>
      </div>
      <div class="actions">
        <button
          type="button"
          class="carbon-icon"
          @click="stepZoom(a.view, 3)"
          aria-label="Zoom out"
        >
          <ZoomOut />
        </button>
        <button
          type="button"
          class="carbon-icon"
          @click="stepZoom(a.view, -3)"
          aria-label="Zoom in"
        >
          <ZoomIn />
        </button>
        <button type="button" class="carbon-button" aria-label="Aim at center" @click="center">
          <Crosshair aria-hidden="true" /><span>Center</span>
        </button>
        <button type="button" class="carbon-button cancel" @click="c.cancel">Cancel</button>
        <button
          type="button"
          class="carbon-primary"
          :disabled="!canPlace"
          @click="c.confirmPlacement"
        >
          <Check aria-hidden="true" />{{ a.id ? 'Apply move' : 'Place' }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.placement,
.aim-sky,
.ring {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
}
.placement {
  z-index: 12;
  user-select: none;
}
.aim-sky {
  cursor: crosshair;
  touch-action: none;
}
.aim-sky:focus-visible {
  outline: none;
}
.aim-sky:focus-visible ~ .top {
  background: var(--carbon-selected);
}
.aim-sky:active {
  cursor: grabbing;
}
.ring {
  pointer-events: none;
  stroke: white;
  stroke-width: 1.5;
  filter: drop-shadow(0 1px 2px black);
  fill: white;
}
.surface {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  background: var(--carbon-panel);
  border-radius: var(--carbon-radius);
  box-shadow: var(--carbon-shadow);
  max-width: calc(100% - 24px - env(safe-area-inset-left) - env(safe-area-inset-right));
}
.top,
.actions,
.adjust,
label {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.top {
  top: max(12px, var(--visible-top));
  padding: 9px 13px;
  justify-content: center;
  width: max-content;
}
.cloud-actions {
  bottom: max(16px, var(--visible-bottom));
  width: 470px;
  padding: 12px 14px;
  display: grid;
  gap: 10px;
  max-height: calc(var(--available-height) - 80px);
  overflow: auto;
}
.numbers {
  font: 13px var(--carbon-mono);
}
.held,
.tip {
  font-size: 13px;
  color: var(--carbon-soft);
}
.warn {
  color: var(--carbon-warning);
}
.adjust {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 18px;
}
.adjust label {
  min-height: var(--carbon-row);
  cursor: pointer;
}
.adjust input {
  width: 18px;
  height: 18px;
  accent-color: var(--carbon-main);
}
.actions {
  gap: 3px;
}
.cancel {
  margin-left: auto;
}
@media (max-width: 460px) {
  .cloud-actions {
    padding: 11px;
  }
  .held,
  .actions span,
  .carbon-primary svg {
    display: none;
  }
  .adjust {
    gap: 10px;
  }
  .actions {
    gap: 0;
  }
  .actions button {
    padding-inline: 5px;
  }
  .numbers {
    font-size: 12px;
  }
}
@media (orientation: landscape) and (max-height: 480px) {
  .top {
    top: max(10px, var(--visible-top));
  }
  .cloud-actions {
    width: 560px;
    bottom: max(9px, var(--visible-bottom));
    gap: 2px;
    padding: 7px 10px;
  }
  .tip:not(.warn) {
    display: none;
  }
}
@media (max-height: 350px) and (min-width: 520px) {
  .cloud-actions {
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 3px 12px;
  }
  .adjust {
    display: flex;
    gap: 1px;
  }
  .adjust :deep(.cloud-range) {
    flex: 1 0 100%;
  }
  .tip {
    grid-column: 1/-1;
  }
  .actions span,
  .actions .carbon-primary svg {
    display: none;
  }
  .actions {
    gap: 0;
  }
}
</style>
