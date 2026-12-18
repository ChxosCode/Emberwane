<script setup lang="ts" generic="T">
import { computed } from 'vue'

const { kind, choices } = defineProps<{
  kind: 'entry' | 'candidate'
  choices: readonly { id: string; utcMs: number; detail: string; value: T }[]
}>()
const emit = defineEmits<{ inspect: [value: T] }>()
const selectedId = defineModel<string>({ required: true })
// Bind to an event ID, never a row index. The minute or filter can change
// between choosing a time and pressing Inspect.
const choice = computed(() => choices.find((item) => item.id === selectedId.value))
</script>

<template>
  <div class="picker" v-if="choices.length">
    <select
      class="ui-field"
      :aria-label="kind === 'entry' ? 'Local entry by UTC' : 'Candidate by best contrast UTC'"
      :aria-description="
        kind === 'entry'
          ? 'Times are atmospheric crossings. Each value is the entry mass.'
          : 'Times are best contrast. Path chance assumes you watch the best part of the trajectory. Seen indicates a detection in the fixed reference field.'
      "
      :value="choice?.id ?? ''"
      @change="selectedId = ($event.target as HTMLSelectElement).value"
    >
      <option disabled value="">
        {{ kind === 'entry' ? 'Entry time' : 'Best contrast' }} · UTC
      </option>
      <option v-for="item in choices" :key="item.id" :value="item.id">
        {{ new Date(item.utcMs).toISOString().slice(11, 23) }} · {{ item.detail }}
      </option>
    </select>
    <button
      class="ui-button"
      :disabled="!choice"
      :aria-label="'Inspect chosen ' + kind"
      @click="choice && emit('inspect', choice.value)"
    >
      Inspect
    </button>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: stretch;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
.picker select {
  font-size: var(--size-note);
  padding-inline: var(--space-1);
}
.picker button {
  color: var(--mint);
}
</style>
