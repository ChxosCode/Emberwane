<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { interactionEdition, treatments } from './interaction'
import { interactionStudy, directStudy } from './weather'
import { onTime } from '../studyTime'
import { lightingStats as stats } from './lightingStats'
import { sides, profileViews } from './profileReview'
import { profileLabels, profileSettings } from './profiles'
import type { useCloudStudy } from './study'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const pace = ref('')
let previous = 0
let gaps: number[] = []
function reset() {
  pace.value = ''
  previous = 0
  gaps = []
}
// Count actual observer draws. A separate animation callback would count
// refresh opportunities even when the renderer skipped the draw.
const stop = onTime(() => {
  if (!study.playing || !study.ready || document.hidden) return
  const now = performance.now()
  if (previous) gaps.push(now - previous)
  previous = now
  if (gaps.length < 30) return
  gaps.sort((a, b) => a - b)
  const fps = (1000 * gaps.length) / gaps.reduce((total, value) => total + value, 0)
  pace.value =
    fps.toFixed(1) + ' / s · ' + gaps[Math.ceil(gaps.length * 0.95) - 1]!.toFixed(1) + ' ms p95'
  gaps = []
})
watch([s, () => study.playing, () => study.ready, () => study.rate], reset)
document.addEventListener('visibilitychange', reset)
window.addEventListener('resize', reset)
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', reset)
  window.removeEventListener('resize', reset)
})
</script>

<template>
  <h3>
    {{
      interactionStudy
        ? interactionEdition + ' · ' + treatments[s.treatment]
        : directStudy && s.method === 'B'
          ? s.directMode === 'direct'
            ? 'D.1 direct'
            : 'C.5.5 comparison'
          : 'Integrated renderer'
    }}
  </h3>
  <p v-if="s.method === 'off' || (interactionStudy && s.treatment === 'clear')">
    Clear sky · Cloud textures released
  </p>
  <p v-else-if="s.method === 'A'">Transmission · Shared direct beam</p>
  <p v-else-if="s.method === 'C'">Dense reference · Luminous</p>
  <template v-else>
    <p>{{ profileViews[s.profileView] }} · Combined · 64 samples max · 350 m target</p>
    <p v-for="(side, i) in sides.slice(0, s.split ? 2 : 1)" :key="side">
      <strong
        >{{ s.split ? (i ? 'Right' : 'Left') + ' · ' : '' }}{{ profileLabels[s[side]] }}</strong
      >
      ·
      {{
        profileSettings[s[side]].filter === 'linear'
          ? 'Linear'
          : 'Adaptive ' + profileSettings[s[side]].strength + '%'
      }}
    </p>
  </template>
  <dl class="ui-readings">
    <dt>Cloud format</dt>
    <dd>{{ stats?.diffuseFormat ?? 'Off' }}</dd>
    <template v-if="stats?.targets">
      <dt>Buffer size</dt>
      <dd>{{ stats.dimensions.map((pair) => pair.join(' × ')).join(' / ') }}</dd>
    </template>
    <dt>Frame submissions</dt>
    <dd>{{ study.playing ? pace || 'Measuring…' : 'Paused' }}</dd>
  </dl>
  <p>Playback shows the rate and 95th percentile gap over the latest 30 draw intervals.</p>
</template>
