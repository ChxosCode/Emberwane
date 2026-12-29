<script setup lang="ts">
import { computed } from 'vue'
import { graphValue } from './graph'
import type { EnvironmentStudy } from './environmentStudy'

const props = defineProps<{ experiment: EnvironmentStudy; disabled: boolean }>()
const sample = computed(() => props.experiment.reading?.result)
function stamp(time: number) {
  return new Date(time).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
}
const obstruction = {
  horizon: 'Below the horizon',
  terrain: 'Behind terrain',
  moon: 'Behind the Moon',
  sun: 'Behind the Sun',
  none: 'Open',
}
const assessment = {
  difficult: 'Difficult to distinguish',
  faint: 'Faint',
  prominent: 'Prominent',
  obscured: 'Obscured',
}
function percent(fraction: number | null) {
  if (fraction === null) return '—'
  if (fraction === 0) return '0%'
  if (fraction === 1) return '100%'
  const value = fraction * 100
  return value < 0.01 ? '<0.01%' : value > 99.99 ? '>99.99%' : value.toFixed(2) + '%'
}
</script>
<template>
  <section class="visibility" aria-label="Visibility reading">
    <button class="carbon-button reset" :disabled="disabled" @click="experiment.read">
      {{ sample ? 'Refresh visibility' : 'Read visibility' }}
    </button>
    <p v-if="!sample">Sample the head, coma and camera center at this instant.</p>
    <template v-else>
      <div role="status">
        <p v-if="experiment.stale" class="caution">
          Earlier reading · time, view or conditions changed.
        </p>
        <p>
          Sky · {{ stamp(sample.skyUtcMs)
          }}<br v-if="sample.skyUtcMs !== sample.appearanceUtcMs" /><template
            v-if="sample.skyUtcMs !== sample.appearanceUtcMs"
            >Appearance · {{ stamp(sample.appearanceUtcMs) }}</template
          >
        </p>
        <h3>Coma · {{ assessment[sample.contrast] }}</h3>
      </div>
      <dl>
        <dt>Above atmosphere</dt>
        <dd>{{ graphValue('magnitude', sample.magnitude) }}</dd>
        <dt>Received at site</dt>
        <dd>
          {{
            sample.receivedMagnitude === null
              ? 'Blocked'
              : graphValue('magnitude', sample.receivedMagnitude)
          }}
        </dd>
        <dt>Mean transmission</dt>
        <dd>{{ percent(sample.comaTransmission) }}</dd>
      </dl>
      <p>Estimated contrast of the historical coma. The tail can remain visible independently.</p>
      <details open class="activity-details">
        <summary>Head and camera sightlines</summary>
        <template v-for="(ray, index) in [sample.head, sample.probe]" :key="index">
          <h3>{{ index ? 'Camera center' : 'Head center' }}</h3>
          <dl>
            <dt>Azimuth / altitude</dt>
            <dd>{{ ray.azimuthDeg.toFixed(2) }}° / {{ ray.altitudeDeg.toFixed(2) }}°</dd>
            <template v-if="ray.obstruction === 'none'">
              <dt>Sky · mag/arcsec²</dt>
              <dd>{{ ray.skyMag?.toFixed(2) }}</dd>
              <dt>Air extinction</dt>
              <dd>{{ ray.airLossMag?.toFixed(2) }} mag</dd>
              <dt>Through air</dt>
              <dd>{{ percent(ray.airTransmission) }}</dd>
              <dt>Through clouds</dt>
              <dd>{{ percent(ray.cloudTransmission) }}</dd>
            </template>
            <template v-else
              ><dt>Obstruction</dt>
              <dd>{{ obstruction[ray.obstruction] }}</dd></template
            >
            <dt>Total transmission</dt>
            <dd>{{ percent(ray.totalTransmission) }}</dd>
          </dl>
        </template>
        <p>
          Transmission describes direct light along the sightline. It cannot measure a tail’s
          visible length.
        </p>
      </details>
    </template>
  </section>
</template>
<style scoped>
.visibility .reset {
  width: 100%;
}
.visibility dl {
  font-size: 12px;
}
.visibility h3 {
  margin-top: 10px;
}
@media (max-width: 360px) {
  .visibility dl {
    grid-template-columns: 1fr;
  }
  .visibility dd {
    text-align: left;
  }
}
</style>
