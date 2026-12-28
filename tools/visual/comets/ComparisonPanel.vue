<script setup lang="ts">
import { ArrowLeftRight, Columns2 } from '@lucide/vue'
import { historicalModes, type HistoricalMode, type Hold, type Settings } from './bridge'

defineProps<{ settings: Settings; reference: string; skyUtc: string; appearanceUtc: string }>()
defineEmits<{
  mode: [next: HistoricalMode]
  split: []
  swap: []
  hold: [kind: Hold['kind'] | null]
}>()
</script>
<template>
  <section class="comparison">
    <h3>Rendering</h3>
    <div class="modes">
      <button
        v-for="(name, id) in historicalModes"
        :key="id"
        class="carbon-button"
        :aria-pressed="!settings.split && settings.mode === id"
        @click="$emit('mode', id)"
      >
        {{ name }}
      </button>
    </div>
    <div class="modes">
      <button class="carbon-button" :aria-pressed="settings.split" @click="$emit('split')">
        <Columns2 />Split
      </button>
      <button class="carbon-button" :disabled="!settings.split" @click="$emit('swap')">
        <ArrowLeftRight />Swap sides
      </button>
    </div>
    <p v-if="settings.split">
      {{
        settings.swapped
          ? 'Fixed Hybrid on the left · Evolving on the right'
          : 'Evolving on the left · Fixed Hybrid on the right'
      }}. Drag the divider to compare.
    </p>
    <p>
      Fixed Hybrid keeps the original {{ reference }} appearance at every date. Both renderings
      share the sky and position.
    </p>
    <h3>Time comparison</h3>
    <div class="modes">
      <button class="carbon-button" :aria-pressed="!settings.hold" @click="$emit('hold', null)">
        Linked
      </button>
      <button
        class="carbon-button"
        :aria-pressed="settings.hold?.kind === 'appearance'"
        @click="$emit('hold', 'appearance')"
      >
        Hold appearance
      </button>
      <button
        class="carbon-button"
        :aria-pressed="settings.hold?.kind === 'sky'"
        @click="$emit('hold', 'sky')"
      >
        Hold sky
      </button>
    </div>
    <dl>
      <dt>Sky</dt>
      <dd>{{ skyUtc }}</dd>
      <dt>Appearance</dt>
      <dd>{{ appearanceUtc }}</dd>
    </dl>
    <p v-if="settings.hold?.kind === 'sky'">
      The sky, comet position and camera stay fixed. Use the clock or Activity graph to change the
      comet’s appearance.
    </p>
    <p v-else-if="settings.hold">
      The evolving model stays at its held date. Use the clock to change the sky and the comet’s
      position.
    </p>
    <p v-else>
      Hold one time to isolate the effects of the other. Select Linked to return both to the clock.
    </p>
    <p v-if="settings.hold" class="caution">Controlled comparison · the two dates may differ.</p>
  </section>
</template>
<style scoped>
.modes {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  margin: 6px 0;
}
.modes button {
  background: var(--carbon-field);
  font-size: 13px;
  flex: auto;
  padding-inline: 6px;
}
.modes button[aria-pressed='true'] {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.comparison dt,
.comparison dd {
  font-size: 12px;
}
@media (max-width: 380px) {
  .comparison dl {
    grid-template-columns: 1fr;
  }
  .comparison dd {
    text-align: left;
  }
}
</style>
