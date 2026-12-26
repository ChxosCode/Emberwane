<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { Lock, RotateCcw, Unlock } from '@lucide/vue'
import { defaultStructure, type Structure } from '../../../src/simulation/clouds/morphology'
import { lightingStudy, type Deck, type Settings } from './weather'
import { changeStructure, freeze, generators, profileLabel, setAxis } from './morphology'

const { settings: s, deck } = defineProps<{ settings: Settings; deck: Deck }>()
const layer = computed(() => s.field![deck])
const paired = computed(() => s.split && s.axis === 'shape')
const frozen = computed(() => s.frozen?.side)
const sides = computed<('left' | 'right')[]>(() => (paired.value ? ['left', 'right'] : ['left']))
const editable = computed(() =>
  sides.value.filter((side) => side !== frozen.value && s[side] !== 'original'),
)
const structural = computed(() => s.structure[deck])
const controls = {
  development: 'Vertical development',
  clustering: 'Clustering',
  variation: 'Structural variation',
  billow: 'Billow scale',
  erosion: 'Erosion',
  shear: 'Shear',
  lifecycle: 'Lifecycle strength',
  length: 'Filament length',
  curvature: 'Filament curvature',
  definition: 'Filament definition',
} satisfies Record<keyof Structure, string>
const params = computed<(keyof Structure)[]>(() =>
  deck === 'low'
    ? ['development', 'clustering', 'variation', 'billow', 'erosion', 'shear', 'lifecycle']
    : ['length', 'curvature', 'definition', 'variation', 'shear', 'lifecycle'],
)
const percent = (v: number) => Math.round(v * 100) + '%'
const release = useTemplateRef('release')
const freezeButtons = useTemplateRef('freezeButtons')
const layerChoice = useTemplateRef('layerChoice')
function hold(side: 'left' | 'right' | null) {
  const previous = s.frozen?.side
  freeze(s, side)
  void nextTick(() => {
    const target = side ? release.value : freezeButtons.value?.[previous === 'right' ? 1 : 0]
    ;(target ?? layerChoice.value)?.focus({ preventScroll: true })
  })
}
function duplicate() {
  s.right = s.left
  s.split = true
  s.divide = 50
  hold('left')
}
</script>
<template>
  <template v-if="s.axis === 'sampling'">
    <label
      >Generator<select class="ui-field" aria-label="Generator" v-model="s.left">
        <option v-for="(label, id) in generators" :key="id" :value="id">{{ label }}</option>
      </select></label
    >
    <p v-if="lightingStudy">Both views use this generator and the same structural settings.</p>
    <button v-else class="ui-button" @click="setAxis(s, 'shape')">Compare models</button>
  </template>
  <label
    >Isolate layers<select
      ref="layerChoice"
      class="ui-field"
      aria-label="Isolate layers"
      v-model="s.isolation"
    >
      <option value="both">Both layers</option>
      <option value="low">Low only</option>
      <option value="high">High only</option>
    </select></label
  >
  <template v-if="s.frozen">
    <div class="shape-lock">
      <p role="status">
        <Lock aria-hidden="true" />{{ generators[s[s.frozen.side]] }} · {{ s.frozen.side }} frozen
      </p>
      <button ref="release" class="phase-link" @click="hold(null)">
        <Unlock aria-hidden="true" />Release settings
      </button>
    </div>
    <p>Release to apply shared values. Time, wind and region edits stay linked.</p>
  </template>
  <div v-else-if="paired" class="aim-row">
    <button
      ref="freezeButtons"
      v-for="side in sides"
      :key="side"
      class="carbon-button"
      @click="hold(side)"
    >
      <Lock aria-hidden="true" />Freeze {{ side }}
    </button>
  </div>
  <button
    v-else-if="s.axis === 'shape' && s.left !== 'original'"
    class="ui-button"
    @click="duplicate"
  >
    Compare settings
  </button>
  <p v-if="!editable.length">
    {{
      s.left === 'original' && (!paired || s.right === 'original')
        ? 'Original keeps its Phase C shape. Select another generator to adjust structure.'
        : 'Only a live experimental model can receive edits. Release settings or choose a different model.'
    }}
  </p>
  <template v-else>
    <h3>
      {{ layer.family }} ·
      {{ editable.length === 2 ? 'Both models' : profileLabel(s, editable[0]!) }}
    </h3>
    <p v-if="s.isolation !== 'both' && s.isolation !== deck" class="seed-warning">
      This layer is hidden. Change Isolate layers to see your edits.
    </p>
    <p
      v-else-if="
        !layer.depth ||
        (!layer.coverage &&
          !s.field!.regions.some((r) => r.deck === deck && r.kind === 'cloud' && r.strength))
      "
    >
      Choose a weather preset or enable clouds in this layer to see its structure.
    </p>
    <p v-if="deck === 'high'">
      Sculpted and Cellular share the ice pattern. Specialized adds curved wisps and a broader veil.
    </p>
    <p v-else-if="layer.family === 'Cumulus'">
      Cellular and Specialized share clustered crowns. Sculpted shapes a continuous field.
    </p>
    <p v-else>
      Sculpted and Cellular share the generated bank. Specialized varies its structure by family.
    </p>
    <label v-for="key in params" :key="key" class="study-range">
      {{ controls[key] }}
      <span
        ><template v-if="s.frozen && paired && s[s.frozen.side] !== 'original'"
          ><Lock aria-label="Frozen" />{{ percent(s.frozen.structure[deck][key]) }} · </template
        >{{ percent(structural[key]) }}</span
      >
      <input
        type="range"
        :aria-label="controls[key]"
        min="0"
        max="100"
        step="1"
        :value="Math.round(structural[key] * 100)"
        :aria-valuetext="percent(structural[key])"
        :aria-description="
          s.frozen && paired && s[s.frozen.side] !== 'original'
            ? 'Frozen value ' + percent(s.frozen.structure[deck][key])
            : undefined
        "
        :style="{ '--level': percent(structural[key]) }"
        @input="
          changeStructure(s, deck, {
            [key]: ($event.target as HTMLInputElement).valueAsNumber / 100,
          })
        "
      />
    </label>
    <button class="ui-button" @click="changeStructure(s, deck, defaultStructure())">
      <RotateCcw /> Reset {{ deck }} structure
    </button>
  </template>
</template>
