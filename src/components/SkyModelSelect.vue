<script setup lang="ts">
import { computed, useId } from 'vue'
import { useShower } from '../observer/shower'
import { initialChoices, type ProfileChoice, type StructureChoice } from '../simulation/showers'
import { useProtection } from '../observer/workProtection'
import { ChevronDown } from '@lucide/vue'
import { structureLabels } from '../simulation/fragmentation/settings'
import { materialProfiles } from '../simulation/materials'
import type { SkyModel } from '../observer/skyReport'
import { modelColors, modelLabels } from '../observer/plot'
import { modelInfo } from '../observer/flightModelInfo'

const model = defineModel<SkyModel>({ required: true })
const structure = defineModel<StructureChoice>('structure', { required: true })
const profile = defineModel<ProfileChoice>('profile', { required: true })
const props = defineProps<{ explain?: boolean; live?: boolean }>()
const { replaceSky } = useProtection()
const shower = useShower()
const defaults = computed(() => initialChoices(shower.value))
const reasonsId = useId()
const descriptionId = useId()
const models = computed(() =>
  (['empirical', 'classical', 'thermal'] as const).map((id) => ({
    id,
    ...modelInfo(shower.value, id),
  })),
)
const selected = computed(() => models.value.find((m) => m.id === model.value)!)
const reasons = computed(() =>
  models.value
    .map((m) => m.reason)
    .filter(Boolean)
    .join(' '),
)
const describedBy = computed(() =>
  [descriptionId, reasons.value && reasonsId].filter(Boolean).join(' '),
)
const description = computed(() => {
  if (model.value === 'empirical' && selected.value.confidence === 'Calibrated')
    return (
      'Calibrated to observed ' +
      shower.value.singular +
      ' flights. Recommended for natural observation.'
    )
  return selected.value.description
})
const material = computed(() =>
  profile.value === 'population'
    ? {
        name: 'Population defaults',
        description: 'Each population uses its assigned material profile.',
      }
    : materialProfiles[profile.value],
)
function select<T extends string>(event: Event, binding: { value: T }) {
  const field = event.target as HTMLSelectElement
  if (field.selectedOptions[0]?.disabled) {
    field.value = binding.value
    return
  }
  const next = field.value as T
  if (next === binding.value) return
  if (props.live) {
    field.value = binding.value
    replaceSky(() => {
      binding.value = next
    })
  } else binding.value = next
}
const changeModel = (event: Event) => select(event, model)
const changeProfile = (event: Event) => select(event, profile)
const changeStructure = (event: Event) => select(event, structure)
</script>
<template>
  <div class="sky-model" :style="{ '--series': modelColors[model] }">
    <label>
      <span
        >Sky model<small v-if="live">{{ selected.confidence }}</small></span
      >
      <span class="choice ui-field ui-focus">
        <i :class="model"></i>{{ modelLabels[model] }}<ChevronDown :size="15" />
        <select
          aria-label="Sky model"
          :value="model"
          @change="changeModel"
          :title="description"
          :aria-describedby="describedBy"
        >
          <option
            v-for="{ id, reason } in models"
            :key="id"
            :value="id"
            :disabled="!!reason"
            :title="reason ?? undefined"
          >
            {{ modelLabels[id] }}
          </option>
        </select>
      </span>
    </label>
    <p :hidden="!explain" :id="descriptionId">{{ description }}</p>
    <p v-if="reasons" :id="reasonsId">{{ reasons }}</p>
    <template v-if="model !== 'empirical'">
      <label class="material"
        >Material
        <span class="choice ui-field ui-focus">
          {{ material.name }}<ChevronDown :size="15" />
          <select
            aria-label="Material profile"
            :value="profile"
            @change="changeProfile"
            :title="material.description"
          >
            <option v-if="defaults.profile === 'population'" value="population">
              Population defaults
            </option>
            <option v-for="p in materialProfiles" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </span>
      </label>
      <p v-if="explain">{{ material.description }}</p>
    </template>
    <template v-if="model === 'thermal'">
      <label class="material"
        >Breakup
        <span class="choice ui-field ui-focus"
          >{{ structure === 'population' ? 'Population defaults' : structureLabels[structure]
          }}<ChevronDown :size="15" />
          <select
            :value="structure"
            @change="changeStructure"
            aria-label="Breakup"
            aria-description="Sky fragmentation"
          >
            <option v-if="defaults.structure === 'population'" value="population">
              Population defaults
            </option>
            <option v-for="(label, key) in structureLabels" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </span>
      </label>
      <p v-if="explain && structure !== 'intact'">
        {{
          structure === 'population'
            ? 'Each population uses its assigned breakup settings.'
            : structure === 'mixed'
              ? 'Experimental · A seeded subset can break or erode.'
              : 'Experimental · Applied to each crossing that reaches its trigger.'
        }}
      </p>
    </template>
  </div>
</template>
<style scoped>
.sky-model {
  margin-bottom: var(--space-3);
}
label,
.choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
label {
  font-size: var(--size-body);
  color: var(--text);
}
label small {
  display: block;
  color: var(--muted);
  font-size: var(--size-note);
  line-height: 1.2;
}
.choice {
  position: relative;
  width: min(178px, 70%);
  line-height: 1.25;
  min-width: 0;
  font-size: var(--size-body);
}
.material {
  margin-top: 6px;
}
.material .choice {
  gap: 3px;
}
.choice svg {
  flex-shrink: 0;
}
.choice i {
  width: 16px;
  border-top: 2px solid var(--series);
}
i.classical {
  border-top-style: dashed;
}
i.thermal {
  border-top-style: dotted;
}
.choice svg {
  margin-left: auto;
  color: #ccd0da;
}
@media (forced-colors: active) {
  .choice svg {
    color: CanvasText;
  }
}
select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
p {
  margin: 4px 0 10px;
  color: var(--muted);
  font-size: var(--size-body);
  line-height: 1.4;
}
</style>
