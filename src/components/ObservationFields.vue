<script setup lang="ts">
import { locationDrafts, useWorkspaceDrafts } from '../observer/workspaceDrafts'
import { computed, nextTick, onMounted, reactive, useId } from 'vue'
import { MapPin } from '@lucide/vue'
import { exampleObservation } from '../observer/examples'
import { sameSettings } from '../observer/sameSettings'
import type { SetupDraft } from '../observer/setupDraft'
import { quantity, unitName } from '../observer/controlSemantics'
import { shouldCommitDraft } from '../observer/draftValidation'
import { revealEditor } from '../observer/keyboardViewport'

const props = defineProps<{ location: SetupDraft['location']; siteFirst: boolean }>()
const id = useId()
const chicago = exampleObservation('watch').site
const atChicago = computed(() => {
  const { latitudeDeg, longitudeDeg, elevationM } = props.location
  return sameSettings({ latitudeDeg, longitudeDeg, elevationM }, chicago)
})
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

// Comet suggestions change the UTC fields together and leave site drafts alone.
function resetDraft(scope: 'date' | 'utc' | 'all') {
  for (const field of rows) {
    if (scope === 'all' || field.key === 'date' || (scope === 'utc' && field.key === 'time'))
      Object.assign(field, initial(field.key))
  }
}
defineExpose({ resetDraft })
</script>

<template>
  <span hidden :id="id + '-utc'">All dates and times are UTC.</span>
  <slot v-if="!siteFirst" name="shower" />
  <template v-for="(group, index) in [rows.slice(0, 2), rows.slice(2)]" :key="index">
    <div v-if="index" class="location-heading">
      <h3><MapPin :size="16" />Observing site</h3>
      <small>{{ atChicago ? 'Chicago' : 'Custom site' }}</small>
    </div>
    <div class="fields" :class="{ site: index }">
      <div v-for="field in group" :key="field.key" class="field">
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
    </div>
    <template v-if="!index && !siteFirst">
      <slot name="center" />
      <slot name="shortcuts" />
    </template>
  </template>
  <small :id="id + '-sign'">Use negative coordinates for south and west.</small>
  <slot v-if="siteFirst" name="center" />
  <slot name="opening" />
  <details v-if="siteFirst" class="shower-options">
    <summary><slot name="showerSummary" /></summary>
    <div>
      <slot name="shower" />
      <slot name="shortcuts" />
    </div>
  </details>
</template>
<style scoped>
.shower-options {
  border-top: 1px solid var(--line);
}
.shower-options summary {
  cursor: pointer;
  font-size: 14px;
  font-weight: 550;
  padding: 9px 0;
}
.shower-options > div {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.fields.site {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.field {
  display: grid;
  gap: 5px;
  align-content: start;
  min-width: 0;
}
.field label,
small {
  color: var(--secondary);
  font-size: 12px;
  line-height: 1.4;
}
input.ui-field {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: var(--carbon-row);
  padding: 4px 7px;
  font: 500 13px/1.25 var(--carbon-mono);
  letter-spacing: -0.35px;
  color-scheme: dark;
}
input::-webkit-date-and-time-value {
  text-align: start;
}
input::-webkit-calendar-picker-indicator {
  opacity: 0.62;
  padding: 0;
  margin: 0;
}
.field button {
  min-height: var(--carbon-row);
  padding-inline: 3px;
  font-size: 12px;
  white-space: normal;
}
.field:has([aria-invalid='true']) {
  grid-column: 1/-1;
}
.validation-error {
  color: var(--carbon-warning);
}
.location-heading,
.location-heading h3 {
  display: flex;
  align-items: center;
  gap: 7px;
}
.location-heading {
  justify-content: space-between;
  margin-top: 3px;
}
.location-heading h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 550;
}
@media (pointer: coarse) {
  input.ui-field {
    font-size: 16px;
    letter-spacing: -0.7px;
    padding-inline: 5px;
  }
}
@container settings (max-width:330px) {
  .fields.site {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  input.ui-field {
    padding-inline: 4px;
  }
  input[type='date'],
  input[type='time'] {
    font-size: 13px;
  }
}
@container settings (max-width:290px) {
  .fields,
  .fields.site {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* Keep the correction beside its field when a software keyboard covers
   part of the form. The error can still wrap across both columns. */
:root[data-keyboard] .field:has(.validation-error) {
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 6px;
}
:root[data-keyboard] .field:has(.validation-error) label,
:root[data-keyboard] .field .validation-error {
  grid-column: 1 / -1;
}
:root[data-keyboard] .field button {
  grid-column: 2;
  grid-row: 2;
  padding-inline: 7px;
}
:root[data-short-keyboard] .field {
  gap: 1px;
}
:root[data-short-keyboard] .field :is(input, button) {
  height: 34px;
  min-height: 34px;
}
</style>
