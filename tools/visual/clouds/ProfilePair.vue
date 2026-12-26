<script setup lang="ts">
import { ArrowLeftRight, ChevronDown, Pin } from '@lucide/vue'
import { profileSettings } from './profiles'
import { sides, useProfileReview, viewerProfiles } from './profileReview'
import type { Settings } from './weather'

const { settings: s } = defineProps<{ settings: Settings }>()
const { session, label, swap } = useProfileReview()
</script>

<template>
  <template v-for="(side, i) in sides.slice(0, s.split ? 2 : 1)" :key="side">
    <button v-if="i" class="carbon-icon" aria-label="Swap sides" title="Swap sides" @click="swap">
      <ArrowLeftRight />
    </button>
    <div v-if="session.blind" class="side lighting-view blind-side">
      <b>{{ label(side) }}<small>Blind</small></b>
    </div>
    <label v-else class="side ui-focus lighting-view">
      <b
        >{{ label(side).split(' ')[0] }}<small>{{ profileSettings[s[side]].width }} px</small></b
      >
      <Pin v-if="session.pinned === side" aria-hidden="true" />
      <ChevronDown v-else />
      <select
        :aria-label="s.split ? (i === 0 ? 'Left rendering' : 'Right rendering') : 'Rendering'"
        :aria-description="
          session.pinned === side ? 'Pinned. Change under Adjust, Compare.' : undefined
        "
        :disabled="session.pinned === side"
        v-model="s[side]"
      >
        <option v-for="(name, id) in viewerProfiles" :key="id" :value="id">{{ name }}</option>
      </select>
    </label>
  </template>
  <button
    v-if="session.blind && !s.split"
    class="carbon-button"
    aria-label="Swap sides"
    @click="swap"
  >
    <ArrowLeftRight /> Show {{ label('profileRight') }}
  </button>
</template>
<style scoped>
.wx .techniques .side.blind-side {
  justify-content: center;
  text-align: center;
}
.wx .techniques .side select:disabled {
  cursor: default;
}
</style>
