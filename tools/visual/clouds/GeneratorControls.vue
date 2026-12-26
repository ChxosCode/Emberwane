<script setup lang="ts">
import { ArrowLeftRight, ChevronDown, Lock } from '@lucide/vue'
import { generators, swapModels } from './morphology'
import type { Settings } from './weather'
defineProps<{ settings: Settings; names: Partial<Record<Settings['method'], string>> }>()
const sides = ['left', 'right'] as const
</script>
<template>
  <template v-for="side in settings.split ? sides : sides.slice(0, 1)" :key="side">
    <button
      v-if="side === 'right'"
      class="carbon-icon"
      aria-label="Swap sides"
      title="Swap sides"
      @click="swapModels(settings)"
    >
      <ArrowLeftRight />
    </button>
    <label class="side ui-focus generator">
      <Lock v-if="side === settings.frozen?.side" aria-hidden="true" />
      <b>{{ generators[settings[side]] }}</b><ChevronDown />
      <select
        :aria-label="
          !settings.split ? 'Generator' : side === 'left' ? 'Left generator' : 'Right generator'
        "
        :aria-description="
          side === settings.frozen?.side ? 'Structural settings frozen' : undefined
        "
        v-model="settings[side]"
      >
        <option v-for="(name, id) in generators" :value="id" :key="id">{{ name }}</option>
      </select>
    </label>
  </template>
  <label class="side ui-focus cloud-display">
    <b>{{ names[settings.method] }}</b><ChevronDown />
    <select aria-label="Cloud display" v-model="settings.method">
      <option v-for="(label, id) in names" :key="id" :value="id">{{ label }}</option>
    </select>
  </label>
</template>
