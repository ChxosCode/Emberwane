<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import type { Settings } from './weather'
import {
  atmospheres,
  comparisonModes,
  lightingPair,
  lights,
  renderingLabel,
  swapLighting,
  type LightingView,
} from './lighting'

const { settings: s } = defineProps<{ settings: Settings }>()
const pair = computed(() => lightingPair(s))
const allLights = Object.keys(lights) as LightingView['light'][]
const allAir = Object.keys(atmospheres) as LightingView['air'][]
const choices = computed(() => {
  if (s.compare === 'illumination')
    return allLights.map((light) => ({ id: light, name: lights[light], value: { light } }))
  if (s.compare === 'atmosphere')
    return allAir.map((air) => ({ id: air, name: atmospheres[air], value: { air } }))
  return allLights.flatMap((light) =>
    allAir.map((air) => ({
      id: light + ':' + air,
      name: renderingLabel({ light, air }),
      value: { light, air },
    })),
  )
})
function selected(view: LightingView) {
  if (s.compare === 'illumination') return view.light
  if (s.compare === 'atmosphere') return view.air
  return view.light + ':' + view.air
}
function change(i: number, event: Event) {
  const id = (event.target as HTMLSelectElement).value
  const choice = choices.value.find((c) => c.id === id)
  const side = i === 0 ? 'lightingLeft' : 'lightingRight'
  if (choice) s[side] = { ...s[side], ...choice.value }
}
</script>
<template>
  <label class="side ui-focus cloud-display">
    <b>{{ comparisonModes[s.compare] }}</b><ChevronDown />
    <select aria-label="Comparison mode" v-model="s.compare">
      <option v-for="(name, key) in comparisonModes" :value="key" :key="key">{{ name }}</option>
    </select>
  </label>
  <template v-for="(view, i) in pair.slice(0, s.split ? 2 : 1)" :key="i">
    <button
      v-if="i === 1"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapLighting(s)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus lighting-view">
      <b v-if="s.compare === 'atmosphere'">
        {{ atmospheres[view.air] }}
        <small>{{ lights[view.light] }}</small>
      </b>
      <b v-else>
        {{ lights[view.light] }}
        <small>{{ atmospheres[view.air] }}</small>
      </b>
      <ChevronDown />
      <select
        :aria-label="s.split ? (i === 0 ? 'Left rendering' : 'Right rendering') : 'Rendering'"
        :aria-description="renderingLabel(view)"
        :value="selected(view)"
        @change="change(i, $event)"
      >
        <option v-for="c in choices" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </label>
  </template>
</template>
