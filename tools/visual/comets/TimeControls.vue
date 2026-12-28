<script setup lang="ts">
import { computed } from 'vue'
import { Pause, Play, RotateCcw } from '@lucide/vue'
import { speeds } from '../aurora/transport'
import type { Study } from './study'
import { bookmarks, jump, step } from './transport'

const { study } = defineProps<{ study: Study }>()
const duration = computed(() => study.scene.endUtcMs - study.scene.startUtcMs)
const marks = computed(() => bookmarks(study.scene))
const iso = computed(() => new Date(study.utcMs).toISOString())
const date = computed(() => iso.value.slice(0, 10))
const time = computed(() => iso.value.slice(11, 19) + ' UTC')
const atEnd = computed(() => study.elapsedMs >= duration.value)
const replayLabel = computed(() =>
  study.replaying ? 'Replaying' : 'Replay up to 15 seconds at ' + study.rate + '× (R)',
)

function pauseForSeek() {
  if (study.playing || study.replaying) study.seek(study.elapsedMs)
}
</script>

<template>
  <div class="timeline">
    <div class="transport carbon-box" role="group" aria-label="Playback">
      <div class="steps">
        <button
          class="carbon-button"
          title="Rewind 1 minute (J)"
          aria-label="Rewind 1 minute"
          :disabled="study.elapsedMs <= 0"
          @click="step(study, -1)"
        >
          −1m
        </button>
        <button
          class="carbon-icon carbon-primary"
          :title="
            study.playing ? 'Pause (Space)' : atEnd ? 'Play from start (Space)' : 'Play (Space)'
          "
          :aria-label="study.playing ? 'Pause' : 'Play'"
          @click="study.toggle"
        >
          <Pause v-if="study.playing" fill="currentColor" aria-hidden="true" />
          <Play v-else fill="currentColor" aria-hidden="true" />
        </button>
        <button
          class="carbon-button"
          title="Forward 1 minute (L)"
          aria-label="Forward 1 minute"
          :disabled="atEnd"
          @click="step(study, 1)"
        >
          +1m
        </button>
      </div>
      <time role="timer" aria-label="Simulation UTC" aria-live="off" :datetime="iso" :title="iso">
        <b>{{ time }}</b>
        <span>{{ date }}</span>
      </time>
      <div class="track ui-focus">
        <span
          v-for="mark in marks"
          :key="mark.id"
          aria-hidden="true"
          class="tick"
          :style="{ left: (100 * mark.offset) / duration + '%' }"
        ></span>
        <input
          type="range"
          aria-label="Study time"
          :aria-valuetext="date + ' ' + time"
          min="0"
          :max="duration"
          step="1000"
          :value="Math.floor(study.elapsedMs / 1000) * 1000"
          :style="{ '--level': (100 * study.elapsedMs) / duration + '%' }"
          @pointerdown="pauseForSeek"
          @input="study.seek(($event.target as HTMLInputElement).valueAsNumber)"
        />
      </div>
      <div class="marks" role="group" aria-label="Plate times">
        <button
          v-for="mark in marks"
          :key="mark.id"
          class="carbon-button"
          :aria-label="'Jump to ' + mark.id"
          :title="mark.id + ' · ' + new Date(mark.utcMs).toISOString().slice(11, 19) + ' UTC'"
          :aria-current="study.utcMs === mark.utcMs ? 'time' : undefined"
          @click="jump(study, mark.id)"
        >
          {{ mark.id }}
        </button>
      </div>
      <button
        class="carbon-button replay"
        :aria-label="study.replaying ? 'Replaying' : 'Replay'"
        :title="replayLabel"
        :disabled="study.replaying || study.elapsedMs <= 0"
        @click="study.replay"
      >
        <RotateCcw aria-hidden="true" />
        <span>{{ study.replaying ? 'Replaying' : 'Replay' }}</span>
      </button>
      <select
        class="speed"
        title="Playback speed"
        aria-label="Playback speed"
        :value="study.rate"
        :disabled="study.replaying"
        @change="study.setRate(Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-for="speed in speeds" :key="speed" :value="speed">{{ speed }}×</option>
      </select>
    </div>
  </div>
</template>

<style scoped>
.timeline {
  container: comet-time / inline-size;
  pointer-events: auto;
  width: min(100%, 970px);
  margin-inline: auto;
}
.transport {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto auto auto;
  grid-template-areas: 'steps utc track marks replay speed';
  align-items: center;
  gap: 8px;
  padding: 4px;
  --tap: max(var(--carbon-row), 40px);
}
.steps,
.marks {
  display: flex;
  gap: 2px;
}
.steps {
  grid-area: steps;
}
.marks {
  grid-area: marks;
}
.transport button,
.speed {
  min-width: var(--tap);
  min-height: var(--tap);
  padding-inline: 6px;
  font-size: 13px;
  white-space: nowrap;
}
.marks button,
.speed {
  background: var(--carbon-field);
}
.marks button[aria-current] {
  background: var(--carbon-selected);
  font-weight: 700;
}
.marks button[aria-current]::before {
  content: '';
  width: 4px;
  height: 4px;
  background: currentColor;
  border-radius: 50%;
}
.marks button {
  flex: 1;
  gap: 3px;
}
.speed {
  grid-area: speed;
  border: none;
  border-radius: var(--carbon-control);
  color: var(--carbon-text);
  font-family: var(--carbon-sans);
}
.replay {
  grid-area: replay;
  gap: 5px;
}
time {
  grid-area: utc;
  display: grid;
  justify-items: center;
  padding: 0 2px;
  font: 12px/1.4 var(--carbon-mono);
  white-space: nowrap;
}
time b {
  font-size: 13px;
}
time span {
  color: var(--carbon-soft);
}
.track {
  grid-area: track;
  position: relative;
  min-width: 0;
  margin-inline: 9px;
  border-radius: var(--carbon-control);
}
.track input {
  display: block;
  width: calc(100% + 16px);
  height: var(--tap);
  margin: 0 -8px;
}
.tick {
  position: absolute;
  pointer-events: none;
  width: 2px;
  height: 6px;
  background: var(--carbon-main);
  top: calc(50% + 7px);
  transform: translateX(-50%);
}
.track:focus-within {
  --accent: var(--carbon-ink);
  --field-line: #65676b;
}
.track:focus-within .tick {
  background: var(--carbon-ink);
}
@container comet-time (max-width: 730px) {
  .transport {
    gap: 4px;
  }
  .transport button,
  .speed {
    padding-inline: 3px;
    min-width: 36px;
  }
  .replay span {
    display: none;
  }
  time b {
    font-size: 12px;
  }
}
@container comet-time (max-width: 509px) {
  .transport {
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    grid-template-areas:
      'steps steps replay speed'
      'utc track track marks';
    row-gap: 0;
  }
  .steps button {
    flex: 1;
  }
  .replay span {
    display: inline;
  }
}
@container comet-time (max-width: 350px) {
  .replay span {
    display: none;
  }
}
</style>
