<script setup lang="ts">
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import { artNames, selectArt, type Art } from './art'
import type { Settings } from './weather'

const { s } = defineProps<{ s: Settings }>()
function change(e: Event, right: boolean) {
  selectArt(s, (e.target as HTMLSelectElement).value as Art, right)
}
</script>
<template>
  <template v-if="s.artSplit">
    <template v-for="(key, i) in ['art', 'artOther'] as const" :key="key">
      <button
        v-if="i"
        class="carbon-icon"
        aria-label="Swap candidates"
        title="Swap candidates"
        @click="selectArt(s, s.artOther)"
      >
        <ArrowLeftRight />
      </button>
      <label class="side ui-focus lighting-view">
        <b
          >{{ artNames[s[key]] }}<small>{{ i ? 'Right' : 'Left' }}</small></b
        >
        <ChevronDown />
        <select
          :aria-label="i ? 'Right candidate' : 'Left candidate'"
          :value="s[key]"
          @change="change($event, !!i)"
        >
          <option v-for="(label, id) in artNames" :key="id" :value="id">{{ label }}</option>
        </select>
      </label>
    </template>
  </template>
  <template v-else>
    <button
      v-for="(label, id) in artNames"
      :key="id"
      class="carbon-button"
      :aria-pressed="s.art === id"
      @click="selectArt(s, id)"
    >
      {{ label }}
    </button>
  </template>
</template>
