<script setup lang="ts">
import { ArrowLeftRight, ChevronDown } from '@lucide/vue'
import { treatments, chooseTreatment, type Treatment } from './interaction'
import type { Settings } from './weather'
const { s } = defineProps<{ s: Settings }>()
function change(e: Event, right: boolean) {
  chooseTreatment(s, (e.target as HTMLSelectElement).value as Treatment, right)
}
</script>
<template>
  <template v-if="s.artSplit">
    <template v-for="(key, i) in ['treatment', 'treatmentOther'] as const" :key="key">
      <button
        v-if="i"
        class="carbon-icon"
        aria-label="Swap treatments"
        title="Swap treatments"
        @click="chooseTreatment(s, s.treatmentOther)"
      >
        <ArrowLeftRight />
      </button>
      <label class="side ui-focus lighting-view">
        <b
          >{{ treatments[s[key]] }}<small>{{ i ? 'Right' : 'Left' }}</small></b
        ><ChevronDown />
        <select
          :aria-label="i ? 'Right treatment' : 'Left treatment'"
          :value="s[key]"
          @change="change($event, !!i)"
        >
          <option v-for="(name, id) in treatments" :key="id" :value="id">{{ name }}</option>
        </select>
      </label>
    </template>
  </template>
  <template v-else>
    <button
      v-for="(name, id) in treatments"
      :key="id"
      class="carbon-button"
      :aria-pressed="s.treatment === id"
      @click="chooseTreatment(s, id)"
    >
      {{ name }}
    </button>
  </template>
</template>
