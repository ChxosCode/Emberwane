<script setup lang="ts">
import { computed, useId } from 'vue'
import { useShower } from '../observer/shower'
import { useShortcutTitle } from '../observer/shortcuts'
import { enhancementDetail } from '../observer/measurements'
import { Route } from '@lucide/vue'
import type { AppearanceSettings } from '../simulation/appearance'

const shower = useShower()
const neutral = computed(() => shower.value.defaults.emission === 'neutral')
const hint = useId()
const shortcut = useShortcutTitle()
const enhanced = defineModel<boolean>('enhanced', { required: true })
const spectral = defineModel<boolean>('spectral', { required: true })
const skyOptics = defineModel<AppearanceSettings['optics']>('skyOptics', { required: true })
const paths = defineModel<boolean>('paths', { required: true })
</script>

<template>
  <div class="display">
    <div class="response ui-segments" role="group" aria-label="Meteor display">
      <button type="button" :aria-pressed="!enhanced" @click="enhanced = false">Natural</button>
      <button
        type="button"
        aria-label="Enhanced"
        :aria-description="enhancementDetail"
        :aria-pressed="enhanced"
        @click="enhanced = true"
        :title="enhancementDetail"
      >
        Enhanced · 40×
      </button>
    </div>
    <small v-if="enhanced">Display only. Physical readings and detection stay unchanged.</small>
    <div class="response ui-segments" role="group" aria-label="Meteor color">
      <button
        type="button"
        :aria-pressed="!spectral"
        @click="spectral = false"
        title="Original warm wake"
      >
        Classic
      </button>
      <button
        type="button"
        :aria-pressed="spectral"
        @click="spectral = true"
        :title="
          neutral ? 'Neutral spectrum without line emission' : shower.singular + ' emission model'
        "
        :aria-describedby="neutral ? hint : undefined"
      >
        <span class="spectrum" aria-hidden="true"></span>Spectral
      </button>
    </div>
    <small v-if="neutral" :id="hint">
      Spectral uses a neutral reference. Explore experimental line colors in Flight → Emission.
    </small>
    <label class="sky-optics"
      >Meteor optics
      <select class="ui-field" aria-label="Meteor optics" v-model="skyOptics">
        <option value="refined">Refined</option>
        <option value="reference">Reference</option>
      </select>
    </label>
    <button
      type="button"
      class="entries"
      :aria-pressed="paths"
      :title="shortcut('Toggle projected paths', 'T')"
      @click="paths = !paths"
    >
      <Route :size="17" /> Flight paths <i></i>
    </button>
  </div>
</template>

<style scoped>
button {
  display: flex;
  align-items: center;
  width: 100%;
  font-size: var(--size-body);
}
.entries {
  min-height: var(--control-height);
  gap: var(--space-2);
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
}
.response {
  margin-block: var(--space-2);
}
.spectrum {
  width: 14px;
  height: 9px;
  margin-right: 6px;
  border-radius: 2px;
  background: linear-gradient(90deg, #a598ff, #6ccaff, #80e4a0, #ffe089, #ff9a78);
}
small {
  display: block;
  font-size: var(--size-note);
  color: var(--muted);
  line-height: 1.4;
}
.entries i {
  margin-left: auto;
  width: 30px;
  height: 17px;
  padding: 3px;
  border-radius: 10px;
  background: #ffffff32;
}
.sky-optics {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--space-2);
  font-size: var(--size-body);
  color: var(--secondary);
}
.entries i::after {
  content: '';
  display: block;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: white;
}
.entries[aria-pressed='true'] i {
  background: var(--accent);
}
.entries[aria-pressed='true'] i::after {
  transform: translateX(13px);
  background: #271b0e;
}

@media (max-height: 820px) {
  .entries {
    padding-block: var(--space-2);
  }
  .response {
    margin-block: var(--space-1);
  }
}
</style>
