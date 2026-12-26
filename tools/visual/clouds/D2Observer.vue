<script setup lang="ts">
import { computed, ref, shallowRef, toRaw, watch, onBeforeUnmount } from 'vue'
import type { useCloudStudy } from './study'
import { interactionField, treatments } from './interaction'
import type { ObserverInputs, ObserverRequest, ObserverResult } from './d2Observer'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const recovery = computed(() => study.scene.source === 'AU08')
const supported = computed(
  () => recovery.value || study.scene.source === 'AU09' || study.scene.id === 'CL52',
)
const label = computed(() => (recovery.value ? 'Measure recovery' : 'Assess sighting'))
const key = computed(() =>
  supported.value
    ? JSON.stringify({
        sceneId: study.scene.id,
        field: interactionField(s),
        conditions: { ...study.conditions(), atmosphere: 2 },
        treatment: s.method === 'off' ? 'clear' : s.treatment,
      })
    : '',
)
const result = shallowRef<ObserverResult>()
const busy = ref(false)
const issue = ref(false)
let worker: Worker | undefined
function clear() {
  worker?.terminate()
  worker = undefined
  busy.value = false
  issue.value = false
  result.value = undefined
}
watch([key, () => study.terrain, () => s.sceneVisit], clear)
onBeforeUnmount(clear)
function measure(utc = study.utcMs) {
  if (busy.value || !supported.value) return
  issue.value = false
  busy.value = true
  const request: ObserverRequest = { utc }
  const fail = () => {
    clear()
    issue.value = true
  }
  try {
    if (!worker) {
      const input: ObserverInputs = JSON.parse(key.value)
      input.terrain = toRaw(study.terrain)
      if (recovery.value) {
        const star = study.starCatalog().find((v) => v.hip === 98583)
        if (!star) throw Error('Missing star')
        input.star = { ...star }
      }
      request.setup = input
      worker = new Worker(new URL('./d2ObserverWorker.ts', import.meta.url), { type: 'module' })
    }
    const current = worker
    const origin = key.value
    current.onerror = current.onmessageerror = () => {
      if (worker === current) fail()
    }
    current.onmessage = ({ data }: MessageEvent<ObserverResult | null>) => {
      if (worker !== current || origin !== key.value) return
      if (!data) return fail()
      busy.value = false
      result.value = data
      if (data.kind === 'sighting') {
        current.terminate()
        worker = undefined
      }
    }
    current.postMessage(request)
  } catch {
    fail()
  }
}
function jump(utc: number) {
  study.seek(utc - study.scene.startUtcMs)
  if (recovery.value) measure(utc)
}
function percent(x: number) {
  if (x > 0 && x < 0.00005) return '<0.01%'
  if (x < 1 && x > 0.99995) return '>99.99%'
  return (100 * x).toFixed(2) + '%'
}
const mag = (v: number | null) =>
  v === null || !Number.isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(3) + ' mag'
const seconds = (t: number) => ((t - study.scene.startUtcMs) / 1000).toFixed(5) + ' s'
const lux = (v: number) => (v === 0 ? '0 lx' : v.toPrecision(3) + ' lx')
const mode = computed(() => (s.method === 'off' ? 'Clear' : treatments[s.treatment]))
</script>
<template>
  <template v-if="supported">
    <h3>{{ recovery ? 'Recovery · HIP 98583' : 'Observer detection' }}</h3>
    <p v-if="recovery">
      B has twice A’s response times. Both face HIP 98583 at the flash and keep that gaze. Flash
      readings use the plane facing their gaze.
    </p>
    <p v-else>
      One seeded draw across the whole flight. The fixed field faces
      {{ study.conditions().azimuthDeg }}° at 50° elevation.
    </p>
    <button class="ui-button" :disabled="busy" @click="measure()">
      {{ busy ? 'Calculating…' : label }}
    </button>
    <p v-if="issue" class="seed-warning" role="alert">Observer reading unavailable. Try again.</p>
    <div v-if="result" class="observer-result" role="status" aria-live="polite">
      <template v-if="result.kind === 'sighting'">
        <p>
          <strong
            >{{ mode }} ·
            {{
              !result.inField ? 'Outside reference field' : result.seen ? 'Seen' : 'Missed'
            }}</strong
          >
        </p>
        <dl class="ui-readings" aria-label="Sighting result">
          <dt>Reference field</dt>
          <dd>{{ percent(result.referenceProbability) }}</dd>
          <dt>Field in clear sky</dt>
          <dd>{{ percent(result.clearProbability) }}</dd>
          <dt>Watching the path</dt>
          <dd>{{ percent(result.probability) }}</dd>
          <dt>Observer draw</dt>
          <dd>{{ percent(result.draw) }}</dd>
          <dt>Clear peak</dt>
          <dd>{{ mag(result.clearMag) }}</dd>
          <dt>Received peak</dt>
          <dd>{{ mag(result.receivedMag) }}</dd>
        </dl>
        <div v-if="Number.isFinite(result.receivedMag)" class="peak-list">
          <button
            v-for="(time, name) in {
              Emission: result.emissionMs,
              Received: result.receivedMs,
              'Best contrast': result.bestMs,
              'In field': result.inField ? result.referenceMs : null,
            }"
            :key="name"
            :aria-label="'Visit ' + name"
            :disabled="time === null"
            :data-utc="time"
            class="carbon-button"
            @click="time !== null && jump(time)"
          >
            {{ name }}<span>{{ time === null ? '—' : seconds(time) }}</span>
          </button>
        </div>
      </template>
      <template v-else>
        <p>
          <strong>{{ mode }} · Snapshot at {{ seconds(result.utc) }}</strong>
        </p>
        <dl class="ui-readings" aria-label="Recovery stimulus">
          <dt>Star transmission</dt>
          <dd>{{ result.pass === null ? 'Terrain' : percent(result.pass) }}</dd>
          <dt>Target background</dt>
          <dd>{{ result.background.toFixed(2) }} mag/arcsec²</dd>
          <dt>No-flash margin</dt>
          <dd>{{ mag(result.weatherMargin) }}</dd>
          <dt>Flash contrast loss</dt>
          <dd>{{ mag(result.glareLoss) }}</dd>
          <dt>Direct flash</dt>
          <dd>{{ lux(result.directLux) }}</dd>
          <dt>Diffuse flash</dt>
          <dd>{{ lux(result.diffuseLux) }}</dd>
          <dt>Pre-flash ambient</dt>
          <dd>{{ lux(result.ambientLux) }}</dd>
        </dl>
        <table class="lab-table" aria-label="Observer recovery">
          <thead>
            <tr>
              <th>Observer</th>
              <th>A</th>
              <th>B</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Target</th>
              <td v-for="(o, i) in result.observers" :key="i">{{ o.status }}</td>
            </tr>
            <tr>
              <th>Deficit</th>
              <td v-for="(o, i) in result.observers" :key="i">{{ mag(o.loss) }}</td>
            </tr>
            <tr>
              <th>Margin</th>
              <td v-for="(o, i) in result.observers" :key="i">{{ mag(o.margin) }}</td>
            </tr>
            <tr>
              <th>Recovery</th>
              <td v-for="(o, i) in result.observers" :key="i">
                {{ o.recovered === null ? '—' : seconds(o.recovered) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          Times from scene start. Recovery marks the flash deficit falling to 0.05 mag. A negative
          no-flash margin means the star is already below the weather-adjusted threshold.
        </p>
        <div class="aim-row">
          <button
            v-for="offset in [0, 20, 60]"
            :key="offset"
            class="carbon-button"
            :disabled="busy"
            @click="jump(result.peak + offset * 1000)"
          >
            {{ offset ? '+' + offset + ' s' : 'Flash' }}
          </button>
        </div>
      </template>
    </div>
  </template>
</template>
<style scoped>
.observer-result {
  display: grid;
  gap: 9px;
  min-width: 0;
}
.observer-result table {
  table-layout: fixed;
  overflow-wrap: anywhere;
}
.observer-result .aim-row button {
  flex: 1;
  white-space: nowrap;
}
</style>
