<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'

const props = defineProps<{
  name: string
  label?: string
  hint?: string
  value: number
  applied?: number
  min: number
  max: number
  embedded?: boolean
  inline?: boolean
  compactRange?: boolean
  integer?: boolean
  exact?: boolean
  unit?: string
}>()
const emit = defineEmits<{
  commit: [value: number]
  draft: [editing: boolean]
  invalidChange: [invalid: boolean]
}>()
const id = useId()
const field = useTemplateRef('field')
const draft = ref<string | null>(null)
const invalid = ref(false)
watch(invalid, (value) => emit('invalidChange', value))
const format = (n: number) => String(props.integer || props.exact ? n : Number(n.toPrecision(7)))
const text = computed(() => draft.value ?? format(props.value))
const limit = (value: number) =>
  Number.isInteger(value) ? value.toLocaleString('en-US') : String(value)
const range = computed(() =>
  props.compactRange && !props.integer
    ? `${limit(props.min)}–${limit(props.max)}`
    : `${props.integer ? 'a whole number' : 'a value'} from ${props.min} to ${props.max}`,
)

function edit(e: Event) {
  const input = e.target as HTMLInputElement
  draft.value = input.value
  invalid.value = !input.validity.valid
  emit('draft', true)
}

function cancel() {
  draft.value = null
  invalid.value = false
  emit('draft', false)
}

function revert(event: KeyboardEvent) {
  // Once the draft has been reverted, the next Escape belongs to the
  // surrounding editor. Leave composition cancellation to the browser.
  if (event.isComposing || draft.value === null) return
  event.preventDefault()
  event.stopPropagation()
  restoreValue()
}

function restoreValue() {
  // A failed replacement can leave a submitted value in the editor that
  // differs from the last successful result described beside the draft.
  if (props.applied !== undefined && props.value !== props.applied) emit('commit', props.applied)
  cancel()
  void nextTick(() => field.value?.querySelector('input')?.focus())
}

function commit() {
  if (draft.value === null || invalid.value) return
  const value = Number(draft.value)
  if (value !== props.value) emit('commit', value)
  cancel()
}

function blur(event: FocusEvent) {
  if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-resize-editor]'))
    return
  if (document.querySelector('dialog[data-interruption][open]')) return
  commit()
}

// Reveal the inline explanation once, without scrolling on each keystroke.
watch(
  invalid,
  (show) => {
    if (show && field.value?.contains(document.activeElement)) {
      const row = props.embedded ? field.value.parentElement : field.value
      row?.scrollIntoView({ block: 'nearest' })
    }
  },
  { flush: 'post' },
)

// A slider edit or a reset replaces only this field's uncommitted text.
watch(() => props.value, cancel)
watch(
  () => [props.min, props.max],
  () => {
    const input = field.value?.querySelector('input')
    if (input && draft.value !== null) invalid.value = !input.validity.valid
  },
  { flush: 'post' },
)
</script>

<template>
  <div ref="field" class="number-field" :class="{ inline: inline || !!unit, embedded }">
    <label v-if="!embedded" :for="id"
      >{{ label ?? name }} <small v-if="unit">{{ unit }}</small></label
    >
    <div class="number-cell">
      <input
        :id="id"
        class="ui-field ui-number"
        type="number"
        required
        :min="min"
        :max="max"
        :step="integer ? 1 : 'any'"
        :aria-label="name"
        :aria-invalid="invalid"
        :aria-describedby="invalid ? id + '-error' : hint ? id + '-hint' : undefined"
        :value="text"
        @input="edit"
        @blur="blur"
        @keydown.enter.stop.prevent="commit"
        @keydown.esc="revert"
      />
      <small v-if="embedded && unit" aria-hidden="true">{{ unit }}</small>
    </div>
    <div v-if="invalid" class="correction">
      <span :id="id + '-error'" role="alert">
        Enter {{ range }}{{ unit ? ' ' + unit : '' }}. Last applied {{ format(applied ?? value)
        }}{{ unit ? ' ' + unit : '' }}.
      </span>
      <button
        type="button"
        class="ui-button"
        :aria-description="'Restore ' + name + ' to its last applied value.'"
        @click="restoreValue"
      >
        Restore value
      </button>
    </div>
    <small v-else-if="hint" :id="id + '-hint'">{{ hint }}</small>
  </div>
</template>

<style scoped>
.number-field {
  display: grid;
  gap: 6px;
  min-width: 0;
  flex: 1;
}
.number-cell {
  display: contents;
}
.number-field.embedded {
  display: contents;
}
.embedded .number-cell {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
}
.embedded input {
  min-width: 0;
  width: 100%;
  padding-inline: var(--space-1);
  text-align: right;
  appearance: textfield;
}
.embedded input::-webkit-inner-spin-button {
  appearance: none;
}
.embedded .correction {
  order: 1;
}
.inline {
  grid-template-columns: minmax(0, 1fr) min(116px, 44%);
  align-items: center;
}
small {
  font-size: var(--size-note);
  color: var(--muted);
}
.inline input {
  padding-inline: var(--space-1);
  color: #b2d7ff;
  text-align: right;
}
.correction {
  display: grid;
  gap: var(--space-1);
  position: static;
  margin-bottom: 6px;
  padding: 0;
  text-align: left;
  grid-column: 1/-1;
  font-size: var(--size-note);
  line-height: 1.4;
  overflow-wrap: anywhere;
  color: var(--error);
}
.correction button {
  min-height: var(--control-height);
  justify-self: start;
  color: var(--mint);
}
@media (pointer: coarse) {
  .correction button {
    min-height: var(--target);
  }
}
</style>
