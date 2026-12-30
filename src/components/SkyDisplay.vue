<script setup lang="ts">
import { computed, useId } from 'vue'
import { useShower } from '../observer/shower'
import { useShortcutTitle } from '../observer/shortcuts'
import { enhancementDetail } from '../observer/measurements'
import { Route, Sun } from '@lucide/vue'
import type { AppearanceSettings } from '../simulation/appearance'

const shower = useShower()
const neutral = computed(() => shower.value.defaults.emission === 'neutral')
const hint = useId()
const shortcut = useShortcutTitle()
const enhanced = defineModel<boolean>('enhanced', { required: true })
const spectral = defineModel<boolean>('spectral', { required: true })
const skyOptics = defineModel<AppearanceSettings['optics']>('skyOptics', { required: true })
// Only the live sky offers this local preference. Leave setup drafts untouched.
const flashes = defineModel<boolean | undefined>('flashes', { default: undefined })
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
      v-if="flashes !== undefined"
      type="button"
      class="entries"
      :aria-pressed="flashes"
      aria-description="Let authored meteors light the sky and landscape in this tab. Skies with configured clouds also include bright generated Thermal meteors, even when clouds are off. Meteor images and measurements stay the same."
      @click="flashes = !flashes"
    >
      <Sun :size="17" /> Environmental flashes <i></i>
    </button>
    <button
      type="button"
      class="entries"
      :aria-pressed="paths"
      :title="shortcut('Toggle projected paths', 'Shift + T')"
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
.sky-optics {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--space-2);
  font-size: var(--size-body);
  color: var(--secondary);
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
