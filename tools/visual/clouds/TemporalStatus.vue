<script setup lang="ts">
import { lightingStats as stats } from './lightingStats'
import { labels } from './temporal'
import type { Settings } from './weather'

const { settings: s } = defineProps<{ settings: Settings }>()
</script>

<template>
  <dl v-if="stats" class="ui-readings model-readings">
    <template
      v-for="(profile, i) in [s.temporalLeft, s.temporalRight].slice(0, s.split ? 2 : 1)"
      :key="i"
    >
      <dt>{{ s.split ? (i === 0 ? 'Left · ' : 'Right · ') : '' }}{{ labels[profile] }}</dt>
      <dd>
        {{ stats.historyStatus[i] ?? 'Fresh' }}{{ stats.historyUsed[i] ? ' · eligible' : '' }}
      </dd>
    </template>
    <dt>History storage</dt>
    <dd>{{ stats.historyBytes ? (stats.historyBytes / 1048576).toFixed(2) + ' MiB' : 'Off' }}</dd>
  </dl>
</template>
