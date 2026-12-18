<script setup lang="ts">
import { watch } from 'vue'
import { useFeedback } from '../observer/workProtection'

const props = defineProps<{ utcMs: number; editing: boolean }>()
const { feedback, notify, clearFeedback } = useFeedback()
let destination = 0
function moved(utcMs: number, text: string) {
  destination = utcMs
  notify(text)
}
// Do not leave the cue beside a different time or announce playback ticks.
watch(
  () => feedback.value && (props.editing || props.utcMs !== destination),
  (stale) => {
    if (stale) clearFeedback()
  },
)
defineExpose({ moved, clearFeedback })
</script>

<template>
  <span class="age" :class="{ jumped: feedback }">
    <small>From flight end</small>
    <slot />
    <small class="jump" role="status">{{ feedback }}</small>
  </span>
</template>

<style scoped>
.age {
  display: grid;
  position: relative;
  justify-items: end;
  line-height: 1.08;
}
.age small {
  color: var(--muted);
  font-size: var(--size-axis);
}
/* Fit the cue within the range controls' existing height, leaving the
   chart and sky projection in place. */
.jumped {
  translate: 0 -6px;
}
.age .jump {
  position: absolute;
  top: 100%;
  color: var(--mint);
  white-space: nowrap;
}
</style>
