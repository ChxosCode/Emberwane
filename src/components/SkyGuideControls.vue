<script setup lang="ts">
import { quantity } from '../observer/controlSemantics'
import { useShower } from '../observer/shower'
import { ChevronDown, Crosshair, Orbit, Search } from '@lucide/vue'
import { ref, useId, useTemplateRef } from 'vue'
import { useCelestial } from '../observer/useCelestial'
import { useShortcuts, useShortcutTitle } from '../observer/shortcuts'

defineProps<{ season: boolean }>()
const emit = defineEmits<{ identify: [] }>()
const shower = useShower()
const nav = useCelestial()
const shortcut = useShortcutTitle()
const shortcuts = useShortcuts()
const open = ref(false)
const section = useId()
const opener = useTemplateRef('opener')
const modes = [
  ['off', 'Off'],
  ['selected', 'Selected'],
  ['all', 'All'],
] as const
const labels = [
  ['names', 'Constellation names'],
  ['starNames', 'Bright star names'],
  ['planetNames', 'Planet names'],
  ['radiant', 'Meteor radiant'],
] as const

function identify() {
  nav.clear()
  nav.identifying = true
  emit('identify')
}

function frameShower() {
  nav.frameShower()
  emit('identify')
}

function dismiss() {
  if (!open.value) return false
  open.value = false
  opener.value?.focus({ preventScroll: true })
  return true
}
defineExpose({ dismiss })
</script>

<template>
  <div class="navigation">
    <div class="commands">
      <button
        type="button"
        class="ui-button find"
        aria-label="Find in sky"
        aria-haspopup="dialog"
        :aria-keyshortcuts="shortcuts ? 'N' : undefined"
        :title="shortcut('Find in sky', 'N')"
        @click="nav.findOpen = true"
      >
        <Search :size="16" aria-hidden="true" /> Find in sky
      </button>
      <button
        type="button"
        class="ui-button"
        ref="opener"
        :aria-expanded="open"
        :aria-controls="section"
        @click="open = !open"
      >
        Sky guides <ChevronDown :size="15" aria-hidden="true" />
      </button>
    </div>
    <section v-show="open" :id="section" aria-label="Sky guides">
      <div class="identify">
        <span
          >Looking toward <strong>{{ nav.centerRegion }}</strong></span
        >
        <button type="button" class="ui-button" @click="identify">
          <Crosshair :size="15" aria-hidden="true" /> Identify
        </button>
      </div>
      <h3>Constellation figures</h3>
      <div role="group" aria-label="Constellation figures" class="ui-segments">
        <button
          v-for="[mode, title] in modes"
          :key="mode"
          type="button"
          :aria-pressed="nav.guides.mode === mode"
          @click="nav.guides.mode = mode"
        >
          {{ title }}
        </button>
      </div>
      <small v-if="nav.guides.mode === 'selected'"
        >Select an object to trace its constellation.</small
      >
      <div class="labels">
        <label v-for="[key, title] in labels" :key="key">
          <input type="checkbox" v-model="nav.guides[key]" />
          {{ title }}
        </label>
      </div>
      <label class="opacity">
        Guide opacity <span class="ui-number">{{ Math.round(nav.guides.opacity * 100) }}%</span>
        <input
          type="range"
          min="0.1"
          max="1"
          step="0.05"
          aria-label="Guide opacity"
          :aria-valuetext="quantity(Math.round(nav.guides.opacity * 100), '%')"
          :style="{ '--level': ((nav.guides.opacity - 0.1) / 0.9) * 100 + '%' }"
          v-model.number="nav.guides.opacity"
        />
      </label>
      <button
        v-if="season"
        type="button"
        class="ui-button shower"
        :aria-pressed="nav.guides.shower"
        @click="nav.guides.shower = !nav.guides.shower"
      >
        <Orbit :size="16" aria-hidden="true" /> Show shower guide
      </button>
      <small v-if="season"
        >Highlights
        {{ nav.showerLandmarks.length ? nav.showerLandmarks.join(', ') + ' and ' : '' }}the
        {{ shower.singular }} radiant.</small
      >
      <button
        v-if="season && nav.guides.shower && nav.showerPoints.some((p) => p.altitudeDeg >= 0)"
        class="ui-button shower"
        type="button"
        @click="frameShower"
      >
        Frame shower guide
      </button>
    </section>
  </div>
</template>

<style scoped>
.navigation {
  padding-bottom: var(--space-2);
}
.commands {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
}
.commands button {
  padding-inline: var(--space-1);
}
.commands .find,
.identify button {
  color: var(--mint);
  background: var(--selected);
}
.commands button:hover,
.identify button:hover {
  border-color: var(--selection-line);
}
.commands [aria-expanded='true'] svg {
  transform: rotate(180deg);
}
section {
  padding-block: var(--space-2);
  font-size: var(--size-body);
}
.identify {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
.identify span,
small {
  font-size: var(--size-note);
  color: var(--secondary);
  line-height: 1.4;
}
.identify strong {
  display: block;
  font-size: var(--size-body);
  font-weight: 500;
  color: var(--text);
  overflow-wrap: anywhere;
}
h3 {
  margin: var(--space-3) 0 var(--space-1);
  font: inherit;
  color: var(--secondary);
}
.labels {
  padding: var(--space-1) 0;
  border-bottom: 1px solid var(--line);
  margin-bottom: var(--space-2);
}
.labels label {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
}
.labels input {
  accent-color: var(--mint);
  margin: 0;
  width: 15px;
  height: 15px;
}
.opacity {
  display: grid;
  grid-template-columns: 1fr auto;
}
.opacity .ui-number {
  font-size: var(--size-note);
}
.opacity input {
  grid-column: 1/-1;
  width: 100%;
  height: 36px;
}
.shower {
  width: 100%;
}
.shower[aria-pressed='true'] {
  background: var(--selected);
  border-color: var(--selection-line);
  color: var(--mint);
}
small {
  display: block;
  margin-top: var(--space-1);
}
@media (pointer: coarse) {
  .labels label,
  .opacity input {
    min-height: var(--target);
  }
}
</style>
