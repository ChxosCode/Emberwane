<script setup lang="ts">
import { ArrowLeft, ChevronDown, ChevronUp } from '@lucide/vue'
import { useGraphVisit } from '../observer/graphVisit'
import GraphTools from './GraphTools.vue'
import '../styles/graphVisit.css'

defineProps<{ label: string; value: string; notice?: string }>()
const graph = useGraphVisit()
</script>
<template>
  <div v-if="graph.visiting" class="visit-bar">
    <div v-if="graph.expanded" class="graph-adjustment">
      <slot />
    </div>
    <div class="visit-actions">
      <button
        type="button"
        data-resize-editor
        data-graph-return
        :aria-label="graph.folded ? 'Return to folded view' : 'Back to editor'"
        @click="graph.leave()"
      >
        <ArrowLeft aria-hidden="true" :size="16" />{{ graph.folded ? 'Folded view' : 'Editor' }}
      </button>
      <button
        type="button"
        data-resize-editor
        data-adjust-graph
        :aria-expanded="graph.expanded"
        @click="graph.adjust"
      >
        <span>
          <strong>{{ graph.expanded ? 'Hide ' + label.toLowerCase() : label }}</strong>
          <span class="ui-number" v-if="!graph.expanded">{{ value }}</span>
          <small v-if="notice">{{ notice }}</small>
        </span>
        <component :is="graph.expanded ? ChevronDown : ChevronUp" :size="14" aria-hidden="true" />
      </button>
      <GraphTools />
    </div>
  </div>
</template>
