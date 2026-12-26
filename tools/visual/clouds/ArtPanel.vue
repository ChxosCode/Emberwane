<script setup lang="ts">
import { ref, watch } from 'vue'
import { artNames, selectArt } from './art'
import { profileDisplay, profileDiagnostic, profileViews, viewerProfiles } from './profileReview'
import type { ProfileView } from './profiles'
import { treatments, chooseTreatment } from './interaction'
import D2Observer from './D2Observer.vue'
import D2Readings from './D2Readings.vue'
import { interactionStudy, isOriginal, type Deck } from './weather'
import type { Region } from '../../../src/simulation/clouds/weather'
import type { useCloudStudy } from './study'
import ArtWeather from './ArtWeather.vue'
import LabControls from './LabControls.vue'
import Readings from './Readings.vue'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const emit = defineEmits<{ place: [Deck, Region['kind'], number?] }>()
const s = study.settings
const tabs = ['Weather', 'Regions', 'Readings', 'Lab'] as const
const tab = ref<(typeof tabs)[number]>('Weather')
const lastModern = ref<'current' | 'revived' | 'evolved'>('evolved')
watch(
  () => s.art,
  (art) => {
    if (art !== 'original-b') lastModern.value = art
  },
  { immediate: true },
)
function qualitySplit() {
  profileDisplay(s, 'B')
  s.split = !s.split
}
</script>
<template>
  <template v-if="isOriginal(s)">
    <h3>Original B · Phase A</h3>
    <p>
      The reference uses its original atmosphere, seed and weather. Your edits are held while you
      look around. Switch back to edit the low layer or measure direct light.
    </p>
    <button class="carbon-primary" @click="selectArt(s, lastModern)">
      Open {{ artNames[lastModern] }}
    </button>
  </template>
  <template v-else>
    <div class="deck-types phase-tabs" role="group" aria-label="Study controls">
      <button
        v-for="name in tabs"
        :key="name"
        class="carbon-button"
        :aria-pressed="tab === name"
        @click="tab = name"
      >
        {{ name }}
      </button>
    </div>
    <p v-if="interactionStudy && s.treatment === 'clear'">
      Clear parks your weather edits.
      <button class="phase-link" @click="chooseTreatment(s, 'integrated')">Show weather</button>
    </p>
    <p v-if="interactionStudy && s.artSplit">
      Left · {{ treatments[s.treatment] }}. Swap sides to measure the other treatment.
    </p>
    <p v-else-if="s.artSplit">
      Left · {{ artNames[s.art] }}. Modern candidates share weather settings. Swap sides to inspect
      the other sky.
    </p>
    <p v-if="s.method !== 'B' || s.profileView !== 'final'" class="seed-warning">
      {{ s.method === 'off' ? 'Clear hides all clouds.' : 'Viewing a diagnostic.' }}
      <button class="phase-link" @click="profileDisplay(s, 'B')">Show clouds</button>
    </p>

    <div v-show="tab === 'Readings'" class="model-readings">
      <h3>
        {{ interactionStudy ? treatments[s.treatment] : artNames[s.art] }} · {{ study.scene.id }}
      </h3>
      <D2Readings v-if="interactionStudy" :study="study" />
      <D2Observer v-if="interactionStudy" :study="study" />
      <Readings :study="study" />
    </div>
    <template v-if="tab === 'Lab'">
      <p v-if="s.artSplit">
        Close the comparison to inspect rendering quality and measure GPU time.
      </p>
      <template v-else>
        <label
          >Rendering
          <select aria-label="Rendering quality" class="ui-field" v-model="s.profileLeft">
            <option v-for="(name, id) in viewerProfiles" :key="id" :value="id">{{ name }}</option>
          </select>
        </label>
        <button class="carbon-button" :aria-pressed="s.split" @click="qualitySplit">
          {{ s.split ? 'Close quality split' : 'Compare quality live' }}
        </button>
        <label
          >Diagnostic
          <select
            class="ui-field"
            :value="s.profileView"
            @change="
              profileDiagnostic(s, ($event.target as HTMLSelectElement).value as ProfileView)
            "
          >
            <option v-for="(name, id) in profileViews" :key="id" :value="id">{{ name }}</option>
          </select>
        </label>
        <LabControls :key="s.art" :study="study" />
      </template>
    </template>
  </template>
  <!-- Retain the selected region and one-step undo across reference visits. -->
  <ArtWeather
    :tab="isOriginal(s) ? null : tab"
    :study="study"
    @place="(d, k, i) => emit('place', d, k, i)"
  />
</template>
