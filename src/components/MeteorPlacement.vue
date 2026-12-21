<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { Clock3, MapPin, Telescope, TriangleAlert } from '@lucide/vue'
import { meteorActionsKey, type PlacementEdit } from '../observer/meteorActions'
import { prepareAuthored, type AuthoredSky } from '../observer/authoredSky'
import {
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

const { edit } = defineProps<{ edit: PlacementEdit }>()
const { base, previous, event, sky, duplicate } = edit
const { epochUtcMs: epoch, site } = sky
const actions = inject(meteorActionsKey)!
const heading = useTemplateRef('heading')
const summary = useTemplateRef('summary')
function showPreview() {
  summary.value?.focus({ preventScroll: true })
  summary.value?.scrollIntoView({ block: 'start' })
}
const tab = ref<'timing' | 'location'>('timing')
const draft = reactive(placementDraft(event, epoch, duplicate))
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
  seconds: 'Seconds from scenario start',
  bearing: 'Bearing (°)',
  distance: 'Ground distance (km)',
  latitude: 'Latitude (°)',
  longitude: 'Longitude (°)',
}
const stamp = (t: number) => new Date(t).toISOString().replace('T', ' ').replace('Z', ' UTC')
function setTime(utcMs: number) {
  Object.assign(draft, timeFields(utcMs, epoch))
}
function switchRule() {
  setTime(parsed.value.utcMs)
  draft.rule = draft.rule === 'absolute' ? 'relative' : 'absolute'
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
        ? 'Before scenario start.'
        : 'Before scenario start. Use Watch to visit the earlier time.'),
    p.overlap && 'These meteors overlap and may appear as a single brighter event.',
  ]
    .filter(Boolean)
    .join(' ')
})
function lightTime(t: number) {
  const text = stamp(t)
  return text.slice(0, 10) === stamp(parsed.value.utcMs).slice(0, 10) ? text.slice(11) : text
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
onMounted(() => heading.value?.focus())
</script>

<template>
  <div class="editor">
    <div class="header">
      <h2 class="ui-heading" ref="heading" id="meteor-title" tabindex="-1">
        {{ duplicate ? 'Duplicate meteor' : 'Edit timing and location' }}
      </h2>
      <PanelClose label="Close meteor dialog" @click="actions.close" />
    </div>
    <div class="content ui-scroll">
      <div class="identity">
        <bdi v-if="base.name" class="copy-name">{{ base.name }} · </bdi
        >{{ event.shower.singular }} ·
        {{
          duplicate ? 'Independent copy' : base.role === 'replacement' ? 'Replacement' : 'Addition'
        }}
      </div>
      <div role="group" aria-label="Placement controls" class="ui-segments">
        <button :aria-pressed="tab === 'timing'" @click="tab = 'timing'">
          <Clock3 :size="16" aria-hidden="true" /> Timing{{ invalidTime ? ' · Check' : '' }}
        </button>
        <button :aria-pressed="tab === 'location'" @click="tab = 'location'">
          <MapPin :size="16" aria-hidden="true" /> Location{{ invalidLocation ? ' · Check' : '' }}
        </button>
      </div>
      <template v-if="tab === 'timing'">
        <label class="rule">
          Schedule atmospheric entry
          <select :value="draft.rule" :disabled="invalidTime" @change="switchRule">
            <option value="absolute">Fixed UTC</option>
            <option value="relative">Relative to scenario start</option>
          </select>
        </label>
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
      <div v-if="inputFields.length" class="fields">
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
          <button class="ui-button" @click="setTime(epoch)">Use scenario start</button>
        </div>
        <p>
          Scenario start · <span class="ui-number">{{ stamp(epoch) }}</span>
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
          The entry stays fixed when you move the observer. Moving it preserves the local heading
          and descent angle.
        </p>
      </template>
      <section ref="summary" tabindex="-1" aria-label="Observation preview">
        <h3><Telescope :size="16" aria-hidden="true" />Observation preview</h3>
        <p role="alert" v-if="failure" class="issue">{{ failure }} Your sky is unchanged.</p>
        <p v-else-if="!parsed.valid" role="status">
          Check {{ invalidTime ? 'Timing' : 'Location' }} to update the preview.
        </p>
        <p v-else-if="!preview" role="status">Calculating preview…</p>
        <template v-else>
          <p class="resolved ui-number" role="status">{{ stamp(preview.entry.utcMs) }}</p>
          <p class="ui-number">
            {{ offsetText(preview.entry.utcMs - epoch) }} from start ·
            <span class="coordinates"
              >{{ preview.entry.latitudeDeg.toFixed(4) }}°,
              {{ preview.entry.longitudeDeg.toFixed(4) }}°</span
            >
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
          <p v-if="warning" id="meteor-warning" class="warning" role="status">{{ warning }}</p>
        </template>
      </section>
      <p v-if="proposed?.placement || (parsed.valid && parsed.utcMs !== event.original.utcMs)">
        Custom placement or timing can change alignment with the shower radiant.
      </p>
      <p v-if="duplicate">
        This copy keeps the applied physics and appearance. It never replaces the source.
      </p>
      <p>Only the working sky changes. Save separately to update a named scenario.</p>
    </div>
    <div class="footer">
      <button
        class="jump"
        :class="{ advisory: warning || failure }"
        :aria-describedby="warning ? 'meteor-warning' : undefined"
        @click="showPreview"
      >
        <TriangleAlert v-if="warning || failure" :size="15" aria-hidden="true" /> Preview
      </button>
      <button class="ui-button" @click="actions.backToList()">Cancel</button>
      <button class="ui-primary" v-if="failure" @click="retry++">Retry</button>
      <button
        class="ui-primary"
        v-else
        :aria-describedby="warning ? 'meteor-warning' : undefined"
        :disabled="!changed || !prepared"
        @click="apply"
      >
        {{ duplicate ? 'Add duplicate' : 'Apply changes' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.copy-name {
  overflow-wrap: anywhere;
}
.editor {
  height: min(800px, var(--dialog-limit) - 2px);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  padding: var(--space-4);
  gap: var(--space-3);
  font-size: var(--size-body);
}
.header,
.footer,
h3 {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.header {
  justify-content: space-between;
}
h2,
h3,
p,
dl,
dd {
  margin: 0;
}
h3 {
  font-size: var(--size-section);
  font-weight: 550;
}
h3 svg,
.identity {
  color: var(--action);
}
.identity {
  font-weight: 550;
}
.content {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding: var(--space-2);
  padding-inline: 2px;
  min-width: 0;
}
.content > * {
  flex: none;
}
label {
  display: block;
}
.rule,
.fields > div {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}
.fields,
.steps {
  display: grid;
  gap: var(--space-2);
  grid-template-columns: repeat(auto-fit, minmax(min(134px, 100%), 1fr));
}
.steps {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.steps button:nth-last-child(-n + 2) {
  grid-column: span 2;
  color: var(--mint);
}
input,
select {
  width: 100%;
  min-height: var(--target);
  font-size: max(16px, var(--size-body));
}
button:not(.ui-icon) {
  min-height: var(--target);
}
p,
dt {
  line-height: 1.4;
  color: var(--secondary);
}
p.issue {
  color: var(--error);
}
p.warning {
  color: var(--action);
}
section {
  padding: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  display: grid;
  gap: var(--space-1);
}
.resolved {
  color: var(--mint);
  margin-top: var(--space-1);
}
dl {
  margin-top: var(--space-2);
  display: grid;
  gap: var(--space-1) var(--space-2);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
dd {
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.footer {
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
  justify-content: flex-end;
}
.footer button {
  padding-inline: var(--space-3);
}
.footer .jump {
  margin-right: auto;
  background: transparent;
  padding-inline: var(--space-1);
  color: var(--mint);
}
.footer .advisory {
  color: var(--action);
}
.coordinates {
  display: inline-block;
}
section:focus-visible {
  border-color: var(--mint);
}
@media (max-width: 380px) {
  .footer button {
    padding-inline: var(--space-1);
  }
  .footer {
    gap: var(--space-1);
  }
}

@media (max-height: 420px) {
  .editor {
    padding: var(--space-2);
    gap: var(--space-1);
  }
  .footer {
    padding-top: var(--space-1);
  }
}
:root[data-short-keyboard] .editor {
  display: block;
  overflow: auto;
}
</style>
