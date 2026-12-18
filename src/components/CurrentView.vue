<script setup lang="ts">
import { computed, ref } from 'vue'
import { RefreshCw } from '@lucide/vue'
import type { ViewSnapshot } from '../observer/readingSummary'
import ReadingValue from './ReadingValue.vue'

const props = defineProps<{ snapshot: ViewSnapshot }>()
const emit = defineEmits<{ refresh: [] }>()
const revision = ref(0)
const groups = computed(() => [
  ...props.snapshot.sections,
  { title: 'Observation details', summary: '', rows: props.snapshot.context },
])
function refresh() {
  emit('refresh')
  revision.value++
}
</script>

<template>
  <div role="region" class="snapshot" aria-labelledby="current-view">
    <div class="snapshot-head">
      <div>
        {{ revision ? 'Updated' : 'Captured' }} <span class="ui-number">{{ snapshot.stamp }}</span>
      </div>
      <button type="button" class="ui-button" @click="refresh">
        <RefreshCw :size="14" aria-hidden="true" />Refresh
      </button>
      <span class="ui-sr-only" aria-live="polite" aria-atomic="true">
        <span v-if="revision" :key="revision">Snapshot refreshed.</span>
      </span>
    </div>
    <p v-if="snapshot.status" class="status">{{ snapshot.status }}</p>
    <div v-for="group in groups" :key="group.title" class="group">
      <h3>{{ group.title }}</h3>
      <p v-if="group.summary"><ReadingValue :text="group.summary" /></p>
      <dl v-if="group.rows.length">
        <template v-for="[name, value] in group.rows" :key="name">
          <dt>{{ name }}</dt>
          <dd><ReadingValue :text="value" /></dd>
        </template>
      </dl>
    </div>
  </div>
</template>

<style scoped>
.snapshot {
  user-select: text;
  overflow-wrap: anywhere;
  overflow-anchor: none;
  font-size: var(--size-body);
  line-height: 1.4;
}
.snapshot-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  color: var(--secondary);
  font-size: var(--size-note);
}
.snapshot-head span.ui-number {
  display: block;
  text-wrap: balance;
}
.snapshot-head button {
  flex: none;
  min-height: var(--target);
}
.group {
  padding-block: var(--space-3);
}
.group + .group {
  border-top: 1px solid var(--line);
}
h3 {
  margin: 0;
  font-size: var(--size-section);
  color: var(--mint);
}
p {
  margin: var(--space-1) 0 0;
}
.status {
  color: var(--action-hover);
}
dl {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: var(--space-2);
  margin: var(--space-2) 0 0;
}
dt {
  color: var(--secondary);
}
dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
</style>
