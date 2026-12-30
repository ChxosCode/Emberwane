<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { Minus, PinOff, Plus, X } from '@lucide/vue'
import { useAurora } from '../../observer/useAurora'
import type { Observer } from '../../observer/scenarioPreview'
import { cloudRanges } from '../../simulation/clouds/config'
import AuroraRange from '../AuroraRange.vue'
import CloudRange from '../CloudRange.vue'
import MeteorSlider from './MeteorSlider.vue'
import { channels, labels, type LiveLayer, type Channel } from './adjustments'
import { skyTitles } from './skyRoutes'

const { app, layer, initial } = defineProps<{
  app: Observer
  layer: LiveLayer
  initial?: Channel | undefined
}>()
defineEmits<{ close: []; resume: [] }>()
const keys = computed<readonly Channel[]>(() => channels[layer])
const main = ref<Channel>(initial && keys.value.includes(initial) ? initial : keys.value[0]!)
const second = ref<Channel>()
const adding = ref(false)
const addButton = useTemplateRef('addButton')
const options = useTemplateRef('pinArea')
const aurora = useAurora()
const c = app.clouds
function select(key: Channel) {
  if (second.value === key) second.value = main.value
  main.value = key
  adding.value = false
}
function extra(key?: Channel) {
  second.value = key
  adding.value = false
  void nextTick(() =>
    key
      ? options.value?.querySelector<HTMLInputElement>('.adjust-row:not(.primary) input')?.focus()
      : addButton.value?.focus(),
  )
}
function dismiss() {
  if (!adding.value) return false
  extra()
  return true
}
defineExpose({ dismiss })
</script>
<template>
  <section
    ref="pinArea"
    class="guided-pins"
    :aria-label="'Pinned ' + skyTitles[layer].toLowerCase() + ' adjustments'"
  >
    <div class="pin-head">
      <strong>{{ skyTitles[layer] }}</strong>
      <button
        type="button"
        v-if="!second"
        class="carbon-button add"
        ref="addButton"
        :aria-expanded="adding"
        @click="adding = !adding"
      >
        <Plus /> Add slider
      </button>
      <button
        type="button"
        class="carbon-icon"
        :aria-label="'Unpin ' + skyTitles[layer].toLowerCase()"
        title="Return to full controls"
        @click="$emit('resume')"
      >
        <PinOff />
      </button>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Close adjustment"
        @click="$emit('close')"
      >
        <X />
      </button>
    </div>
    <div class="pin-tabs" role="group" aria-label="Primary adjustment">
      <button
        v-for="key in keys"
        :key="key"
        class="carbon-button"
        :aria-pressed="main === key"
        type="button"
        @click="select(key)"
      >
        {{ labels[key] }}
      </button>
    </div>
    <template v-for="(key, i) of [main, second]" :key="key">
      <div v-if="key" class="adjust-row" :class="{ primary: !i }">
        <MeteorSlider
          v-if="
            layer === 'shower' &&
            (key === 'brightness' || key === 'activity' || key === 'fireballs')
          "
          :field="key"
          :app="app"
        />
        <CloudRange
          v-else-if="
            layer === 'clouds' && (key === 'coverage' || key === 'scale' || key === 'speed')
          "
          :name="cloudRanges[key][0]"
          :value="c.current[key]"
          :min="cloudRanges[key][1]"
          :max="cloudRanges[key][2]"
          :step="cloudRanges[key][3]"
          :text="
            key === 'coverage' ? c.current[key] + ' / 70' : c.current[key] + cloudRanges[key][4]
          "
          :disabled="c.pending"
          @preview="c.slide({ kind: 'controls', patch: { [key]: $event } })"
          @commit="c.finishSlider"
          @discard="c.cancel"
        />
        <AuroraRange
          v-else-if="
            layer === 'aurora' &&
            (key === 'brightness' || key === 'coverage' || key === 'motion' || key === 'activity')
          "
          :value="aurora.config[key]"
          :name="labels[key]"
          :max="key === 'coverage' ? 1 : 2"
          @change="aurora.patch({ [key]: $event })"
        />
        <button
          v-if="i"
          type="button"
          class="carbon-icon"
          :aria-label="'Remove ' + labels[key].toLowerCase() + ' slider'"
          @click="extra()"
        >
          <Minus />
        </button>
      </div>
    </template>
    <div class="pin-choices" v-if="adding">
      <button
        v-for="key in keys.filter((k) => k !== main)"
        :key="key"
        type="button"
        class="carbon-button"
        @click="extra(key)"
      >
        Add {{ labels[key].toLowerCase() }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.guided-pins {
  padding: 2px 6px 3px;
  width: 100%;
  font: 500 14px/1.3 var(--carbon-sans);
}
.pin-head,
.pin-tabs,
.pin-choices,
.adjust-row {
  display: flex;
  gap: 4px;
  align-items: center;
}
.pin-head {
  margin: 0 -4px 4px 2px;
}
.pin-head strong {
  flex: 1;
  letter-spacing: -0.2px;
  font-weight: 590;
}
.pin-head .carbon-button,
.pin-choices .carbon-button {
  padding-inline: 7px;
  background: var(--carbon-field);
  font-size: 13px;
  gap: 4px;
}
.pin-tabs {
  padding: 3px;
  background: var(--carbon-deep);
  border-radius: 5px;
  gap: 1px;
}
.pin-tabs button,
.pin-choices button {
  flex: 1;
  font-size: 13px;
  min-width: 0;
  padding-inline: 2px;
}
.pin-tabs button[aria-pressed='true'] {
  background: var(--carbon-selected, var(--carbon-field));
  font-weight: 600;
}
.adjust-row {
  gap: 8px;
  padding-top: 4px;
}
.adjust-row + .adjust-row {
  border-top: 1px solid var(--carbon-line);
  padding-top: 7px;
}
.adjust-row :deep(label) {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: 1fr auto;
  font-size: 13px;
}
.adjust-row.primary :deep(label) {
  grid-template-columns: 1fr auto;
  column-gap: 9px;
  font-weight: 550;
}
.adjust-row.primary :deep(label > span:first-child) {
  display: none;
}
.adjust-row :deep(input) {
  grid-area: 2/1/3/-1;
  margin: 0;
  min-width: 0;
  width: 100%;
}
.adjust-row.primary :deep(input) {
  grid-area: 1/1/2/2;
}
.adjust-row :deep(.ui-number),
.adjust-row :deep(.measure),
.adjust-row :deep(strong) {
  grid-area: 1/2/2/3;
  font: 550 13px var(--carbon-sans);
  color: var(--carbon-text);
}
.pin-choices {
  flex-wrap: wrap;
  margin-block: 5px;
}
.pin-tabs:has(:nth-child(4)) {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
}
@media (max-width: 355px) {
  .pin-head .carbon-button {
    font-size: 12px;
    padding-inline: 5px;
  }
  .pin-tabs button {
    font-size: 12px;
  }
}
</style>
