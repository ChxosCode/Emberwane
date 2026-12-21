<script setup lang="ts">
import { onMounted, onBeforeUnmount, useTemplateRef, watch, ref, nextTick } from 'vue'
import { Eye, EyeOff, Pause, Play, RotateCcw, Minus, Plus } from '@lucide/vue'
import { skyGestures } from '../observer/gestures'
import { stepZoom, turn } from '../observer/view'
import { cameraTurnStep } from '../observer/cameraControls'
import { shapes, fromOpening, type Shape } from '../observer/composition'
import type { useScenarioPreview } from '../observer/scenarioPreview'

const props = defineProps<{
  preview: ReturnType<typeof useScenarioPreview>
  aspect: number
  at: number
  valid: boolean
  until: number
}>()
const shape = defineModel<Shape>('shape', { required: true })
const hide = defineModel<boolean>('hide', { required: true })
const emit = defineEmits<{ retry: []; useView: []; replay: [] }>()
const { view, rect, pending, ready, error, cursor, playing, seek, toggle } = props.preview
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
          :aria-pressed="shape === id"
          @click="shape = id"
        >
          {{ label }}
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
        aria-description="Drag or use arrow keys to turn. Plus and minus zoom. Space plays or pauses. Use this view keeps the framing."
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
    <div v-show="!hide" class="transport">
      <div class="scrub">
        <span class="ui-number" aria-live="off" :title="new Date(cursor).toISOString()">{{
          fromOpening(cursor - at)
        }}</span>
        <input
          type="range"
          min="0"
          :max="Math.max(until, cursor - at)"
          step="1"
          :value="cursor - at"
          :aria-valuetext="fromOpening(cursor - at) + ' from opening'"
          aria-label="Preview position"
          :disabled="!valid || !ready"
          @input="seek(at + Number(($event.target as HTMLInputElement).value))"
        />
      </div>
      <div class="bar">
        <button
          class="ui-button"
          :disabled="!valid || !ready"
          aria-label="Replay preview"
          title="Replay preview"
          @click="emit('replay')"
        >
          <RotateCcw :size="16" />
        </button>
        <button
          class="ui-primary"
          :disabled="!valid || !ready"
          :aria-label="playing ? 'Pause preview' : 'Play preview'"
          @click="toggle"
        >
          <Pause v-if="playing" :size="16" /><Play v-else :size="16" /> {{ preview.rate.value }}×
        </button>
        <button class="ui-button" aria-label="Zoom preview in" @click="stepZoom(view, -5)">
          <Plus :size="16" />
        </button>
        <button class="ui-button" aria-label="Zoom preview out" @click="stepZoom(view, 5)">
          <Minus :size="16" />
        </button>
        <button class="ui-button use" :disabled="!valid || !ready" @click="emit('useView')">
          Use this view
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.preview {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  min-height: 0;
}
.shape-row,
.transport {
  background: var(--panel);
  padding: var(--space-2);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  z-index: 1;
}
.ui-segments {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
}
.ui-segments button {
  flex: 1 1 auto;
  padding-inline: 9px;
}
.stage {
  position: relative;
  display: grid;
  place-items: center;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.frame {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  box-shadow: 0 0 0 200vmax var(--background);
  touch-action: none;
  cursor: grab;
}
.frame:active {
  cursor: grabbing;
}
.frame:focus-visible {
  outline: 2px solid var(--mint);
  outline-offset: -3px;
}
.frame::after {
  position: absolute;
  content: '';
  inset: 0;
  box-shadow: inset 0 0 0 1px var(--line-strong);
}
.full .frame::after {
  display: none;
}
.notice {
  position: absolute;
  inset: 0;
  padding: var(--space-2);
  background: var(--background);
  display: grid;
  place-content: center;
  text-align: center;
  gap: var(--space-2);
  overflow: auto;
}
.bar,
.scrub {
  display: flex;
  gap: var(--space-1);
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}
.scrub {
  flex: 1 1 160px;
  min-width: 0;
  gap: var(--space-3);
}
.scrub input {
  flex: 1;
  min-width: 52px;
}
.scrub span {
  overflow-wrap: anywhere;
  min-width: 64px;
  font-size: var(--size-note);
  color: var(--secondary);
}
.bar button,
.shape-row > .ui-button {
  min-width: var(--control-height);
}
.reveal {
  position: absolute;
  bottom: 6px;
  right: 6px;
  background: var(--panel);
  opacity: 0.72;
}
@media (max-width: 760px), (max-height: 600px) {
  .shape-row,
  .transport {
    gap: 4px;
    padding: 4px;
  }
  .ui-segments button {
    padding-inline: 5px;
    font-size: var(--size-note);
  }
  .bar,
  .shape-row {
    flex-wrap: nowrap;
  }
  .shape-row .ui-segments {
    flex-wrap: nowrap;
  }
  .bar button {
    padding-inline: 5px;
  }
  .bar .use {
    font-size: var(--size-note);
  }
}
@media (max-height: 380px), (max-width: 360px) {
  .scrub span {
    min-width: 0;
  }
}
</style>
