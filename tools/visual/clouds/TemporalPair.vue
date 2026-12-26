<script setup lang="ts">
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import { labels, spatialFor, swapTemporal } from './temporal'
import type { Settings } from './weather'

const { settings: s } = defineProps<{ settings: Settings }>()
const sides = ['temporalLeft', 'temporalRight'] as const
</script>

<template>
  <template v-for="(side, i) in sides.slice(0, s.split ? 2 : 1)" :key="side">
    <button
      v-if="i"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapTemporal(s)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus lighting-view">
      <b
        >{{ labels[s[side]] }}<small>{{ spatialFor(s[side]).width }} px</small></b
      >
      <ChevronDown />
      <select
        :aria-label="s.split ? (i === 0 ? 'Left rendering' : 'Right rendering') : 'Rendering'"
        v-model="s[side]"
      >
        <option v-for="(label, id) in labels" :key="id" :value="id">
          {{ label }} · {{ spatialFor(id).width }} px
        </option>
      </select>
    </label>
  </template>
</template>
