<script setup lang="ts">
import { computed } from 'vue'
import { Maximize2, Pin, PinOff } from '@lucide/vue'
import { useGraphVisit } from '../observer/graphVisit'

const graph = useGraphVisit()
const title = computed(() =>
  !graph.display.pinned
    ? 'Pin to playback'
    : graph.pinned || graph.visiting
      ? 'Unpin from playback'
      : 'Pin waiting for room · Unpin from playback',
)
</script>

<template>
  <button
    type="button"
    data-resize-editor
    class="pin-graph"
    aria-label="Pin to playback"
    :aria-pressed="graph.display.pinned"
    :title="title"
    :aria-description="graph.display.pinned && !graph.pinned && !graph.visiting ? title : undefined"
    @click="graph.display.pinned = !graph.display.pinned"
  >
    <component :is="graph.display.pinned ? PinOff : Pin" :size="16" aria-hidden="true" />
  </button>
  <button
    v-if="!graph.visiting"
    type="button"
    data-resize-editor
    data-visit-graph
    title="Visit graph"
    aria-label="Visit graph"
    @click="graph.enter"
  >
    <Maximize2 :size="16" aria-hidden="true" />
  </button>
</template>
