<script setup lang="ts">
import { Cloud, Waves } from '@lucide/vue'

defineProps<{
  layer: 'Clouds' | 'Aurora'
  enabled: boolean
  disabled?: boolean
  preview?: boolean
  modified?: boolean
}>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <div class="layer-header">
    <div class="layer-actions">
      <button
        type="button"
        class="entries layer-toggle"
        :aria-label="layer"
        :aria-pressed="enabled"
        :disabled="disabled"
        :data-cloud-start="layer === 'Clouds' && !enabled ? '' : undefined"
        @click="$emit('toggle')"
      >
        <component :is="layer === 'Clouds' ? Cloud : Waves" :size="17" aria-hidden="true" />
        {{ layer }}
        <i aria-hidden="true"></i>
        <small>{{ enabled ? 'On' : 'Off' }}</small>
      </button>
      <slot name="action" />
    </div>
    <label v-if="!disabled" class="layer-preset">
      <span
        >Preset<span v-if="modified"> · Modified</span>
        <small>{{ preview ? 'Preview' : 'Applies live' }}</small>
      </span>
      <slot />
    </label>
  </div>
</template>

<style scoped>
.layer-header {
  display: grid;
  min-width: 0;
  gap: 5px;
  container-type: inline-size;
}
.layer-actions,
.layer-actions .layer-toggle {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.layer-actions .layer-toggle {
  font-weight: 560;
  width: auto;
  min-height: var(--carbon-row);
}
.layer-actions .layer-toggle i {
  margin-inline-start: 3px;
}
.layer-actions :slotted(button) {
  padding-inline: 5px;
  color: var(--carbon-soft);
  font-size: 13px;
}
.layer-preset {
  display: grid;
  gap: 8px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
  align-items: center;
  min-height: var(--carbon-row);
}
.layer-preset :slotted(select) {
  width: 100%;
  min-width: 0;
  min-height: var(--carbon-row);
}
small {
  color: var(--carbon-soft);
  font-weight: 400;
  display: block;
  font-size: 13px;
}
@container (max-width: 302px) {
  .layer-actions :deep(svg) {
    display: none;
  }
}
@container (width < 17em) {
  .layer-preset {
    grid-template-columns: 1fr;
    gap: 4px;
  }
  .layer-preset small {
    float: right;
  }
}
</style>
