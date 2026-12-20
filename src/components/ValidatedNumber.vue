<script setup lang="ts">
import { useWorkspaceDrafts } from '../observer/workspaceDrafts'
import type { EditorDraft } from '../persistence/workspace'
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { quantity, unitName } from '../observer/controlSemantics'
import { shouldCommitDraft } from '../observer/draftValidation'
import { revealEditor } from '../observer/keyboardViewport'

const props = defineProps<{
  draftScope: 'observation' | 'investigation' | 'current'
  draftEditor: EditorDraft['editor']
  draftField: string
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
  spokenUnit?: string
}>()
const emit = defineEmits<{
  commit: [value: number]
  draft: [editing: boolean]
  invalidChange: [invalid: boolean]
}>()
const id = useId()
const field = useTemplateRef('field')
const draft = ref<string | null>(null)
const take = useWorkspaceDrafts(props.draftScope, () =>
  draft.value === null
    ? []
    : [{ editor: props.draftEditor, field: props.draftField, text: draft.value }],
)
const invalid = ref(false)
const notice = ref('')
watch(invalid, (value) => emit('invalidChange', value))
const restored = take(props.draftEditor, props.draftField)
if (restored !== undefined) {
  draft.value = restored
  onMounted(() => {
    // Use the same native constraints as a live edit, without dispatching a
    // commit, moving focus or marking an unsubmitted value as applied.
    invalid.value = !field.value?.querySelector('input')?.validity.valid
    emit('draft', true)
  })
}
const format = (n: number) => String(props.integer || props.exact ? n : Number(n.toPrecision(7)))
const text = computed(() => draft.value ?? format(props.value))
const limit = (value: number) =>
  Number.isInteger(value) ? value.toLocaleString('en-US') : String(value)
const range = computed(() =>
  props.compactRange && !props.integer
    ? `${limit(props.min)}–${limit(props.max)}`
    : `${props.integer ? 'a whole number' : 'a value'} from ${props.min} to ${props.max}`,
)
const units = computed(() => props.spokenUnit ?? unitName(props.unit ?? ''))
const description = computed(() => {
  const ids = []
  if (invalid.value) ids.push(id + '-error')
  else if (units.value) ids.push(id + '-unit')
  if (props.hint) ids.push(id + '-hint')
  return ids.join(' ') || undefined
})
const appliedText = computed(() => format(props.applied ?? props.value))
const errorText = computed(() => {
  const suffix = units.value ? ' ' + units.value : ''
  const kind = props.integer ? 'a whole number' : 'a value'
  const limits = quantity(props.min, '') + ' to ' + quantity(props.max, '')
  const applied = quantity(Number(appliedText.value), '')
  return `Enter ${kind} from ${limits}${suffix}. Last applied ${applied}${suffix}.`
})

function edit(e: Event) {
  const input = e.target as HTMLInputElement
  notice.value = ''
  draft.value = input.value
  invalid.value = !input.validity.valid
  emit('draft', true)
}

function cancel() {
  notice.value = ''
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

function commit(event: Event) {
  if (draft.value === null || !shouldCommitDraft(event)) return
  if (invalid.value) {
    // Keep typing quiet. Repeated Enter, blur and submit share this same
    // message until the user edits or restores the draft.
    notice.value = props.name + '. ' + errorText.value
    return
  }
  const value = Number(draft.value)
  if (value !== props.value) emit('commit', value)
  cancel()
}

function enter(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  event.stopPropagation()
  commit(event)
}

// Reveal the inline explanation once, without scrolling on each keystroke.
watch(
  invalid,
  (show) => {
    const focus = document.activeElement
    if (show && focus instanceof HTMLInputElement && field.value?.contains(focus))
      revealEditor(focus)
  },
  { flush: 'post' },
)

// A slider edit or a reset replaces only this field's uncommitted text.
watch(() => props.value, cancel)
watch(
  () => [props.min, props.max],
  () => {
    notice.value = ''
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
        :aria-describedby="description"
        :value="text"
        @input="edit"
        @blur="commit"
        @invalid="commit"
        @keydown.enter="enter"
        @keydown.esc="revert"
      />
      <small v-if="embedded && unit" aria-hidden="true">{{ unit }}</small>
    </div>
    <div v-if="invalid" class="correction">
      <span class="validation-error">
        Enter {{ range }}{{ unit ? ' ' + unit : '' }}. Last applied {{ appliedText
        }}{{ unit ? ' ' + unit : '' }}.
      </span>
      <span :id="id + '-error'" hidden>{{ errorText }}</span>
      <button
        type="button"
        class="ui-button"
        :aria-description="'Restore ' + name + ' to its last applied value.'"
        @click="restoreValue"
      >
        Restore value
      </button>
    </div>
    <span v-if="units" :id="id + '-unit'" hidden>{{ units }}</span>
    <small v-if="hint" :hidden="invalid" :id="id + '-hint'">{{ hint }}</small>
    <span class="ui-sr-only" aria-live="polite" aria-atomic="true">{{ notice }}</span>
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
