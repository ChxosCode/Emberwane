<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import type { SpatialChoice } from '../../../src/renderer/clouds/spatial'
import type { Settings } from './weather'
import { candidate, control, modes, names, spatialLabel, spatialPair, swapSpatial } from './spatial'

const { settings: s } = defineProps<{ settings: Settings }>()
type Option = { id: string; title: string; value: Partial<SpatialChoice> }
const presets: Option[] = [
  { id: 'control', title: 'Control', value: control },
  { id: 'candidate', title: 'Candidate', value: candidate },
  { id: 'midpoint', title: 'Midpoint', value: { ...control, pattern: 'midpoint' } },
  { id: 'edge', title: 'Edge-aware', value: { ...candidate, filter: 'edge' } },
  { id: 'refine', title: 'Refine', value: { ...candidate, filter: 'refine' } },
]
const primary = {
  placement: 'pattern',
  reconstruction: 'filter',
  resolution: 'width',
  glow: 'glow',
} as const
const choices = computed<Option[]>(() => {
  if (s.spatialMode === 'combined') return presets
  const key = primary[s.spatialMode]
  const values = Object.entries(names[key]).map(([id, title]) => ({
    id,
    title,
    value: { [key]: key === 'width' ? Number(id) : id },
  }))
  return key === 'width' ? values.reverse() : values
})
function detail(view: SpatialChoice) {
  if (s.spatialMode === 'placement')
    return view.pattern === 'midpoint' ? 'Centered' : view.jitter + '% jitter'
  if (s.spatialMode === 'resolution') return names.footprint[view.footprint]
  if (s.spatialMode === 'reconstruction')
    return view.filter === 'linear' ? names.footprint[view.footprint] : view.strength + '% strength'
  if (s.spatialMode === 'glow') return 'Sun'
  return view.width + ' px'
}
const sides = computed(() =>
  spatialPair(s)
    .slice(0, s.split ? 2 : 1)
    .map((view) => ({
      label: spatialLabel(view),
      detail: detail(view),
      selected: choices.value.find(({ value }) =>
        Object.entries(value).every(([k, v]) => view[k as keyof SpatialChoice] === v),
      ),
    })),
)
function change(i: number, e: Event) {
  const chosen = choices.value.find((c) => c.id === (e.target as HTMLSelectElement).value)
  const side = i === 0 ? 'spatialLeft' : 'spatialRight'
  if (chosen) s[side] = { ...s[side], ...chosen.value }
}
</script>
<template>
  <label class="side ui-focus cloud-display">
    <b>{{ s.spatialMode === 'reconstruction' ? 'Filter' : modes[s.spatialMode] }}</b><ChevronDown />
    <select aria-label="Comparison mode" v-model="s.spatialMode">
      <option v-for="(name, key) in modes" :key="key" :value="key">{{ name }}</option>
    </select>
  </label>
  <template v-for="({ label, detail, selected }, i) in sides" :key="i">
    <button
      v-if="i"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapSpatial(s)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus lighting-view" :title="label">
      <b
        >{{ selected?.title ?? 'Custom' }}<small>{{ detail }}</small></b
      >
      <ChevronDown />
      <select
        :aria-label="s.split ? (i === 0 ? 'Left rendering' : 'Right rendering') : 'Rendering'"
        :aria-description="label"
        :value="selected?.id ?? ''"
        @change="change(i, $event)"
      >
        <option v-if="!selected" value="" disabled>Custom · {{ label }}</option>
        <option v-for="c in choices" :key="c.id" :value="c.id">
          {{ c.title
          }}{{ s.spatialMode === 'combined' ? ' · ' + spatialLabel(c.value as SpatialChoice) : '' }}
        </option>
      </select>
    </label>
  </template>
</template>
