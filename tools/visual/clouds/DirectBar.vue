<script setup lang="ts">
import { RotateCcw } from '@lucide/vue'
import { chooseDirect, directChoices, type DirectChoice } from './directControls'
import type { Settings } from './weather'

const { s } = defineProps<{ s: Settings; crossing: boolean; replaying: boolean }>()
defineEmits<{ replay: [] }>()
function chosen(mode: DirectChoice) {
  if (mode === 'clear') return s.method === 'off'
  return s.method === 'B' && s.profileView === 'final' && s.directMode === mode
}
</script>
<template>
  <div class="direct-bar carbon-box" role="group" aria-label="Cloud treatment">
    <button
      v-for="(name, id) in directChoices"
      :key="id"
      class="carbon-button"
      :aria-pressed="chosen(id)"
      @click="chooseDirect(s, id)"
    >
      {{ name }}
    </button>
    <button
      v-if="crossing"
      :disabled="replaying"
      class="carbon-button play-crossing"
      @click="$emit('replay')"
    >
      <RotateCcw aria-hidden="true" /> Replay crossing
    </button>
  </div>
</template>
<style scoped>
.direct-bar {
  grid-column: 1 / -1;
  justify-self: start;
  display: flex;
  gap: 2px;
  padding: 4px;
}
.direct-bar button {
  font-size: 13px;
  white-space: nowrap;
  padding-inline: 9px;
}
.direct-bar button[aria-pressed='true'] {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.direct-bar .play-crossing {
  margin-left: 3px;
  background: var(--carbon-field);
  gap: 5px;
}
.direct-bar .play-crossing:enabled:hover {
  background: var(--carbon-hover);
}
@media (max-width: 940px) {
  .direct-bar {
    justify-self: center;
  }
}
@media (max-width: 380px) {
  .direct-bar button {
    padding-inline: 6px;
    font-size: 12px;
    min-width: 44px;
  }
  .direct-bar .play-crossing svg {
    display: none;
  }
}
</style>

<style>
/* Leave the crossing and divider handle exposed on a short screen.
   The earlier viewers keep their original second-row layout. */
@media (min-width: 531px) and (max-width: 900px) and (max-height: 450px) {
  .wx-lighting .study-top:has(.direct-bar) {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .wx-lighting .study-top:has(.direct-bar) .techniques {
    grid-area: 2 / 2;
    justify-self: end;
  }
  .wx-lighting .study-top .direct-bar {
    grid-area: 2 / 1;
    justify-self: start;
  }
}
@media (min-width: 531px) and (max-width: 680px) and (max-height: 450px) {
  .wx-lighting .study-top:has(.direct-bar) .techniques .lighting-view {
    min-width: 0;
    width: 74px;
    justify-content: center;
  }
  .wx-lighting .study-top .direct-bar button {
    font-size: 12px;
    padding-inline: 4px;
  }
  .wx-lighting .study-top .direct-bar .play-crossing svg {
    display: none;
  }
}
</style>
