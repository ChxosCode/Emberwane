<script setup lang="ts">
import { locationDrafts, useWorkspaceDrafts } from '../observer/workspaceDrafts'
import { nextTick, onMounted, reactive, useId } from 'vue'
import type { SetupDraft } from '../observer/setupDraft'
import { quantity, unitName } from '../observer/controlSemantics'
import { shouldCommitDraft } from '../observer/draftValidation'
import { revealEditor } from '../observer/keyboardViewport'

const props = defineProps<{ location: SetupDraft['location'] }>()
const id = useId()
const fields = [
  {
    key: 'date',
    label: 'Start date (UTC)',
    unit: '',
    input: { type: 'date', min: '1900-01-01', max: '2100-12-31' },
    error: 'Choose a date between 1900 and 2100.',
  },
  {
    key: 'time',
    label: 'Start time (UTC)',
    unit: '',
    input: { type: 'time', step: 1 },
    error: 'Enter a valid UTC time.',
  },
  {
    key: 'latitudeDeg',
    label: 'Latitude (°)',
    unit: '°',
    input: { type: 'number', min: -90, max: 90, step: 'any' },
    error: 'Latitude must be between −90° and 90°.',
  },
  {
    key: 'longitudeDeg',
    label: 'Longitude (°)',
    unit: '°',
    input: { type: 'number', min: -180, max: 180, step: 'any' },
    error: 'Longitude must be between −180° and 180°.',
  },
  {
    key: 'elevationM',
    label: 'Elevation (m)',
    unit: 'm',
    input: { type: 'number', min: -500, max: 10000, step: 'any' },
    error: 'Elevation must be between −500 m and 10,000 m.',
  },
] as const

type FieldKey = (typeof fields)[number]['key']
interface FieldDraft {
  raw: string
  committed: string
  invalid: boolean
  notice: string
}

function initial(key: FieldKey): FieldDraft {
  const raw = String(props.location[key])
  return { raw, committed: raw, invalid: false, notice: '' }
}

const rows = fields.map((field) => reactive({ ...field, ...initial(field.key) }))
type Row = (typeof rows)[number]
const take = useWorkspaceDrafts('observation', () => locationDrafts(rows))
for (const row of rows) {
  const raw = take('setup', row.key)
  if (raw === undefined) continue
  row.raw = raw
  row.committed = take('setup', 'committed.' + row.key) ?? raw
}
onMounted(() => {
  for (const row of rows) {
    if (row.raw === row.committed) continue
    const input = document.getElementById(id + row.key)
    row.invalid = !(input instanceof HTMLInputElement && input.validity.valid)
    update(row)
  }
})

function restoredValue({ unit, committed }: Row) {
  return unit ? quantity(Number(committed), unit) : committed + ' UTC'
}

function errorText(field: Row) {
  const { input, unit } = field
  const error =
    input.type === 'number'
      ? `Enter a value from ${quantity(input.min, '')} to ${quantity(input.max, unit)}.`
      : field.error
  return error + ' Last committed ' + restoredValue(field) + '.'
}

function description({ key, invalid, unit }: Row) {
  const ids = []
  if (invalid) ids.push(id + key + '-error')
  else if (unit) ids.push(id + key + '-unit')
  if (unit === '°') ids.push(id + '-sign')
  if (!unit) ids.push(id + '-utc')
  return ids.join(' ')
}

// Native date and number inputs can be partial. Keep their raw text in the
// editor and invalidate the preview without losing the last committed value.
function update({ key, invalid, raw }: Row) {
  if (key === 'date' || key === 'time') props.location[key] = invalid ? '' : raw
  else props.location[key] = invalid ? NaN : Number(raw)
}

function edit(event: Event, field: Row) {
  const input = event.target as HTMLInputElement
  const wasInvalid = field.invalid
  if (event.type === 'input') field.notice = ''
  field.raw = input.value
  field.invalid = !input.validity.valid
  update(field)
  if (event.type === 'invalid') commit(event, field)
  if (!wasInvalid && field.invalid) {
    void nextTick(() => {
      if (document.activeElement !== input) return
      revealEditor(input)
    })
  }
}

function commit(event: Event, field: Row) {
  if (!shouldCommitDraft(event)) return
  if (field.invalid) {
    field.notice = field.label + '. ' + errorText(field)
  } else field.committed = field.raw
}

function keydown(event: KeyboardEvent, field: Row) {
  if (event.isComposing || event.defaultPrevented) return
  if (event.key === 'Enter' && field.input.type === 'number') {
    event.preventDefault()
    event.stopPropagation()
    commit(event, field)
  } else if (event.key === 'Escape' && (field.invalid || field.raw !== field.committed)) {
    event.preventDefault()
    event.stopPropagation()
    restoreValue(field)
  }
}

function restoreValue(field: Row) {
  field.raw = field.committed
  field.invalid = false
  field.notice = ''
  update(field)
  void nextTick(() => document.getElementById(id + field.key)?.focus())
}

// A peak-date correction replaces only the date. Chicago replaces every field.
function resetDraft(scope: 'date' | 'all') {
  for (const field of rows) {
    if (scope === 'all' || field.key === 'date') Object.assign(field, initial(field.key))
  }
}
defineExpose({ resetDraft })
</script>

<template>
  <section>
    <div class="location-heading">
      <h3>Location &amp; time</h3>
      <small :id="id + '-utc'">All dates and times are UTC.</small>
    </div>
    <div class="fields">
      <div v-for="field in rows" :key="field.key" class="field">
        <label :for="id + field.key">{{ field.label }}</label>
        <input
          :id="id + field.key"
          class="ui-field"
          v-bind="field.input"
          required
          :value="field.raw"
          :aria-invalid="field.invalid"
          :aria-describedby="description(field)"
          @input="edit($event, field)"
          @invalid="edit($event, field)"
          @blur="commit($event, field)"
          @keydown="keydown($event, field)"
        />
        <span v-if="field.unit" :id="id + field.key + '-unit'" hidden>{{
          unitName(field.unit)
        }}</span>
        <span class="ui-sr-only" aria-live="polite" aria-atomic="true">{{ field.notice }}</span>
        <template v-if="field.invalid">
          <small class="validation-error">{{ field.error }}</small>
          <span :id="id + field.key + '-error'" hidden>{{ errorText(field) }}</span>
          <button
            type="button"
            class="ui-button"
            :aria-description="'Restore ' + field.label + ' to ' + restoredValue(field)"
            @click="restoreValue(field)"
          >
            Restore value
          </button>
        </template>
      </div>
      <small :id="id + '-sign'">Use negative coordinates for south and west.</small>
    </div>
  </section>
</template>

<style scoped>
section {
  padding: var(--space-3) 0 0;
  border-top: 1px solid var(--line);
  margin-bottom: var(--space-2);
}
h3 {
  margin: 0;
  font-size: var(--size-section);
  font-weight: 550;
}
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-3);
  margin-top: var(--space-2);
}
.field {
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
  font-size: var(--size-body);
}
input {
  width: 100%;
  height: var(--target);
}
small {
  align-self: center;
  color: var(--muted);
  font-size: var(--size-note);
  line-height: 1.4;
}
.validation-error {
  color: var(--error);
}
.field button {
  min-height: var(--target);
  color: var(--mint);
}
@media (max-height: 840px), (max-width: 440px) {
  .fields {
    column-gap: var(--space-2);
  }
  input {
    padding-inline: 6px;
    height: 40px;
  }
}
@media (max-width: 360px) {
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (pointer: coarse) {
  input {
    min-height: var(--target);
  }
  input[type='number'] {
    font-size: 16px;
  }
}
@container settings (min-width: 700px) and (min-height: 280px) {
  section {
    grid-column: 2;
    grid-row: 1 / -1;
    border-top: 0;
    border-inline-start: 1px solid var(--line);
    margin: 0;
    padding: 0;
    padding-inline-start: var(--space-5);
  }
  .location-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .fields {
    column-gap: var(--space-3);
  }
  .field {
    gap: var(--space-1);
  }
  input {
    height: var(--target);
  }
}
/* The software keyboard can leave only one field's height in view. Use
   the single-column fallback's spare width to keep its label visible. */
@container settings (min-width: 700px) and (height < 280px) {
  .field {
    grid-template-columns: 108px minmax(0, 1fr);
    align-items: center;
  }
  .field :is(small, button) {
    grid-column: 1 / -1;
  }
}
</style>
