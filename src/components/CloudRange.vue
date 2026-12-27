<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
  name: string
  value: number
  text: string
  announcePosition?: boolean
  min: number
  max: number
  step: number
  nonlinear?: boolean
  disabled?: boolean
  hint?: string | undefined
}>()
const emit = defineEmits<{ preview: [number]; commit: []; discard: [] }>()
// Use a fine scale for small placements. All stored values are in km.
const unit = computed(() => (props.value - props.min) / (props.max - props.min))
const position = computed(() => (props.nonlinear ? Math.sqrt(unit.value) : unit.value))
let keyboard = false
let changed = false
let dragging = false
let canceled = false
const range = ref<HTMLInputElement>()
function startDrag() {
  canceled = false
  dragging = true
}
function update() {
  if (!range.value) return
  if (canceled) {
    range.value.valueAsNumber = props.nonlinear ? Math.round(position.value * 2000) : props.value
    return
  }
  const n = range.value.valueAsNumber
  const v = props.nonlinear
    ? Math.round((props.min + (props.max - props.min) * (n / 2000) ** 2) * 100) / 100
    : n
  changed = true
  emit('preview', v)
}
function commit() {
  if (!changed || keyboard) return
  changed = false
  emit('commit')
}
function finish() {
  keyboard = false
  commit()
}
function discard() {
  keyboard = false
  canceled = dragging
  if (!changed) return
  changed = false
  emit('discard')
}
function key(e: KeyboardEvent) {
  if (!dragging) canceled = false
  if (e.key === 'Escape' && changed) {
    e.preventDefault()
    e.stopPropagation()
    discard()
  } else if (e.key.startsWith('Arrow') || ['End', 'Home', 'PageUp', 'PageDown'].includes(e.key)) {
    keyboard = true
    if (props.nonlinear && range.value) {
      // Keep every radius reachable with the keyboard, even near 10 m.
      e.preventDefault()
      const sign = ['ArrowLeft', 'ArrowDown', 'PageDown'].includes(e.key) ? -1 : 1
      const step = e.key.startsWith('Page') ? 0.5 : 0.01
      const v =
        e.key === 'End'
          ? props.max
          : e.key === 'Home'
            ? props.min
            : Math.round((props.value + step * sign) * 100) / 100
      changed = true
      emit('preview', Math.max(props.min, Math.min(props.max, v)))
    }
  }
}
</script>
<template>
  <label class="cloud-range">
    <span>{{ name }}</span>
    <span class="measure">{{ text }}</span>
    <input
      ref="range"
      type="range"
      :min="nonlinear ? 0 : min"
      :max="nonlinear ? 2000 : max"
      :step="nonlinear ? 1 : step"
      :value="nonlinear ? Math.round(position * 2000) : value"
      :style="{ '--level': position * 100 + '%' }"
      :aria-label="name"
      :aria-valuetext="announcePosition ? text + ', ' + value + ' of ' + max : text"
      :aria-description="hint"
      :disabled="disabled"
      :data-cloud-wind="name === 'Wind speed' ? '' : undefined"
      @input="update"
      @change="commit"
      @blur="finish"
      @pointerdown="startDrag"
      @pointerup="dragging = false"
      @lostpointercapture="dragging = false"
      @pointercancel="discard"
      @keydown="key"
      @keyup="finish"
    />
  </label>
</template>
<style scoped>
.cloud-range {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1px 8px;
  align-items: center;
  min-width: 0;
  font: 400 14px/1.32 var(--carbon-sans);
}
.measure {
  text-align: right;
  font: 500 13px/1.35 var(--carbon-mono);
  color: var(--carbon-soft);
}
input[type='range'] {
  width: 100%;
  margin: 0;
  grid-column: 1/-1;
  min-width: 0;
  height: 26px;
}
@media (pointer: coarse) {
  input[type='range'] {
    height: 36px;
  }
}
</style>
