<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import type { Settings } from './weather'
import { lightingStats as stats } from './lightingStats'
import {
  chooseFilter,
  filterDetail,
  filters,
  swapReconstruction,
  type Filter,
} from './reconstruction'

const { settings: s } = defineProps<{ settings: Settings }>()
const sides = ['filterLeft', 'filterRight'] as const
const format = computed(() => stats.value?.diffuseFormat ?? 'Off')
const choice = (event: Event) => (event.target as HTMLSelectElement).value as Filter
</script>
<template>
  <label class="side ui-focus lighting-view cloud-display">
    <b
      >{{ s.precision === 'byte' ? '8-bit' : 'Auto' }}<small>{{ format }}</small></b
    >
    <ChevronDown />
    <select
      aria-label="Cloud precision"
      :aria-description="'Cloud texture · ' + format"
      v-model="s.precision"
    >
      <option value="auto">Auto · {{ stats?.floatSupported ? 'Floating point' : '8-bit' }}</option>
      <option value="byte">8-bit · Force cloud texture</option>
    </select>
  </label>
  <template v-for="(side, i) in sides.slice(0, s.split ? 2 : 1)" :key="side">
    <button
      v-if="i === 1"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapReconstruction(s)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus lighting-view">
      <b>
        {{ filters[s[side]] }}
        <small>{{ stats?.targets ? filterDetail(s[side], format === 'RGBA16F') : 'Off' }}</small>
      </b>
      <ChevronDown />
      <select
        :aria-label="
          s.split ? (i === 0 ? 'Left reconstruction' : 'Right reconstruction') : 'Reconstruction'
        "
        :value="s[side]"
        @change="chooseFilter(s, side, choice($event))"
      >
        <option value="encoded">Existing · Blend encoded light</option>
        <option value="linear">Linear · Blend light values</option>
      </select>
    </label>
  </template>
</template>
