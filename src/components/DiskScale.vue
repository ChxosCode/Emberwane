<script setup lang="ts">
import { useDiskPreference } from '../observer/diskPreference'

const scale = useDiskPreference()
</script>

<template>
  <div id="disk-scale">
    <span id="disk-scale-label">Sun and Moon scale</span>
    <div class="ui-segments" role="group" aria-labelledby="disk-scale-label">
      <button
        type="button"
        :aria-pressed="scale.value === 'astronomical'"
        aria-description="Keep true angular sizes and separations."
        @click="scale.choose('astronomical')"
      >
        Astronomical
      </button>
      <button
        type="button"
        :aria-pressed="scale.value === 'enhanced'"
        aria-description="Enlarge the Sun and Moon in wide views. Lighting and measurements stay the same."
        @click="scale.choose('enhanced')"
      >
        Enhanced
      </button>
    </div>
    <small
      >Enhanced enlarges the disks in wide views. Lighting and measurements stay the same.</small
    >
    <div role="status">
      <small v-if="scale.localOnly">Storage unavailable. This choice applies in this tab.</small>
    </div>
  </div>
</template>

<style scoped>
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
