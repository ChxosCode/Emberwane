<script setup lang="ts">
import { ScanSearch, ArrowRight, Telescope } from '@lucide/vue'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import { useFirstMeteor } from '../observer/firstMeteor'

const emit = defineEmits<{ leave: [] }>()
const rail = useCarbonWorkspace()
const { route, example, practice, activity } = useFirstMeteor()

function leave() {
  emit('leave')
}
function start() {
  const { inspect, search } = route.value
  rail.protectDrafts(() => {
    if (!inspect && !search) return practice(leave)
    leave()
    if (inspect) inspect()
    else activity()
  })
}
</script>
<template>
  <div class="first-meteor" role="group" aria-label="First authored meteor">
    <strong>No authored meteors yet</strong>
    <p>In Flight, edit a trial in <b>Experiment</b>, then choose <b>Apply to sky</b>.</p>
    <p v-if="example">Edits apply to this example only. Save it separately to keep them.</p>
    <p v-if="route.reason">{{ route.reason }}</p>
    <button type="button" class="carbon-button" @click="start">
      <ScanSearch v-if="route.inspect" :size="16" aria-hidden="true" />
      <ArrowRight v-else-if="route.search" :size="16" aria-hidden="true" />
      <Telescope v-else :size="16" aria-hidden="true" />
      {{ route.label ?? (route.search ? 'Meteor activity' : 'Try a temporary example') }}
    </button>
    <p v-if="route.search">Choose <b>Find a meteor</b> there to search beyond this minute.</p>
    <p v-else-if="!route.inspect">Practice on a Geminid in a separate sky.</p>
  </div>
</template>
<style scoped>
.first-meteor {
  display: grid;
  gap: 6px;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--carbon-soft);
  font-size: 13px;
  line-height: 1.4;
}
.first-meteor p {
  font-size: inherit;
  margin: 0;
}
.first-meteor b,
.first-meteor strong {
  color: var(--carbon-text);
  font-weight: 550;
}
.first-meteor button {
  background: var(--carbon-field);
  color: var(--carbon-text);
  min-height: var(--carbon-row);
  justify-self: start;
  justify-content: flex-start;
  text-align: left;
  gap: 7px;
  padding: 6px 10px;
  white-space: normal;
  font-size: 13px;
}
.first-meteor button:hover {
  background: var(--carbon-hover);
}
.first-meteor button svg {
  flex: none;
}
</style>
