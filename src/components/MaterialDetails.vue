<script setup lang="ts">
import { decimal } from '../observer/measurements'
import { computed } from 'vue'
import { FlaskConical, ChevronRight } from '@lucide/vue'
import type { Entry } from '../simulation/arrivals'
import { materialProfiles, type ResolvedMaterial } from '../simulation/materials'
import { equivalentDiameterM } from '../simulation/physics/body'
import type { Experiment, Model } from '../simulation/solutions'

const props = defineProps<{
  entry: Entry
  material: ResolvedMaterial
  model: Model
  trial: Experiment | null
  thermalReason: string | null
  compositionReason: string | null
  canCompose: boolean
}>()
defineEmits<{ experiment: []; composition: [] }>()
const profile = computed(() => materialProfiles[props.material.profileId])
const thermal = computed(() => props.material.thermal)
const density = computed(() => thermal.value.bulkDensityKgM3)
const diameter = computed(
  () => equivalentDiameterM(props.entry.massMg * 1e-6, density.value) * 1000,
)
const number = (n: number) => decimal(n, 1)

// Each triangle's area is proportional to the family's probability. The
// dashed line is the population mean, the solid pin is this entry's draw.
const distribution = computed(() => {
  const families = profile.value.families
  const total = families.reduce((s, f) => s + f.weight, 0)
  const bands = families.map((f) => {
    const d = f.bulkDensityKgM3
    const [min, max] = d.kind === 'constant' ? [d.value, d.value] : [d.min, d.max]
    const weight = f.weight / total
    const height =
      d.kind === 'constant' ? 0 : (weight * (d.kind === 'triangular' ? 2 : 1)) / (max - min)
    return {
      id: f.id,
      name: f.name,
      d,
      min,
      max,
      weight,
      height,
      selected: f.id === props.material.familyId,
    }
  })
  const lo = Math.min(...bands.map((b) => b.min)),
    hi = Math.max(...bands.map((b) => b.max))
  const scale = (x: number) => (hi === lo ? 130 : 5 + (250 * (x - lo)) / (hi - lo))
  const maxHeight = Math.max(...bands.map((b) => b.height))
  const shapes = bands.map((b) => {
    const left = scale(b.min),
      right = scale(b.max)
    const top = maxHeight ? 52 - (38 * b.height) / maxHeight : 52
    const ridge =
      b.d.kind === 'triangular'
        ? scale(b.d.mode) + ',' + top
        : left + ',' + top + ' ' + right + ',' + top
    return { ...b, points: left + ',52 ' + ridge + ' ' + right + ',52' }
  })
  return { lo, hi, shapes, mean: scale(props.material.meanDensityKgM3), pin: scale(density.value) }
})
</script>

<template>
  <section aria-label="Original material" class="properties">
    <div class="headline">
      <div>
        <h3>{{ material.familyName }}</h3>
        <span>{{ profile.name }} · v{{ material.profileVersion }}</span>
      </div>
      <span class="share" v-if="profile.families.length > 1"
        >{{ number(100 * material.familyProbability) }}% share</span
      >
    </div>
    <div class="density">
      <strong class="ui-number" data-testid="assigned-density"
        >{{ number(density) }} <small>kg/m³</small></strong
      ><span>Original density</span>
    </div>
    <div v-if="trial" class="trial">
      <span>Experiment</span
      ><b class="ui-number" data-testid="trial-density"
        >{{ number(trial.densityKgM3) }} kg/m³ · {{ trial.heatMJkg }} MJ/kg</b
      >
    </div>
    <p v-if="thermalReason">{{ thermalReason }}</p>
    <button
      class="launch"
      :aria-label="trial ? 'Edit experiment with material' : 'Experiment with material'"
      :disabled="!!thermalReason"
      :aria-description="thermalReason ?? undefined"
      @click="$emit('experiment')"
    >
      <FlaskConical :size="15" />{{ trial ? 'Edit experiment' : 'Experiment with material' }}
    </button>
    <button
      class="mixture"
      :disabled="!!compositionReason"
      :aria-description="
        compositionReason ??
        (canCompose
          ? 'Inspect or edit the element mixture in Emission.'
          : 'Composition requires a Thermal flight or trial. Choose the model there.')
      "
      @click="$emit('composition')"
    >
      Composition · Element mixture <ChevronRight :size="15" aria-hidden="true" />
    </button>
    <p v-if="!canCompose">Element amounts require a Thermal flight or trial.</p>
    <dl class="original ui-readings">
      <dt>Original diameter</dt>
      <dd>{{ diameter.toFixed(3) }} mm</dd>
      <dt>Implied porosity</dt>
      <dd>{{ number(100 * material.porosity) }}%</dd>
    </dl>
    <h4>Density distribution</h4>
    <template v-if="distribution.lo !== distribution.hi">
      <svg
        class="ui-chart"
        viewBox="0 0 260 57"
        role="img"
        :aria-label="
          'Bulk density distribution from ' +
          number(distribution.lo) +
          ' to ' +
          number(distribution.hi) +
          ' kg/m³. Original ' +
          number(density) +
          ', mean ' +
          number(material.meanDensityKgM3) +
          ' kg/m³.'
        "
      >
        <line x1="4" y1="52" x2="256" y2="52" class="grid-line" stroke="#ffffff40" />
        <polygon
          v-for="item in distribution.shapes"
          :key="item.id"
          :points="item.points"
          :class="{ chosen: item.selected }"
        />
        <line
          :x1="distribution.mean"
          :x2="distribution.mean"
          y1="5"
          y2="53"
          stroke-dasharray="3 3"
          stroke="#d1d8e6"
        />
        <line
          :x1="distribution.pin"
          :x2="distribution.pin"
          y1="6"
          y2="53"
          stroke="var(--mint)"
          stroke-width="1.5"
        />
        <circle :cx="distribution.pin" cy="6" r="3.5" fill="var(--mint)" />
      </svg>
      <div class="axis-text ui-number">
        <span>{{ number(distribution.lo) }}</span><span>{{ number(distribution.hi) }} kg/m³</span>
      </div>
      <div class="mean">
        <i />Profile mean <span>{{ number(material.meanDensityKgM3) }} kg/m³</span>
      </div>
      <div class="families" v-if="profile.families.length > 1">
        <div v-for="band in distribution.shapes" :key="band.id" :class="{ chosen: band.selected }">
          <span>{{ band.name }}</span><span>{{ number(band.weight * 100) }}%</span>
        </div>
      </div>
    </template>
    <div v-else class="mean">
      Profile mean <span>{{ number(material.meanDensityKgM3) }} kg/m³ · fixed</span>
    </div>
    <details>
      <summary>Physical and thermal properties</summary>
      <dl class="ui-readings">
        <template v-if="material.densityMinKgM3 !== material.densityMaxKgM3"
          ><dt>Family range</dt>
          <dd>
            {{ number(material.densityMinKgM3) }}–{{ number(material.densityMaxKgM3) }} kg/m³
          </dd></template
        >
        <dt>Grain density</dt>
        <dd>{{ number(material.grainDensityKgM3) }} kg/m³</dd>
        <dt>Shape factor</dt>
        <dd>{{ thermal.shapeFactor.toFixed(3) }}</dd>
        <dt>Drag coefficient</dt>
        <dd>{{ thermal.dragCoefficient }}</dd>
      </dl>
      <p>
        Grain density is assumed. Porosity describes the original body and does not trigger
        break-up.
      </p>
      <h4>Thermal properties</h4>
      <dl class="ui-readings">
        <dt>Heat of ablation</dt>
        <dd>{{ thermal.heatOfAblationJKg / 1e6 }} MJ/kg</dd>
        <dt>Specific heat</dt>
        <dd>{{ number(thermal.specificHeatJKgK) }} J/(kg·K)</dd>
        <dt>Heat transfer</dt>
        <dd>{{ thermal.heatTransfer }}</dd>
        <dt>Emissivity</dt>
        <dd>{{ thermal.emissivity }}</dd>
        <dt>Conductivity</dt>
        <dd>{{ thermal.conductivityWMK }} W/(m·K)</dd>
      </dl>
      <p v-if="model === 'empirical'">
        The empirical pulse ignores material properties. Switch to Classical or Thermal to see their
        effect.
      </p>
      <p v-else-if="model === 'classical'">
        Classical uses the particle’s density, shape and drag with an ablation coefficient of
        {{ material.classical.ablationS2M2 * 1e6 }} s²/km². Thermal properties apply to the
        evaporation model.
      </p>
      <p v-else>
        Thermal uses heating and evaporation. Conductivity applies only to the two-zone model.
      </p>
      <p>
        These are experimental assumptions. The family weights and density distributions have no
        observational fit.
      </p>
    </details>
  </section>
</template>

<style scoped>
.properties {
  padding: 0;
  margin-top: var(--space-2);
  font-size: var(--size-body);
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
summary {
  cursor: pointer;
  color: var(--mint);
  padding: var(--space-2) 0 var(--space-1);
  border-top: 1px solid var(--line);
}
summary:hover {
  color: var(--text);
}
.headline,
.density,
.mean,
.axis-text,
.families div,
.trial {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  flex-wrap: wrap;
}
.headline {
  color: var(--muted);
  font-size: var(--size-note);
  align-items: flex-start;
}
h3,
h4 {
  margin: 0;
  color: var(--text);
  font-size: var(--size-section);
  font-weight: 550;
}
h3 {
  margin-bottom: var(--space-1);
}
.share,
.chosen {
  color: var(--mint);
}
.density {
  margin-top: var(--space-2);
  align-items: baseline;
}
.density strong {
  font-size: var(--size-value);
  color: var(--mint);
  font-weight: 500;
}
.density small {
  font: var(--size-body) var(--font-ui);
}
.density span,
.mean,
.families,
.trial {
  font-size: var(--size-note);
}
svg[role='img'] {
  display: block;
  width: 100%;
  max-height: 82px;
  margin-top: var(--space-2);
}
polygon {
  fill: #a7b5cc25;
  stroke: #acb6cbb3;
  stroke-dasharray: 6 3;
  stroke-linejoin: round;
}
polygon.chosen {
  fill: #7de0c838;
  stroke: var(--mint);
  stroke-dasharray: none;
}
.families .chosen {
  font-weight: 600;
}
@media (forced-colors: active) {
  polygon,
  polygon.chosen {
    fill: none;
    stroke: CanvasText;
  }
}
.axis-text {
  margin: 1px var(--space-1);
  color: var(--muted);
  font-size: var(--size-axis);
}
.mean,
.trial {
  margin-top: var(--space-2);
}
.mean i {
  width: 11px;
  border-top: 1px dashed #d1d8e6;
}
.mean span,
.trial b,
.families span + span {
  margin-left: auto;
  font-family: var(--font-mono);
  font-weight: 400;
  text-align: right;
}
.trial {
  color: var(--secondary);
  padding-block: var(--space-2);
  border-block: 1px solid var(--line);
}
.trial b {
  color: var(--text);
}
.families {
  margin-top: var(--space-2);
  line-height: 1.5;
}
.launch {
  width: 100%;
  margin-top: var(--space-3);
  color: var(--mint);
  background: var(--selected);
}
.mixture {
  width: 100%;
  margin-top: var(--space-1);
  white-space: normal;
}
h4 {
  border-top: 1px solid var(--line);
  margin-top: var(--space-3);
  padding-top: var(--space-3);
}
dl {
  margin: var(--space-3) 0;
}
dd {
  max-width: 17ch;
  overflow-wrap: anywhere;
}
p {
  margin: var(--space-2) 0;
  color: var(--muted);
  font-size: var(--size-note);
  line-height: 1.45;
}
@media (pointer: coarse) {
  .launch,
  .mixture {
    min-height: var(--target);
  }
}
</style>
