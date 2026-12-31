<script setup lang="ts">
import { computed } from 'vue'
import { useGuide } from '../../opportunities/guide'
import { layerNames, subjectNotice } from '../../opportunities/layers'
import type { Opportunity } from '../../opportunities/types'

const props = defineProps<{ item: Opportunity }>()
const g = useGuide()
const missing = computed(() => g.missingFor(props.item))
const active = computed(
  () => g.current?.id === props.item.id && g.current.utcMs === props.item.utcMs,
)
</script>

<template>
  <div v-if="missing.length" class="subject-notice">
    <span role="status">{{ subjectNotice(missing) }}</span>
    <button type="button" class="carbon-button" @click="g.enableSubject(item)">
      {{ active ? 'Enable' : 'Visit with' }} {{ layerNames(missing) }}
    </button>
  </div>
</template>
<style scoped>
.subject-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 5px;
  padding: 4px;
  font-size: 13px;
  line-height: 1.25;
  color: var(--carbon-soft);
  overflow-wrap: anywhere;
}
.subject-notice button {
  max-width: 55%;
  flex-shrink: 0;
  white-space: normal;
  min-height: var(--carbon-row);
  padding: 6px 9px;
  color: var(--carbon-text);
  background: var(--carbon-field);
}
</style>
