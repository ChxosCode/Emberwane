<script setup lang="ts">
import { computed, shallowRef, ref, watch } from 'vue'
import type { useCloudStudy } from './study'
import { baselineLimit } from '../../../src/simulation/perception/stimulus'
import { cloudEnvironment } from '../../../src/simulation/clouds/environment'
import { interactionField, treatments } from './interaction'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import type { D2Snapshot } from './d2Lighting'
const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const settings = study.settings
const capture = shallowRef<ReturnType<typeof sample>>()
const stale = ref(false)
watch(
  [
    () => settings.field,
    () => settings.treatment,
    () => settings.structure,
    () => study.terrain,
    () => study.moonlight,
    () => study.sunlight,
  ],
  () => {
    capture.value = undefined
    stale.value = false
  },
)
const mode = computed(() => settings.treatment)
function sample(s: D2Snapshot) {
  const d = { azimuthDeg: study.view.azimuth, altitudeDeg: study.view.altitude }
  const env = cloudEnvironment(
    s.base,
    interactionField(settings),
    s.utc,
    mode.value === 'integrated' ? 'integrated' : 'direct',
  )
  const covered = d.altitudeDeg < 0 || (!!study.terrain && terrainBlocks(study.terrain, d))
  const sky = covered ? null : env.sample(d, s.utc)
  return {
    clock: new Date(s.utc).toISOString().slice(11, -1) + ' UTC',
    light: s.lighting,
    sunThrough: env.clouds?.sun ?? 1,
    moonThrough: env.clouds?.moon ?? 1,
    flash: s.flash,
    sun: s.base.sky.sun.altitudeDeg > 0 && study.sunlight,
    moon: s.base.moon.altitudeDeg > 0 && study.moonlight,
    sunBlocked: study.terrain && terrainBlocks(study.terrain, s.base.sky.sun),
    moonBlocked: study.terrain && terrainBlocks(study.terrain, s.base.moon),
    dir: d,
    sky,
    pointLimit: sky ? baselineLimit(d, env, sky, s.utc) : null,
    clear: covered ? null : s.base.sample(d, s.utc),
  }
}
function read() {
  const snapshot = window.cloudLighting?.()
  if (
    !snapshot ||
    snapshot.scene !== study.scene.id ||
    snapshot.treatment !== settings.treatment ||
    snapshot.utc !== study.utcMs ||
    snapshot.inputs.field !== settings.field ||
    snapshot.inputs.structure !== settings.structure
  ) {
    stale.value = true
    capture.value = undefined
    return
  }
  stale.value = false
  capture.value = sample(snapshot)
}
const percent = (x: number) =>
  x > 0 && x < 0.0001 ? '<0.01%' : x < 1 && x > 0.9999 ? '>99.99%' : (x * 100).toFixed(2) + '%'
function lux(x: number) {
  return x >= 1
    ? x.toPrecision(4) + ' lx'
    : x >= 0.001
      ? (x * 1000).toPrecision(4) + ' mlx'
      : (x * 1e6).toPrecision(3) + ' µlx'
}
</script>
<template>
  <p>{{ study.scene.detail }}</p>
  <button class="ui-button" @click="read">Read environment</button>
  <p v-if="stale" role="status">The sky is updating. Try again after the next frame.</p>
  <div v-if="capture" role="status" aria-live="polite">
    <p>{{ treatments[mode] }} · {{ capture.clock }}</p>
    <dl class="ui-readings" aria-label="Environmental lighting">
      <dt>Azimuth / altitude</dt>
      <dd>{{ capture.dir.azimuthDeg.toFixed(1) }}° / {{ capture.dir.altitudeDeg.toFixed(1) }}°</dd>
      <template v-if="capture.sky && capture.clear">
        <dt>Clear background</dt>
        <dd>{{ capture.clear.skyMag.toFixed(2) }} mag/arcsec²</dd>
        <dt>Local background</dt>
        <dd>{{ capture.sky.skyMag.toFixed(2) }} mag/arcsec²</dd>
        <dt>Background limit</dt>
        <dd>{{ capture.sky.limit.toFixed(2) }} mag</dd>
        <dt>Star limit at center</dt>
        <dd>{{ capture.pointLimit?.toFixed(2) }} mag</dd>
      </template>
      <template v-else
        ><dt>At center</dt>
        <dd>Below skyline</dd></template
      >
      <template v-if="mode === 'integrated'">
        <template v-if="capture.sun"
          ><dt>Sun through clouds</dt>
          <dd>{{ percent(capture.sunThrough) }}</dd>
          <template v-if="capture.sunBlocked"
            ><dt>Sun center</dt>
            <dd>Behind terrain</dd></template
          ></template
        >
        <template v-if="capture.moon"
          ><dt>Moon through clouds</dt>
          <dd>{{ percent(capture.moonThrough) }}</dd>
          <template v-if="capture.moonBlocked"
            ><dt>Moon center</dt>
            <dd>Behind terrain</dd></template
          ></template
        >
        <template v-if="capture.light.auroraLux > 0"
          ><dt>Diffuse aurora</dt>
          <dd>{{ lux(capture.light.auroraLux) }}</dd></template
        >
      </template>
      <dt>Clear ground</dt>
      <dd>{{ lux(capture.light.clearLux) }}</dd>
      <dt>Disk light</dt>
      <dd>{{ lux(capture.light.directLux) }}</dd>
      <dt>Diffuse sky</dt>
      <dd>{{ lux(capture.light.ambientLux) }}</dd>
      <dt>Ground total</dt>
      <dd>{{ lux(capture.light.baselineLux) }}</dd>
      <template v-if="capture.flash">
        <dt>Thermal events</dt>
        <dd>{{ capture.flash.authored }} applied · {{ capture.flash.generated }} generated</dd>
        <dt>Clear flash</dt>
        <dd>{{ lux(capture.flash.clearLux) }}</dd>
        <dt>Direct flash</dt>
        <dd>{{ lux(capture.flash.directLux) }}</dd>
        <dt>Cloud scatter</dt>
        <dd>{{ lux(capture.flash.cloudLux) }}</dd>
      </template>
    </dl>
    <p v-if="capture.flash?.hidden">Under 5% of the clear direct flash reaches the observer.</p>
    <p>
      Ground readings estimate steady light on a horizontal surface. The background excludes
      flashes. Flash readings show direct normal and scattered horizontal light separately.
    </p>
    <p v-if="mode === 'direct'">
      Direct uses clear background and ground estimates for comparison. Individual sky objects still
      pass through clouds.
    </p>
  </div>
</template>
