<script setup lang="ts">
import { computed, defineComponent, ref, shallowRef, toRaw, useTemplateRef, watch } from 'vue'
import { Monitor, Pause, Play, RotateCcw, Smartphone } from '@lucide/vue'
import { landscapes } from '../../../src/landscapes/registry'
import { conditionsSummary } from '../../../src/observer/conditionPresets'
import { useCelestial } from '../../../src/observer/useCelestial'
import { frameOpportunity, type Opportunity, type Viewport } from '../../../src/opportunities'
import { cloudPreset, cloudPresets } from '../../../src/simulation/clouds/config'
import { LunarStatus, useSkyStudy } from '../useSkyStudy'
import { interval, openingLabel, reviewScenario, stamp, type LocalSky } from './review'

const props = defineProps<{ suggestion: Opportunity; local: LocalSky; viewport: Viewport }>()
const emit = defineEmits<{ visit: [item: Opportunity] }>()
const original = ref(false)
watch(
  () => props.suggestion,
  () => {
    original.value = false
  },
)
const item = computed(() => (original.value && props.suggestion.original) || props.suggestion)
function compare(showOriginal: boolean) {
  original.value = showOriginal
  emit('visit', props.suggestion)
}
const narrow = defineModel<boolean>('narrow', { required: true })
const canvas = useTemplateRef('canvas')
const framing = computed(() => frameOpportunity(item.value, props.viewport))
function shot() {
  return {
    id: item.value.id + '/' + item.value.utcMs,
    startUtcMs: item.value.utcMs,
    view: framing.value ?? item.value.view,
    item: item.value,
    local: props.local,
  }
}

const study = useSkyStudy(canvas, {
  scenes: [],
  initial: shot(),
  siteOf: ({ item }) => item.site,
  scenario: ({ item, local, view }) => reviewScenario(item, local, view),
  openingUtc: ({ item }) => item.utcMs,
  endUtc: ({ item }) => item.playback?.endUtcMs ?? item.endUtcMs,
  settings: () => ({}),
  configure: () => null,
})

// Let the observer finish its atomic activation before applying a more
// recent selection. Aspect changes can keep the same sky and replay time.
const current = computed(() => {
  const scene = toRaw(study.scene)
  return scene.item === item.value && scene.local === props.local
})
watch(
  [() => study.ready, current, framing],
  () => {
    if (!study.ready) return
    if (!current.value) return void study.openShot(shot())
    Object.assign(study.view, framing.value ?? item.value.view)
    study.redraw()
  },
  { flush: 'post' },
)

// Like the lunar map, the comet's dust can finish after the first draw.
// Read the observer's own status from a child under its Vue provider.
const nav = shallowRef<ReturnType<typeof useCelestial>>()
const DustStatus = defineComponent({
  setup() {
    nav.value = useCelestial()
    return () => null
  },
})
const dust = computed(() => item.value.family === 'comets' && nav.value?.cometStatus)
const ready = computed(
  () => current.value && study.ready && dust.value !== 'preparing' && dust.value !== 'failed',
)
const weather = computed(() => props.local.clouds && cloudPreset(props.local.clouds))
function replay() {
  const { playback, utcMs } = item.value
  if (!study.playing) emit('visit', props.suggestion)
  if (study.playing || !playback) study.toggle()
  else study.replayWindow(0, playback.endUtcMs - utcMs, playback.speed)
}
</script>

<template>
  <LunarStatus />
  <DustStatus />
  <div class="line">
    <div>
      <h2>{{ item.title }}</h2>
      <p>{{ item.place.name }} · {{ stamp(item.utcMs, item.place.zone) }}</p>
    </div>
    <div class="actions" role="group" aria-label="Preview aspect">
      <button class="carbon-button" :aria-pressed="!narrow" @click="narrow = false">
        <Monitor />Wide
      </button>
      <button class="carbon-button" :aria-pressed="narrow" @click="narrow = true">
        <Smartphone />Narrow
      </button>
    </div>
  </div>
  <div v-if="suggestion.original" class="actions" role="group" aria-label="Compare opening times">
    <button class="carbon-button" :aria-pressed="!original" @click="compare(false)">
      Clearer · {{ openingLabel(suggestion) }}
    </button>
    <button class="carbon-button" :aria-pressed="original" @click="compare(true)">
      Original · {{ openingLabel(suggestion.original) }} · {{ suggestion.original.visibility }}
    </button>
  </div>
  <p class="cue">{{ item.cue }}</p>
  <p class="caution" v-if="!framing">
    This aspect cannot fit the targets. Showing the original view.
  </p>
  <p class="caution" v-for="warning in item.warnings" :key="warning">{{ warning }}</p>
  <div class="plate" :style="{ '--ratio': viewport.width / viewport.height }">
    <canvas
      ref="canvas"
      :key="study.canvasKey"
      :aria-label="item.title + ' over ' + item.place.name"
      :aria-busy="!ready"
    />
    <div v-if="!ready" class="message" role="status">
      <template v-if="study.error">
        {{ study.error }}
        <button class="carbon-primary" @click="study.retry">Retry</button>
      </template>
      <template v-else-if="dust === 'failed'">
        Could not render the dust tail.
        <button class="carbon-primary" @click="nav?.retryComet()">Retry dust</button>
      </template>
      <template v-else-if="dust === 'preparing'">Preparing comet dust…</template>
      <template v-else-if="item.origin === 'local' && local.clouds"
        >Preparing clouds and sky… The first cloudy view can take longer.</template
      >
      <template v-else>Rendering sky…</template>
    </div>
  </div>
  <div class="line">
    <time v-if="ready" :datetime="new Date(study.utcMs).toISOString()">
      {{ stamp(study.utcMs, item.place.zone, true) }}
    </time>
    <div class="actions" v-if="item.playback || item.family === 'meteors'">
      <button class="carbon-primary" :disabled="!ready" @click="replay">
        <Pause v-if="study.playing" /><Play v-else />
        {{
          study.playing
            ? 'Pause'
            : item.playback
              ? 'Replay ' + item.playback.speed + '×'
              : 'Watch 1×'
        }}
      </button>
      <button class="carbon-button" :disabled="!ready" @click="study.seek(0)">
        <RotateCcw />Opening
      </button>
    </div>
  </div>
  <p v-if="item.endUtcMs > item.startUtcMs">
    {{ item.playback ? 'Transition' : 'Window' }} ·
    {{ interval(item.startUtcMs, item.endUtcMs, item.place.zone) }}
  </p>
  <p>
    <strong :class="{ caution: item.visibility !== 'clear' }"
      >{{ item.playback ? 'Replay visibility' : 'Visibility at ' + openingLabel(item) }} ·
      {{ item.visibility }}</strong
    >
    · {{ landscapes[item.landscapeId].name }} ·
    {{ item.origin === 'local' ? conditionsSummary(local.conditions) : 'Natural reference sky' }}
    <template v-if="item.origin === 'local' && weather">
      · {{ cloudPresets[weather].name }} clouds</template
    >
  </p>
  <details>
    <summary>Opening measurements</summary>
    <p>
      {{ item.origin }} · {{ item.family }} · {{ item.kind }} ·
      {{ new Date(item.utcMs).toISOString() }}
    </p>
    <p v-if="ready">
      Camera · {{ study.view.azimuth.toFixed(1) }}° az · {{ study.view.altitude.toFixed(1) }}° alt ·
      {{ study.view.fov.toFixed(1) }}° field
    </p>
    <p v-for="target in item.targets" :key="target.name">
      {{ target.name }} · {{ target.azimuthDeg.toFixed(2) }}° az ·
      {{ target.altitudeDeg.toFixed(2) }}° alt
    </p>
    <p>Clear-sky ranking heuristic · {{ item.quality.toFixed(3) }}</p>
    <p v-for="(value, name) in item.metrics" :key="name">
      {{ name }} {{ Number(value.toPrecision(5)) }}
    </p>
  </details>
</template>
