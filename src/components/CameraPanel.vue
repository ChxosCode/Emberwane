<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { Minus, Plus } from '@lucide/vue'
import { cameraNudge } from '../observer/cameraControls'
import { quantity } from '../observer/controlSemantics'
import { maxFov, type FieldMinimum, type View } from '../observer/view'
import PanelClose from './PanelClose.vue'
import ValidatedNumber from './ValidatedNumber.vue'

const props = defineProps<{ view: Readonly<View>; minimum: FieldMinimum }>()
const emit = defineEmits<{ adjust: [change: Partial<View>]; dismiss: [] }>()
const dialog = useTemplateRef('dialog')
const controls = useTemplateRef('controls')
const opened = ref(false)
const notice = ref('')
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
  const resize = new ResizeObserver(reveal)
  resize.observe(root)
  root.addEventListener('focusin', reveal)
  onCleanup(() => {
    resize.disconnect()
    root.removeEventListener('focusin', reveal)
  })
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

function show() {
  if (opened.value) return
  opened.value = true
  void nextTick(() => {
    // Mount the autofocus button before showing the dialog. A number field
    // would summon a software keyboard before the first deliberate tap.
    if (opened.value) dialog.value?.showModal()
  })
}
function close() {
  if (!opened.value) return
  dialog.value?.close()
  opened.value = false
  drafts.value = {}
  notice.value = ''
  emit('dismiss')
}
defineExpose({ show, close, isOpen: () => opened.value })
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="camera-title"
    aria-describedby="camera-hold"
    @click.self="close"
    @keydown.stop
    @cancel.prevent="close"
    @close="!dialog?.open && close()"
  >
    <template v-if="opened">
      <div class="heading">
        <h2 id="camera-title">Camera</h2>
        <span id="camera-hold">Time held</span>
        <PanelClose label="Close camera" @click="close" />
      </div>
      <div ref="controls" class="controls">
        <div v-for="row in rows" :key="row.key" class="axis">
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
      </div>
      <span class="ui-sr-only" role="status">{{ notice }}</span>
    </template>
  </dialog>
</template>

<style scoped>
dialog {
  --inset: var(--space-2);
  --top-gap: max(var(--inset), env(safe-area-inset-top));
  --bottom-gap: max(var(--inset), env(safe-area-inset-bottom));
  --control-height: var(--target);
  --padding: var(--space-3);
  margin: 0;
  inset: auto max(var(--inset), env(safe-area-inset-right))
    max(var(--bottom-gap), var(--keyboard-inset, 0px)) auto;
  width: min(
    348px,
    100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 2 * var(--inset)
  );
  max-width: none;
  max-height: calc(var(--available-height, 100dvh) - var(--top-gap) - var(--bottom-gap));
  overflow: hidden;
  pointer-events: auto;
  text-shadow: none;
}
dialog[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
dialog::backdrop {
  background: transparent;
  backdrop-filter: none;
}
.heading {
  display: flex;
  align-items: center;
  padding-inline: var(--padding) var(--space-1);
  gap: var(--space-3);
}
h2 {
  margin: 0;
  padding-inline-end: 0;
}
#camera-hold {
  font-size: var(--size-note);
  color: var(--muted);
  margin-right: auto;
}
.controls {
  display: grid;
  gap: var(--space-2);
  padding: 0 var(--padding) var(--padding);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.axis {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--target) 38% var(--target);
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
@media (min-width: 761px) and (min-height: 601px) {
  dialog {
    --top-gap: calc(var(--top) + var(--icon-size) + var(--space-2));
    inset: var(--top-gap) max(var(--edge), env(safe-area-inset-right)) auto auto;
  }
}
@media (orientation: landscape) and (max-height: 600px) {
  dialog {
    --padding: var(--space-2);
    width: min(
      348px,
      max(300px, 48vw),
      100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 2 * var(--inset)
    );
  }
}
</style>
