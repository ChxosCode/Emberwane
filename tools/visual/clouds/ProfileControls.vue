<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { Pin } from '@lucide/vue'
import { profileLabels, type ProfileView } from './profiles'
import {
  profileDisplay,
  profileDiagnostic,
  profileTotals,
  viewerProfiles,
  profileViews,
  sides,
  useProfileReview,
  votes,
} from './profileReview'
import { lightingStats as stats } from './lightingStats'
import SpatialCamera from './SpatialCamera.vue'
import type { useCloudStudy } from './study'
import { directStudy, qualificationStudy, type Method } from './weather'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const { session, start, reveal, pin, label } = useProfileReview()
const voteButton = useTemplateRef('voteButton')
const startButton = useTemplateRef('startButton')
const last = computed(() => session.results.at(-1))
const tally = computed(() =>
  [...profileTotals(session.results)].map(([name, count]) => name + ' × ' + count).join(' · '),
)
const passage = computed(() =>
  study.scene.id === 'CL23'
    ? [0, 8, 28]
    : study.scene.id === 'CL27'
      ? [0, 8, 13, 18]
      : study.scene.id === 'CL36'
        ? [8, 32]
        : [],
)
const guidance: Record<ProfileView, string> = {
  final: 'Both views share the same weather, camera and clock.',
  raw: 'Cloud light before filtering. Zoom in to inspect individual samples.',
  transmission: 'Independent direct beam. White is clear, black is blocked.',
  rendered: 'Filtered transmission through both layers. White is clear, black is blocked.',
  samples: 'Low cloud density samples per ray. White indicates 64 samples.',
  sources:
    'White marks the pixels where a bright source gets a separate direct beam. Terrain stays visible.',
}
function begin() {
  start(study.scene.id)
  void nextTick(() => voteButton.value?.focus())
}
function finish(vote: keyof typeof votes) {
  reveal(vote)
  void nextTick(() => startButton.value?.focus())
}
</script>

<template>
  <template v-if="session.blind">
    <h3>Blind comparison · {{ study.scene.id }}</h3>
    <p role="status">
      {{
        s.split
          ? 'Left ' + label('profileLeft') + ' · Right ' + label('profileRight')
          : 'Showing ' + label('profileLeft')
      }}. Swap sides, replay or use one view. Letters stay with their profiles. Changing scenes
      starts a fresh trial.
    </p>
    <div class="aim-row">
      <button ref="voteButton" class="carbon-button" @click="finish('A')">Prefer A</button>
      <button class="carbon-button" @click="finish('B')">Prefer B</button>
    </div>
    <button class="ui-button" @click="finish('tie')">No preference</button>
    <button class="ui-button" @click="finish('skip')">Reveal without voting</button>
    <p>Voting reveals both profiles. Lab and the session summary return on reveal.</p>
  </template>
  <template v-else>
    <div v-for="(side, i) in sides.slice(0, s.split ? 2 : 1)" :key="side" class="profile-row">
      <label>
        {{ s.split ? (i ? 'Right' : 'Left') : 'Solo' }}
        <select
          v-model="s[side]"
          :disabled="session.pinned === side"
          class="ui-field"
          :aria-label="s.split ? (i ? 'Right profile' : 'Left profile') : 'Solo profile'"
        >
          <option v-for="(name, key) in viewerProfiles" :key="key" :value="key">{{ name }}</option>
        </select>
      </label>
      <button
        class="carbon-icon"
        :aria-label="s.split ? (i ? 'Pin right profile' : 'Pin left profile') : 'Pin solo profile'"
        :aria-pressed="session.pinned === side"
        :title="session.pinned === side ? 'Unpin profile' : 'Pin profile'"
        @click="pin(side)"
      >
        <Pin :fill="session.pinned === side ? 'currentColor' : 'none'" />
      </button>
    </div>
    <p v-if="session.pinned" role="status">
      {{ label(session.pinned) }} pinned. Weather edits affect both views.
    </p>
    <p v-else-if="s.split">
      Pin a profile to hold its rendering settings while changing the other.
    </p>
    <p v-else>Use Split view to compare with {{ label('profileRight') }}.</p>
    <button
      ref="startButton"
      class="carbon-primary"
      :disabled="s.profileLeft === s.profileRight"
      @click="begin"
    >
      Start blind comparison
    </button>
    <p v-if="s.profileLeft === s.profileRight">
      Select two different profiles in Split view first.
    </p>
    <p v-else-if="!last">Hide names, shuffle sides and optionally record a preference.</p>
    <section v-if="last" aria-label="Session summary" class="profile-summary">
      <h3>Session summary · {{ session.results.length }}</h3>
      <p v-if="session.results.length > 1">{{ tally }}</p>
      <ol reversed>
        <li v-for="(entry, i) in [...session.results].reverse()" :key="session.results.length - i">
          {{ entry.scene }} · A {{ profileLabels[entry.A] }} · B {{ profileLabels[entry.B] }}
          <strong>
            {{ votes[entry.vote] }}
            <template v-if="entry.vote === 'A' || entry.vote === 'B'">
              · {{ profileLabels[entry[entry.vote]] }}</template
            >
          </strong>
        </li>
      </ol>
      <p>Reloading clears this session.</p>
    </section>
  </template>
  <h3>View</h3>
  <p v-if="directStudy">
    {{ s.directMode === 'direct' ? 'D.1 direct' : 'C.5.5' }} · Close Adjust to switch treatments
    above the sky.
  </p>
  <label>
    Cloud display
    <select
      class="ui-field"
      aria-label="Cloud display"
      :value="s.method"
      @change="profileDisplay(s, ($event.target as HTMLSelectElement).value as Method)"
    >
      <option value="B">Selected profiles</option>
      <option value="C">Dense reference</option>
      <option value="A">Transmission</option>
      <option value="off">Clear</option>
    </select>
  </label>
  <label v-if="!session.blind" class="view-key">
    Diagnostic view
    <select
      class="ui-field"
      aria-label="Diagnostic view"
      :value="s.method === 'off' || s.method === 'C' ? '' : s.profileView"
      @change="profileDiagnostic(s, ($event.target as HTMLSelectElement).value as ProfileView)"
    >
      <option v-if="s.method === 'off' || s.method === 'C'" value="" disabled>
        Shared display
      </option>
      <option v-for="(name, key) in profileViews" :key="key" :value="key">{{ name }}</option>
    </select>
  </label>
  <p role="status">
    <template v-if="s.method === 'C'"
      >Dense Luminous reference. Press B to return to profiles.</template
    >
    <template v-else-if="s.method === 'off'">Press B to return to profiles.</template>
    <template v-else-if="directStudy && s.profileView === 'sources' && s.directMode === 'direct'">
      White marks disk pixels where the Sun or Moon gets a direct beam. Other sources are attenuated
      before their light spreads.
    </template>
    <template v-else>{{ guidance[s.profileView] }}</template>
  </p>
  <div v-if="passage.length" class="aim-row" role="group" aria-label="Source passage">
    <button
      v-for="t in passage"
      :key="t"
      class="carbon-button"
      :aria-current="study.elapsedMs === t * 1000 ? 'time' : undefined"
      @click="study.seek(t * 1000)"
    >
      {{ t }} s
    </button>
  </div>
  <SpatialCamera :study="study" />
  <template v-if="!session.blind">
    <h3>Cloud buffer</h3>
    <label>
      Cloud precision
      <select class="ui-field" aria-label="Cloud precision" v-model="s.precision">
        <option value="auto">
          Auto · {{ stats?.floatSupported ? 'Floating point' : '8-bit' }}
        </option>
        <option value="byte">Force 8-bit</option>
      </select>
    </label>
    <p v-if="qualificationStudy">
      Balanced 448 is the provisional default. Compare Linear 384 for speed or use Detail 512 to
      check fine structure. The weather and scientific readings stay the same.
    </p>
    <p v-else>
      Detail and Linear use a linear filter. Smooth and Balanced use adaptive filtering. All four
      use 75% blue noise, up to 64 samples and Luminous solar glow.
    </p>
  </template>
</template>
<style scoped>
.profile-row {
  display: flex;
  gap: 6px;
}
.aurora-panel .profile-row label {
  flex: 1;
  min-width: 0;
  grid-template-columns: 56px minmax(0, 1fr);
}
.aurora-panel label.view-key {
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}
.profile-row button,
.aim-row button[aria-current='time'] {
  background: var(--carbon-field);
}
.profile-row button[aria-pressed='true'],
.aim-row button[aria-current='time'] {
  color: var(--carbon-ink);
  background: var(--carbon-main);
}
.profile-summary ol {
  list-style: none;
  padding: 0;
  margin: 4px 0;
  font-size: 13px;
  color: var(--carbon-soft);
}
.profile-summary li {
  padding-block: 5px;
}
.profile-summary strong {
  display: block;
  color: var(--carbon-text);
}
</style>
