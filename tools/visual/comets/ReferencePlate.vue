<script setup lang="ts">
import { X } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import { draw } from './drawing'
import { plate, type Field, type Point } from './geometry'
import { references, type PlateId } from './reference'
import type { Study } from './study'
import { bookmarks } from './transport'

const { study } = defineProps<{ study: Study }>()
const modal = useTemplateRef('modal')
const title = useId()
const id = ref<PlateId>(study.scene.id)
const field = ref<Field>(32)
const scales: readonly Field[] = [72, 32, 12]
const hasZoom = computed(() => ['N4', 'H1', 'M2'].includes(id.value))
const reference = computed(() => references[id.value])
const description = computed(() => {
  if (id.value === 'M4') return 'The head is below the horizon. Part of the fan remains visible.'
  if (id.value.startsWith('M')) return 'Dark lanes separate pale bands in a curved dust fan.'
  if (id.value.startsWith('H')) return 'A fine blue tail separates from a broader ivory plume.'
  return id.value === 'N1'
    ? 'A tiny pale stroke in dawn twilight.'
    : 'A pale plume fades into twilight.'
})
const image = ref('')
const failed = ref(false)
let resume = false
let frame = 0
let timer = 0

function render() {
  if (!modal.value?.open) return
  try {
    const { star, ...geometry } = plate(id.value, field.value)
    const stars: Point[] = []
    // Recovery reads only the coordinates and magnitude. The full records
    // already loaded for the sky also carry the Phase A color index.
    for (const body of study.starCatalog()) {
      const q = star(body.raDeg, body.decDeg)
      if (q && q.u >= 0 && q.u < 1 && q.v >= 0 && q.v < 1) {
        const color = 'bv' in body && typeof body.bv === 'number' ? body.bv : 0.5
        stars.push({ ...q, magnitude: body.magnitude, color })
      }
    }
    image.value = draw({ field: geometry, stars })
  } catch {
    failed.value = true
  }
}

function cancelDrawing() {
  cancelAnimationFrame(frame)
  window.clearTimeout(timer)
}
function prepare(size: Field) {
  cancelDrawing()
  field.value = size
  image.value = ''
  failed.value = false
  // Let the modal and its status paint before baking a single static plate.
  frame = requestAnimationFrame(() => {
    timer = window.setTimeout(render, 0)
  })
}

function show() {
  if (!study.ready || !modal.value || modal.value.open) return
  const mark = bookmarks(study.scene).find((m) => m.utcMs === study.utcMs)
  id.value = mark?.id ?? study.scene.id
  // Pause in place without cancelling a held replay endpoint.
  resume = study.playing
  study.playing = false
  modal.value.showModal()
  prepare(32)
}
function close() {
  modal.value?.close()
}
function dismissed() {
  cancelDrawing()
  image.value = ''
  if (resume && study.ready) study.playing = true
  resume = false
}
function match() {
  if (!study.ready) return
  const target = plate(id.value, field.value)
  resume = false
  study.settings.freeze = false
  study.seek(Date.parse(reference.value.utc) - study.scene.startUtcMs)
  Object.assign(study.view, {
    azimuth: target.cameraAz,
    altitude: target.cameraAlt,
    fov: target.degrees,
  })
  close()
}

onBeforeUnmount(cancelDrawing)
defineExpose({ show, close })
</script>

<template>
  <dialog
    ref="modal"
    class="carbon-surface reference"
    :aria-labelledby="title"
    @keydown.stop
    @close="dismissed"
  >
    <div class="head">
      <h2 :id="title">Phase A reference</h2>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Close reference"
        autofocus
        @click="close"
      >
        <X aria-hidden="true" />
      </button>
    </div>
    <div class="figure">
      <img
        v-if="image"
        :src="image"
        :alt="study.scene.name + ' · ' + id + ' at ' + field + '°. ' + description"
      />
      <div v-else-if="failed">
        <p role="alert">The reference could not be drawn.</p>
        <button class="carbon-button" type="button" @click="prepare(field)">Retry</button>
      </div>
      <p v-else role="status">Drawing the reference…</p>
    </div>
    <div class="info">
      <div>
        <strong>{{ id }} · {{ study.scene.name }} · {{ reference.site.name }}</strong>
        <time :datetime="reference.utc">
          {{ reference.utc.slice(0, 10) }} · {{ reference.utc.slice(11, 16) }} UTC
        </time>
      </div>
      <div v-if="hasZoom" role="group" aria-label="Vertical field of view" class="scales">
        <button
          v-for="size in scales"
          :key="size"
          type="button"
          class="carbon-button"
          :aria-pressed="field === size"
          @click="prepare(size)"
        >
          {{ size }}°
        </button>
      </div>
      <span v-else>32° vertical field</span>
      <p>
        Illustrated light and terrain. Match pauses at this time and framing.
        <span v-if="study.settings.freeze">Hold comet will turn off.</span>
      </p>
      <button class="carbon-primary" type="button" :disabled="!study.ready" @click="match">
        Match reference
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.reference {
  width: min(946px, 96vw);
  border-radius: var(--carbon-radius);
  pointer-events: auto;
  overscroll-behavior: contain;
}
.reference[open] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(88px, 1fr) auto;
}
.reference::backdrop {
  background: #040609b3;
  backdrop-filter: none;
}
.head,
.info,
.scales {
  display: flex;
  align-items: center;
  gap: 8px;
}
.head,
.info {
  justify-content: space-between;
  padding: 8px 12px;
}
.head h2 {
  font-size: 16px;
  margin: 0;
  padding: 0;
}
.figure {
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  align-self: center;
  place-items: center;
  background: #090b0f;
  width: 100%;
  aspect-ratio: 16 / 10;
  max-height: 100%;
  min-height: 88px;
}
.figure img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.info {
  flex-wrap: wrap;
}
.info p {
  max-width: 41ch;
  font-size: 13px;
  color: var(--carbon-soft);
}
time {
  display: block;
  color: var(--carbon-soft);
  font: 13px/1.5 var(--carbon-mono);
}
.scales {
  gap: 2px;
}
.scales button[aria-pressed='true']::before {
  content: '';
  background: currentColor;
  width: 5px;
  height: 5px;
  border-radius: 50%;
}
@media (max-width: 760px) {
  .info .carbon-primary {
    flex: 1 0 auto;
  }
  .info p {
    max-width: none;
  }
}
@media (max-height: 540px) {
  .head,
  .info {
    padding: 4px 8px;
    gap: 4px;
  }
}
@media (max-height: 460px) and (min-width: 530px) {
  .reference[open] {
    grid-template-columns: minmax(0, 1fr) 214px;
    grid-template-rows: auto 1fr;
  }
  .figure {
    grid-column: 1;
    grid-row: 1 / 3;
    max-height: calc(var(--dialog-limit) - 2px);
  }
  .info {
    align-content: start;
    padding-top: 0;
  }
}
</style>
