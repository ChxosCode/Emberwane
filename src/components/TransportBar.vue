<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useShortcutTitle } from '../observer/shortcuts'
import { ChevronDown, Pause, Play } from '@lucide/vue'
import { elapsedTime } from '../observer/playback'

const shortcut = useShortcutTitle()
const speed = useTemplateRef('speed')
defineExpose({
  focusRate() {
    speed.value?.focus({ preventScroll: true })
  },
})
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
defineProps<{ seconds: number; utcMs: number | null; numerical: boolean }>()
const slow = [0.01, 0.05, 0.1, 0.25, 0.5, 1]
const mapRates = [...slow, 2, 5, 10, 60, 600, 3600]
defineEmits<{ skip: [delta: number] }>()
</script>

<template>
  <div class="transport carbon-box" role="group" aria-label="Playback">
    <template v-for="delta in [-10, 0, 10]" :key="delta">
      <button
        v-if="delta === 0"
        type="button"
        class="toggle carbon-primary"
        :aria-label="playing ? 'Pause' : 'Play'"
        :title="playing ? 'Pause (Space)' : 'Play (Space)'"
        @click="playing = !playing"
      >
        <Pause v-if="playing" fill="currentColor" />
        <Play v-else fill="currentColor" />
      </button>
      <button
        v-else
        type="button"
        class="skip carbon-icon"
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
      {{ rate }}× <ChevronDown :size="14" :stroke-width="2" />
      <select ref="speed" v-model.number="rate" aria-label="Playback speed">
        <option
          v-for="speed in utcMs !== null ? mapRates : [0.25, 0.5, 1, 2, 5, 10]"
          :key="speed"
          :value="speed"
        >
          {{ speed }}×{{ numerical && speed > 1 ? ' · Navigate' : '' }}
        </option>
      </select>
    </label>
    <div id="activity-launcher"></div>
  </div>
</template>

<style scoped>
.transport {
  --size: max(36px, var(--carbon-row));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 9px;
  background: var(--carbon-deep);
  min-width: 0;
  max-width: 100%;
  justify-self: center;
  font-size: 14px;
}
.transport button {
  width: var(--size);
  height: var(--size);
  flex: none;
  padding: 0;
}
.transport .toggle {
  width: max(39px, var(--size));
}
.transport .toggle svg {
  width: 16px;
  height: 16px;
}
.transport .skip svg {
  width: 25px;
  height: 25px;
}
.divider {
  height: 20px;
  background: var(--carbon-line);
  margin-inline: 4px 8px;
}
time {
  display: block;
  color: var(--carbon-text);
  font: 530 16px/1.2 var(--carbon-mono);
  letter-spacing: 0;
  white-space: nowrap;
}
time small {
  color: var(--carbon-soft);
  font: 500 11px/1 var(--carbon-sans);
  margin-left: 6px;
}
.rate {
  display: flex;
  position: relative;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding-inline: 8px;
  height: var(--size);
  min-width: var(--size);
  font-weight: 550;
  letter-spacing: 0;
  border-radius: var(--carbon-control);
  font-variant-numeric: tabular-nums;
}
.rate select {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
}
.rate:hover {
  background: var(--carbon-hover);
}
/* When Find hands off to the native select, pointer users need the same
   location cue as people arriving by keyboard. */
.rate:focus-within {
  background: var(--carbon-focus);
  color: var(--carbon-focus-text);
}
#activity-launcher:not(:empty) {
  display: flex;
  align-items: center;
  gap: 8px;
}
#activity-launcher:not(:empty)::before {
  content: '';
  width: 1px;
  height: 20px;
  background: var(--carbon-line);
}
#activity-launcher:empty {
  display: none;
}
@media (max-width: 1080px) {
  .transport {
    padding: 4px 6px;
    gap: 3px;
  }
  time {
    font-size: 15px;
  }
  .rate {
    gap: 2px;
    padding-inline: 4px;
  }
}
@media (max-width: 920px), (max-height: 600px) {
  .transport {
    gap: 1px;
  }
  time {
    font-size: 14px;
  }
  .divider {
    margin-inline: 2px 6px;
  }
  #activity-launcher:not(:empty) {
    gap: 3px;
  }
}
@media (max-width: 415px),
  (max-width: 760px) and (orientation: landscape),
  (max-height: 600px) and (orientation: landscape) {
  .transport {
    padding-inline: 4px;
  }
  .divider {
    margin-inline: 3px 5px;
  }
  .rate {
    padding-inline: 3px;
  }
  #activity-launcher:not(:empty)::before {
    display: none;
  }
  time:has(small) {
    display: grid;
    justify-items: center;
  }
  time small {
    margin-left: 0;
  }
}
@media (max-width: 364px), (max-height: 339px) and (max-width: 559px) {
  .transport {
    gap: 0;
    padding: 3px 2px;
  }
  .divider {
    display: none;
  }
  .rate {
    padding-inline: 2px;
    font-size: 13px;
  }
  time {
    font-size: 13.5px;
    margin-inline: 2px;
  }
  .rate svg {
    display: none;
  }
}
@media (max-width: 559px) and (max-height: 339px) {
  .transport {
    --size: var(--target);
    --carbon-row: var(--target);
  }
}
@container playback-space (max-width: 360px) {
  .transport {
    display: grid;
    grid-template-rows: auto var(--size);
    grid-auto-columns: max-content;
    gap: 1px;
    padding: 4px;
  }
  .transport > :not(time) {
    grid-row: 2;
  }
  .transport time {
    grid-column: 1 / span 4;
    grid-row: 1;
    display: block;
    justify-self: center;
  }
  .transport:has(#activity-launcher:not(:empty)) time {
    grid-column: 1 / span 5;
  }
  time small {
    margin-left: 6px;
  }
  .rate {
    padding-inline: 2px;
  }
  .rate svg,
  .divider,
  #activity-launcher:not(:empty)::before {
    display: none;
  }
}
@media (forced-colors: active) {
  .rate:has(select:focus-visible) {
    background: Highlight;
    color: HighlightText;
  }
}
</style>
