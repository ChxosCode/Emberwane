<script setup lang="ts">
import { ref, shallowRef, watch, onDeactivated, onBeforeUnmount, useTemplateRef } from 'vue'
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import type { View } from '../../../src/observer/view'
import { cameraPose, paths, type CameraPath } from './spatial'
import { integratedStudy } from './weather'
import type { useCloudStudy } from './study'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const path = ref<CameraPath>('pan')
const step = ref(0.25)
const frame = ref(0)
const anchor = shallowRef<View>()
const moving = ref(false)
const playButton = useTemplateRef('playButton')
let cancel: (() => void) | undefined
function playPath() {
  if (moving.value) {
    cancel?.()
    return
  }
  const session = new AbortController()
  moving.value = true
  move(0)
  let previous = performance.now()
  function tick(now: number) {
    if (now - previous >= 80) {
      previous = now
      move(frame.value + 1)
    }
    if (frame.value === 16) stop()
    else scheduled = requestAnimationFrame(tick)
  }
  let scheduled = requestAnimationFrame(tick)
  function stop() {
    session.abort()
    cancelAnimationFrame(scheduled)
    moving.value = false
    cancel = undefined
  }
  cancel = stop
  function interrupted(e: Event) {
    if (
      e.target instanceof Node &&
      playButton.value?.contains(e.target) &&
      (e.type === 'pointerdown' || (e instanceof KeyboardEvent && [' ', 'Enter'].includes(e.key)))
    )
      return
    stop()
  }
  for (const type of ['pointerdown', 'keydown', 'wheel', 'input', 'resize', 'visibilitychange']) {
    window.addEventListener(type, interrupted, { capture: true, signal: session.signal })
  }
}
onBeforeUnmount(() => cancel?.())
onDeactivated(() => cancel?.())
function move(n: number) {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
  if (!canvas?.width || !canvas.height) return
  const height = Math.max(
    1,
    Math.round(canvas.height * Math.min(1, 512 / Math.max(canvas.width, canvas.height))),
  )
  anchor.value ??= { ...study.view }
  if (study.playing || study.replaying) study.seek(study.elapsedMs)
  frame.value = n
  Object.assign(study.view, cameraPose(anchor.value, path.value, n, step.value, height))
}
function reset() {
  cancel?.()
  anchor.value = undefined
  frame.value = 0
}
function restore() {
  if (anchor.value) Object.assign(study.view, anchor.value)
  reset()
}
watch(() => study.settings.sceneVisit, reset)
</script>
<template>
  <h3>Camera motion</h3>
  <p>Moving along a path pauses the clock. Restore camera returns to the view you started from.</p>
  <label
    >Camera path
    <select class="ui-field" aria-label="Camera path" v-model="path" @change="move(0)">
      <option v-for="(label, key) in paths" :key="key" :value="key">{{ label }}</option>
    </select>
  </label>
  <label v-if="['pan', 'diagonal', 'vertical'].includes(path)">
    Step size
    <select class="ui-field" aria-label="Step size" v-model.number="step" @change="move(frame)">
      <option v-for="n in [0.25, 0.5, 1, 4]" :key="n" :value="n">
        {{ n }} {{ n === 1 ? 'texel' : 'texels' }}
      </option>
    </select>
  </label>
  <button v-if="integratedStudy" ref="playButton" class="ui-button" @click="playPath">
    {{ moving ? 'Stop camera path' : 'Play camera path' }}
  </button>
  <label class="study-range"
    >Camera step<span>{{ frame }} / 16</span>
    <input
      type="range"
      min="0"
      max="16"
      :value="frame"
      aria-label="Camera step"
      :aria-valuetext="frame + ' of 16'"
      :style="{ '--level': (frame / 16) * 100 + '%' }"
      @input="move(($event.target as HTMLInputElement).valueAsNumber)"
    />
  </label>
  <div class="aim-row">
    <button
      class="carbon-button"
      aria-label="Previous camera step"
      :disabled="frame === 0"
      @click="move(frame - 1)"
    >
      <ArrowLeft />
    </button>
    <button class="carbon-button restore" :disabled="!anchor" @click="restore">
      Restore camera
    </button>
    <button
      class="carbon-button"
      aria-label="Next camera step"
      :disabled="frame === 16"
      @click="move(frame + 1)"
    >
      <ArrowRight />
    </button>
  </div>
  <p v-if="['pan', 'diagonal', 'vertical'].includes(path)">
    Step size uses the {{ integratedStudy ? 'shared' : '512 px' }} control grid at the center of the
    view. The diagonal path reverses at step 8.
  </p>
</template>
<style scoped>
.wx-phase .aim-row button.restore {
  flex: 2.5;
}
</style>
