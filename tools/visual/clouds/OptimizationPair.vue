<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import type { OptimizationChoice } from '../../../src/renderer/clouds/optimization'
import type { Settings } from './weather'
import {
  candidate,
  control,
  modes,
  names,
  optimizationLabel,
  optimizationPair,
  swapOptimization,
} from './optimization'

const { settings: s } = defineProps<{ settings: Settings }>()
const pair = computed(() => optimizationPair(s))
type Option = { id: string; title: string; detail: string; value: Partial<OptimizationChoice> }
// Keep Combined's toolbar short. The Compare panel can edit any one field.
const presets: Option[] = [
  { id: 'control', title: 'Control', detail: 'Analytical', value: control },
  { id: 'candidate', title: 'Candidate', detail: 'Optimized', value: candidate },
  {
    id: 'adaptive',
    title: 'Adaptive',
    detail: 'Phase B',
    value: { ...control, light: 'adaptive' },
  },
  {
    id: 'refined',
    title: 'Refined',
    detail: 'Phase B',
    value: { ...control, light: 'refined' },
  },
  {
    id: 'midpoint',
    title: 'Midpoint',
    detail: 'Analytical',
    value: { ...control, placement: 'midpoint' },
  },
]
const choices = computed<Option[]>(() => {
  const left = s.optLeft
  switch (s.optMode) {
    case 'combined':
      return presets
    case 'sampling':
      return (Object.keys(names.sampler) as OptimizationChoice['sampler'][]).flatMap((sampler) =>
        (Object.keys(names.placement) as OptimizationChoice['placement'][]).map((placement) => ({
          id: sampler + ':' + placement,
          title: names.sampler[sampler],
          detail: names.placement[placement],
          value: { sampler, placement },
        })),
      )
    case 'illumination':
      return Object.entries(names.light).map(([id, title]) => ({
        id,
        title,
        detail: names.air[left.air],
        value: { light: id as OptimizationChoice['light'] },
      }))
    case 'atmosphere':
      return Object.entries(names.air).map(([id, title]) => ({
        id,
        title,
        detail: names.light[left.light],
        value: { air: id as OptimizationChoice['air'] },
      }))
    case 'highlights':
      return Object.entries(names.highlight).map(([id, title]) => ({
        id,
        title,
        detail: names.air[left.air],
        value: { highlight: id as OptimizationChoice['highlight'] },
      }))
  }
})
const sides = computed(() =>
  pair.value.slice(0, s.split ? 2 : 1).map((view) => ({
    label: optimizationLabel(view),
    selected: choices.value.find(({ value }) =>
      Object.entries(value).every(([k, v]) => view[k as keyof OptimizationChoice] === v),
    ),
  })),
)
function change(i: number, event: Event) {
  const id = (event.target as HTMLSelectElement).value
  const chosen = choices.value.find((item) => item.id === id)
  const side = i === 0 ? 'optLeft' : 'optRight'
  if (chosen) s[side] = { ...s[side], ...chosen.value }
}
</script>
<template>
  <label class="side ui-focus cloud-display">
    <b>{{ modes[s.optMode] }}</b><ChevronDown />
    <select aria-label="Comparison mode" v-model="s.optMode">
      <option v-for="(name, key) in modes" :value="key" :key="key">{{ name }}</option>
    </select>
  </label>
  <template v-for="({ label, selected }, i) in sides" :key="i">
    <button
      v-if="i"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapOptimization(s)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus lighting-view" :title="label">
      <b
        >{{ selected?.title ?? 'Custom' }}
        <small>{{ selected?.detail ?? 'Compare' }}</small>
      </b>
      <ChevronDown />
      <select
        :aria-label="s.split ? (i === 0 ? 'Left rendering' : 'Right rendering') : 'Rendering'"
        :aria-description="label"
        :value="selected?.id ?? ''"
        @change="change(i, $event)"
      >
        <option v-if="!selected" value="" disabled>Custom · {{ label }}</option>
        <option v-for="c in choices" :key="c.id" :value="c.id">
          {{ c.title }} · {{ c.detail }}
        </option>
      </select>
    </label>
  </template>
</template>
