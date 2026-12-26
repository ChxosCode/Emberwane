<script setup lang="ts">
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import { patterns, samplers, swapSampling } from './adaptive'
import type { Settings } from './weather'

const { settings: s } = defineProps<{ settings: Settings }>()
const sides = [
  { sampler: 'marchLeft', pattern: 'patternLeft', label: 'Left sampler' },
  { sampler: 'marchRight', pattern: 'patternRight', label: 'Right sampler' },
] as const
</script>

<template>
  <template
    v-for="({ sampler, pattern, label }, i) in sides.slice(0, s.split ? 2 : 1)"
    :key="sampler"
  >
    <button
      v-if="i"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapSampling(s)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus lighting-view">
      <b
        >{{ samplers[s[sampler]] }}<small>{{ patterns[s[pattern]] }}</small></b
      >
      <ChevronDown />
      <select
        :aria-label="s.split ? label : 'Sampler'"
        :aria-description="patterns[s[pattern]] + ' pattern'"
        v-model="s[sampler]"
      >
        <option v-for="(name, id) in samplers" :key="id" :value="id">{{ name }}</option>
      </select>
    </label>
  </template>
</template>
