<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount, toRaw } from 'vue'
import { ScanLine, Crosshair, StepBack, StepForward } from '@lucide/vue'
import { type Peak, skySamples } from './measurements'
import type { Request, Result } from './readingWorker'
import type { useCloudStudy } from './study'
import { profileLabel, resolveField, type Side } from './morphology'
import DirectReadings from './DirectReadings.vue'
import { directStudy, lightingStudy, morphologyStudy } from './weather'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const split = computed(() => s.axis === 'shape' && s.split)
const fields = computed(() => {
  const sides: Side[] = split.value ? ['left', 'right'] : ['left']
  return sides.map((side) => {
    const field = resolveField(s, side)
    const name = profileLabel(s, side)
    return {
      key: JSON.stringify(field),
      name,
      label: split.value ? (side === 'left' ? 'Left · ' : 'Right · ') + name : name,
    }
  })
})
// A swap simply reorders the results. Moving the divider, changing quality,
// or letting time advance never changes the recorded snapshot.
const key = computed(() => JSON.stringify(fields.value.map((f) => f.key).sort()))
type Kind = 'sky' | 'meteor'
interface Snapshot {
  input: Request
  results: Map<string, Result | null>
}
const snapshots = { sky: shallowRef<Snapshot>(), meteor: shallowRef<Snapshot>() }
const kinds = computed<Kind[]>(() => (study.scene.source === 'AU09' ? ['sky', 'meteor'] : ['sky']))
let worker: Worker | undefined
const busy = ref<Kind | null>(null)
function stop() {
  worker?.terminate()
  worker = undefined
  busy.value = null
}
onBeforeUnmount(stop)
watch([key, () => study.terrain], () => {
  stop()
  snapshots.sky.value = snapshots.meteor.value = undefined
})
function time(utc: number) {
  if (!lightingStudy) return new Date(utc).toISOString().slice(11, -1) + ' UTC'
  const ticks = Math.round(utc * 100)
  return (
    new Date(Math.floor(ticks / 100)).toISOString().slice(11, -1) +
    String(ticks % 100).padStart(2, '0') +
    ' UTC'
  )
}
const targets = computed(() => {
  const result = snapshots.meteor.value?.results.get(fields.value[0]!.key)
  if (!result || !('emittedMs' in result)) return []
  return [
    { label: 'Emission peak', utc: result.emittedMs },
    { label: 'Clear peak', utc: result.clear?.utc, reason: 'Behind terrain' },
    {
      label: 'Cloudy peak',
      utc: result.cloudy?.utc,
      reason: result.clear ? 'Below threshold' : 'Behind terrain',
    },
  ]
})
function jump(utc: number | undefined) {
  if (utc !== undefined) study.seek(utc - study.scene.startUtcMs)
}
function pct(v: number) {
  if (v > 0 && v < 0.00005) return '<0.01%'
  if (v < 1 && v > 0.99995) return '>99.99%'
  return (100 * v).toFixed(2) + '%'
}
function peak(p: Peak) {
  return (p.magnitude > 0 ? '+' : '') + p.magnitude.toFixed(2) + ' mag'
}
function readings(result: Result | null) {
  const values: Record<string, string> = {}
  if (!result) return values
  if ('utc' in result) {
    values.Snapshot = time(result.utc)
    values['Azimuth / altitude'] =
      result.dir.azimuthDeg.toFixed(1) + '° / ' + result.dir.altitudeDeg.toFixed(1) + '°'
    values['Sky covered'] = result.coverage === null ? 'No open sky' : pct(result.coverage)
    values['Cloud transmission'] = pct(result.direct)
    values.Terrain = result.blocked ? 'Obstructed' : 'Open'
  } else {
    values['Emission peak'] = time(result.emittedMs)
    if (result.clear) {
      values['Clear peak'] = peak(result.clear)
      values['Clear time'] = time(result.clear.utc)
      values['Direct at clear peak'] = pct(result.clear.fraction)
    }
    if (result.clear && result.cloudy) {
      values['Cloudy peak'] = peak(result.cloudy)
      values['Cloudy time'] = time(result.cloudy.utc)
      values['Direct at cloudy peak'] = pct(result.cloudy.fraction)
      values['Peak shift'] = (result.cloudy.utc - result.clear.utc).toFixed(2) + ' ms'
    } else {
      values['Cloudy peak'] = result.clear ? 'Below threshold' : 'Behind terrain'
    }
  }
  return values
}
const tables = computed(() => {
  return kinds.value.map((kind) => {
    const snap = snapshots[kind].value
    const columns = fields.value.map((f) => {
      const result = snap?.results.get(f.key) ?? null
      return { ...f, values: readings(result), failed: !!snap && !result }
    })
    const rows = [...new Set(columns.flatMap((c) => Object.keys(c.values)))]
    return { kind, columns, rows, failed: columns.filter((c) => c.failed).map((c) => c.label) }
  })
})
function calculate(kind: Kind, retry = false) {
  if (busy.value) return
  const { azimuth, altitude } = study.view
  const dir = { azimuthDeg: azimuth, altitudeDeg: altitude }
  const sample = retry ? snapshots[kind].value?.input.sample : { utc: study.utcMs, dir }
  // These plain JSON keys capture the exact physical inputs, including the
  // selected layer and frozen values, without crossing Vue proxy boundaries.
  const keys = [...new Set(fields.value.map((f) => f.key))]
  const input: Request = {
    ...(directStudy && { extinction: study.conditions().extinction }),
    fields: keys.map((k) => JSON.parse(k)),
    terrain: toRaw(study.terrain),
    ...(kind === 'sky' && sample && { sample }),
  }
  const at = key.value
  busy.value = kind
  snapshots[kind].value = undefined
  function finish(data: (Result | null)[]) {
    busy.value = null
    if (key.value !== at) return
    snapshots[kind].value = { input, results: new Map(keys.map((k, i) => [k, data[i] ?? null])) }
  }
  const failed = () => {
    stop()
    finish([])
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
    job.onmessage = ({ data }: MessageEvent<(Result | null)[]>) => {
      if (worker === job) finish(data)
    }
    job.postMessage(input)
  } catch {
    failed()
  }
}
</script>
<template>
  <DirectReadings v-if="directStudy" :study="study" />
  <p v-else-if="lightingStudy">
    Both views share one physical field. Lighting changes keep these direct measurements valid.
  </p>
  <p v-else-if="morphologyStudy && s.axis === 'sampling'">
    Both sampling methods use the same physical field.
  </p>
  <p v-if="morphologyStudy && s.isolation !== 'both'">
    Only the {{ s.isolation }} layer is included.
  </p>
  <h3 v-if="directStudy">Sky coverage</h3>
  <template v-for="{ kind, columns, rows, failed } in tables" :key="kind">
    <button v-if="kind === 'sky'" class="ui-button" :disabled="!!busy" @click="calculate('sky')">
      <Crosshair />{{ busy === 'sky' ? 'Reading…' : 'Read sky at center' }}
    </button>
    <template v-else>
      <h3>{{ lightingStudy ? study.scene.name : 'Moonlit Geminids' }}</h3>
      <button class="ui-button" :disabled="!!busy" @click="calculate('meteor')">
        <ScanLine />{{ busy === 'meteor' ? 'Measuring…' : 'Measure meteor' }}
      </button>
      <template v-if="lightingStudy">
        <div
          v-if="targets.length"
          class="peak-list"
          role="group"
          aria-label="Pause at a measured peak"
        >
          <button
            v-for="t in targets"
            :key="t.label"
            class="carbon-button"
            :aria-label="t.label"
            :aria-description="t.utc === undefined ? t.reason : time(t.utc)"
            :data-utc="t.utc"
            :disabled="t.utc === undefined"
            :aria-current="!study.playing && study.utcMs === t.utc ? 'time' : undefined"
            @click="jump(t.utc)"
          >
            {{ t.label }}
            <span>{{ t.utc === undefined ? t.reason : time(t.utc) }}</span>
          </button>
        </div>
        <div class="crossing-controls" role="group" aria-label="Step through crossing">
          <button
            class="carbon-icon"
            :disabled="!study.playing && study.elapsedMs === 0"
            aria-label="Step back"
            title="Step back ([)"
            @click="study.seek(study.elapsedMs - s.stepMs)"
          >
            <StepBack />
          </button>
          <select class="ui-field" aria-label="Step interval" v-model.number="s.stepMs">
            <option v-for="n in [1, 10, 100]" :key="n" :value="n">{{ n }} ms</option>
          </select>
          <button
            class="carbon-icon"
            aria-label="Step forward"
            title="Step forward (])"
            @click="study.seek(study.elapsedMs + s.stepMs)"
          >
            <StepForward />
          </button>
        </div>
        <p class="crossing-clock" aria-live="polite">
          {{ study.playing ? 'Stepping pauses playback.' : 'Paused · ' + time(study.utcMs) }}
        </p>
      </template>
    </template>
    <div role="status" aria-atomic="true">
      <template v-if="rows.length">
        <table v-if="split" class="lab-table model-table">
          <thead>
            <tr>
              <th>{{ kind === 'sky' ? 'Snapshot' : 'Flight' }} · UTC</th>
              <th v-for="(column, i) in columns" :key="i" scope="col">
                {{ i === 0 ? 'Left' : 'Right' }}<br />{{ column.name }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row">
              <th scope="row">{{ row }}</th>
              <td v-for="(column, i) in columns" :key="i">
                {{ column.values[row]?.replace(' UTC', '') ?? '—' }}
              </td>
            </tr>
          </tbody>
        </table>
        <template v-else>
          <p v-if="morphologyStudy">{{ columns[0]!.name }}</p>
          <dl class="ui-readings">
            <template v-for="row in rows" :key="row"
              ><dt>{{ row }}</dt>
              <dd>{{ columns[0]!.values[row] }}</dd></template
            >
          </dl>
        </template>
      </template>
      <p v-if="failed.length" class="seed-warning">
        {{ morphologyStudy ? failed.join(', ') + ' · ' : '' }}Measurement unavailable.
        <button class="phase-link" :disabled="!!busy" @click="calculate(kind, true)">Retry</button>
      </p>
    </div>
    <p v-if="kind === 'sky'">
      Count each visible direction once if clouds remove at least 9.52% of direct light. The
      estimate excludes terrain from {{ skySamples }} evenly spaced directions. Transmission at
      center excludes terrain and clear air.
    </p>
    <p v-else>
      Same flight and 0.20 mag per air mass in both cases. This compares direct light only. A
      negative shift means the peak arrived earlier.
    </p>
  </template>
  <button v-if="study.scene.source !== 'AU09'" class="ui-button" @click="study.select('CL06')">
    Open Moonlit Geminids
  </button>
</template>
