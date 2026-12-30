<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { civil, displayDate, inRange, type WallResolution } from '../exploration/civil'

const props = defineProps<{ resolution: WallResolution; zone: string; choice: number | null }>()
defineEmits<{ select: [at: number] }>()
const gap = computed(() => props.resolution.kind === 'gap')
const options = computed(() => {
  const r = props.resolution
  const times =
    r.kind === 'gap'
      ? [r.before, r.after]
      : r.kind === 'valid' && r.instants.length > 1
        ? r.instants
        : []
  return times.map((at) => ({ at, reading: civil(at, props.zone) }))
})
</script>

<template>
  <div v-if="options.length" class="choices">
    <p role="status">
      {{
        gap
          ? 'This time is skipped by a clock change. Choose a nearby time.'
          : 'The clock repeats this time. Choose an occurrence.'
      }}
    </p>
    <div class="options">
      <button
        v-for="({ at, reading }, index) in options"
        :key="at"
        class="carbon-button"
        :aria-pressed="choice === at"
        :disabled="!inRange(at)"
        @click="$emit('select', at)"
      >
        <Check v-if="choice === at" :size="14" aria-hidden="true" />
        <span v-if="gap">{{ displayDate(reading.date) }} · {{ reading.clock }}</span>
        <span v-else>{{ index === 0 ? 'First' : 'Second' }} · {{ reading.offset }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.choices {
  font-size: 13px;
  color: var(--carbon-warning);
}
.options {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 6px;
}
.options button {
  flex: auto;
  background: var(--carbon-field);
  font-size: 13px;
}
.options button[aria-pressed='true'] {
  background: var(--carbon-selected);
  --state-mark: none;
}
</style>
