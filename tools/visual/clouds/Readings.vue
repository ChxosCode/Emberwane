<script setup lang="ts">
import { ref, shallowRef, watch, onBeforeUnmount, toRaw } from 'vue'
import { ScanLine, Crosshair } from '@lucide/vue'
import { type compareCrossing, type skyReading, type Peak, skySamples } from './measurements'
import type { Request, Result } from './readingWorker'
import type { useCloudStudy } from './study'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const reading = shallowRef<ReturnType<typeof skyReading>>()
const report = shallowRef<ReturnType<typeof compareCrossing>>()
let worker: Worker | undefined
const busy = ref<'meteor' | 'sky' | null>(null)
const error = ref('')
function stop() {
  worker?.terminate()
  worker = undefined
  busy.value = null
}
onBeforeUnmount(stop)
watch([() => study.settings.field, () => study.terrain], () => {
  stop()
  reading.value = report.value = undefined
  error.value = ''
})
const time = (utc: number) => new Date(utc).toISOString().slice(11, -1) + ' UTC'
function pct(v: number) {
  if (v > 0 && v < 0.00005) return '<0.01%'
  if (v < 1 && v > 0.99995) return '>99.99%'
  return (100 * v).toFixed(2) + '%'
}
function peak(p: Peak) {
  return (p.magnitude > 0 ? '+' : '') + p.magnitude.toFixed(2) + ' mag'
}
function calculate(kind: 'sky' | 'meteor') {
  const { azimuth, altitude } = study.view
  const dir = { azimuthDeg: azimuth, altitudeDeg: altitude }
  const input: Request = {
    field: toRaw(study.settings.field!),
    terrain: toRaw(study.terrain),
    ...(kind === 'sky' && { sample: { utc: study.utcMs, dir } }),
  }
  busy.value = kind
  error.value = ''
  const failed = () => {
    stop()
    error.value = 'Measurement unavailable. Try reading again.'
  }
  try {
    const job = (worker ??= new Worker(new URL('./readingWorker.ts', import.meta.url), {
      type: 'module',
    }))
    job.onerror = () => {
      if (worker === job) failed()
    }
    job.onmessageerror = () => {
      if (worker === job) failed()
    }
    job.onmessage = ({ data }: MessageEvent<Result>) => {
      if (worker !== job) return
      if ('utc' in data) reading.value = data
      else report.value = data
      busy.value = null
    }
    job.postMessage(input)
  } catch {
    failed()
  }
}
</script>
<template>
  <button class="ui-button" :disabled="!!busy" @click="calculate('sky')">
    <Crosshair />{{ busy === 'sky' ? 'Reading…' : 'Read sky at center' }}
  </button>
  <div role="status" aria-atomic="true">
    <dl v-if="reading" class="ui-readings">
      <dt>Snapshot</dt>
      <dd>{{ time(reading.utc) }}</dd>
      <dt>Azimuth / altitude</dt>
      <dd>{{ reading.dir.azimuthDeg.toFixed(1) }}° / {{ reading.dir.altitudeDeg.toFixed(1) }}°</dd>
      <dt>Sky covered</dt>
      <dd>{{ reading.coverage === null ? 'No open sky' : pct(reading.coverage) }}</dd>
      <dt>Cloud transmission</dt>
      <dd>{{ pct(reading.direct) }}</dd>
      <dt>Terrain</dt>
      <dd>{{ reading.blocked ? 'Obstructed' : 'Open' }}</dd>
    </dl>
  </div>
  <p>
    Clouds view at the sampled time. Count each visible direction once if clouds remove at least
    9.52% of direct light. The estimate excludes terrain from {{ skySamples }} evenly spaced
    directions. Transmission at center excludes terrain and clear air.
  </p>
  <template v-if="study.scene.id === 'CL06'">
    <h3>Moonlit Geminids</h3>
    <button class="ui-button" :disabled="!!busy" @click="calculate('meteor')">
      <ScanLine />{{ busy === 'meteor' ? 'Measuring…' : 'Measure meteor' }}
    </button>
    <div role="status" aria-atomic="true">
      <p v-if="error">{{ error }}</p>
      <template v-if="report">
        <dl class="ui-readings">
          <dt>Emission peak</dt>
          <dd>{{ time(report.emittedMs) }}</dd>
          <template v-if="report.clear">
            <dt>Clear peak</dt>
            <dd>{{ peak(report.clear) }}</dd>
            <dt>Clear time</dt>
            <dd>{{ time(report.clear.utc) }}</dd>
            <dt>Direct fraction</dt>
            <dd>{{ pct(report.clear.fraction) }}</dd>
          </template>
          <template v-if="report.cloudy && report.clear">
            <dt>Cloudy peak</dt>
            <dd>{{ peak(report.cloudy) }}</dd>
            <dt>Cloudy time</dt>
            <dd>{{ time(report.cloudy.utc) }}</dd>
            <dt>Direct fraction</dt>
            <dd>{{ pct(report.cloudy.fraction) }}</dd>
            <dt>Peak shift</dt>
            <dd>{{ (report.cloudy.utc - report.clear.utc).toFixed(2) }} ms</dd>
          </template>
        </dl>
        <p v-if="!report.cloudy">
          No measurable direct peak.
          {{
            report.clear
              ? 'Cloud transmission stays below the measurement threshold.'
              : 'Terrain hides the crossing.'
          }}
        </p>
      </template>
    </div>
    <p>
      Same flight and 0.20 mag per air mass in both cases. This compares direct light only. A
      negative shift means the peak arrived earlier.
    </p>
  </template>
  <button v-else class="ui-button" @click="study.select('CL06')">Open Moonlit Geminids</button>
</template>
