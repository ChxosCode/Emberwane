<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { cloudQualityLabels, useCloudQuality } from '../observer/cloudQuality'

const quality = useCloudQuality()
const field = useTemplateRef('field')

function change(event: Event) {
  const control = event.target as HTMLSelectElement
  quality.choose(control.value)
  // A rejected draw can leave the reactive value unchanged. Restore the
  // native control immediately, including for keyboard selection.
  control.value = quality.value
}
function retry() {
  if (quality.unavailable) quality.choose(quality.unavailable)
  field.value?.focus()
}
</script>

<template>
  <div class="cloud-quality">
    <label>
      Cloud quality
      <select
        id="cloud-quality"
        ref="field"
        class="ui-field"
        :value="quality.value"
        aria-describedby="cloud-quality-note"
        @change="change"
      >
        <option v-for="(label, value) in cloudQualityLabels" :key="value" :value="value">
          {{ label }}
        </option>
      </select>
    </label>
    <small id="cloud-quality-note">Display only. Weather and measurements stay the same.</small>
    <div role="status" aria-live="polite">
      <small v-if="quality.localOnly">Storage unavailable. This choice applies in this tab.</small>
      <template v-if="quality.unavailable">
        <small class="warning"
          >{{ cloudQualityLabels[quality.unavailable] }} unavailable. Using
          {{ cloudQualityLabels[quality.value] }}.</small
        >
        <button type="button" class="carbon-button" @click="retry">Retry cloud quality</button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.cloud-quality {
  padding-block: var(--space-2);
  border-bottom: 1px solid var(--carbon-line);
}
label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-2);
}
select {
  width: min(100%, 10em);
  height: var(--carbon-row);
  padding-block: 0;
  min-height: var(--carbon-row);
}
small {
  display: block;
  margin-top: var(--space-1);
  color: var(--carbon-soft);
  line-height: 1.4;
  font-size: var(--size-note);
}
.warning {
  color: var(--carbon-warning);
}
</style>
