<script setup lang="ts">
import { decimal, significant as number, standalone } from '../observer/measurements'
import { trainLightStatus } from '../observer/studyInterpretation'
import { sumInventory } from '../simulation/composition'
import type { TrainSample } from '../simulation/trains'
defineProps<{ sample: TrainSample }>()
</script>

<template>
  <div class="metrics study-data" role="group" aria-label="Train measurements">
    <div class="kicker study-label">Received light · relative</div>
    <div data-testid="train-data-flux" class="value study-value ui-number">
      {{ number(sample.flux) }}
    </div>
    <dl class="ui-readings">
      <dt class="fast">Afterglow</dt>
      <dd>{{ number(sample.afterglow) }}</dd>
      <dt class="slow">Persistent</dt>
      <dd>{{ number(sample.persistent) }}</dd>
      <dt>Peak / deg²</dt>
      <dd>{{ number(sample.peakSurface) }}</dd>
      <dt>Vapor so far</dt>
      <dd>{{ standalone(sumInventory(sample.activeMg), 'mg') }}</dd>
    </dl>
    <template v-if="sample.centroid">
      <div class="kicker study-label">Train geometry</div>
      <dl class="ui-readings">
        <dt>Source layer</dt>
        <dd>{{ sample.minHeightKm?.toFixed(1) }}–{{ sample.maxHeightKm?.toFixed(1) }} km</dd>
        <dt>Length</dt>
        <dd>{{ sample.lengthKm.toFixed(2) }} km</dd>
        <dt>Angular span</dt>
        <dd>{{ sample.extentDeg.toFixed(2) }}°</dd>
        <dt>Mean drift</dt>
        <dd data-testid="train-data-drift">{{ standalone(sample.displacementM, 'm', 0) }}</dd>
        <dt>Width σ</dt>
        <dd>{{ decimal(sample.sigmaM, 1, true) }} m</dd>
        <dt>Centroid</dt>
        <dd>
          {{ sample.centroid.azimuthDeg.toFixed(1) }}° /
          {{ sample.centroid.altitudeDeg.toFixed(1) }}°
        </dd>
      </dl>
      <p>Layer, length and span use the central 98% of light. Centroid is azimuth / altitude.</p>
    </template>
    <p v-else>
      {{ trainLightStatus(sample) }}
      {{
        sample.intrinsic > 0
          ? 'Check a different time.'
          : 'Check the Light settings or jump to flight end.'
      }}
    </p>
  </div>
</template>

<style scoped>
.fast {
  color: #7be6d7;
}
.slow {
  color: #ffb567;
}
</style>
