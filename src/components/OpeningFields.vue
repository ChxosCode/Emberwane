<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { Clock, Camera, Sparkles, RotateCcw } from '@lucide/vue'
import type { AuthoredId } from '../scenarios/meteors'
import type { Adjustment } from '../observer/openingSession'
import type { ScenarioOpening, ScenarioTime } from '../scenarios'
import type { OpeningForm, EventStudy } from '../observer/composition'
import { eventLabel, frameTime } from '../observer/composition'
import { trackEditorFocus } from '../observer/keyboardViewport'
const draft = defineModel<OpeningForm>({ required: true })
const props = defineProps<{
  at: number
  epoch: number
  framedLead: string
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
const lead = defineModel<string>('lead', { required: true })
const tab = defineModel<Adjustment>('tab', { required: true })
const selected = defineModel<AuthoredId | null>('selected', { required: true })
const target = computed(
  () =>
    props.studies.find((study) => study.event.definition.id === selected.value) ?? props.studies[0],
)
const timeError = computed(() => props.errors.date || props.errors.clock || props.errors.seconds)
const cameraError = computed(
  () => props.errors.azimuth || props.errors.altitude || props.errors.fov,
)
const leadError = computed(() => {
  if (!/^\d+(\.\d{1,3})?$/.test(lead.value)) return 'Use 0 or more, up to 3 decimals.'
  if (target.value && !frameTime(target.value, props.epoch, Number(lead.value)))
    return 'Shorten lead to stay in UTC range.'
  return ''
})
// The error and pending-lead notice may both change height after focus.
const leadControl = useTemplateRef('leadControl')
watch(leadControl, (group, _, cleanup) => {
  const body = group?.closest<HTMLElement>('.cw-body')
  if (!group || !body) return
  cleanup(
    trackEditorFocus(
      group,
      () => {
        const field = document.activeElement
        if (field instanceof HTMLInputElement && group.contains(field)) {
          group.scrollIntoView({ block: 'nearest' })
          field.scrollIntoView({ block: 'nearest' })
        }
      },
      body,
    ),
  )
})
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
  if (label === 'lead-error') lead.value = props.framedLead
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
    <div class="readout" v-if="opening">
      <div>
        <strong class="ui-number">{{ new Date(at).toISOString().slice(11, 23) }} UTC</strong>
        <small
          >{{ Number(opening.view.azimuth.toFixed(2)) }}° AZ ·
          {{ Number(opening.view.altitude.toFixed(2)) }}° ALT ·
          {{ Number(opening.view.fov.toFixed(2)) }}° FOV</small
        >
      </div>
      <button
        type="button"
        title="Reset opening draft"
        :aria-label="file ? 'Reset framing' : saved ? 'Restore saved opening' : 'Reset opening'"
        @click="emit('source', 'saved')"
      >
        <RotateCcw :size="15" />
      </button>
    </div>
    <div v-else class="alert">
      Check the highlighted {{ timeError ? 'time' : 'camera' }} settings.
    </div>
    <template v-if="!file">
      <div class="ui-segments opening-tools" role="group" aria-label="Opening adjustments">
        <button :aria-pressed="tab === 'time'" @click="tab = 'time'">
          <Clock :size="14" />Time<span v-if="timeError">!</span>
        </button>
        <button :aria-pressed="tab === 'camera'" @click="tab = 'camera'">
          <Camera :size="14" />Camera<span v-if="cameraError">!</span>
        </button>
        <button v-if="studies.length" :aria-pressed="tab === 'meteor'" @click="tab = 'meteor'">
          <Sparkles :size="14" />Meteor<span v-if="leadError">!</span>
        </button>
      </div>
      <div v-show="tab === 'time'" class="section">
        <div class="line intro">
          <div>
            <b>Opening time</b><small>{{ new Date(at).toISOString().split('T')[0] }} UTC</small>
          </div>
          <button @click="emit('source', 'current')">Copy live time</button>
        </div>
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
      </div>
      <div v-if="studies.length" v-show="tab === 'meteor'" class="section meteor">
        <b>Begin before a meteor</b>
        <label class="field"
          >Meteor
          <select v-model="selected">
            <option
              v-for="({ event }, i) in studies"
              :key="event.entry.id"
              :value="event.definition.id"
            >
              {{ i + 1 }} · {{ eventLabel(event) }}
            </option>
          </select>
        </label>
        <div class="lead-control" ref="leadControl">
          <div class="line">
            <label class="field"
              >Lead time (s)
              <input
                class="ui-field"
                inputmode="decimal"
                v-model="lead"
                :aria-invalid="!!leadError"
                :aria-describedby="leadError ? 'lead-error' : undefined"
              />
            </label>
            <button
              :disabled="!target || !!target.hidden || !!leadError || !opening"
              @click="target && emit('frame', target, Number(lead))"
            >
              Frame for opening
            </button>
          </div>
          <p id="lead-error" role="alert" v-if="leadError">{{ leadError }}</p>
        </div>
        <p v-if="target?.hidden">{{ target.hidden }}</p>
        <p v-else>
          Frames the luminous path at 1×. Copies the meteor’s time rule once. Later event edits
          leave the opening in place.
        </p>
      </div>
    </template>
    <div v-show="file || tab === 'camera'" class="section">
      <div class="line intro">
        <b>Opening camera</b
        ><button v-if="!file" @click="emit('source', 'view')">Copy live camera</button>
      </div>
      <div class="line angles">
        <label v-for="[key, label] of angles" :key="key" class="field">
          {{ key === 'fov' ? 'FOV' : label }} °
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
        <button v-if="!opening" @click="emit('source', 'saved')">Reset opening</button>
      </div>
      <p>
        Drag or use arrow keys to reframe. Use preview camera copies the framing into the draft.
      </p>
    </div>
  </div>
</template>
<style scoped>
.fields,
.section,
.field {
  display: grid;
  align-content: start;
  gap: 12px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.fields {
  container-type: inline-size;
}
.field {
  gap: 4px;
  font-size: 13px;
  color: var(--muted);
  flex: 1;
  min-width: 0;
}
.readout,
.line,
.opening-tools,
.intro {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.readout,
.intro {
  justify-content: space-between;
}
.readout strong {
  color: #a6e6d0;
  font-size: 16px;
}
.readout small,
.intro small {
  display: block;
  color: var(--muted);
  margin-top: 3px;
  font-size: 12px;
}
.readout small {
  font: 12px var(--font-mono);
}
.ui-segments {
  display: flex;
  gap: 2px;
  padding: 3px;
  background: #101113;
}
.ui-segments button {
  flex: 1;
  padding: 3px 6px;
  background: transparent;
  gap: 5px;
}
.ui-segments button[aria-pressed='true'] {
  background: var(--carbon-selected);
}
.ui-segments button[aria-pressed='true']:before {
  content: '';
  height: 5px;
  width: 5px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}
.field input,
.field select {
  height: var(--carbon-row);
  min-width: 0;
  width: 100%;
  font-size: 13px;
  color: var(--text);
  border-radius: 3px;
  padding: 5px 8px;
}
.field input {
  font-family: var(--font-mono);
}
.check {
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 5px;
}
.alert,
.opening-tools span,
[role='alert'] {
  font-size: 13px;
  color: var(--carbon-warning);
}
.field input[aria-invalid='true'] {
  background: #443423;
}
p {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.4;
}
@container (max-width:282px) {
  .opening-tools svg {
    display: none;
  }
  .ui-segments button {
    padding: 3px 4px;
    font-size: 12px;
  }
  .field,
  .field input,
  .field select {
    font-size: 12px;
  }
  .line {
    gap: 5px;
  }
  .line:not(.angles):has([role='alert']) {
    flex-direction: column;
    align-items: stretch;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .fields,
  .section {
    gap: 8px;
  }
  .intro {
    order: 2;
  }
  .section p {
    order: 3;
  }
  .section:has(.angles) .intro b {
    display: none;
  }
  .section:has(.angles) .intro button {
    width: 100%;
  }
  .readout {
    display: none;
  }
  .field input,
  .field select {
    height: 34px;
  }
  .opening-tools button {
    min-height: 32px;
  }
  .section button {
    min-height: 32px;
  }
}
@media (forced-colors: active) {
  .readout strong {
    color: CanvasText;
  }
}
@media (max-height: 400px) and (orientation: landscape) {
  .section,
  .fields,
  .field {
    gap: 4px;
  }
  .section input.ui-field,
  .section select {
    min-height: 28px;
    height: 28px;
    font-size: 12px;
  }
  .section .angles label {
    white-space: nowrap;
  }
  .section .intro {
    order: 2;
  }
  .section .intro + .angles {
    align-items: start;
  }
}
</style>
