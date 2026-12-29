<script setup lang="ts">
import { ArrowLeftRight, Columns2 } from '@lucide/vue'
import { computed } from 'vue'
import {
  historicalModes,
  sides,
  usesDust,
  type HistoricalMode,
  type Hold,
  type Settings,
} from './bridge'
import { dustStudy } from './dustStatus'

const props = defineProps<{
  settings: Settings
  canIsolatePrimary: boolean
  reference: string
  skyUtc: string
  appearanceUtc: string
}>()
const pair = computed(() => sides(props.settings))
const hasDust = computed(() => pair.value.some(usesDust))
defineEmits<{
  mode: [next: HistoricalMode]
  other: [next: HistoricalMode]
  diagnostic: [next: Settings['diagnostic']]
  split: []
  swap: []
  hold: [kind: Hold['kind'] | null]
}>()
</script>
<template>
  <section class="comparison">
    <h3>
      {{ settings.split ? (settings.swapped ? 'Right rendering' : 'Left rendering') : 'Rendering' }}
    </h3>
    <div class="modes renderings">
      <button
        v-for="(name, id) in historicalModes"
        :key="id"
        class="carbon-button"
        :aria-pressed="settings.mode === id"
        @click="$emit('mode', id)"
      >
        {{ name }}
      </button>
    </div>
    <label class="select-row">
      Compare with
      <select
        aria-label="Compare with"
        :value="settings.other"
        @change="$emit('other', ($event.target as HTMLSelectElement).value as HistoricalMode)"
      >
        <option
          v-for="(name, id) in historicalModes"
          :key="id"
          :value="id"
          :disabled="id === settings.mode"
        >
          {{ name }}
        </option>
      </select>
    </label>
    <div class="modes">
      <button
        class="carbon-button split-compact"
        :aria-pressed="settings.split"
        @click="$emit('split')"
      >
        <Columns2 />Split
      </button>
      <button class="carbon-button" :disabled="!settings.split" @click="$emit('swap')">
        <ArrowLeftRight />Swap sides
      </button>
    </div>
    <p v-if="settings.split">
      {{ historicalModes[pair[0]] }} on the left · {{ historicalModes[pair[1]] }} on the right. Drag
      the divider to compare.
    </p>
    <p v-else>Select a second rendering to split the sky, or use Split for the current pair.</p>
    <p v-if="pair.includes('fixed')">
      Fixed Hybrid keeps the original {{ reference }} appearance at every date.
    </p>
    <template v-if="hasDust">
      <h3>Dust reconstruction</h3>
      <p>
        Historical dust projects earlier releases. Refined Hybrid II revises the dust envelope and
        plasma detail. Evolving uses a scaled template.
      </p>
      <label class="select-row"
        >Dust diagnostic
        <select
          :value="settings.diagnostic"
          @change="
            $emit(
              'diagnostic',
              ($event.target as HTMLSelectElement).value as Settings['diagnostic'],
            )
          "
        >
          <option value="off">Off</option>
          <option v-if="canIsolatePrimary" value="primary">Primary dust only</option>
          <option value="age">Release age</option>
          <option value="synchrones">Synchrones</option>
          <option value="syndynes">Syndynes</option>
          <option value="axes">Reference axes</option>
        </select>
      </label>
      <p v-if="settings.diagnostic === 'primary'">
        Refined Hybrid II omits dust from modeled fragment releases. The original grains, head,
        plasma and other rendering stay in view.
      </p>
      <template v-if="settings.diagnostic === 'age' && dustStudy.maxAgeDays">
        <div class="age-key">
          <span>0 d</span><span>{{ dustStudy.maxAgeDays / 8 }} d</span
          ><span>{{ dustStudy.maxAgeDays }} d</span>
        </div>
        <p>
          Color shows the light-weighted mean time since release before artistic weighting. Both
          Refined versions use the same dust for this reading. Pink marks the oldest releases.
        </p>
      </template>
      <p v-if="settings.diagnostic === 'axes'">
        <b class="away">Cyan</b> points away from the Sun. <b class="reverse">Orange</b> points
        opposite the comet’s orbital velocity.
      </p>
      <p v-if="settings.diagnostic === 'synchrones'">
        Each curve joins grains released together, 1, 3, 7, 14, 28 or 56 days ago. Guides assume
        zero launch speed relative to the comet.
      </p>
      <p v-if="settings.diagnostic === 'syndynes'">
        Each curve holds β fixed at 0.1, 0.42, 0.7, 1, 1.3 or 1.63. β compares solar radiation
        pressure with solar gravity. Guides assume zero launch speed relative to the comet.
      </p>
      <details class="activity-details" v-if="dustStudy.ready">
        <summary>Reconstruction details · {{ dustStudy.intervalHours }} h spacing</summary>
        <dl>
          <dt>Release history</dt>
          <dd>{{ dustStudy.maxAgeDays }} d</dd>
          <dt>Particle samples</dt>
          <dd>{{ dustStudy.particles.toLocaleString('en-US') }}</dd>
          <dt>Map radius</dt>
          <dd>{{ dustStudy.coverageDeg.toFixed(1) }}°</dd>
          <dt>Light beyond map</dt>
          <dd>
            {{
              dustStudy.clippedFraction > 0 && dustStudy.clippedFraction < 0.0001
                ? '<0.01'
                : (100 * dustStudy.clippedFraction).toFixed(2)
            }}%
          </dd>
          <dt>Last map</dt>
          <dd>{{ dustStudy.ms.toFixed(1) }} ms</dd>
          <dt>Cached maps</dt>
          <dd>{{ dustStudy.count }} · {{ (dustStudy.bytes / 1048576).toFixed(1) }} MiB</dd>
        </dl>
        <p>
          Counts and light beyond the map refer to the nearest reconstruction. The Activity graph’s
          dust index and scale describe the Evolving template.
        </p>
      </details>
    </template>
    <h3>Time comparison</h3>
    <div class="modes">
      <button class="carbon-button" :aria-pressed="!settings.hold" @click="$emit('hold', null)">
        Linked
      </button>
      <button
        class="carbon-button"
        :aria-pressed="settings.hold?.kind === 'appearance'"
        @click="$emit('hold', 'appearance')"
      >
        Hold appearance
      </button>
      <button
        class="carbon-button"
        :aria-pressed="settings.hold?.kind === 'sky'"
        @click="$emit('hold', 'sky')"
      >
        Hold sky
      </button>
    </div>
    <dl>
      <dt>Sky</dt>
      <dd>{{ skyUtc }}</dd>
      <dt>Appearance</dt>
      <dd>{{ appearanceUtc }}</dd>
    </dl>
    <p v-if="settings.hold?.kind === 'sky'">
      The sky, comet position and camera stay fixed. Use the clock or Activity graph to change the
      comet’s appearance.
    </p>
    <p v-else-if="settings.hold">
      The appearance stays at its held date. Use the clock to change the sky and the comet’s
      position.
    </p>
    <p v-else>
      Hold one time to isolate the effects of the other. Select Linked to return both to the clock.
    </p>
    <p v-if="settings.hold" class="caution">Controlled comparison · the two dates may differ.</p>
  </section>
</template>
<style scoped>
.modes {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  margin: 6px 0;
}
.modes button {
  background: var(--carbon-field);
  font-size: 13px;
  flex: auto;
  padding-inline: 6px;
}
.renderings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.comparison .select-row {
  flex-wrap: wrap;
}
.comparison .select-row select {
  flex: 1 0 min(100%, 160px);
}
.modes button[aria-pressed='true'] {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.comparison .split-compact {
  display: none;
}
@media (max-width: 760px) and (min-height: 501px), (max-width: 525px) {
  .comparison .split-compact {
    display: inline-flex;
  }
}
.age-key {
  display: flex;
  justify-content: space-between;
  margin-top: 12px;
  padding: 10px 0 0;
  background: linear-gradient(to right, #74deff, #ffcb77, #ff8ab9) top / 100% 5px no-repeat;
  font: 12px var(--carbon-mono);
}
.comparison .away {
  color: #74deff;
}
.comparison .reverse {
  color: #ffb167;
}
.comparison dt,
.comparison dd {
  font-size: 12px;
}
@media (max-width: 380px) {
  .comparison dl {
    grid-template-columns: 1fr;
  }
  .comparison dd {
    text-align: left;
  }
}
</style>
