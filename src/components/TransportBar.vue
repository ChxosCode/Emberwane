<script setup lang="ts">
import { useShortcutTitle } from '../observer/shortcuts'
import { ChevronDown, Pause, Play } from '@lucide/vue'
import { elapsedTime } from '../observer/playback'

const shortcut = useShortcutTitle()
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
defineProps<{ seconds: number; utcMs: number | null; numerical: boolean }>()
const slow = [0.01, 0.05, 0.1, 0.25, 0.5, 1]
const mapRates = [...slow, 2, 5, 10, 60, 600, 3600]
defineEmits<{ skip: [delta: number] }>()
</script>

<template>
  <div class="transport glass" role="group" aria-label="Playback">
    <template v-for="delta in [-10, 0, 10]" :key="delta">
      <button
        v-if="delta === 0"
        class="toggle ui-primary"
        :aria-label="playing ? 'Pause' : 'Play'"
        :title="playing ? 'Pause (Space)' : 'Play (Space)'"
        @click="playing = !playing"
      >
        <Pause v-if="playing" fill="currentColor" />
        <Play v-else fill="currentColor" />
      </button>
      <button
        v-else
        class="skip"
        :aria-label="delta < 0 ? 'Rewind 10 seconds' : 'Forward 10 seconds'"
        :title="
          delta < 0 ? shortcut('Rewind 10 seconds', 'J') : shortcut('Forward 10 seconds', 'L')
        "
        @click="$emit('skip', delta)"
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <g :transform="delta > 0 ? 'translate(32) scale(-1 1)' : undefined">
            <path
              d="M10.5 6.4a12 12 0 1 1 -6.4 11"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              fill="none"
            />
            <path d="M13 1.2 6.3 7.7l8.7 2.6Z" fill="currentColor" />
          </g>
          <text
            x="16"
            y="21"
            text-anchor="middle"
            fill="currentColor"
            font-size="10"
            font-weight="600"
          >
            10
          </text>
        </svg>
      </button>
    </template>
    <span class="divider"></span>
    <time
      v-if="utcMs !== null"
      role="timer"
      aria-live="off"
      aria-label="Simulation UTC"
      :datetime="new Date(utcMs).toISOString()"
      >{{ new Date(utcMs).toISOString().slice(11, 19) }}<small>UTC</small></time
    >
    <time v-else role="timer" aria-live="off" aria-label="Elapsed time">{{
      elapsedTime(seconds)
    }}</time>
    <label class="rate ui-focus" title="Playback speed">
      {{ rate }}× <ChevronDown :size="19" :stroke-width="2" />
      <select v-model.number="rate" aria-label="Playback speed">
        <option
          v-for="speed in utcMs !== null ? mapRates : [0.25, 0.5, 1, 2, 5, 10]"
          :key="speed"
          :value="speed"
        >
          {{ speed }}×{{ numerical && speed > 1 ? ' · Navigate' : '' }}
        </option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.transport {
  --size: clamp(44px, 3.46vw, 54px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: clamp(10px, 1.34vw, 21px);
  padding: calc(var(--size) * 0.28) calc(var(--size) * 0.54);
  border-radius: 100px;
  border-color: #ffffff59;
  pointer-events: auto;
  font-size: var(--digits);
}
button {
  width: var(--size);
  height: var(--size);
  padding: 0;
  border: 0;
  border-radius: 50%;
}
.toggle svg {
  width: 45%;
  height: 45%;
  stroke-width: 1.5;
}
.skip svg {
  width: 76%;
}
.skip:hover {
  background: var(--hover);
}
.divider {
  align-self: stretch;
  margin-inline: 0.36em 0.65em;
}
time {
  margin-right: 0.7em;
}
time small {
  margin-left: 0.45em;
  color: #bfc3ce;
  font: 500 var(--size-axis)/1 var(--font-ui);
}
.rate {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.46em;
  font-weight: 450;
  height: var(--size);
  border-radius: var(--radius-control);
}
.rate select {
  position: absolute;
  inset: 0;
  width: 100%;
  cursor: pointer;
  opacity: 0;
}
.rate:hover {
  color: var(--accent);
}
@media (max-width: 1000px) {
  .transport {
    --size: var(--target);
    gap: 6px;
    padding: 9px 16px;
  }
}
@media (max-width: 460px), (max-height: 600px) and (min-width: 560px) and (max-width: 980px) {
  .transport {
    width: min(100%, 370px);
    justify-content: space-evenly;
    padding-inline: 7px;
    gap: 0;
  }
  .divider {
    margin-inline: 5px 8px;
  }
  time {
    margin-right: 5px;
  }
  .rate {
    gap: 2px;
  }
  .rate svg {
    width: 16px;
  }
}
@media (max-width: 355px) {
  .transport {
    padding-inline: 3px;
    font-size: 14px;
  }
  .divider {
    margin-inline: 0 var(--space-1);
  }
  time {
    font-size: 14px;
    margin-right: 0;
  }
}
@media (max-width: 385px), (max-height: 600px) and (min-width: 560px) and (max-width: 980px) {
  time:has(small) {
    display: grid;
    text-align: center;
    font-size: 14px;
  }
  .rate {
    font-size: 14px;
  }
}
@media (max-height: 600px), (max-width: 760px) {
  .transport {
    --size: var(--target);
    padding-block: var(--space-1);
  }
  .rate {
    min-width: var(--target);
    justify-content: center;
  }
}
@media (max-width: 559px) and (max-height: 339px) {
  .transport {
    width: min(100%, 370px);
    gap: 0;
    padding-inline: var(--space-2);
  }
}
</style>
