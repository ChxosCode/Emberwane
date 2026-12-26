<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { interactionStudy } from './weather'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import { fixtureReading } from './directFixtures'
import { resolveField } from './morphology'
import {
  defaultTarget,
  directReading,
  directTargets,
  type DirectReading,
  type DirectTarget,
} from './directReadings'
import type { useCloudStudy } from './study'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const target = ref<DirectTarget>(defaultTarget(study.scene.id))
const hip = ref('')
const result = shallowRef<DirectReading>()
const extra = shallowRef<ReturnType<typeof fixtureReading>>(null)
const issue = ref('')
const reset = () => {
  result.value = undefined
  extra.value = null
  issue.value = ''
}
watch(
  () => study.settings.sceneVisit,
  () => {
    target.value = defaultTarget(study.scene.id)
    reset()
  },
)
watch(
  [
    target,
    hip,
    () => study.terrain,
    () => study.sunlight,
    () => study.moonlight,
    () => study.settings.field,
    () => study.settings.isolation,
    () => study.settings.left,
    () => study.settings.art,
    () => study.settings.treatment,
    () => interactionStudy && study.settings.method === 'off',
    () => study.settings.structure,
  ],
  reset,
)
function read(aim = false) {
  reset()
  try {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
    const aspect = canvas && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : 1
    const data = directReading(
      study,
      target.value,
      /^\d+$/.test(hip.value) ? Number(hip.value) : undefined,
      aspect,
    )
    if (aim) {
      if (data.direction.altitudeDeg < 0) {
        issue.value = 'The center is below the horizon.'
      } else {
        study.view.azimuth = data.direction.azimuthDeg
        study.view.altitude = data.direction.altitudeDeg
        data.inView = true
      }
    }
    extra.value = fixtureReading(
      study.scene.id,
      data.utc,
      resolveField(study.settings, 'left'),
      study.conditions().extinction,
      (d) => !!study.terrain && terrainBlocks(study.terrain, d),
    )
    result.value = data
  } catch (error) {
    issue.value =
      error instanceof RangeError ? error.message : 'Direct reading unavailable. Try again.'
  }
}
function pct(v: number) {
  if (v > 0 && v < 0.00005) return '<0.005%'
  if (v < 1 && v > 0.99995) return '>99.995%'
  return (100 * v).toFixed(2) + '%'
}
const mag = (v: number) => (v >= 0 ? '+' : '') + v.toFixed(3) + ' mag'
function stamp(t: number) {
  const ticks = Math.round(t * 100)
  return (
    new Date(Math.floor(ticks / 100)).toISOString().slice(11, -1) +
    String(ticks % 100).padStart(2, '0') +
    ' UTC'
  )
}
</script>
<template>
  <h3>Direct light</h3>
  <label
    >Direct target
    <select class="ui-field" v-model="target" aria-label="Direct target">
      <option v-for="(name, id) in directTargets" :key="id" :value="id">{{ name }}</option>
    </select>
  </label>
  <label v-if="target === 'catalog'"
    >HIP number
    <input
      class="ui-field"
      v-model.trim="hip"
      inputmode="numeric"
      :aria-invalid="!!issue"
      :aria-describedby="issue ? 'direct-issue' : undefined"
      @keydown.enter="read()"
    />
  </label>
  <div class="aim-row">
    <button class="carbon-button" @click="read()">Read direct light</button>
    <button v-if="target !== 'center'" class="carbon-button" @click="read(true)">
      Center object
    </button>
  </div>
  <p v-if="issue" id="direct-issue" role="alert" class="seed-warning">{{ issue }}</p>
  <div role="status" aria-atomic="true">
    <template v-if="result">
      <template v-if="extra">
        <h3>{{ extra.kind === 'train' ? 'Drifting train' : 'Fragment groups' }}</h3>
        <dl class="ui-readings" aria-label="Source transmission">
          <dt>{{ extra.kind === 'train' ? 'Emitting packets' : 'Luminous groups' }}</dt>
          <dd>{{ extra.count }}</dd>
          <dt>Light through clouds</dt>
          <dd>{{ extra.fraction === null ? 'No clear signal' : pct(extra.fraction) }}</dd>
          <template v-if="extra.range">
            <dt>Across groups</dt>
            <dd>{{ pct(extra.range[0]) }} – {{ pct(extra.range[1]) }}</dd>
          </template>
        </dl>
        <p>
          At capture, relative to the same event in clear air. Excludes exposure and display gain.
        </p>
      </template>
      <h3>{{ result.label }}</h3>
      <p>{{ result.status }} · {{ result.inView ? 'In view' : 'Outside view' }} at capture</p>
      <dl class="ui-readings" aria-label="Direct light snapshot">
        <dt>Snapshot</dt>
        <dd>{{ stamp(result.utc) }}</dd>
        <dt>Azimuth / altitude</dt>
        <dd>
          {{ result.direction.azimuthDeg.toFixed(2) }}° /
          {{ result.direction.altitudeDeg.toFixed(2) }}°
        </dd>
        <template v-if="result.disk">
          <dt>Above skyline</dt>
          <dd>{{ pct(result.disk.visibleFraction) }}</dd>
          <template v-if="result.disk.hasLight">
            <dt>Clouds at center</dt>
            <dd>
              {{ result.direction.altitudeDeg >= 0 ? pct(result.disk.center) : 'Below horizon' }}
            </dd>
            <dt>Across disk</dt>
            <dd>{{ pct(result.disk.minimum) }} – {{ pct(result.disk.maximum) }}</dd>
          </template>
        </template>
        <template v-if="result.transmission !== null">
          <dt>{{ result.disk ? 'Clouds · disk mean' : 'Through clouds' }}</dt>
          <dd>{{ pct(result.transmission) }}</dd>
          <dt>Cloud extinction</dt>
          <dd>{{ mag(result.extinctionMag!) }}</dd>
          <dt>Through air</dt>
          <dd>{{ pct(result.air!) }}</dd>
          <dt>Total direct</dt>
          <dd>{{ pct(result.total!) }}</dd>
          <template v-if="result.receivedMagnitude !== null">
            <dt>Clear received V</dt>
            <dd>{{ mag(result.clearMagnitude!) }}</dd>
            <dt>Cloudy received V</dt>
            <dd>{{ mag(result.receivedMagnitude) }}</dd>
          </template>
        </template>
      </dl>
      <p v-if="result.disk">
        Cloud and air means use unblocked light. Total includes the skyline. Lunar readings weight
        the sunlit face.
      </p>
    </template>
  </div>
  <p>
    {{
      interactionStudy
        ? 'Snapshot of the selected treatment.'
        : 'Snapshot through the configured weather, even in Clear.'
    }}
    Direct light excludes scattered glow and observer sensitivity.
  </p>
</template>
