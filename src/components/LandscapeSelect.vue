<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import { ChevronRight } from '@lucide/vue'
import { landscapes, type LandscapeId } from '../landscapes/registry'
import type { Horizontal } from '../astronomy/frames'
import { useLandscape } from '../observer/useLandscape'
import { decimal } from '../observer/measurements'
import { landscapeSources, type LandscapeQuality } from '../renderer/skyAssets'
import HorizonProfile from './HorizonProfile.vue'
import LandscapeStatus from './LandscapeStatus.vue'

const props = defineProps<{ modelValue?: LandscapeId; radiant?: Horizontal | null }>()
const emit = defineEmits<{ 'update:modelValue': [id: LandscapeId] }>()
const landscape = useLandscape()
const staged = computed(() => props.modelValue !== undefined)
const switching = computed(
  () => !staged.value && landscape.intent === 'live' && (landscape.pending || landscape.failure),
)
const id = computed(
  () =>
    props.modelValue ?? (switching.value && landscape.pending ? landscape.pending : landscape.id),
)
const scene = computed(() => landscapes[id.value])
const mask = computed(() => (landscape.id === id.value ? landscape.terrain : null))
const details = ref(false)
const showStatus = computed(() => !!switching.value && landscape.phase !== 'pending')
const byQuality = computed(() => details.value && landscape.qualityChange)
const selector = useTemplateRef('selector')
const quality = useTemplateRef('quality')
const active = computed(() => (landscape.activeQuality === 'high' ? 'High (8K)' : 'Compact (4K)'))
const description = useId()

function choose(event: Event) {
  const value = (event.target as HTMLSelectElement).value as LandscapeId
  if (staged.value) emit('update:modelValue', value)
  else if (value === landscape.id) landscape.cancel()
  else landscape.switchTo(value)
}

function changeQuality(event: Event) {
  landscape.setQuality((event.target as HTMLSelectElement).value as LandscapeQuality)
}
function resolveChange(action: 'cancel' | 'retry') {
  const origin = landscape.qualityChange ? (quality.value ?? selector.value) : selector.value
  landscape[action]()
  origin?.focus()
}
// A folded drawer or hidden map pane can remain mounted. Hand feedback
// back to the application when the local control no longer has a box.
let resize: ResizeObserver | undefined
onMounted(() => {
  if (staged.value || !selector.value) return
  function update() {
    landscape.setSelectorVisible(!!selector.value?.getClientRects().length)
  }
  resize = new ResizeObserver(update)
  resize.observe(selector.value)
  update()
})
onBeforeUnmount(() => {
  resize?.disconnect()
  if (!staged.value) landscape.setSelectorVisible(false)
})
</script>

<template>
  <div class="landscape" :class="{ staged }" data-landscape>
    <label class="choice">
      Landscape
      <select
        ref="selector"
        class="ui-field"
        aria-label="Landscape"
        :aria-busy="!!switching && !!landscape.pending && !landscape.qualityChange"
        :aria-describedby="
          staged ? description + ' ' + description + '-sky' : mask?.stats ? description : undefined
        "
        :value="id"
        @change="choose"
      >
        <option v-for="item in landscapes" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
    </label>
    <LandscapeStatus
      v-if="showStatus && !byQuality"
      class="switching"
      @cancel="resolveChange('cancel')"
      @retry="resolveChange('retry')"
    />
    <template v-if="staged">
      <div v-if="id !== 'open-sky'" class="thumbnail">
        <img :key="id" :src="landscapeSources[id].preview" alt="" width="720" height="100" />
      </div>
      <p :id="description">{{ scene.description }}</p>
      <div class="preview-stats stat" :id="description + '-sky'">
        <span title="Fraction of sky area above the horizon with an open line of sight">
          Visible sky <b class="ui-number">{{ decimal(scene.previewVisiblePercent, 1, true) }}%</b>
        </span>
        <span>
          Highest obstruction
          <b class="ui-number">{{ decimal(scene.previewHighestDeg, 2, true) }}°</b>
        </span>
      </div>
    </template>
    <details
      :open="details"
      v-else-if="mask?.stats"
      @toggle="details = ($event.target as HTMLDetailsElement).open"
    >
      <summary>
        <span><ChevronRight :size="14" aria-hidden="true" />Landscape details</span>
        <span class="stat" :id="description" data-testid="landscape-visible"
          >Visible sky
          <b class="ui-number">{{ decimal(mask.stats.openFraction * 100, 1, true) }}%</b></span
        >
      </summary>
      <template v-if="details">
        <p v-if="id === 'open-sky'">
          {{ scene.description }} Objects below the horizon stay hidden.
        </p>
        <template v-else>
          <HorizonProfile :mask="mask" :radiant="radiant ?? null" />

          <dl class="ui-readings">
            <dt>Highest obstruction</dt>
            <dd>{{ decimal(mask.stats.highestDeg, 2, true) }}°</dd>
            <dt>Sky area visible</dt>
            <dd>{{ decimal(mask.stats.openFraction * 100, 2, true) }}%</dd>
          </dl>
          <p>
            {{ scene.credit }}. The terrain is independent of your location. Sightings also depend
            on brightness and gaze.
          </p>
          <label class="choice quality">
            Landscape quality
            <select
              ref="quality"
              class="ui-field"
              :value="landscape.quality"
              :aria-busy="landscape.qualityChange && !!landscape.pending"
              :aria-describedby="description + '-quality'"
              @change="changeQuality"
            >
              <option value="auto">Auto</option>
              <option value="compact">Compact</option>
              <option value="high">High</option>
            </select>
          </label>
          <p :id="description + '-quality'">
            <span role="status" :class="{ fallback: landscape.fallback }">
              <template v-if="landscape.fallback">High unavailable. </template>Using {{ active }}.
            </span>
            Image detail only. Meteor visibility stays the same.
          </p>
          <template v-if="id === 'open-prairie'">
            <label class="choice motion">
              Grass motion
              <input
                type="checkbox"
                :checked="landscape.grassMotion"
                :disabled="landscape.reducedMotion"
                :aria-describedby="description + '-motion'"
                @change="landscape.setGrassMotion(($event.target as HTMLInputElement).checked)"
              />
            </label>
            <p :id="description + '-motion'">
              {{
                landscape.reducedMotion
                  ? 'Paused by your device’s reduced motion setting.'
                  : 'Look below the horizon at 1×. Grass stays still at 30× and faster.'
              }}
            </p>
          </template>
        </template>
        <LandscapeStatus
          v-if="showStatus && byQuality"
          class="switching"
          @cancel="resolveChange('cancel')"
          @retry="resolveChange('retry')"
        />
      </template>
    </details>
  </div>
</template>

<style scoped>
.landscape {
  margin-bottom: var(--space-2);
  color: var(--secondary);
  font-size: var(--size-note);
  line-height: 1.4;
  border-bottom: 1px solid var(--line);
}
.staged {
  margin-bottom: var(--space-4);
  padding-bottom: var(--space-3);
}
.choice,
summary,
summary span {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.choice,
summary {
  justify-content: space-between;
  flex-wrap: wrap;
}
.choice {
  font-size: var(--size-body);
  color: var(--text);
  gap: var(--space-2);
}
.preview-stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-1) var(--space-2);
  margin-top: var(--space-1);
}
.quality {
  margin-block: var(--space-3) var(--space-1);
}
.quality select {
  width: min(120px, 45%);
}
.motion {
  min-height: var(--control-height);
  margin-top: var(--space-2);
  cursor: pointer;
}
.motion input {
  width: 18px;
  height: 18px;
  margin: 0;
}
[role='status'] {
  color: var(--mint);
}
.fallback {
  color: var(--action);
}
.staged .choice {
  font-weight: 550;
  font-size: var(--size-section);
}
select {
  width: min(178px, 65%);
  padding-inline: var(--space-1);
  font-weight: 400;
}
.staged select {
  width: min(178px, 100% - 112px);
}
.switching {
  padding-block: var(--space-2);
}
.thumbnail {
  overflow: hidden;
  border-radius: var(--radius-control);
  background: linear-gradient(#121d38, #395079 43%, #925f55 74%, #1a2537);
  margin-block: var(--space-2);
}
img {
  display: block;
  width: 100%;
  height: auto;
  min-height: 42px;
  object-fit: cover;
}
summary {
  color: var(--secondary);
  padding-block: var(--space-2);
  gap: var(--space-1);
  min-height: var(--control-height);
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover,
details[open] summary {
  color: var(--mint);
}
details[open] summary svg {
  transform: rotate(90deg);
}
details[open] {
  padding-bottom: var(--space-3);
}
summary span:first-child {
  gap: 1px;
}
.stat b {
  color: var(--text);
  font-weight: 500;
}
.ui-readings {
  margin: var(--space-2) 0;
  gap: var(--space-1) var(--space-2);
  font-size: var(--size-note);
}
p {
  margin: 0;
}
@media (max-height: 760px) and (min-width: 761px) {
  .staged {
    padding-bottom: var(--space-1);
    margin-bottom: var(--space-2);
  }
  .thumbnail {
    margin-block: var(--space-1);
  }
  .thumbnail img {
    max-height: 52px;
  }
}
@media (pointer: coarse) {
  select,
  summary {
    min-height: var(--target);
  }
}
</style>
