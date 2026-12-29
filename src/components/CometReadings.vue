<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import type { CometDetails } from '../observer/cometTargets'

defineProps<{ readings: CometDetails; expanded: boolean }>()
</script>

<template>
  <div class="comet-readings">
    <slot />
    <div v-show="expanded" id="celestial-details" class="main">
      <p>{{ readings.introduction }}</p>
      <template v-if="readings.visibility.length">
        <h3>Visibility</h3>
        <dl class="ui-readings">
          <template v-for="[name, value] in readings.visibility" :key="name">
            <dt>{{ name }}</dt>
            <dd>{{ value }}</dd>
          </template>
        </dl>
      </template>
    </div>
    <div v-show="expanded" id="comet-sections" class="secondary">
      <template v-for="group in ['position', 'history'] as const" :key="group">
        <details v-if="readings[group].length">
          <summary>
            {{ group === 'position' ? 'Position' : 'History and model' }}
            <ChevronDown :size="15" aria-hidden="true" />
          </summary>
          <dl class="ui-readings">
            <template v-for="[name, value] in readings[group]" :key="name">
              <dt>{{ name }}</dt>
              <dd>{{ value }}</dd>
            </template>
          </dl>
        </details>
      </template>
    </div>
  </div>
</template>

<style scoped>
.comet-readings {
  font-size: var(--size-note);
  color: var(--text);
}
.main {
  margin-top: var(--space-2);
}
@media (max-width: 559px), (min-height: 601px) and (max-width: 859px) {
  /* Keep the camera controls ahead of both disclosures in the tab order.
     The first screenful should change immediately when Details opens. */
  .comet-readings,
  .main {
    display: flex;
    flex-direction: column;
  }
  .main {
    order: -1;
    margin-top: var(--space-1);
  }
  .main p {
    order: 1;
    margin-bottom: 0;
  }
  .secondary {
    margin-top: var(--space-2);
  }
}
p {
  margin: 0 0 var(--space-2);
  color: var(--secondary);
  line-height: 1.45;
  text-wrap: pretty;
}
summary,
h3 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--text);
  margin: 0;
  font: 550 var(--size-body)/1.35 var(--font-ui);
}
summary {
  min-height: var(--control-height);
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover {
  color: var(--action-hover);
}
details {
  border-top: 1px solid var(--line);
}
details[open] svg {
  transform: rotate(180deg);
}
dl {
  grid-template-columns: minmax(0, auto) minmax(0, 1fr);
  margin: var(--space-1) 0 var(--space-2);
  gap: var(--space-1) var(--space-2);
  font-size: var(--size-note);
}
</style>
