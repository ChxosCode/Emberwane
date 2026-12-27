<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { Minus, Plus, RotateCcw } from '@lucide/vue'
import { cameraNudge } from '../observer/cameraControls'
import { quantity } from '../observer/controlSemantics'
import { trackEditorFocus } from '../observer/keyboardViewport'
import { maxFov, type FieldMinimum, type View } from '../observer/view'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{
  view: Readonly<View>
  minimum: FieldMinimum
  resetDescription?: string | undefined
}>()
const emit = defineEmits<{ adjust: [change: Partial<View>]; reset: [] }>()
const controls = useTemplateRef('controls')
const notice = ref('')
const revision = ref(0)
function restoreFraming() {
  // Reset also retires invalid field text if its applied angle already
  // matches the opening angle.
  drafts.value = {}
  revision.value++
  emit('reset')
  notice.value = 'View reset.'
}
const rows = computed(
  () =>
    [
      { key: 'azimuth', name: 'Azimuth', min: 0, max: 360 },
      { key: 'altitude', name: 'Altitude', min: 0, max: 90 },
      { key: 'fov', name: 'Field of view', min: props.minimum, max: maxFov },
    ] as const,
)
type Row = (typeof rows.value)[number]

// A software keyboard can shrink the dialog after validation has already
// revealed the correction. Keep the whole axis visible when it fits.
watch(controls, (root, _, onCleanup) => {
  if (!root) return
  const reveal = () => {
    const focus = document.activeElement
    const axis = focus?.closest('.axis')
    if (!focus || !axis || !root.contains(axis)) return
    const bounds = root.getBoundingClientRect()
    const row = axis.getBoundingClientRect()
    const target = row.height <= bounds.height ? row : focus.getBoundingClientRect()
    const gap = Math.min(6, Math.max(0, (bounds.height - target.height) / 2))
    if (target.top < bounds.top + gap) root.scrollTop += target.top - bounds.top - gap
    else if (target.bottom > bounds.bottom - gap)
      root.scrollTop += target.bottom - bounds.bottom + gap
  }
  onCleanup(trackEditorFocus(root, reveal))
})

// An in-progress camera return can still finish while the clock is held.
// Freeze only the value behind the draft. Other fields follow the real view.
const drafts = ref<Partial<View>>({})
function reading(key: keyof View) {
  const value = Number(props.view[key].toFixed(3))
  return key === 'azimuth' && value === 360 ? 0 : value
}
function draft(key: keyof View, editing: boolean) {
  if (editing) {
    notice.value = ''
    drafts.value[key] ??= reading(key)
  } else delete drafts.value[key]
}
function apply(key: keyof View, value: number) {
  const angle = key === 'azimuth' && value === 360 ? 0 : value
  if (angle !== props.view[key]) emit('adjust', { [key]: angle })
}
function limit(row: Row, direction: -1 | 1) {
  if (row.key === 'azimuth') return false
  return direction < 0 ? props.view[row.key] <= row.min : props.view[row.key] >= row.max
}
function nudge(row: Row, direction: -1 | 1, event: MouseEvent) {
  if (limit(row, direction)) return
  const next = cameraNudge(props.view, row.key, direction, props.minimum, event.shiftKey)
  delete drafts.value[row.key]
  apply(row.key, next)
  notice.value = row.name + ' ' + quantity(reading(row.key), '°')
}
</script>

<template>
  <div ref="controls" class="controls">
    <div v-for="row in rows" :key="row.key + revision" class="axis">
      <span>{{ row.name }}</span>
      <button
        type="button"
        class="ui-button"
        :autofocus="row.key === 'azimuth'"
        :aria-label="'Decrease ' + row.name.toLowerCase()"
        :aria-disabled="limit(row, -1)"
        @click="nudge(row, -1, $event)"
      >
        <Minus :size="16" aria-hidden="true" />
      </button>
      <ValidatedNumber
        draft-scope="current"
        draft-editor="camera"
        :draft-field="row.key"
        embedded
        compact-range
        :name="row.name"
        unit="°"
        :min="row.min"
        :max="row.max"
        :value="drafts[row.key] ?? reading(row.key)"
        @draft="draft(row.key, $event)"
        @commit="apply(row.key, $event)"
      />
      <button
        type="button"
        class="ui-button"
        :aria-label="'Increase ' + row.name.toLowerCase()"
        :aria-disabled="limit(row, 1)"
        @click="nudge(row, 1, $event)"
      >
        <Plus :size="16" aria-hidden="true" />
      </button>
    </div>
    <div class="camera-result">
      <span>Angles apply immediately. The clock stays held.</span>
      <button
        type="button"
        class="ui-button"
        v-if="resetDescription"
        :aria-description="resetDescription"
        @click="restoreFraming"
      >
        <RotateCcw :size="14" aria-hidden="true" />Reset view
      </button>
    </div>
  </div>
  <span class="ui-sr-only" role="status">{{ notice }}</span>
</template>
<style scoped>
.controls {
  display: grid;
  gap: var(--space-2);
  padding: 12px;
  min-height: 0;
  --target: var(--carbon-row);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.axis {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--target) minmax(64px, 33%) var(--target);
  align-items: center;
  gap: var(--space-1);
}
.axis > span {
  overflow-wrap: anywhere;
}
.axis button[aria-disabled='true'] {
  opacity: 0.52;
  cursor: default;
}
.axis :deep(.correction) {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  margin: 0;
}
@media (pointer: coarse) {
  .axis :deep(input) {
    font-size: 16px;
  }
}
.camera-result {
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 9px;
  color: var(--secondary);
  font-size: var(--size-note);
  line-height: 1.4;
}
.camera-result button {
  margin-left: auto;
  flex: none;
  font-size: 13px;
}
.axis :deep(.number-cell .ui-field:not(:focus-visible)) {
  color: var(--carbon-text);
}
</style>
