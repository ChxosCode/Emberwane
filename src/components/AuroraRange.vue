<script setup lang="ts">
import { computed, useId } from 'vue'
import { quantity } from '../observer/controlSemantics'

const props = withDefaults(
  defineProps<{
    name: string
    value: number
    min?: number
    max?: number
    step?: number
    unit?: '%' | '°' | 'km' | ''
    hint?: string
  }>(),
  { min: 0, max: 2, step: 0.05, unit: '%' },
)
const emit = defineEmits<{ change: [value: number] }>()
const description = useId()
const shown = computed(() =>
  props.unit === '%' ? Math.round(props.value * 100) : Number(props.value.toFixed(1)),
)
</script>

<template>
  <label>
    {{ name }}
    <span class="ui-number">{{ shown }}{{ unit === 'km' ? ' km' : unit }}</span>
    <input
      type="range"
      :aria-label="name"
      :aria-valuetext="quantity(shown, unit)"
      :aria-describedby="hint ? description : undefined"
      :min="min"
      :max="max"
      :step="step"
      :style="{ '--level': ((value - min) / (max - min)) * 100 + '%' }"
      :value="value"
      @input="emit('change', ($event.target as HTMLInputElement).valueAsNumber)"
    />
    <small v-if="hint" :id="description">{{ hint }}</small>
  </label>
</template>

<style scoped>
label {
  display: grid;
  align-items: baseline;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: var(--space-1);
}
span {
  color: var(--action-hover);
  font-size: var(--size-note);
}
input[type='range'] {
  grid-column: 1 / -1;
  width: 100%;
  height: 26px;
}
small {
  grid-column: 1 / -1;
  color: var(--secondary);
  font-size: var(--size-note);
}
@media (pointer: coarse) {
  input[type='range'] {
    height: var(--target);
  }
}
</style>
