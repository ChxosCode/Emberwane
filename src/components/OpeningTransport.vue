<script setup lang="ts">
import { Pause, Play, RotateCcw, Minus, Plus, Scan } from '@lucide/vue'
import { stepZoom } from '../observer/view'
import { fromOpening } from '../observer/composition'
import type { useScenarioPreview } from '../observer/scenarioPreview'
const {
  preview,
  at,
  valid,
  until,
  linked = false,
  turned = false,
} = defineProps<{
  preview: ReturnType<typeof useScenarioPreview>
  at: number
  valid: boolean
  until: number
  linked?: boolean
  turned?: boolean
}>()
const { view, cursor, playing, ready, seek, toggle } = preview
const emit = defineEmits<{ useView: []; replay: [] }>()
</script>
<template>
  <div class="opening-playback" :class="{ integrated: linked }">
    <div class="scrub" v-if="!linked">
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
      <span class="pointing ui-number" v-if="linked"
        >{{ Number(view.azimuth.toFixed(1)) }}° AZ · {{ Number(view.altitude.toFixed(1)) }}° ALT ·
        {{ Number(view.fov.toFixed(1)) }}° FOV</span
      >
      <button class="ui-button" aria-label="Zoom preview in" @click="stepZoom(view, -5)">
        <Plus :size="16" />
      </button>
      <button class="ui-button" aria-label="Zoom preview out" @click="stepZoom(view, 5)">
        <Minus :size="16" />
      </button>
      <button
        class="ui-button use"
        aria-label="Use preview camera"
        title="Use preview camera"
        :class="{ changed: turned }"
        :disabled="!valid || !ready"
        @click="emit('useView')"
      >
        <Scan :size="15" aria-hidden="true" /><span>Use preview camera</span>
      </button>
    </div>
  </div>
</template>
<style scoped>
.opening-playback,
.scrub,
.bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  flex-wrap: wrap;
}
.opening-playback:not(.integrated) {
  position: absolute;
  bottom: var(--carbon-gap);
  right: var(--carbon-gap);
  padding: 6px;
  background: var(--carbon-deep);
  box-shadow: var(--carbon-shadow);
  border-radius: 6px;
  max-width: calc(100% - 2 * var(--carbon-gap));
  width: 500px;
}
.scrub {
  flex: 1 1 162px;
  flex-wrap: nowrap;
  padding-inline: 4px;
  gap: 8px;
}
.scrub input {
  min-width: 54px;
  width: 100%;
  accent-color: #b8eadb;
}
.scrub span {
  min-width: max-content;
  font-size: 12px;
}
.bar {
  flex: 1;
  justify-content: space-between;
}
.integrated {
  border-top: 1px solid var(--line);
  padding-top: 8px;
  margin-top: 8px;
}
.bar button {
  min-width: 32px;
  min-height: 34px;
  font-size: 13px;
  padding: 4px 8px;
  gap: 4px;
  white-space: nowrap;
  border: 0;
}
.pointing {
  margin-inline: auto;
  color: var(--muted);
  font-size: 12px;
}
@container (max-width:540px) {
  .pointing {
    display: none;
  }
}
.bar button.changed {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
@container (max-width:410px) {
  .bar {
    gap: 3px;
  }
  .bar button {
    min-width: 26px;
    font-size: 12px;
    padding-inline: 5px;
  }
  .bar .use {
    margin-left: 0;
  }
}
@container (max-width:278px) {
  .bar {
    gap: 1px;
  }
  .bar button {
    min-height: 29px;
    min-width: 24px;
    font-size: 11px;
    padding: 2px 3px;
  }
  .integrated {
    margin-top: 3px;
    padding-top: 3px;
  }
}
@media (max-width: 760px) {
  .opening-playback:not(.integrated) {
    width: calc(100% - 24px);
    right: 12px;
    bottom: 12px;
    container-type: inline-size;
  }
  .scrub {
    flex-basis: 100%;
  }
}
@media (orientation: landscape) and (max-height: 600px) and (min-width: 560px) {
  .opening-playback:not(.integrated) {
    width: min(395px, 100vw - var(--cw-preview-edge, 360px));
    container-type: inline-size;
  }
  .scrub {
    flex-basis: 100%;
  }
}
:root[data-keyboard] .opening-playback {
  display: none;
}
@container (max-width:340px) {
  .use svg {
    display: none;
  }
}
@container (max-width:232px) {
  .bar button.use {
    padding: 0 5px;
  }
  .bar .use svg {
    display: block;
  }
  .use span {
    display: none;
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-height: 600px) {
  .opening-playback:not(.integrated) {
    width: min(380px, 100vw - 367px);
  }
}
</style>
