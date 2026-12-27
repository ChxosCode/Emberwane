<script setup lang="ts">
import { onMounted, onBeforeUnmount, useTemplateRef, watch, ref, nextTick } from 'vue'
import OpeningTransport from './OpeningTransport.vue'
import { Eye, EyeOff, Monitor, Smartphone, RectangleHorizontal, Scan } from '@lucide/vue'
import { skyGestures } from '../observer/gestures'
import { stepZoom, turn } from '../observer/view'
import { cameraTurnStep } from '../observer/cameraControls'
import { shapes, type Shape } from '../observer/composition'
import type { useScenarioPreview } from '../observer/scenarioPreview'

const props = defineProps<{
  preview: ReturnType<typeof useScenarioPreview>
  aspect: number
  linked: boolean
  turned: boolean
  at: number
  valid: boolean
  until: number
}>()
const shape = defineModel<Shape>('shape', { required: true })
const hide = defineModel<boolean>('hide', { required: true })
const emit = defineEmits<{ retry: []; useView: []; replay: [] }>()
const { view, rect, pending, ready, error, toggle } = props.preview
const stage = useTemplateRef('stage')
const reveal = useTemplateRef('reveal')
const canvas = useTemplateRef('frame')
const size = ref({ width: 0, height: 0 })
function measure() {
  const parent = stage.value
  if (!parent) return
  const bounds = parent.getBoundingClientRect()
  const height = Math.max(1, Math.min(bounds.height, bounds.width / props.aspect))
  const width = height * props.aspect
  size.value = { width, height }
  rect.value = {
    width,
    height,
    left: bounds.left + (bounds.width - width) / 2,
    top: bounds.top + (bounds.height - height) / 2,
  }
}
const observer = new ResizeObserver(measure)
onMounted(() => {
  if (stage.value) observer.observe(stage.value)
  measure()
})
onBeforeUnmount(() => {
  observer.disconnect()
  gestures.reset()
})
watch(() => [props.aspect, hide.value], measure, { flush: 'post' })
const gestures = skyGestures(
  view,
  () => {
    if (hide.value) hide.value = false
  },
  () => rect.value ?? null,
)
function point(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const step = cameraTurnStep(view.fov, event.shiftKey)
  switch (event.key) {
    case 'ArrowUp':
      turn(view, 0, step)
      break
    case 'ArrowDown':
      turn(view, 0, -step)
      break
    case 'ArrowLeft':
      turn(view, -step, 0)
      break
    case 'ArrowRight':
      turn(view, step, 0)
      break
    case '+':
    case '=':
      stepZoom(view, -4)
      break
    case '-':
      stepZoom(view, 4)
      break
    case ' ':
      if (ready.value && props.valid) toggle()
      break
    default:
      return
  }
  event.preventDefault()
}
watch(hide, async (hidden) => {
  await nextTick()
  ;(hidden ? reveal.value : canvas.value)?.focus({ preventScroll: true })
})
</script>

<template>
  <div class="preview" :class="{ full: hide }">
    <div v-show="!hide" class="shape-row">
      <div role="group" class="ui-segments" aria-label="Preview shape">
        <button
          v-for="(label, id) in shapes"
          :key="id"
          :aria-label="label"
          :title="label"
          :aria-pressed="shape === id"
          @click="shape = id"
        >
          <component
            :is="
              {
                current: Scan,
                desktop: Monitor,
                portrait: Smartphone,
                landscape: RectangleHorizontal,
              }[id]
            "
            :size="15"
            aria-hidden="true"
          /><span>{{ label }}</span>
        </button>
      </div>
      <button
        class="ui-button"
        aria-label="Hide preview controls"
        title="Hide preview controls"
        @click="hide = true"
      >
        <EyeOff :size="17" />
      </button>
    </div>
    <div ref="stage" class="stage">
      <div
        ref="frame"
        class="frame"
        role="group"
        tabindex="0"
        aria-label="Preview sky"
        aria-description="Drag or use arrow keys to turn. Plus and minus zoom. Space plays or pauses. Use preview camera copies the framing."
        :style="{ width: size.width + 'px', height: size.height + 'px' }"
        v-on="gestures"
        @keydown="point"
      >
        <span class="ui-sr-only"
          >{{ view.azimuth.toFixed(1) }}° azimuth, {{ view.altitude.toFixed(1) }}° altitude,
          {{ view.fov.toFixed(1) }}° vertical field of view.</span
        >
      </div>
      <div class="notice" v-if="error || pending || !valid || !ready">
        <span v-if="error" role="alert">{{ error }}</span>
        <span v-else role="status">{{
          !valid ? 'Check the opening settings.' : pending || 'Preparing sky…'
        }}</span>
        <button v-if="error" class="ui-button" @click="emit('retry')">Retry preview</button>
      </div>
      <button v-show="hide" class="reveal ui-button" ref="reveal" @click="hide = false">
        <Eye :size="16" /> Show controls
      </button>
    </div>
    <OpeningTransport
      v-if="!hide && !linked"
      :preview="preview"
      :at="at"
      :valid="valid"
      :until="until"
      :turned="turned"
      @use-view="emit('useView')"
      @replay="emit('replay')"
    />
  </div>
</template>
<style scoped>
.preview,
.stage {
  position: absolute;
  inset: 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.frame {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  touch-action: none;
  cursor: grab;
  box-shadow: 0 0 0 200vmax #07090d;
}
.frame:active {
  cursor: grabbing;
}
.shape-row,
.reveal,
.notice {
  position: absolute;
  right: max(var(--carbon-gap), env(safe-area-inset-right));
  top: var(--carbon-gap);
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 5px;
  border-radius: 6px;
  background: var(--carbon-deep);
  box-shadow: var(--carbon-shadow);
  padding: 5px;
}
.shape-row .ui-segments {
  padding: 0;
  gap: 3px;
}
.shape-row .ui-segments button {
  flex: auto;
  white-space: nowrap;
}
.shape-row svg {
  flex: none;
}
.shape-row button {
  min-height: var(--carbon-row);
  border: none;
  font-size: 13px;
  gap: 5px;
  padding: 3px 8px;
}
.shape-row button[aria-pressed='true'] {
  background: var(--carbon-selected);
  color: var(--carbon-text);
}
.shape-row button[aria-pressed='true']::after {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.notice {
  top: 50%;
  transform: translateY(-50%);
  max-width: 40vw;
  padding: 12px;
}
.reveal {
  top: auto;
  bottom: 8px;
  right: 8px;
  opacity: 0.8;
  padding-inline: 10px;
}
.frame:focus-visible:after {
  content: 'Arrow keys to turn · + / − to zoom';
  position: absolute;
  top: 18%;
  left: 50%;
  transform: translateX(-50%);
  color: var(--text);
  background: var(--carbon-deep);
  padding: 6px;
  border-radius: 3px;
  font-size: 12px;
}
@media (max-width: 980px), (max-height: 600px) {
  .shape-row span {
    display: none;
  }
  .shape-row button {
    min-height: 34px;
    min-width: 34px;
    padding: 3px;
  }
  .shape-row .ui-segments {
    gap: 0;
  }
  .shape-row {
    top: 8px;
    right: max(8px, env(safe-area-inset-right));
  }
}
@media (max-width: 760px) and (orientation: portrait), (max-width: 559px) {
  .shape-row {
    top: 76px;
    left: 50%;
    right: auto;
    transform: translateX(-50%);
  }
  .shape-row button {
    min-width: 41px;
    min-height: 39px;
  }
  .notice {
    top: 132px;
    transform: none;
    right: 12px;
    max-width: calc(100% - 24px);
    z-index: 3;
  }
}
:root[data-keyboard] .shape-row {
  display: none;
}
</style>
