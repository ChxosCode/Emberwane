<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ScenarioOpening, ScenarioTime } from '../scenarios'
import type { OpeningForm, EventStudy } from '../observer/composition'
import { eventLabel } from '../observer/composition'
const draft = defineModel<OpeningForm>({ required: true })
const props = defineProps<{
  fallback: OpeningForm
  opening: ScenarioOpening | null
  errors: Partial<Record<keyof OpeningForm, string>>
  studies: EventStudy[]
  aurora: boolean
  saved: boolean
  file: boolean
}>()
const emit = defineEmits<{
  source: [mode: 'current' | 'view' | 'saved' | 'aurora']
  rule: [rule: ScenarioTime['kind']]
  frame: [study: EventStudy, seconds: number]
}>()
const lead = ref('3')
const selected = ref(0)
const target = computed(() => props.studies[selected.value])
const leadValid = computed(
  () => /^\d+(\.\d{1,3})?$/.test(lead.value) && Number.isFinite(Number(lead.value)),
)
const times = [
  ['date', 'Date (UTC)'],
  ['clock', 'Time (UTC)'],
  ['seconds', 'Seconds from start'],
] as const
const angles = [
  ['azimuth', 'Azimuth'],
  ['altitude', 'Altitude'],
  ['fov', 'Vertical FOV'],
] as const
function restoreInvalid(event: KeyboardEvent) {
  if (
    !(event.target instanceof HTMLInputElement) ||
    event.target.getAttribute('aria-invalid') !== 'true'
  )
    return
  const label = event.target.getAttribute('aria-describedby')
  if (label === 'lead-error') lead.value = '3'
  else
    for (const [key] of [...times, ...angles]) {
      if (label === 'opening-' + key) draft.value[key] = props.fallback[key]
    }
  event.preventDefault()
  event.stopPropagation()
}
</script>
<template>
  <div class="fields" @keydown.esc="restoreInvalid">
    <template v-if="!file">
      <div class="ui-segments" role="group" aria-label="Opening time rule">
        <button :aria-pressed="draft.kind === 'absolute'" @click="emit('rule', 'absolute')">
          Fixed UTC
        </button>
        <button :aria-pressed="draft.kind === 'relative'" @click="emit('rule', 'relative')">
          From start
        </button>
      </div>
      <div class="line">
        <template v-for="[key, label] in times" :key="key">
          <label class="field" v-if="(key === 'seconds') === (draft.kind === 'relative')"
            >{{ label }}
            <input
              class="ui-field"
              v-model="draft[key]"
              autocomplete="off"
              :aria-label="label"
              :aria-invalid="!!errors[key]"
              :aria-describedby="errors[key] ? 'opening-' + key : undefined"
            />
            <span v-if="errors[key]" :id="'opening-' + key" role="alert">{{ errors[key] }}</span>
          </label>
        </template>
      </div>
      <div class="line">
        <button @click="emit('source', 'current')">Use current time</button>
        <button @click="emit('source', 'view')">Use current view</button>
      </div>
      <div class="line">
        <label class="field"
          >Opening speed
          <select v-model.number="draft.rate">
            <option
              v-for="speed of [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 60, 600, 3600]"
              :key="speed"
              :value="speed"
            >
              {{ speed }}×
            </option>
          </select>
        </label>
        <label class="check"><input type="checkbox" v-model="draft.autoplay" />Autoplay</label>
      </div>
      <details v-if="studies.length">
        <summary>Begin before a meteor</summary>
        <label class="field"
          >Meteor
          <select v-model.number="selected">
            <option v-for="({ event }, i) in studies" :key="event.entry.id" :value="i">
              {{ i + 1 }} · {{ eventLabel(event) }}
            </option>
          </select>
        </label>
        <div class="line">
          <label class="field"
            >Lead time (s)
            <input
              class="ui-field"
              inputmode="decimal"
              v-model="lead"
              :aria-invalid="!leadValid"
              :aria-describedby="!leadValid ? 'lead-error' : undefined"
            />
          </label>
          <button
            :disabled="!target || !!target.hidden || !leadValid || !opening"
            @click="target && emit('frame', target, Number(lead))"
          >
            Frame for opening
          </button>
        </div>
        <p id="lead-error" role="alert" v-if="!leadValid">
          Enter zero or more seconds with up to three decimals.
        </p>
        <p v-if="target?.hidden">{{ target.hidden }}</p>
        <p v-else>
          Frames the luminous path at 1×. Copies the meteor’s time rule once. Later event edits
          leave the opening in place.
        </p>
      </details>
    </template>
    <div class="line angles">
      <label v-for="[key, label] of angles" :key="key" class="field">
        {{ label }} °
        <input
          class="ui-field"
          autocomplete="off"
          inputmode="decimal"
          :aria-label="label"
          v-model="draft[key]"
          :aria-invalid="!!errors[key]"
          :aria-describedby="errors[key] ? 'opening-' + key : undefined"
        />
        <span v-if="errors[key]" :id="'opening-' + key" role="alert">{{ errors[key] }}</span>
      </label>
    </div>
    <div class="line">
      <button v-if="aurora" @click="emit('source', 'aurora')">Find aurora</button>
      <button @click="emit('source', 'saved')">
        {{ file ? 'Reset framing' : saved ? 'Restore saved opening' : 'Reset opening' }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.fields,
.field {
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}
.field {
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  font-size: var(--size-note);
  color: var(--secondary);
}
.line {
  display: flex;
  gap: var(--space-2);
  align-items: flex-start;
  flex-wrap: wrap;
}
.line > * {
  flex: 1 1 110px;
}
.angles > * {
  flex-basis: 77px;
}
.check {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  cursor: pointer;
}
.check,
.line > button {
  align-self: end;
  min-height: var(--target);
}
.check input {
  width: 18px;
  height: 18px;
}
input,
select {
  width: 100%;
  min-height: var(--target);
  font-size: 16px;
}
details {
  border-block: 1px solid var(--line);
}
summary {
  cursor: pointer;
  color: var(--mint);
  line-height: var(--target);
}
details .line {
  margin-block: var(--space-2);
}
p {
  font-size: var(--size-note);
  color: var(--secondary);
}
[role='alert'] {
  color: var(--error);
}
</style>
