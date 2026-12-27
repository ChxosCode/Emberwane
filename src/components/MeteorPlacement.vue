<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { ArrowLeft, Sparkles, TriangleAlert } from '@lucide/vue'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import { compositionMass } from './carbon/compositionTrack'
import WorkspaceFold from './WorkspaceFold.vue'
import { meteorActionsKey, type PlacementEdit } from '../observer/meteorActions'
import { prepareAuthored, type AuthoredSky } from '../observer/authoredSky'
import {
  type PlacementForm,
  offsetText,
  overlaps,
  placementDraft,
  readPlacement,
  reschedule,
  timeFields,
} from '../observer/meteorSchedule'
import { sameSettings } from '../observer/workProtection'
import { entryRegion } from '../simulation/arrivals'
import { inLocalRegion, REGION_KM } from '../observer/entries'
import { compassDirection } from '../observer/activityReadings'
import { magnitude } from '../observer/measurements'
import PanelClose from './PanelClose.vue'

const { edit, restored } = defineProps<{
  edit: PlacementEdit
  restored?: PlacementForm | undefined
}>()
defineEmits<{ close: []; cancel: []; apply: [commit: () => void] }>()
const rail = useCarbonWorkspace()
const { base, previous, event, sky, duplicate } = edit
const { epochUtcMs: epoch, site } = sky
const actions = inject(meteorActionsKey)!
const heading = useTemplateRef('heading')
const summary = useTemplateRef('summary')
const scroll = useTemplateRef('scroll')
const expanded = ref(restored?.expanded ?? false)
function showPreview() {
  expanded.value = true
  summary.value?.focus({ preventScroll: true })
  summary.value?.scrollIntoView({ block: 'start' })
}
const tab = ref<PlacementForm['tab']>(restored?.tab ?? 'timing')
const initial = placementDraft(event, epoch, duplicate)
const draft = reactive(restored?.fields ?? { ...initial })
const dirty = computed(() => !sameSettings(draft, initial))
const parsed = computed(() => readPlacement(draft, epoch, site))
const errors = computed(() => parsed.value.errors)
const invalidTime = computed(
  () => !!(errors.value.date || errors.value.clock || errors.value.seconds),
)
const invalidLocation = computed(
  () =>
    !!(
      errors.value.bearing ||
      errors.value.distance ||
      errors.value.latitude ||
      errors.value.longitude
    ),
)
const inputFields = computed(() => {
  if (tab.value === 'timing')
    return draft.rule === 'absolute' ? (['date', 'clock'] as const) : (['seconds'] as const)
  return draft.mode === 'direction'
    ? (['bearing', 'distance'] as const)
    : draft.mode === 'coordinates'
      ? (['latitude', 'longitude'] as const)
      : []
})
const labels = {
  date: 'Date (UTC)',
  clock: 'Time (UTC)',
  seconds: 'Seconds from observation start',
  bearing: 'Bearing (°)',
  distance: 'Ground distance (km)',
  latitude: 'Latitude (°)',
  longitude: 'Longitude (°)',
}
const stamp = (t: number) => new Date(t).toISOString().replace('T', ' ').replace('Z', ' UTC')
function setTime(utcMs: number) {
  Object.assign(draft, timeFields(utcMs, epoch))
}
function switchRule(rule: PlacementForm['fields']['rule']) {
  if (rule === draft.rule || invalidTime.value) return
  setTime(parsed.value.utcMs)
  draft.rule = rule
}
const proposed = computed(() => (parsed.value.valid ? reschedule(base, parsed.value) : null))
const changed = computed(
  () => !!proposed.value && (duplicate || !sameSettings(proposed.value, base)),
)
const prepared = shallowRef<AuthoredSky | null>(null)
const failure = ref('')
const retry = ref(0)
watch(
  [proposed, retry],
  ([value], _, cleanup) => {
    prepared.value = null
    failure.value = ''
    if (!value) return
    if (!changed.value) {
      prepared.value = previous
      return
    }
    const task = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const definitions = previous.definitions.filter((item) => item.id !== value.id)
        const ready = await prepareAuthored([...definitions, value], epoch, task.signal, previous)
        if (!task.signal.aborted) prepared.value = ready
      } catch (error) {
        if (!task.signal.aborted)
          failure.value = error instanceof Error ? error.message : 'Could not prepare the flight.'
      }
    }, 180)
    cleanup(() => {
      clearTimeout(timer)
      task.abort()
    })
  },
  { immediate: true },
)

const preview = computed(() => {
  const sky = prepared.value
  const candidate = sky?.find(base.id)
  if (!sky || !candidate) return null
  const { solution, entry } = candidate
  const info = actions.visible(solution)
  const first = solution.light.intervals[0]
  return {
    entry,
    local: inLocalRegion(entryRegion(site, REGION_KM), entry.positionEcefKm),
    info,
    first: first ? entry.utcMs + first.startS * 1000 : null,
    peak: solution.light.peak ? solution.peakMs : null,
    overlap: overlaps(candidate, sky, actions.sourcePresent(candidate)),
  }
})
const warning = computed(() => {
  const p = preview.value
  if (!p) return ''
  return [
    p.info.reason || p.info.warning,
    p.entry.utcMs < epoch &&
      (p.info.reason
        ? 'Before observation start.'
        : 'Before observation start. Use Watch to visit the earlier time.'),
    p.overlap && 'These meteors overlap and may appear as a single brighter event.',
  ]
    .filter(Boolean)
    .join(' ')
})
function lightTime(t: number, reference = parsed.value.utcMs) {
  const text = stamp(t)
  return text.slice(0, 10) === stamp(reference).slice(0, 10) ? text.slice(11) : text
}
function apply() {
  if (!prepared.value || !proposed.value || !changed.value) return
  try {
    actions.applyPlacement(edit, proposed.value, prepared.value)
  } catch (error) {
    prepared.value = null
    failure.value = error instanceof Error ? error.message : 'Review this meteor again.'
  }
}
function snapshot(): PlacementForm {
  return {
    fields: { ...draft },
    tab: tab.value,
    expanded: expanded.value,
    scrollTop: scroll.value?.scrollTop ?? 0,
  }
}
const entryMs = computed(() => (invalidTime.value ? null : parsed.value.utcMs))
defineExpose({ snapshot, dirty, entryMs, reading: computed(() => preview.value?.info) })
onMounted(() => {
  heading.value?.focus({ preventScroll: true })
  if (restored && scroll.value) scroll.value.scrollTop = restored.scrollTop
})
</script>

<template>
  <div class="cw-head">
    <button class="carbon-icon" aria-label="Cancel and go back" @click="$emit('cancel')">
      <ArrowLeft :size="16" />
    </button>
    <h2 class="ui-heading" ref="heading" id="meteor-title" tabindex="-1">
      {{ duplicate ? 'Duplicate meteor' : 'Edit timing and location' }}
    </h2>
    <WorkspaceFold />
    <PanelClose label="Close meteor dialog" @click="$emit('close')" />
  </div>
  <div ref="scroll" class="content ui-scroll cw-body">
    <div class="identity">
      <Sparkles :size="18" aria-hidden="true" />
      <div>
        <strong
          ><bdi>{{ base.name || event.shower.singular }}</bdi></strong
        >
        <p>
          {{ compositionMass(event.entry.massMg) }} ·
          {{
            duplicate
              ? 'Independent copy'
              : base.role === 'replacement'
                ? 'Replacement'
                : 'Addition'
          }}
        </p>
      </div>
    </div>
    <div role="group" aria-label="Placement controls" class="ui-segments">
      <button :aria-pressed="tab === 'timing'" @click="tab = 'timing'">
        Timing{{ invalidTime ? ' · Check' : '' }}
      </button>
      <button :aria-pressed="tab === 'location'" @click="tab = 'location'">
        Location{{ invalidLocation ? ' · Check' : '' }}
      </button>
    </div>
    <template v-if="tab === 'timing'">
      <div class="rule">
        <h3>Atmospheric entry</h3>
        <div class="ui-segments" role="group" aria-label="Schedule atmospheric entry">
          <button
            :aria-pressed="draft.rule === 'absolute'"
            :disabled="invalidTime"
            @click="switchRule('absolute')"
          >
            Fixed UTC
          </button>
          <button
            :aria-pressed="draft.rule === 'relative'"
            :disabled="invalidTime"
            @click="switchRule('relative')"
          >
            From start
          </button>
        </div>
      </div>
    </template>
    <template v-else>
      <label class="rule"
        >Entry location
        <select v-model="draft.mode">
          <option value="original">Original location</option>
          <option value="above">Place entry above observer</option>
          <option value="direction">Bearing and ground distance</option>
          <option value="coordinates">Geographic coordinates</option>
        </select>
      </label>
    </template>
    <div
      v-if="inputFields.length"
      class="fields"
      :class="{ coordinates: tab === 'location' && draft.mode === 'coordinates' }"
    >
      <div v-for="key of inputFields" :key="key">
        <label :for="'field-' + key">{{ labels[key] }}</label>
        <input
          :id="'field-' + key"
          class="ui-field"
          :type="key === 'date' ? 'date' : 'text'"
          :inputmode="key === 'distance' || key === 'bearing' ? 'decimal' : undefined"
          :placeholder="key === 'clock' ? 'HH:MM:SS.sss' : undefined"
          :aria-invalid="!!errors[key]"
          :aria-describedby="errors[key] ? 'issue-' + key : undefined"
          autocomplete="off"
          v-model="draft[key]"
        />
        <p v-if="errors[key]" :id="'issue-' + key" class="issue">{{ errors[key] }}</p>
      </div>
    </div>
    <template v-if="tab === 'timing'">
      <div class="steps" role="group" aria-label="Adjust entry by seconds">
        <button
          v-for="step in [-5, -1, 1, 5]"
          :key="step"
          class="ui-button"
          :disabled="invalidTime"
          @click="setTime(parsed.utcMs + step * 1000)"
        >
          {{ step > 0 ? '+' : '' }}{{ step }} s
        </button>
        <button class="ui-button" @click="setTime(edit.currentUtcMs)">Use current time</button>
        <button class="ui-button" @click="setTime(epoch)">Use observation start</button>
      </div>
      <p>
        {{
          draft.rule === 'absolute'
            ? 'This entry keeps its UTC if the observation start changes.'
            : 'This entry moves with the observation start.'
        }}
      </p>
    </template>
    <template v-else>
      <p v-if="draft.mode === 'direction'">
        From the observing site, clockwise from north. Ground distance uses a mean-radius Earth.
      </p>
      <p v-else-if="draft.mode === 'coordinates'">
        North and east are positive. Use negative values for south and west.
      </p>
      <p>
        The entry stays fixed when you move the observer. Moving it preserves the local heading and
        descent angle.
      </p>
    </template>
    <section ref="summary" tabindex="-1" aria-label="Observation preview">
      <h3>Entry preview</h3>
      <p role="alert" v-if="failure" class="issue">{{ failure }} Your sky is unchanged.</p>
      <p v-else-if="!parsed.valid" role="status">
        Check {{ invalidTime ? 'Timing' : 'Location' }} to update the preview.
      </p>
      <p v-else-if="!preview" role="status">Calculating preview…</p>
      <template v-else>
        <dl class="timing" aria-live="polite" aria-atomic="true">
          <dt>Entry UTC</dt>
          <dd class="ui-number" :title="stamp(preview.entry.utcMs)">
            {{ lightTime(preview.entry.utcMs, epoch).replace(' UTC', '') }}
          </dd>
          <dt>From start</dt>
          <dd class="ui-number">{{ offsetText(preview.entry.utcMs - epoch) }}</dd>
          <dt>From opening</dt>
          <dd class="ui-number">{{ offsetText(preview.entry.utcMs - rail.openingMs) }}</dd>
        </dl>
        <p v-if="warning" id="meteor-warning" class="warning" role="status">{{ warning }}</p>
        <details
          :open="expanded"
          @toggle="expanded = ($event.currentTarget as HTMLDetailsElement).open"
        >
          <summary>Visibility and location</summary>
          <p class="coordinates ui-number">
            {{ preview.entry.latitudeDeg.toFixed(4) }}°,
            {{ preview.entry.longitudeDeg.toFixed(4) }}°
          </p>
          <dl>
            <dt>Local entry region</dt>
            <dd>{{ preview.local ? 'Within' : 'Outside' }} {{ REGION_KM }} km</dd>
            <dt>All-sky candidate</dt>
            <dd>{{ preview.info.candidate ? 'Yes' : 'No' }}</dd>
            <template v-if="preview.peak !== null">
              <template v-if="preview.first !== null"
                ><dt>First light</dt>
                <dd>{{ lightTime(preview.first) }}</dd></template
              >
              <dt>Peak emission</dt>
              <dd>{{ lightTime(preview.peak) }}</dd>
              <template v-if="preview.info.receivedMs !== undefined && preview.info.mag !== null">
                <dt>Brightest received</dt>
                <dd>{{ lightTime(preview.info.receivedMs) }}</dd>
                <dt>Received magnitude</dt>
                <dd>{{ magnitude(preview.info.mag) }} mag</dd>
              </template>
              <template v-if="preview.info.direction">
                <dt>Direction at brightest</dt>
                <dd>
                  {{ compassDirection(preview.info.direction.azimuthDeg) }} ·
                  {{ preview.info.direction.altitudeDeg.toFixed(1) }}° up
                </dd>
              </template>
            </template>
          </dl>
          <p v-if="!preview.local">
            Local entries use distance at atmospheric entry altitude. A flight farther away can
            still be seen.
          </p>
          <p v-if="proposed?.placement || parsed.utcMs !== event.original.utcMs">
            Custom placement or timing can change alignment with the shower radiant.
          </p>
        </details>
      </template>
    </section>
    <p>
      Observation starts at <span class="ui-number">{{ stamp(epoch) }}</span>. Editing the entry
      leaves the opening alone.
    </p>
    <p v-if="duplicate">
      This copy keeps the applied physics and appearance. It never replaces the source.
    </p>
    <p>Only the working sky changes. Save separately to update a named scenario.</p>
  </div>
  <div class="footer cw-foot">
    <button class="ui-button" @click="$emit('cancel')">Cancel</button>
    <button
      class="jump"
      :class="{ advisory: warning || failure }"
      :aria-describedby="warning ? 'meteor-warning' : undefined"
      @click="showPreview"
    >
      <TriangleAlert v-if="warning || failure" :size="15" aria-hidden="true" /> Preview
    </button>
    <button class="ui-primary" v-if="failure" @click="retry++">Retry</button>
    <button
      class="ui-primary"
      v-else
      :aria-describedby="warning ? 'meteor-warning' : undefined"
      :disabled="!changed || !prepared"
      @click="$emit('apply', apply)"
    >
      {{ duplicate ? 'Add duplicate' : 'Apply changes' }}
    </button>
  </div>
</template>

<style scoped>
.content {
  display: flex;
  flex-direction: column;
  gap: 13px;
  overflow-wrap: anywhere;
}
.content > * {
  flex: none;
}
h2,
h3,
p,
dl,
dd {
  margin: 0;
}
h3,
strong {
  font-size: 14px;
  font-weight: 600;
}
.identity,
.footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.identity svg {
  flex: none;
}
.identity p {
  margin-top: 4px;
}
.content p,
.content dt {
  color: var(--carbon-soft);
  font-size: 13px;
}
.rule,
.fields > div {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.rule,
.fields label {
  font-size: 13px;
  color: var(--carbon-soft);
}
.rule h3 {
  color: var(--carbon-text);
}
.fields,
.steps,
.timing,
dl {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.fields {
  grid-template-columns: repeat(auto-fit, minmax(min(130px, 100%), 1fr));
}
.steps {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.steps button:nth-last-child(-n + 2) {
  grid-column: span 2;
}
.content .ui-segments {
  display: flex;
  background: var(--carbon-deep);
  padding: 3px;
  gap: 3px;
  border-radius: var(--carbon-control);
}
.content .ui-segments button {
  flex: 1;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  white-space: normal;
  background: transparent;
  color: var(--carbon-soft);
  font-weight: 550;
}
.content .ui-segments button[aria-pressed='true'] {
  color: var(--carbon-text);
  background: var(--carbon-selected);
}
.content .ui-segments button[aria-pressed='true']::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  flex: none;
  background: currentColor;
  border-radius: 50%;
}
.content input,
.content select {
  width: 100%;
  min-height: var(--carbon-row);
  font-size: 14px;
}
.content input {
  font-family: var(--carbon-mono);
}
.content button,
.footer button {
  min-height: var(--carbon-row);
  font-size: 13px;
  white-space: normal;
}
.content p.issue,
.content p.warning,
.footer .advisory {
  color: var(--carbon-warning);
}
.content section {
  display: grid;
  gap: 8px;
  border-radius: var(--carbon-control);
  background: var(--carbon-field);
  padding: 12px;
}
.content section:focus-visible {
  background: var(--carbon-selected);
  outline: none;
}
dl {
  font-size: 13px;
  line-height: 1.4;
}
dd {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.content summary {
  cursor: pointer;
  line-height: var(--carbon-row);
  font-size: 13px;
  font-weight: 550;
}
p.coordinates {
  margin-block: 4px 10px;
}
.fields.coordinates {
  grid-template-columns: minmax(0, 1fr);
}
.footer .jump {
  margin-left: auto;
  padding-inline: 4px;
  gap: 4px;
  background: transparent;
}
.footer button {
  padding-inline: 10px;
}
@media (max-width: 760px), (max-height: 600px), (pointer: coarse) {
  .content input,
  .content select {
    font-size: 16px;
  }
}
@media (max-height: 450px), (max-width: 359px) {
  .content.cw-body {
    padding-block: 8px;
    gap: 8px;
  }
  .identity > div {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
  }
  .identity p {
    margin: 0;
  }
  .footer {
    gap: 4px;
  }
  .footer button,
  .content button {
    padding-inline: 5px;
  }
}
</style>
