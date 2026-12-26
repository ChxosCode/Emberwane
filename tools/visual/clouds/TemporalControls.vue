<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { RotateCcw } from '@lucide/vue'
import type { TemporalView } from '../../../src/renderer/clouds/temporal'
import type { useCloudStudy } from './study'
import type { Method } from './weather'
import { lightingStats as stats } from './lightingStats'
import { cameraPose } from './spatial'
import { labels, cleanTemporal, temporalDisplay, temporalDiagnostic, views } from './temporal'
import TemporalStatus from './TemporalStatus.vue'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const panButton = useTemplateRef('panButton')
const panning = ref(false)
const message = ref('')
function resetHistory() {
  s.historyReset++
  message.value = 'History reset.'
}
function resetComparison() {
  cleanTemporal(s)
  message.value = ''
}
const passages = computed(() =>
  study.scene.id === 'CL23' ? [0, 8, 28] : study.scene.id === 'CL27' ? [0, 8, 13, 18] : [],
)
const guidance: Record<TemporalView, string> = {
  final:
    'Play to compare live history. Pause or seek for a fresh image. Eligible frames may still reject individual pixels.',
  weight:
    'White means 100% history, black means a fresh sample. Play or pan to see accepted contributions.',
  rejected: 'White where no history contributes. Paused views start fresh.',
  difference:
    'Change from blending the current sample with history. White at 0.1 in light or transmission. Sequence includes its sample offset on both sides of this calculation.',
  rendered: 'Transmission through both rendered layers. White is clear, black is blocked.',
  transmission: 'Shared independent direct beam. White is clear, black is blocked.',
}

// The preview is the only way to exercise reprojection while holding sky
// time. Ordinary paused gestures stay deterministic. Never queue a second
// step until the first completes, and give any new interaction priority.
let stopPan: (() => void) | undefined
onBeforeUnmount(() => stopPan?.())
async function pan() {
  if (panning.value) {
    stopPan?.()
    return
  }
  const track = window.temporalTrack
  if (!study.ready || !track) return
  panning.value = true
  message.value = ''
  const session = new AbortController()
  const options = { capture: true, signal: session.signal }
  const key = study.settings.sceneVisit
  const initial = { ...study.view }
  const at = study.utcMs
  const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
  const height = canvas?.height
    ? Math.max(
        1,
        Math.round(canvas.height * Math.min(1, 384 / Math.max(canvas.height, canvas.width))),
      )
    : 240
  let ending: Promise<void> | undefined
  function stop() {
    if (session.signal.aborted) return
    session.abort()
    if (window.temporalTrack === track) {
      ending = track!.end().catch(() => {
        message.value = 'Could not finish the camera pan. Reset history to refresh the view.'
      })
    }
  }
  stopPan = stop
  function userInput(e: Event) {
    if (
      e.target instanceof Node &&
      panButton.value?.contains(e.target) &&
      (e.type === 'pointerdown' || (e instanceof KeyboardEvent && [' ', 'Enter'].includes(e.key)))
    )
      return
    stop()
  }
  window.addEventListener('pointerdown', userInput, options)
  window.addEventListener('input', stop, options)
  window.addEventListener('wheel', stop, options)
  window.addEventListener('keydown', userInput, options)
  window.addEventListener('resize', stop, options)
  document.addEventListener('visibilitychange', stop, options)
  try {
    if (study.playing || study.replaying) study.seek(study.elapsedMs)
    await study.settle()
    for (let i = 0; i <= 96; i++) {
      if (
        session.signal.aborted ||
        !study.ready ||
        study.playing ||
        key !== s.sceneVisit ||
        at !== study.utcMs
      )
        break
      const view = cameraPose(initial, 'pan', Math.min(i, 96 - i), 0.5, height)
      await track.step({ view, utcMs: at, reset: i === 0 })
    }
  } catch {
    if (!session.signal.aborted)
      message.value = 'Camera pan interrupted. Try again once the sky is ready.'
  } finally {
    stop()
    await ending
    stopPan = undefined
    panning.value = false
  }
}
</script>
<template>
  <div class="aim-row">
    <button ref="panButton" class="carbon-button" :disabled="s.method !== 'B'" @click="pan">
      {{ panning ? 'Stop camera pan' : 'Play camera pan' }}
    </button>
    <button class="carbon-button" @click="resetHistory">Reset history</button>
  </div>
  <p role="status" v-if="message">{{ message }}</p>
  <p>The pan pauses sky time, turns and returns. New input stops it.</p>
  <TemporalStatus v-if="s.method === 'B'" :settings="s" />
  <label class="study-range">
    History strength<span>{{ s.historyStrength }}%</span>
    <input
      aria-label="History strength"
      type="range"
      min="0"
      max="85"
      step="1"
      v-model.number="s.historyStrength"
      :aria-valuetext="s.historyStrength + '% maximum'"
      :style="{ '--level': (100 * s.historyStrength) / 85 + '%' }"
    />
  </label>
  <label>
    Cloud display
    <select
      class="ui-field"
      aria-label="Cloud display"
      :value="s.method"
      @change="temporalDisplay(s, ($event.target as HTMLSelectElement).value as Method)"
    >
      <option value="B">Selected profiles</option>
      <option value="C">Dense reference</option>
      <option value="A">Transmission</option>
      <option value="off">Clear</option>
    </select>
  </label>
  <label class="view-key">
    Diagnostic view
    <select
      class="ui-field"
      aria-label="Diagnostic view"
      :value="s.method === 'off' || s.method === 'C' ? '' : s.temporalView"
      @change="temporalDiagnostic(s, ($event.target as HTMLSelectElement).value as TemporalView)"
    >
      <option v-if="s.method === 'off' || s.method === 'C'" value="" disabled>
        Shared display
      </option>
      <option v-for="(name, key) in views" :key="key" :value="key">{{ name }}</option>
    </select>
  </label>
  <p role="status">
    <template v-if="s.method === 'C'"
      >Dense Luminous reference on both sides. Choose Final to compare.</template
    >
    <template v-else-if="s.method === 'off'">Choose Final to compare clouds.</template>
    <template v-else>{{ guidance[s.temporalView] }}</template>
  </p>
  <div v-if="passages.length" class="aim-row" role="group" aria-label="Source passage">
    <button
      v-for="t in passages"
      :key="t"
      class="carbon-button"
      :aria-current="study.elapsedMs === t * 1000 ? 'time' : undefined"
      @click="study.seek(t * 1000)"
    >
      {{ t }} s
    </button>
  </div>
  <h3>Profiles</h3>
  <label
    v-for="(side, i) in (['temporalLeft', 'temporalRight'] as const).slice(0, s.split ? 2 : 1)"
    :key="side"
  >
    {{ s.split ? (i === 0 ? 'Left' : 'Right') : 'Solo' }} profile
    <select
      v-model="s[side]"
      class="ui-field"
      :aria-label="s.split ? (i === 0 ? 'Left profile' : 'Right profile') : 'Solo profile'"
    >
      <option v-for="(title, id) in labels" :key="id" :value="id">{{ title }}</option>
    </select>
  </label>
  <p>
    Detail uses 512 px Linear. Smooth uses 384 px Adaptive. Linear is the 384 px reference for every
    temporal profile.
  </p>
  <p>
    Camera reprojects the previous view. Sequence adds a small clock-based variation to sampling.
    Wind tests drift correction separately. All profiles share 75% blue noise and Luminous glow.
  </p>
  <label>
    Cloud precision
    <select class="ui-field" aria-label="Cloud precision" v-model="s.precision">
      <option value="auto">Auto · {{ stats?.floatSupported ? 'Floating point' : '8-bit' }}</option>
      <option value="byte">Force 8-bit</option>
    </select>
  </label>
  <button class="ui-button" @click="resetComparison"><RotateCcw />Clean comparison</button>
  <p>Restore profiles, tuning and split view. Keep weather, camera and time.</p>
</template>
<style scoped>
.aurora-panel label.view-key {
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}
.aim-row button[aria-current='time'] {
  color: var(--carbon-ink);
  background: var(--carbon-main);
}
</style>
