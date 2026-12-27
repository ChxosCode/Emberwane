<script setup lang="ts">
import GraphTools from './GraphTools.vue'
import { useGraphVisit } from '../observer/graphVisit'
import { computed } from 'vue'
import {
  ArrowDownLeft,
  ArrowUpRight,
  PanelBottomOpen,
  Minimize2,
  Minus,
  Plus,
  X,
} from '@lucide/vue'
import { toggleDock, toggleGraphSize, type FlightLayout } from '../observer/flightLayout'
const graph = useGraphVisit()
const { display } = defineProps<{ display: FlightLayout }>()
defineEmits<{ hide: [] }>()
const large = computed(() => display.graphSize === 'large')
const tiny = computed(() => display.graphSize === 'tiny')
const dock = computed(() =>
  display.detached ? 'Attach graph' : large.value ? 'Keep detached graph' : 'Detach graph',
)
const expand = computed(() => (large.value ? 'Restore graph size' : 'Expand timeline'))
const reduce = computed(() => (tiny.value ? 'Restore timeline' : 'Minimize timeline'))
</script>
<template>
  <div class="study-plot-actions" v-if="!graph.visiting">
    <GraphTools />
    <button type="button" :title="dock" :aria-label="dock" @click="toggleDock(display)">
      <component :is="display.detached ? ArrowDownLeft : ArrowUpRight" />
    </button>
    <button
      class="plot-size"
      type="button"
      :title="reduce"
      :aria-label="reduce"
      @click="toggleGraphSize(display, 'tiny')"
    >
      <component :is="tiny ? Plus : Minus" />
    </button>
    <button
      class="plot-size"
      type="button"
      :title="expand"
      :aria-label="expand"
      @click="toggleGraphSize(display, 'large')"
    >
      <component :is="large ? Minimize2 : PanelBottomOpen" />
    </button>
    <button type="button" title="Close graph" aria-label="Close graph" @click="$emit('hide')">
      <X />
    </button>
  </div>
</template>
