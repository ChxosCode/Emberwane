<script setup lang="ts">
import { computed, inject, nextTick, ref, useTemplateRef, watch, onBeforeUnmount } from 'vue'
import { standalone, magnitude } from '../observer/measurements'
import { ArrowLeft, Sparkles, Telescope, Undo2 } from '@lucide/vue'
import { useCarbonWorkspace, type VisualEvent } from '../observer/carbonWorkspace'
import type { AuthoredId, AuthoredMeteor } from '../scenarios/meteors'
import CarbonWorkspace from './CarbonWorkspace.vue'
import FirstMeteor from './FirstMeteor.vue'
import { useFirstMeteor } from '../observer/firstMeteor'
import LinkedTimeline from './LinkedTimeline.vue'
import WorkspaceFold from './WorkspaceFold.vue'
import type { AppliedMeteor } from '../observer/authoredSky'
import { composeKey } from '../observer/compositionAccess'
import { frameShortcut } from '../observer/openingSession'
import { meteorActionsKey, type Visibility } from '../observer/meteorActions'
import { structureLabels } from '../simulation/fragmentation/settings'
import type { FlightInspection } from '../observer/useFlightInspection'
import PanelClose from './PanelClose.vue'
import MeteorPlacement from './MeteorPlacement.vue'
import { meteorLimit } from '../scenarios/validation'
import { offsetText, overlaps, type PlacementForm } from '../observer/meteorSchedule'
import { meteorFacts, meteorSummary, meteorTime as time } from '../observer/meteorSummary'
const props = defineProps<{
  inspection: FlightInspection
  restored?: PlacementForm | undefined
  hasChangedCopy: (source: AuthoredMeteor) => boolean
}>()
const emit = defineEmits<{ park: [form: PlacementForm, changed: boolean] }>()
const rail = useCarbonWorkspace()
const { example } = useFirstMeteor()
const placement = useTemplateRef('placement')
const workspace = useTemplateRef('workspace')
const actions = inject(meteorActionsKey)!
const compose = inject(composeKey)
function frameOpening(event: AppliedMeteor) {
  actions.close()
  compose?.({ event })
}
const { state, preview, events } = actions
const managing = computed(() => state.page === 'edit' || state.page === 'list')
const selected = computed(
  () => state.edit?.base.id ?? rail.selected ?? events.value[0]?.definition.id ?? null,
)
function park() {
  if (placement.value) emit('park', placement.value.snapshot(), placement.value.dirty)
}
actions.beforeInterruption.value = park
onBeforeUnmount(() => {
  actions.beforeInterruption.value = undefined
})
const activeDraft = computed(() => (placement.value?.dirty ? ('meteors' as const) : undefined))
function close() {
  rail.protectDrafts(actions.close, { active: activeDraft.value })
}
function cancel(explicit: boolean) {
  rail.protectDrafts(actions.cancel, {
    active: explicit ? undefined : activeDraft.value,
    onlyCurrent: actions.returnsToList('cancel'),
  })
}
function confirm(commit: () => void = actions.confirm) {
  const edit = state.edit
  // An edit replaces the original placement, invalidating a draft copy of
  // that meteor. Creating a copy keeps the source and any parked edit.
  const replacesCopy = edit && !edit.duplicate && props.hasChangedCopy(edit.event.definition)
  rail.protectDrafts(commit, {
    active: replacesCopy ? 'meteors' : undefined,
    onlyCurrent: actions.returnsToList('confirm'),
  })
}
defineExpose({ close, escape: () => cancel(false) })
function leave() {
  park()
  actions.close()
}
function backToScenario() {
  actions.close()
  rail.navigate('scenario')
}
function observations(info?: Visibility) {
  if (info?.reason) return { reason: info.reason }
  return info?.receivedMs !== undefined ? { peakMs: info.receivedMs } : {}
}
// Site assessment is shared by the list and its timeline. Typing an offset
// must not re-evaluate every other flight in a large composition.
const signals = computed(() => events.value.map((event) => actions.visible(event.solution)))
const timeline = computed<VisualEvent[]>(() => {
  if (!managing.value) return []
  const edit = state.edit
  const at = placement.value?.entryMs
  const list: VisualEvent[] = events.value.map((event, index) => {
    const id = event.definition.id
    return {
      id,
      source: event,
      name: event.definition.name || event.shower.singular,
      entryMs: id === edit?.base.id && at != null ? at : event.entry.utcMs,
      ...observations(id === edit?.base.id ? placement.value?.reading : signals.value[index]),
    }
  })
  if (edit?.duplicate && at != null)
    list.push({
      id: edit.base.id,
      name: edit.base.name || edit.event.shower.singular + ' copy',
      entryMs: at,
      ...observations(placement.value?.reading),
    })
  return list
})
function select(id: AuthoredId) {
  if (id === state.edit?.base.id || !events.value.some((item) => item.definition.id === id)) return
  park()
  rail.selected = id
  if (state.page !== 'list') {
    workspace.value?.unfold()
    actions.list(id)
  } else focusEvent(id)
}
function focusEvent(id: AuthoredId) {
  void nextTick(() => {
    const card = cards.value?.find((card) => card.dataset.event === id)
    if (!card) return
    card.focus({ preventScroll: true })
    card.scrollIntoView({ block: 'nearest' })
  })
}
const heading = useTemplateRef('heading')
const more = ref('')
const scroll = useTemplateRef('scroll')
const nameInput = useTemplateRef('nameInput')
let listTop = 0
const cards = useTemplateRef<HTMLElement[]>('cards')
const cancelButton = useTemplateRef('cancelButton')
const destructive = computed(() => state.page === 'remove' || state.page === 'undo')
const restoring = computed(() => state.target?.definition.role === 'replacement')
const title = computed(() =>
  state.page === 'rename'
    ? 'Rename meteor'
    : state.page === 'applied'
      ? 'Applied version'
      : state.page === 'list'
        ? 'Authored meteors'
        : state.page === 'undo'
          ? 'Undo meteor change?'
          : state.page === 'remove'
            ? restoring.value
              ? 'Restore original meteor?'
              : 'Remove meteor?'
            : state.target
              ? 'Update meteor'
              : 'Apply meteor to sky',
)
const verb = computed(() =>
  state.page === 'rename'
    ? 'Save name'
    : state.page === 'undo'
      ? 'Undo change'
      : state.page === 'remove'
        ? restoring.value
          ? 'Restore original'
          : 'Remove meteor'
        : state.target
          ? 'Update meteor'
          : 'Apply to sky',
)
const proposed = computed(() => preview.value?.value)
const visibility = computed(() =>
  proposed.value && props.inspection.active ? actions.visible(props.inspection.active) : null,
)
const listed = computed(() =>
  state.page === 'list'
    ? events.value.map((event, index) => {
        const info = signals.value[index]!
        const source = actions.sourcePresent(event)
        const warnings = [
          info.reason || info.warning,
          event.entry.utcMs < (actions.epoch() ?? -Infinity) && 'Before observation start.',
          overlaps(event, props.inspection.authored, source) && 'Overlaps another meteor.',
          event.definition.role === 'replacement' &&
            !source &&
            'Original excluded by current shower settings.',
        ]
        return {
          event,
          info,
          facts: meteorFacts(event, events.value),
          warning: warnings.filter(Boolean).join(' '),
        }
      })
    : [],
)
const baseline = computed(() => {
  const flight =
    state.target?.solution ??
    props.inspection.solutions.find((s) => s.model === props.inspection.skyModel)
  return flight ? actions.visible(flight).mag : null
})
const comparison = computed(() => {
  const a = baseline.value,
    b = visibility.value?.mag
  if (a == null || b == null || Math.abs(a - b) < 0.01) return ''
  const ratio = 10 ** (Math.abs(a - b) / 2.5)
  return (
    ratio.toLocaleString('en-US', { maximumSignificantDigits: 3 }) +
    '× ' +
    (a > b ? 'brighter' : 'fainter')
  )
})
const mass = (mg: number) => standalone(mg, 'mg', { significantDigits: 5 })
watch(
  () => state.page,
  (_, before) => {
    if (before === 'list') listTop = scroll.value?.scrollTop ?? 0
  },
)
watch(
  () => state.page,
  async (page) => {
    if (!page) return
    await nextTick()
    if (page !== 'list') more.value = ''
    if (page === 'rename') {
      nameInput.value?.focus()
      nameInput.value?.select()
      return
    }
    if (page === 'list' && state.focus) {
      rail.selected = state.focus
      if (scroll.value) scroll.value.scrollTop = listTop
      const target = cards.value?.find((card) => card.dataset.event === state.focus)
      state.focus = null
      if (target) {
        target.focus({ preventScroll: true })
        target.scrollIntoView({ block: 'nearest' })
        return
      }
    }
    if (
      page === 'list' &&
      rail.fromScenario &&
      rail.selected &&
      events.value.some((event) => event.definition.id === rail.selected)
    ) {
      focusEvent(rail.selected)
      return
    }
    if (destructive.value) cancelButton.value?.focus()
    else heading.value?.focus()
  },
  { flush: 'post', immediate: true },
)
</script>

<template>
  <CarbonWorkspace
    ref="workspace"
    page="meteors"
    :dirty="activeDraft"
    :locked="state.busy"
    :plain="!managing"
    :timeline="managing && !!events.length"
    @leave="leave"
  >
    <div class="cw-fill">
      <MeteorPlacement
        ref="placement"
        v-if="state.page === 'edit' && state.edit"
        :edit="state.edit"
        :restored="props.restored"
        @apply="confirm"
        @cancel="cancel(true)"
        @close="close"
      />
      <template v-else-if="state.page">
        <div class="cw-head">
          <button
            type="button"
            v-if="state.page === 'list' && rail.fromScenario"
            aria-label="Back to Scenario"
            title="Back to Scenario"
            class="carbon-icon"
            @click="backToScenario"
          >
            <ArrowLeft :size="16" />
          </button>
          <h2 id="meteor-title" ref="heading" tabindex="-1" class="ui-heading">{{ title }}</h2>
          <WorkspaceFold v-if="managing" />
          <PanelClose label="Close meteor dialog" @click="close" />
        </div>
        <div ref="scroll" class="scroll ui-scroll cw-body">
          <template v-if="state.page === 'list'">
            <p v-if="state.error" role="alert">{{ state.error }}</p>
            <p v-if="state.notice" role="status">{{ state.notice }}</p>
            <FirstMeteor v-if="!events.length" @leave="actions.close" />
            <p v-else class="summary">{{ meteorSummary(events) }}</p>
            <p v-if="events.length">Entry times are measured from the opening.</p>
            <p v-if="events.length >= meteorLimit - 4" class="accent">
              {{ events.length }} of {{ meteorLimit }} slots used.
              <template v-if="events.length === meteorLimit"
                >Remove a meteor before adding another.</template
              >
            </p>
            <article
              v-for="{ event, info, facts, warning } of listed"
              :key="event.definition.id"
              ref="cards"
              tabindex="-1"
              :data-event="event.definition.id"
              :aria-label="facts.label"
              :aria-current="selected === event.definition.id || undefined"
              @focusin="rail.selected = event.definition.id"
            >
              <div class="row entry">
                <strong
                  ><bdi>{{ event.definition.name || facts.source }}</bdi></strong
                >
                <span class="ui-number" title="Entry from opening">{{
                  offsetText(event.entry.utcMs - rail.openingMs)
                }}</span>
              </div>
              <p v-if="event.definition.name">{{ facts.source }}</p>
              <time class="ui-number">{{ facts.stamp }}</time>
              <p>
                {{ facts.rule }} ·
                {{ event.definition.placement ? 'Relocated' : 'Original location' }}
              </p>
              <p>{{ facts.body }}</p>
              <p v-if="facts.order">Simultaneous entry · {{ facts.order }}</p>
              <p v-if="warning" class="accent">{{ warning }}</p>
              <details>
                <summary :aria-description="facts.label">Details</summary>
                <p v-for="line in facts.details" :key="line">{{ line }}</p>
                <p v-if="info.mag != null">Brightest received · {{ magnitude(info.mag) }} mag</p>
              </details>
              <div class="row">
                <button
                  class="ui-primary"
                  :aria-description="facts.label + (warning ? ' · ' + warning : '')"
                  :disabled="!!info.reason"
                  @click="rail.protectDrafts(() => actions.play(event))"
                >
                  <Telescope :size="16" aria-hidden="true" />{{
                    actions.flights() ? 'Watch' : 'Enable flights and watch'
                  }}
                </button>
                <button
                  class="ui-button"
                  :aria-description="facts.label"
                  @click="rail.protectDrafts(() => actions.inspect(event))"
                >
                  Inspect
                </button>
                <button
                  class="ui-button"
                  aria-label="Edit timing and location"
                  :aria-description="facts.label"
                  @click="actions.edit(event)"
                >
                  Edit
                </button>
                <button
                  class="ui-button"
                  :aria-description="facts.label"
                  :aria-expanded="more === event.entry.id"
                  @click="more = more === event.entry.id ? '' : event.entry.id"
                >
                  More
                </button>
              </div>
              <div class="row extra" v-if="more === event.entry.id">
                <button
                  v-if="compose && !inspection.inspecting"
                  class="ui-button"
                  :disabled="!!info.reason"
                  :aria-description="facts.label"
                  @click="frameOpening(event)"
                >
                  {{ frameShortcut }}
                </button>
                <button
                  class="ui-button"
                  :aria-description="facts.label"
                  @click="actions.rename(event)"
                >
                  Rename
                </button>
                <button
                  class="ui-button"
                  :disabled="events.length >= meteorLimit"
                  :aria-description="facts.label"
                  @click="actions.edit(event, true)"
                >
                  Duplicate
                </button>
                <button
                  class="ui-button ui-danger"
                  :aria-description="facts.label"
                  @click="actions.remove(event)"
                >
                  {{ event.definition.role === 'replacement' ? 'Restore original' : 'Remove' }}
                </button>
              </div>
            </article>
            <button v-if="state.undo" class="ui-button undo" @click="actions.undo">
              <Undo2 :size="16" aria-hidden="true" /> Undo meteor change
            </button>
          </template>
          <template v-else-if="state.page === 'rename' && state.target">
            <p>{{ state.target.shower.singular }} · {{ time(state.target.entry.utcMs) }}</p>
            <label class="name"
              >Meteor name
              <input
                ref="nameInput"
                v-model="state.name"
                class="ui-field"
                dir="auto"
                autocomplete="off"
                enterkeyhint="done"
                :readonly="state.busy"
                :aria-invalid="!!actions.nameError.value"
                :aria-describedby="
                  actions.nameError.value ? 'meteor-name-error' : 'meteor-name-hint'
                "
                @keydown.enter.prevent="!$event.isComposing && actions.canRename.value && confirm()"
              />
            </label>
            <p v-if="actions.nameError.value" role="alert" id="meteor-name-error">
              {{ actions.nameError.value }}
            </p>
            <p id="meteor-name-hint">
              Up to 48 characters. Leave blank for the automatic label. The name is public when you
              share the saved sky.
            </p>
          </template>
          <template v-else-if="state.page === 'applied' && state.target">
            <strong v-if="state.target.definition.name"
              ><bdi>{{ state.target.definition.name }}</bdi></strong
            >
            <strong
              >{{ state.target.shower.singular }} · {{ time(state.target.entry.utcMs) }}</strong
            >
            <dl class="ui-readings">
              <dt>Mass</dt>
              <dd>{{ mass(state.target.entry.massMg) }}</dd>
              <dt>Air-relative speed</dt>
              <dd>{{ state.target.entry.relativeKmS.toFixed(2) }} km/s</dd>
              <dt>Density</dt>
              <dd>{{ state.target.definition.experiment.densityKgM3 }} kg/m³</dd>
              <dt>Efficiency</dt>
              <dd>{{ state.target.definition.experiment.efficiencyPercent }}%</dd>
              <dt>Structure</dt>
              <dd>
                {{
                  state.target.definition.breakup
                    ? structureLabels[state.target.definition.breakup.mode]
                    : 'Intact'
                }}
              </dd>
              <dt>Emission</dt>
              <dd>{{ state.target.definition.spectrum?.kind ?? 'Broadband' }}</dd>
              <dt>Brightest received</dt>
              <dd>{{ baseline == null ? 'No light' : magnitude(baseline) + ' mag' }}</dd>
            </dl>
            <p>Your preview stays private until you update this meteor.</p>
            <button class="ui-primary" @click="close">Return to experiment</button>
          </template>
          <template v-else-if="destructive">
            <strong v-if="state.target?.definition.name"
              ><bdi>{{ state.target.definition.name }}</bdi></strong
            >
            <strong v-if="state.target"
              >{{ state.target.shower.singular }} · {{ time(state.target.entry.utcMs) }}</strong
            >
            <p v-if="state.page === 'undo'">
              Return the working sky to the state before your last meteor change.
            </p>
            <p v-else-if="restoring && state.target && actions.sourcePresent(state.target)">
              Remove the replacement and restore the generated meteor in this sky.
            </p>
            <p v-else-if="restoring">
              This sky’s shower, seed or mass filter excludes the original. Removing the replacement
              will leave neither version visible here.
            </p>
            <p v-else>Remove this independent meteor. Other events stay in the sky.</p>
            <p v-if="actions.discardsPrivateStudy()">
              This will also discard the private experiment and studies for this meteor.
            </p>
            <p v-if="inspection.inspecting">
              This can also replace the current experiment and any unapplied changes to this meteor.
            </p>
            <p>Saved scenarios stay unchanged until you save.</p>
          </template>
          <template v-else-if="proposed">
            <strong v-if="proposed.definition.name"
              ><bdi>{{ proposed.definition.name }}</bdi></strong
            >
            <div class="identity">
              <Sparkles :size="17" aria-hidden="true" />{{ proposed.shower.singular }} · Whole
              meteor
            </div>
            <dl class="ui-readings">
              <dt>Mass</dt>
              <dd>
                {{ mass(state.target?.entry.massMg ?? proposed.original.massMg) }} →
                {{ mass(proposed.entry.massMg) }}
              </dd>
              <dt>Air-relative speed at entry</dt>
              <dd>{{ proposed.entry.relativeKmS.toFixed(2) }} km/s</dd>
              <dt>Structure</dt>
              <dd>
                {{
                  proposed.definition.breakup
                    ? structureLabels[proposed.definition.breakup.mode]
                    : 'Intact'
                }}
              </dd>
              <dt>Emission</dt>
              <dd>
                {{
                  proposed.definition.spectrum?.kind === 'material'
                    ? 'Material spectrum'
                    : proposed.definition.spectrum
                      ? 'Line spectrum'
                      : 'Broadband'
                }}
              </dd>
              <template v-if="visibility?.mag != null">
                <dt>Brightest received</dt>
                <dd>
                  <template v-if="baseline != null">{{ magnitude(baseline) }} → </template
                  >{{ magnitude(visibility.mag) }} mag
                </dd>
              </template>
            </dl>
            <p v-if="comparison" class="comparison">Approximately {{ comparison }} at this site</p>
            <details>
              <summary>Meteor details</summary>
              <p>
                Density {{ proposed.definition.experiment.densityKgM3 }} kg/m³ · Heat of ablation
                {{ proposed.definition.experiment.heatMJkg }} MJ/kg · Efficiency
                {{ proposed.definition.experiment.efficiencyPercent }}%
              </p>
              <p>
                The entry keeps its
                {{ state.target?.definition.placement ? 'relocated' : 'original' }} location. The
                observation keeps its shutter, display gain and lighting. Private comparisons,
                probes and studies stay separate.
              </p>
            </details>
            <fieldset v-if="!state.target" :disabled="state.busy">
              <legend>Placement</legend>
              <label class="radio"
                ><input type="radio" v-model="state.role" value="replacement" />Replace original
                meteor</label
              >
              <label class="radio"
                ><input type="radio" v-model="state.role" value="addition" />Add as a separate
                meteor</label
              >
              <label v-if="state.role === 'addition'"
                >Entry timing
                <select v-model="state.delay">
                  <option :value="0">Same time</option>
                  <option :value="5">5 seconds later</option>
                  <option :value="10">10 seconds later</option>
                </select>
              </label>
              <p v-if="state.role === 'addition' && !state.delay">
                Both meteors can overlap and look like a single brighter event.
              </p>
            </fieldset>
            <p v-else>
              {{ restoring ? 'Replaces the generated meteor' : 'Independent addition' }} · Keeps its
              time and position.
            </p>
            <p class="ui-number">Entry · {{ time(proposed.entry.utcMs) }}</p>
            <label
              >Appearance
              <select v-model="state.look" :disabled="state.busy">
                <option v-if="state.target?.definition.appearance" value="keep">
                  Keep applied appearance
                </option>
                <option value="sky">Use sky appearance</option>
                <option value="A">Use appearance A</option>
                <option value="B">Use appearance B</option>
              </select>
            </label>
            <p v-if="visibility?.reason || visibility?.warning" class="accent">
              {{ visibility.reason || visibility.warning }}
            </p>
            <p v-if="preview?.unchanged">This version is already in the sky.</p>
            <p>
              {{
                example
                  ? 'Your previous sky stays unchanged.'
                  : 'This changes the working sky only.'
              }}
              Save the sky separately to include this meteor in your scenario. Exports include its
              source and location.
            </p>
          </template>
          <p role="alert" v-else>{{ preview?.issue }}</p>
        </div>
        <div v-if="state.page !== 'list' && state.page !== 'applied'" class="bottom cw-foot">
          <p v-if="state.busy" role="status">Preparing meteor…</p>
          <p v-if="state.error" role="alert">{{ state.error }} Your sky is unchanged.</p>
          <div class="row">
            <button ref="cancelButton" class="ui-button" @click="cancel(true)">Cancel</button>
            <small id="example-scope" v-if="example && state.page === 'review'"
              >This example only</small
            >
            <button
              :aria-describedby="example && state.page === 'review' ? 'example-scope' : undefined"
              :class="destructive ? 'ui-button ui-danger' : 'ui-primary'"
              :disabled="
                state.busy ||
                (state.page === 'rename'
                  ? !actions.canRename.value
                  : !destructive && (!proposed || preview?.unchanged))
              "
              @click="confirm()"
            >
              {{ state.error ? 'Retry' : verb }}
            </button>
          </div>
        </div>
      </template>
    </div>
    <template #timeline>
      <LinkedTimeline
        :events="timeline"
        :opening-ms="rail.openingMs"
        :selected="selected"
        @select="select"
      />
    </template>
  </CarbonWorkspace>
</template>

<style scoped>
.scroll {
  overflow-wrap: anywhere;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.scroll > * {
  flex-shrink: 0;
}
.scroll p,
.scroll dt {
  color: var(--carbon-soft);
  font-size: 13px;
  line-height: 1.45;
}
h2,
p,
dl,
dd {
  margin: 0;
}
.identity,
.row,
label {
  display: flex;
  align-items: center;
  gap: 6px;
}
.identity,
.summary,
strong {
  font-weight: 550;
}
.scroll .accent,
.scroll [role='alert'],
.bottom [role='alert'] {
  color: var(--carbon-warning);
}
.scroll .comparison {
  color: var(--carbon-text);
  font-weight: 550;
}
.row,
label {
  flex-wrap: wrap;
}
.entry,
.bottom .row,
label {
  justify-content: space-between;
}
.entry .ui-number {
  font-size: 13px;
  color: var(--carbon-soft);
}
article {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  border-radius: var(--carbon-control);
  padding: 11px;
  background: var(--carbon-deep);
}
article[aria-current] {
  background: var(--carbon-field);
}
article[aria-current] .entry strong::before {
  content: '';
  display: inline-block;
  background: currentColor;
  vertical-align: middle;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  margin-right: 6px;
}
article:focus-visible {
  background: var(--carbon-selected);
  outline: none;
}
article details,
article time {
  font-size: 13px;
}
summary {
  cursor: pointer;
  line-height: var(--carbon-row);
  font-weight: 550;
}
article details p {
  user-select: text;
  margin-bottom: 4px;
}
article .row button {
  flex: auto;
  padding-inline: 7px;
}
.scroll button,
.scroll select,
.bottom button {
  padding-inline: 10px;
  min-height: var(--carbon-row);
  font-size: 13px;
  white-space: normal;
}
.bottom.cw-foot {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.bottom .row {
  width: 100%;
}
#example-scope {
  flex: 1 1 72px;
  font-size: 12px;
  text-align: center;
  color: var(--carbon-soft);
  overflow-wrap: anywhere;
}
label.name {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.name input {
  font-size: 16px;
  user-select: text;
}
fieldset {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 8px 10px;
  min-width: 0;
  border: 0;
  background: var(--carbon-field);
  border-radius: var(--carbon-control);
}
legend {
  padding: 0 4px;
  font-weight: 550;
}
.radio {
  flex-wrap: nowrap;
  justify-content: start;
  min-height: var(--carbon-row);
  cursor: pointer;
}
input[type='radio'] {
  accent-color: var(--carbon-main);
  width: 16px;
  height: 16px;
}
.scroll dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
}
dd {
  font-variant-numeric: tabular-nums;
  text-align: right;
  font-size: 13px;
}
@media (max-height: 450px), (max-width: 359px) {
  .scroll {
    gap: 8px;
  }
  article {
    padding: 8px;
  }
  .row {
    gap: 5px;
  }
  article .row button,
  .bottom button {
    padding-inline: 5px;
  }
}
</style>
