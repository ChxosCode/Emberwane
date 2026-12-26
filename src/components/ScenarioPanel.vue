<script setup lang="ts">
import { weatherLabel } from '../observer/observationWeather'
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import {
  ChevronRight,
  ArrowLeft,
  Play,
  Eye,
  Mountain,
  Waves,
  Save,
  Download,
  ChevronUp,
  ChevronDown,
} from '@lucide/vue'
import { landscapes } from '../landscapes/registry'
import { resolveTime, type Scenario, type ScenarioOpening, type ScenarioTime } from '../scenarios'
import { meteorLimit } from '../scenarios/validation'
import { showerName } from './workspaceLabels'
import { auroraPresets } from '../simulation/aurora/config'
import { sameSettings } from '../observer/sameSettings'
import { meteorTime } from '../observer/meteorSummary'
import type { CompositionRequest } from '../observer/compositionAccess'
import { useScenarioPreview, type Observer } from '../observer/scenarioPreview'
import type { ScenarioLibraryController } from '../observer/libraryTypes'
import {
  compositionEvents,
  frameAspect,
  frameEvent,
  fromOpening,
  openingAurora,
  openingForm,
  readOpening,
  summarizeEvents,
  timeRule,
  inView,
  framing,
  type Shape,
  type EventStudy,
} from '../observer/composition'
import PanelClose from './PanelClose.vue'
import EventSequence from './EventSequence.vue'
import { useGrip } from '../observer/useGrip'
import ScenarioPreview from './ScenarioPreview.vue'
import OpeningFields from './OpeningFields.vue'
const { app, sky, request, current, library } = defineProps<{
  app: Observer
  library: ScenarioLibraryController
  sky: Scenario
  current: ScenarioOpening
  request: CompositionRequest
}>()
const emit = defineEmits<{ close: []; settings: []; aurora: [] }>()
const file = 'file' in request ? request : null
const { authoring: author } = app
const preview = useScenarioPreview(app, sky)
const { ready, prepared } = preview
const heading = useTemplateRef('heading')
const content = useTemplateRef('content')
const cards = useTemplateRef<HTMLElement[]>('cards')
const page = ref<'overview' | 'edit' | 'preview'>(file ? 'preview' : 'overview')
const editing = computed(() => page.value !== 'overview')
const info = ref('')
const expanded = ref(false)
const grip = useGrip(
  () => false,
  (delta) => (delta === 'tap' ? !expanded.value : delta < 0),
  (next) => {
    expanded.value = next
  },
)
const hidden = ref(false)
const shape = ref<Shape>('current')
const screen = ref(innerWidth / Math.max(1, innerHeight))
const resize = () => (screen.value = innerWidth / Math.max(1, innerHeight))
const aspect = computed(() => frameAspect(shape.value, screen.value))
const epoch = sky.sky.epochUtcMs
const applied = shallowRef(sky.opening)
const original = shallowRef(sky.opening)
const form = ref(openingForm(sky.opening, epoch))
const proposal = computed(() => readOpening(form.value, original.value, epoch))
const opening = computed(() => proposal.value.opening)
const at = computed(() => resolveTime(epoch, (opening.value ?? original.value).time))
const data = computed(() =>
  file
    ? prepared.value
    : app.terrain.value
      ? { authored: app.authored.value, terrain: app.terrain.value }
      : undefined,
)
const studies = computed(() =>
  data.value ? compositionEvents(sky, data.value.authored, data.value.terrain) : [],
)
const aurora = computed(() =>
  data.value ? openingAurora(sky, at.value, data.value.terrain) : null,
)
const events = computed(() =>
  opening.value ? summarizeEvents(studies.value, at.value, opening.value.view, aspect.value) : [],
)
const until = computed(() => Math.max(30000, ...studies.value.map((s) => s.end - at.value + 3000)))
const fast = computed(
  () =>
    sky.presentation.flights &&
    (sky.meteors?.length || sky.sky.model !== 'empirical') &&
    (opening.value?.rate ?? 1) > 1,
)
const turned = computed(() => !!opening.value && !sameSettings(preview.view, opening.value.view))
const hints = computed(() => {
  const lines: string[] = []
  if (!sky.presentation.flights) lines.push('Meteor flights are off.')
  else if (fast.value)
    lines.push(
      'Playback above 1× hides ' +
        (sky.sky.model === 'empirical' ? 'authored' : 'numerical') +
        ' flights. Pause or slow to 1× to see them.',
    )
  if (aurora.value) {
    lines.push(aurora.value.status)
    if (
      aurora.value.target &&
      opening.value &&
      !inView(opening.value.view, aurora.value.target, aspect.value)
    )
      lines.push('Strongest aurora patch outside frame.')
  }
  return lines
})
const report = computed(() => [
  'Opening frame · ' + aspect.value.toFixed(2) + ' width / height',
  ...hints.value,
  ...events.value.map(
    (e) =>
      e.description +
      ' · Portrait ' +
      framing(e.study, opening.value!.view, frameAspect('portrait', 1)).toLowerCase(),
  ),
])
const title = computed(
  () =>
    library.active?.name ??
    library.importedTitle ??
    (app.example.value === 'winter' ? 'Winter’s Last Light' : 'Your sky'),
)
function focusHeading() {
  void nextTick(() => {
    if (content.value) content.value.scrollTop = 0
    heading.value?.focus({ preventScroll: true })
  })
}
function reset(value: ScenarioOpening) {
  original.value = value
  form.value = openingForm(value, epoch)
  info.value = ''
}
function rule(kind: ScenarioTime['kind']) {
  if (!opening.value) {
    form.value.kind = kind
    return
  }
  reset({ ...opening.value, time: timeRule(at.value, epoch, kind) })
}
function select(which: 'current' | 'view' | 'saved' | 'aurora') {
  const value = opening.value ?? original.value
  if (which === 'current') {
    const time = timeRule(resolveTime(epoch, current.time), epoch, form.value.kind)
    const next = { ...value, time }
    const { seconds, date, clock } = openingForm(next, epoch)
    original.value = next
    Object.assign(form.value, { seconds, date, clock })
  } else if (which === 'view') setView(current.view)
  else if (which === 'saved')
    reset(
      file
        ? sky.opening
        : (library.active?.scenario.opening ??
            (library.importedTitle ? app.links.current.value.baseline?.opening : undefined) ??
            sky.opening),
    )
  else if (aurora.value?.target)
    setView({
      ...value.view,
      azimuth: aurora.value.target.azimuthDeg,
      altitude: aurora.value.target.altitudeDeg,
    })
}
function setView(view: ScenarioOpening['view']) {
  const { azimuth, altitude, fov } = openingForm({ ...original.value, view }, epoch)
  Object.assign(form.value, { azimuth, altitude, fov })
  Object.assign(preview.view, view)
}
function useView() {
  setView({ ...preview.view })
  info.value = file
    ? 'Camera selected for this file. Confirm below.'
    : 'Camera copied to the opening draft.'
}
function begin(mode: 'edit' | 'preview') {
  const setup = opening.value
  if (!setup) return
  page.value = mode
  focusHeading()
  void preview.start(setup)
}
function frame(target: EventStudy, lead = 3) {
  if (!opening.value) return
  const value = frameEvent(target, opening.value, epoch, aspect.value, lead)
  if (!value) {
    info.value = 'Cannot frame this meteor at the selected time.'
    return
  }
  reset(value)
  if (!editing.value) begin('edit')
  else {
    Object.assign(preview.view, value.view)
    preview.seek(at.value)
  }
  info.value =
    'Framed ' +
    (target.event.definition.name || target.event.shower.singular) +
    ' · ' +
    lead +
    ' s before first light at 1×.'
}
watch(opening, (next, old) => {
  if (!editing.value) return
  if (!next) {
    preview.pause()
    return
  }
  if (!sameSettings(old?.view, next.view)) Object.assign(preview.view, next.view)
  preview.rate.value = next.rate
  if (!old || !sameSettings(old.time, next.time) || old.rate !== next.rate) preview.seek(at.value)
})
function rewind() {
  if (!opening.value) return
  Object.assign(preview.view, opening.value.view)
  preview.seek(at.value, true)
}
function go(action?: () => void) {
  emit('close')
  action?.()
}
function overview() {
  preview.stop()
  page.value = 'overview'
  reset(applied.value)
  hidden.value = false
  shape.value = 'current'
  focusHeading()
}
function cancel() {
  if (hidden.value) hidden.value = false
  else if (file || !editing.value) go()
  else overview()
}
function confirm() {
  if (!opening.value) return
  if (file) {
    file.accept(opening.value.view, report.value)
    go()
    return
  }
  if (!app.applyOpening(opening.value)) {
    info.value = 'The observation changed. Reopen Scenario.'
    return
  }
  applied.value = app.scenarioOpening.value!
  library.refreshState()
  overview()
  info.value = 'Opening applied to the working sky. Save to keep it in the scenario.'
}
function editPreview() {
  page.value = 'edit'
  focusHeading()
}
function play() {
  if (app.replayOpening()) go()
}
function focusEvent(id: string) {
  const el = cards.value?.find((card) => card.dataset.event === id)
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'nearest' })
}
function share() {
  go(() => library.shareSaved())
}
function save(copy = false) {
  go(() =>
    library.begin(copy || library.importedTitle ? 'copy' : library.active ? 'update' : 'create'),
  )
}
onMounted(() => {
  window.addEventListener('resize', resize)
  focusHeading()
  if (file) begin('preview')
  else if ('event' in request && request.event) {
    const target = studies.value.find((x) => x.event === request.event)
    if (target) frame(target)
  }
})
onBeforeUnmount(() => window.removeEventListener('resize', resize))
defineExpose({ cancel, stop: preview.stop })
</script>

<template>
  <div class="scene ui-controls" :class="{ expanded, hidden, editing }">
    <div class="sheet" v-show="!hidden">
      <div class="head">
        <button v-if="editing && !file" aria-label="Back to scenario" @click="overview">
          <ArrowLeft :size="17" />
        </button>
        <h2 ref="heading" class="ui-heading" tabindex="-1">
          {{
            file
              ? 'Shared sky preview'
              : page === 'edit'
                ? 'Edit opening'
                : editing
                  ? 'Opening preview'
                  : 'Scenario'
          }}
        </h2>
        <button
          class="size"
          :aria-label="expanded ? 'Show more sky' : 'Expand scenario controls'"
          v-on="grip.events"
        >
          <ChevronDown v-if="expanded" :size="17" /><ChevronUp v-else :size="17" />
        </button>
        <PanelClose label="Close scenario" @click="go()" />
      </div>
      <div ref="content" class="content ui-scroll">
        <div v-if="!editing" class="group">
          <div>
            <h3 dir="auto">{{ title }}</h3>
            <p v-if="library.dirty">Unsaved changes</p>
            <p v-else-if="library.active">Saved in this browser</p>
            <p v-else-if="library.importedTitle">Opened from file · Save a copy to keep it</p>
            <p v-else-if="app.example.value">Example · Save your own copy</p>
          </div>
          <button class="destination" @click="go(() => $emit('settings'))">
            <Mountain :size="18" aria-hidden="true" />
            <span
              >{{ landscapes[sky.sky.landscapeId].name }} · {{ showerName(sky.sky.shower.id)
              }}<small>Observation settings · {{ meteorTime(epoch).split(' ')[0] }}</small></span
            >
            <ChevronRight :size="16" />
          </button>
          <p v-if="sky.clouds">Clouds · {{ weatherLabel(sky.clouds) }}</p>
          <button class="destination" @click="go(() => $emit('aurora'))">
            <Waves :size="18" aria-hidden="true" /><span
              >Aurora · {{ sky.aurora?.enabled ? auroraPresets[sky.aurora.preset] : 'Off' }}</span
            >
            <ChevronRight :size="16" />
          </button>
        </div>
        <div class="group" v-if="editing">
          <OpeningFields
            v-if="page === 'edit' || file"
            v-model="form"
            :fallback="openingForm(original, epoch)"
            :errors="proposal.errors"
            :opening="opening"
            :studies="studies"
            :aurora="!!aurora?.target"
            :saved="!!library.active || !!library.importedTitle"
            :file="!!file"
            @source="select"
            @rule="rule"
            @frame="frame"
          />
          <button v-else @click="editPreview">Edit opening</button>
          <p v-if="file">Review the proposed location. Camera edits affect only this file.</p>
          <p v-if="sky.presentation.paths || sky.presentation.entries">
            Preview shows the sky without interface markers or path guides.
          </p>
          <p>
            Drag or use arrow keys in the preview. <strong>Use this view</strong> copies your
            framing.
          </p>
          <p v-if="turned" class="caution">Looking around · Opening camera unchanged</p>
        </div>
        <p class="feedback" role="status" v-if="info">{{ info }}</p>
        <div class="group" v-if="opening">
          <h4>Opening</h4>
          <p v-if="file">
            {{ sky.sky.site.latitudeDeg }}° latitude · {{ sky.sky.site.longitudeDeg }}° longitude ·
            {{ sky.sky.site.elevationM }} m
          </p>
          <div class="readout">
            <strong class="ui-number">{{ meteorTime(at) }}</strong>
            <p>
              {{
                opening.time.kind === 'absolute'
                  ? 'Fixed UTC'
                  : fromOpening(at - epoch) + ' from start'
              }}
              · {{ opening.autoplay ? 'Autoplay' : 'Paused' }} · {{ opening.rate }}×
            </p>
            <p>
              {{ Number(opening.view.azimuth.toFixed(2)) }}° azimuth ·
              {{ Number(opening.view.altitude.toFixed(2)) }}° altitude ·
              {{ Number(opening.view.fov.toFixed(2)) }}° FOV
            </p>
          </div>
          <div class="row" v-if="!editing">
            <button @click="begin('edit')">Edit opening</button>
            <button @click="begin('preview')"><Eye :size="15" />Preview</button>
            <button v-if="app.scenarioOpening.value" @click="play">
              <Play :size="15" />Replay opening
            </button>
          </div>
          <p v-for="line in hints" :key="line" :class="line === aurora?.status ? '' : 'caution'">
            {{ line }}
          </p>
        </div>
        <div class="group" v-if="opening && (!file || prepared)">
          <div class="row">
            <h4>Authored meteors · {{ events.length }}</h4>
            <button
              v-if="!editing && (events.length || author.state.undo)"
              @click="go(author.list)"
            >
              Manage
            </button>
          </div>
          <p v-if="!events.length">
            {{
              file
                ? 'No authored meteors in this file.'
                : 'Inspect a meteor and choose Apply to sky from a completed experiment.'
            }}
          </p>
          <template v-else>
            <p>
              Times show entry from the opening. Framing estimates use the luminous path.
              {{
                app.environmentalFlashes.value
                  ? 'Off-camera fireballs can still light the scene.'
                  : 'Environmental flashes are off in this tab.'
              }}
            </p>
            <EventSequence :events="events" @select="focusEvent" />
          </template>
          <article
            v-for="(item, i) in events"
            :key="item.event.entry.id"
            ref="cards"
            :data-event="item.event.entry.id"
            tabindex="-1"
            :aria-label="item.description"
          >
            <div class="event-title">
              <strong
                >{{ i + 1 }} · <bdi>{{ item.label }}</bdi></strong
              ><span class="ui-number">{{ fromOpening(item.offset) }}</span>
            </div>
            <p>
              {{ item.event.definition.time.kind === 'absolute' ? 'Fixed UTC' : 'Relative' }} ·
              <span :class="item.status === 'In frame' ? 'feedback' : 'caution'">{{
                item.status
              }}</span>
            </p>
            <p
              v-if="
                shape !== 'portrait' && item.status !== framing(item.study, opening.view, 390 / 844)
              "
              class="caution"
            >
              Portrait · {{ framing(item.study, opening.view, 390 / 844) }}
            </p>
            <p class="caution" v-for="note of item.notes" :key="note">{{ note }}</p>
            <div class="row" v-if="!editing">
              <button
                :aria-description="item.description"
                :disabled="!!item.hidden"
                @click="go(() => author.play(item.event))"
              >
                {{ sky.presentation.flights ? 'Watch' : 'Enable flights and watch' }}
              </button>
              <button
                :aria-description="item.description"
                @click="go(() => author.inspect(item.event))"
              >
                Inspect
              </button>
              <button
                :aria-description="item.description"
                @click="go(() => author.edit(item.event))"
              >
                Edit
              </button>
              <button
                :disabled="!!item.hidden"
                @click="frame(item.study)"
                :aria-description="item.description"
              >
                Frame for opening
              </button>
            </div>
            <div v-else class="row">
              <button
                :aria-description="item.description"
                :disabled="!ready || !!item.hidden || item.study.estimate.receivedMs < at"
                @click="preview.seek(item.study.estimate.receivedMs)"
              >
                Preview peak
              </button>
              <button
                v-if="!file"
                :aria-description="item.description"
                :disabled="!!item.hidden"
                @click="frame(item.study)"
              >
                Frame for opening
              </button>
              <button
                v-else
                :disabled="!!item.hidden"
                @click="setView(item.study.frame(aspect, opening.view.fov) ?? opening.view)"
              >
                Frame meteor
              </button>
            </div>
            <details v-if="!editing">
              <summary>Details and actions</summary>
              <p>
                {{ meteorTime(item.event.entry.utcMs) }} · {{ item.event.definition.role }} ·
                {{ item.event.definition.placement ? 'Relocated' : 'Original location' }}
              </p>
              <div class="row">
                <button @click="go(() => author.rename(item.event))">Rename</button>
                <button
                  :disabled="events.length >= meteorLimit"
                  @click="go(() => author.edit(item.event, true))"
                >
                  Duplicate
                </button>
                <button class="ui-danger" @click="go(() => author.remove(item.event))">
                  {{ item.event.definition.role === 'replacement' ? 'Restore original' : 'Remove' }}
                </button>
              </div>
            </details>
          </article>
        </div>
        <p v-if="!editing && !library.active">Save this sky in My scenarios before sharing it.</p>
        <p v-if="!editing && library.active && library.dirty" class="caution">
          Share uses the saved sky. Save changes first to include your edits.
        </p>
        <p v-if="library.checkpointIssue && !editing" class="caution">
          {{ library.checkpointIssue }}
        </p>
      </div>
      <div class="foot">
        <template v-if="editing">
          <button @click="cancel">Cancel</button>
          <button class="ui-primary" :disabled="!opening || (!!file && !ready)" @click="confirm">
            {{ file ? 'Use in file' : 'Apply opening' }}
          </button>
        </template>
        <template v-else>
          <button
            v-if="library.canSave && (!library.active || library.dirty)"
            class="ui-primary"
            @click="save()"
          >
            <Save :size="15" />{{
              library.active
                ? 'Save changes'
                : library.importedTitle
                  ? 'Save a copy'
                  : 'Save current sky'
            }}
          </button>
          <button v-if="library.canSave && library.active" @click="save(true)">Save a copy</button>
          <button
            v-if="library.active"
            :aria-description="library.dirty ? 'Shares the saved version only.' : undefined"
            :class="library.dirty ? '' : 'ui-primary'"
            @click="share"
          >
            <Download :size="15" />Share scenario
          </button>
        </template>
      </div>
    </div>
    <ScenarioPreview
      v-if="editing"
      :preview="preview"
      :at="at"
      :aspect="aspect"
      v-model:shape="shape"
      v-model:hide="hidden"
      :until="until"
      :valid="!!opening"
      @retry="opening && preview.start(opening)"
      @replay="rewind"
      @use-view="useView"
    />
    <button v-else class="dismiss" aria-label="Return to sky" tabindex="-1" @click="go()"></button>
  </div>
</template>

<style scoped>
.scene {
  height: 100%;
  display: grid;
  grid-template-columns: clamp(360px, 32vw, 430px) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
  --gap: var(--space-3);
  line-height: 1.4;
}
.sheet {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  background: color-mix(in srgb, var(--panel) 97%, transparent);
  box-shadow: var(--shadow-panel);
  border-right: 1px solid var(--line-strong);
  z-index: 1;
  overflow-wrap: anywhere;
}
.scene.editing .sheet {
  background: var(--panel);
}
.head,
.foot,
.row,
.event-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.head,
.foot {
  padding: var(--space-3) var(--panel-pad);
  flex: none;
}
.head {
  border-bottom: 1px solid var(--line);
}
h2,
h3,
h4,
p {
  margin: 0;
}
h2,
h4 {
  flex: 1;
}
h4 {
  min-width: max-content;
}
.row:has(h4) button {
  flex: 0 1 auto;
}
h3 {
  font-size: var(--size-title);
  font-weight: 550;
}
h4 {
  font-weight: 500;
  font-size: var(--size-section);
  color: var(--mint);
}
p,
small {
  display: block;
  font-size: var(--size-note);
  color: var(--secondary);
}
p strong {
  font-weight: 550;
  color: var(--text);
}
.feedback {
  color: var(--mint);
}
.caution {
  color: var(--action-hover);
}
.content {
  padding: var(--panel-pad);
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  flex: 1 0 100px;
  overflow-y: auto;
  scroll-padding: var(--panel-pad);
  scrollbar-width: thin;
}
.group,
.readout,
article {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
}
.group + .group {
  border-top: 1px solid var(--line);
  padding-top: var(--gap);
}
.readout {
  background: var(--selected);
  padding: var(--space-3);
  border-radius: var(--radius-control);
  gap: 3px;
}
.readout strong,
.event-title strong {
  font-weight: 500;
  font-size: var(--size-section);
}
.event-title {
  justify-content: space-between;
  flex-wrap: wrap;
}
.event-title span {
  color: var(--mint);
}
.row,
.foot {
  flex-wrap: wrap;
}
.row button,
.foot button {
  flex: auto;
}
.foot {
  border-top: 1px solid var(--line);
  box-shadow: 0 -8px 24px #03061255;
}
.foot:empty {
  display: none;
}
.destination {
  text-align: left;
  padding: var(--space-2);
  gap: var(--space-3);
  min-height: var(--target);
}
.destination span {
  flex: 1;
}
.destination svg {
  color: var(--mint);
}
.dismiss {
  background: transparent !important;
  border: 0;
  cursor: default;
  box-shadow: none;
}
article {
  border-top: 1px solid var(--line);
  padding-block: var(--space-3) var(--space-1);
  gap: var(--space-1);
}
article:focus {
  box-shadow: inset 2px 0 var(--mint);
  padding-left: var(--space-2);
}
summary {
  cursor: pointer;
  color: var(--secondary);
  line-height: var(--target);
}
.row {
  margin-top: 4px;
}
.head .size {
  display: none;
}
@media (max-width: 760px), (max-height: 600px) {
  .scene {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 58%);
    --gap: var(--space-2);
  }
  .scene.expanded {
    grid-template-rows: minmax(0, 1fr) minmax(0, min(76%, 100% - 175px));
  }
  .sheet {
    grid-row: 2;
    border-top: 1px solid var(--line-strong);
    border-right: none;
    border-radius: var(--radius-panel) var(--radius-panel) 0 0;
  }
  .head .size {
    display: inline-flex;
    touch-action: none;
    min-width: var(--target);
  }
  .head,
  .foot {
    padding: 5px var(--space-2);
  }
  .row,
  .foot {
    gap: 5px;
  }
  .row button,
  .foot button {
    min-height: 40px;
  }
}
@media (orientation: landscape) and (min-width: 560px) and ((max-height: 600px) or (max-width:760px)) {
  .scene,
  .scene.expanded {
    grid-template-columns: clamp(255px, 43vw, 344px) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
  }
  .sheet {
    grid-row: 1;
    border-radius: 0;
  }
  .head .size {
    display: none;
  }
}
html[data-keyboard='dialog'] .scene.editing {
  grid-template-columns: 1fr;
  grid-template-rows: minmax(0, 1fr);
}
html[data-keyboard='dialog'] .scene .sheet {
  grid-row: 1;
}
html[data-keyboard='dialog'] .scene :deep(.preview) {
  display: none;
}
.scene.hidden {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
}
</style>
