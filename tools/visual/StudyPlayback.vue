<script setup lang="ts">
import { computed } from 'vue'
import { LocateFixed, Pause, Play, RotateCcw, RotateCw } from '@lucide/vue'
import { maxFov, minFov, type View } from '../../src/observer/view'
import TimeControls from './aurora/TimeControls.vue'
const { study } = defineProps<{
  study: {
    view: View
    playing: boolean
    replaying: boolean
    rate: number
    elapsedMs: number
    resetView(): void
    setRate(n: number): void
    toggle(): void
    replay(): void
    seek(n: number): void
  }
}>()
function seek(seconds: number) {
  study.seek(Math.max(0, study.elapsedMs + seconds * 1000))
}
const elapsed = computed(() => {
  const ms = Math.max(0, Math.floor(study.elapsedMs))
  const hours = Math.floor(ms / 3600000)
  return (
    (hours ? hours + ':' : '') +
    String(Math.floor(ms / 60000) % 60).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
})
</script>
<template>
  <div class="study-bottom">
    <button
      class="camera-home study-glass"
      aria-label="Reset view"
      title="Reset view (0)"
      @click="study.resetView"
    >
      <LocateFixed />
      <span
        >AZ <b>{{ Math.round(study.view.azimuth) % 360 }}°</b></span
      >
      <span
        >ALT <b>{{ Math.round(study.view.altitude) }}°</b></span
      >
    </button>
    <div class="study-playback study-glass" role="group" aria-label="Playback">
      <button title="Rewind 5 seconds (J)" aria-label="Rewind 5 seconds" @click="seek(-5)">
        <RotateCcw /><span>5</span>
      </button>
      <button
        class="play"
        :aria-label="study.playing ? 'Pause' : 'Play'"
        :title="study.playing ? 'Pause (Space)' : 'Play (Space)'"
        @click="study.toggle"
      >
        <Pause v-if="study.playing" fill="currentColor" /><Play v-else fill="currentColor" />
      </button>
      <button title="Forward 5 seconds (L)" aria-label="Forward 5 seconds" @click="seek(5)">
        <RotateCw /><span>5</span>
      </button>
      <time
        role="timer"
        aria-live="off"
        aria-label="Elapsed time"
        :datetime="'PT' + study.elapsedMs / 1000 + 'S'"
        >{{ elapsed }}</time
      >
      <button
        class="repeat"
        aria-label="Replay last 15 seconds"
        title="Replay last 15 seconds (R)"
        :disabled="study.replaying || study.elapsedMs <= 0"
        @click="study.replay"
      >
        {{ study.replaying ? 'Replaying' : 'Replay' }}<span v-if="!study.replaying">15 s</span>
      </button>
      <TimeControls
        :rate="study.rate"
        :replaying="study.replaying"
        @rate="study.setRate"
        @start="study.seek(0)"
        @ahead="seek(600)"
      />
    </div>
    <div class="study-zoom study-glass">
      <label for="study-zoom">FOV</label>
      <input
        id="study-zoom"
        type="range"
        aria-label="FOV · Field of view"
        :min="minFov"
        :max="maxFov"
        v-model.number="study.view.fov"
        :aria-valuetext="Math.round(study.view.fov) + ' degrees'"
        :style="{ '--level': ((study.view.fov - minFov) / (maxFov - minFov)) * 100 + '%' }"
      />
      <b>{{ Math.round(study.view.fov) }}°</b>
    </div>
  </div>
</template>
