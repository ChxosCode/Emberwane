<script setup lang="ts">
import { Check } from '@lucide/vue'
import { useDiskPreference } from '../observer/diskPreference'

defineProps<{ compact?: boolean; closeUp?: boolean }>()
const scale = useDiskPreference()
const description =
  'Enlarge the Sun and Moon in wide views. Lighting and measurements stay the same.'
</script>

<template>
  <div class="disk-scale" :class="{ compact }" :id="compact ? undefined : 'disk-scale'">
    <span v-if="compact" class="caption" :title="description">{{
      closeUp ? 'Wide view' : 'Disk size'
    }}</span>
    <span v-else>Sun and Moon scale</span>
    <div
      class="ui-segments"
      role="group"
      aria-label="Sun and Moon scale"
      :aria-description="
        closeUp ? 'Applies to wide views. Close-ups always use astronomical scale.' : undefined
      "
    >
      <button
        type="button"
        :aria-pressed="scale.value === 'astronomical'"
        aria-description="Keep true angular sizes and separations."
        @click="scale.choose('astronomical')"
      >
        <Check
          v-if="compact && scale.value === 'astronomical'"
          :size="13"
          aria-hidden="true"
        />Astronomical
      </button>
      <button
        type="button"
        :aria-pressed="scale.value === 'enhanced'"
        :aria-description="description"
        @click="scale.choose('enhanced')"
      >
        <Check v-if="compact && scale.value === 'enhanced'" :size="13" aria-hidden="true" />Enhanced
      </button>
    </div>
    <small v-if="!compact"
      >Enhanced enlarges the disks in wide views. Lighting and measurements stay the same.</small
    >
    <div class="storage" role="status">
      <small v-if="scale.localOnly">Storage unavailable. This choice applies in this tab.</small>
    </div>
  </div>
</template>

<style scoped>
.compact {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  align-items: center;
  font-size: 13px;
  line-height: 1.3;
}
.caption {
  color: var(--carbon-soft);
  white-space: nowrap;
}
.compact .ui-segments {
  flex: 1 1 210px;
  margin: 0;
  gap: 2px;
  padding: 2px;
  border-radius: var(--carbon-radius);
  background: var(--carbon-field);
}
.compact .ui-segments button {
  display: flex;
  flex-basis: 7em;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-height: var(--carbon-row);
  font-size: inherit;
  color: var(--carbon-soft);
  padding: 3px;
  border: 0;
  background: transparent;
  border-radius: 3px;
}
.compact .ui-segments button[aria-pressed='true'] {
  color: var(--carbon-text);
  background: var(--carbon-hover);
}
.compact .ui-segments button[aria-pressed='true']::before {
  content: none;
}
.compact .ui-segments button:hover {
  color: var(--carbon-text);
}
.storage:empty {
  display: none;
}
@media (forced-colors: active) {
  .compact .ui-segments button[aria-pressed='true'] {
    color: HighlightText;
    background: Highlight;
  }
}
#disk-scale {
  padding-block: var(--space-2);
  border-bottom: 1px solid var(--carbon-line);
}
.ui-segments {
  margin-block: var(--space-1);
  flex-wrap: wrap;
}
.ui-segments button {
  flex-basis: 8em;
  min-height: var(--carbon-row);
}
small {
  display: block;
  color: var(--carbon-soft);
  line-height: 1.4;
  font-size: var(--size-note);
}
</style>
