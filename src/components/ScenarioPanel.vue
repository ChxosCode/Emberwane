<script setup lang="ts">
import { research } from '../exploration/research'
import { weatherLabel } from '../observer/observationWeather'
import {
  computed,
  inject,
  nextTick,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import {
  Pencil,
  ArrowLeft,
  Play,
  Eye,
  Mountain,
  Waves,
  Save,
  Share2,
  ChevronUp,
  ChevronDown,
} from '@lucide/vue'
import { landscapes } from '../landscapes/registry'
import { resolveTime, type Scenario, type ScenarioOpening, type ScenarioTime } from '../scenarios'
import { meteorLimit } from '../scenarios/validation'
import { showerName } from './workspaceLabels'
import { auroraPresets } from '../simulation/aurora/config'
import { sameSettings } from '../observer/sameSettings'
import { standalone } from '../observer/measurements'
import { meteorTime } from '../observer/meteorSummary'
import { composeKey, type CompositionRequest } from '../observer/compositionAccess'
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
import CarbonWorkspace from './CarbonWorkspace.vue'
import FirstMeteor from './FirstMeteor.vue'
import WorkspaceFold from './WorkspaceFold.vue'
import LinkedTimeline from './LinkedTimeline.vue'
import OpeningTransport from './OpeningTransport.vue'
import { useCarbonWorkspace, type VisualEvent } from '../observer/carbonWorkspace'
import type { AuthoredId } from '../scenarios/meteors'
import {
  defaultLeadSeconds,
  frameShortcut,
  type OpeningSession,
  type Adjustment,
} from '../observer/openingSession'
import { useGrip } from '../observer/useGrip'
import ScenarioPreview from './ScenarioPreview.vue'
import OpeningFields from './OpeningFields.vue'
const { app, sky, request, current, library, parked } = defineProps<{
  app: Observer
  library: ScenarioLibraryController
  parked: OpeningSession | null
  sky: Scenario
  current: ScenarioOpening
  request: CompositionRequest
}>()
const emit = defineEmits<{
  close: []
  settings: []
  aurora: []
  draft: [session: OpeningSession | null]
}>()
const rail = useCarbonWorkspace()
const compose = inject(composeKey)!
const shareButton = useTemplateRef('shareButton')
const tab = ref<Adjustment>('time')
const lead = ref(String(defaultLeadSeconds))
const framedLead = ref(lead.value)
const showingAll = ref(false)
const fileSelection = ref<AuthoredId | null>(null)
const file = 'file' in request ? request : null
const { authoring: author } = app
const preview = useScenarioPreview(app, sky)
const { ready, prepared } = preview
const heading = useTemplateRef('heading')
const content = useTemplateRef('content')
const cards = useTemplateRef<HTMLElement[]>('cards')
const page = ref<'overview' | 'edit' | 'preview'>(file ? 'preview' : 'overview')
const pendingLead = computed(() => page.value === 'edit' && lead.value !== framedLead.value)
const editing = computed(() => page.value !== 'overview')
const info = ref('')
const peakSelected = ref(false)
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
const changed = computed(
  () =>
    !file &&
    page.value === 'edit' &&
    (!sameSettings(opening.value, applied.value) || lead.value !== String(defaultLeadSeconds)),
)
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
const selectedId = computed<AuthoredId | null>({
  get: () => {
    const id = file ? fileSelection.value : rail.selected
    return (
      studies.value.find((e) => e.event.definition.id === id)?.event.definition.id ??
      studies.value.at(-1)?.event.definition.id ??
      null
    )
  },
  set: (id) => {
    if (file) fileSelection.value = id
    else rail.selected = id
  },
})
const timeline = computed<VisualEvent[]>(() =>
  events.value.map((item) => ({
    source: item.event,
    id: item.event.definition.id,
    name: item.label,
    entryMs: item.event.entry.utcMs,
    description: item.description,
    reason: item.hidden,
    peakMs: item.study.estimate.receivedMs,
  })),
)
const hasEvents = computed(() => research && timeline.value.length > 0)
const linked = computed(() => rail.showTimeline && hasEvents.value)
const until = computed(() =>
  Math.max(
    studies.value.length ? 22000 : 30000,
    ...studies.value.map((s) => s.end - at.value + 3000),
  ),
)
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
const feedback = computed(() => {
  if (!peakSelected.value) return info.value
  const item = events.value.find((e) => e.event.definition.id === selectedId.value)
  if (!item) return ''
  if (item.hidden) return item.hidden
  const peak = item.study.estimate.receivedMs
  if (peak < at.value)
    return (
      item.label + ' peaked ' + ((at.value - peak) / 1000).toFixed(3) + ' s before the opening.'
    )
  const outside = !item.study.peakDirections.some((dir) => inView(preview.view, dir, aspect.value))
  return (
    item.label +
    ' · Peak ' +
    new Date(peak).toISOString().slice(11, 23) +
    ' UTC' +
    (outside ? ' · Outside this frame' : '')
  )
})
function chooseEvent(id: AuthoredId) {
  const item = events.value.find((study) => study.event.definition.id === id)
  if (!item) return
  selectedId.value = id
  if (editing.value) {
    info.value = ''
    if (!ready.value) return
    if (!item.hidden && item.study.estimate.receivedMs >= at.value) {
      preview.seek(item.study.estimate.receivedMs)
    }
    peakSelected.value = true
  } else if (showingAll.value) focusEvent(id)
}
watch([at, selectedId, info, preview.cursor, preview.playing], () => (peakSelected.value = false), {
  flush: 'sync',
})
watch(lead, () => (info.value = ''), { flush: 'sync' })
function captureDraft() {
  if (!file && page.value === 'edit') {
    emit('draft', {
      changed: changed.value,
      form: { ...form.value },
      original: original.value,
      shape: shape.value,
      lead: lead.value,
      framedLead: framedLead.value,
      adjustment: tab.value,
      view: { ...preview.view },
      cursor: preview.cursor.value,
    })
  }
}
function park() {
  captureDraft()
  go()
}
async function editOpening() {
  if (!parked) {
    begin('edit')
    return
  }
  const session = parked
  emit('draft', null)
  original.value = session.original
  form.value = { ...session.form }
  shape.value = session.shape
  lead.value = session.lead
  framedLead.value = session.framedLead
  tab.value = session.adjustment === 'meteor' && !studies.value.length ? 'time' : session.adjustment
  page.value = 'edit'
  focusHeading()
  await nextTick()
  if (!heading.value) return
  await preview.start(opening.value ?? session.original)
  if (!heading.value || page.value !== 'edit') return
  Object.assign(preview.view, session.view)
  if (session.cursor >= at.value) preview.seek(session.cursor)
}
watch(
  studies,
  (items) => {
    if (!file && !rail.selected) rail.selected = items.at(-1)?.event.definition.id ?? null
  },
  { immediate: true },
)
watch(
  tab,
  () => {
    if (content.value) content.value.scrollTop = 0
  },
  { flush: 'post' },
)
function manage(action: () => void) {
  if (!file) {
    rail.fromScenario = true
    rail.selected = selectedId.value
  }
  go(action)
}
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
function frame(target: EventStudy, seconds = defaultLeadSeconds) {
  if (parked && page.value !== 'edit') {
    // Framing overwrites the time and camera. Never strand an earlier
    // opening draft underneath a second, different opening editor.
    rail.protectDrafts(
      () => {
        emit('draft', null)
        frameEventForOpening(target, seconds)
      },
      { onlyCurrent: true, active: parked.changed ? 'edit' : undefined },
    )
    return
  }
  frameEventForOpening(target, seconds)
}
function frameEventForOpening(target: EventStudy, seconds: number) {
  selectedId.value = target.event.definition.id
  if (!opening.value) return
  const value = frameEvent(target, opening.value, epoch, aspect.value, seconds)
  if (!value) {
    info.value = 'Cannot frame this meteor at the selected time.'
    return
  }
  framedLead.value = lead.value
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
    seconds +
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
  if (!old || !sameSettings(old.time, next.time) || old.rate !== next.rate) {
    preview.seek(at.value)
  }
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
  peakSelected.value = false
  tab.value = 'time'
  lead.value = framedLead.value = String(defaultLeadSeconds)
  expanded.value = false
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
function requestExit(action: () => void, onlyCurrent = false) {
  if (file) return action()
  const resume = preview.playing.value
  if (resume) preview.pause()
  rail.protectDrafts(action, {
    active: changed.value ? 'edit' : undefined,
    onlyCurrent,
    decline: () => {
      if (resume && ready.value) preview.toggle()
    },
  })
}
function escape() {
  if (hidden.value || file) return cancel()
  requestExit(cancel, editing.value)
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
  emit('draft', null)
  applied.value = app.scenarioOpening.value!
  library.refreshState()
  overview()
  info.value = 'Opening applied to the working sky. Save to keep it in the scenario.'
}
function editPreview() {
  if (parked) {
    void editOpening()
    return
  }
  page.value = 'edit'
  focusHeading()
}
function play() {
  requestExit(() => {
    if (app.replayOpening()) go()
  })
}
function focusEvent(id: string) {
  const el = cards.value?.find((card) => card.dataset.event === id)
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'nearest' })
}
// ScenarioHost must be available for the file-only preview. Reconstruct
// the overview on cancellation without retaining any of its DOM nodes.
function detailKey(el: HTMLDetailsElement) {
  return el.closest('article')?.dataset.event
}
function share() {
  const visit = rail.resetToken
  const afterShare = {
    scrollTop: content.value?.scrollTop ?? 0,
    expanded: expanded.value,
    showingAll: showingAll.value,
    openDetails: Array.from(
      content.value?.querySelectorAll<HTMLDetailsElement>('details[open]') ?? [],
      detailKey,
    ),
  }
  go(() =>
    library.shareSaved(() => {
      if (visit === rail.resetToken && rail.available) compose({ afterShare })
    }),
  )
}
function save(copy = false) {
  library.begin(copy || library.importedTitle ? 'copy' : library.active ? 'update' : 'create', () =>
    go(),
  )
}
onMounted(() => {
  window.addEventListener('resize', resize)
  focusHeading()
  if (file) begin('preview')
  else if ('afterShare' in request && request.afterShare) {
    const origin = request.afterShare
    showingAll.value = origin.showingAll
    expanded.value = origin.expanded
    void nextTick(() => {
      if (!content.value) return
      for (const detail of content.value.querySelectorAll('details')) {
        detail.open = origin.openDetails.includes(detailKey(detail))
      }
      content.value.scrollTop = origin.scrollTop
      shareButton.value?.focus({ preventScroll: true })
    })
  } else if ('opening' in request && request.opening) void editOpening()
  else if ('event' in request && request.event) {
    const target = studies.value.find((x) => x.event === request.event)
    if (target) frame(target)
  }
})
onBeforeUnmount(() => window.removeEventListener('resize', resize))
defineExpose({ escape, captureDraft, stop: preview.stop })
</script>

<template>
  <div
    class="scene ui-controls"
    :class="{ expanded, hidden, editing, linked, adjusting: page === 'edit' }"
  >
    <ScenarioPreview
      v-if="editing"
      :preview="preview"
      :linked="linked"
      :turned="turned"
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
    <div v-else class="dismiss" @click="requestExit(go)"></div>
    <CarbonWorkspace
      :page="editing ? 'edit' : 'scenario'"
      :plain="!!file"
      :hidden="hidden"
      :timeline="hasEvents"
      @leave="park"
    >
      <div class="cw-fill">
        <div class="cw-head head">
          <button
            v-if="editing && !file"
            aria-label="Back to scenario"
            @click="requestExit(overview, true)"
          >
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
          <WorkspaceFold v-if="!file" />
          <PanelClose label="Close scenario" @click="requestExit(go)" />
        </div>
        <div ref="content" class="content cw-body ui-scroll">
          <div v-if="!editing" class="group intro">
            <div>
              <h3 dir="auto">{{ title }}</h3>
              <small
                >{{ meteorTime(epoch).split(' ')[0] }} ·
                {{ landscapes[sky.sky.landscapeId].name }}</small
              >
              <p v-if="library.dirty">Unsaved changes</p>
              <p v-else-if="library.active">Saved in this browser</p>
              <p v-else-if="library.importedTitle">Opened from file · Save a copy to keep it</p>
              <p v-else-if="app.example.value">Example · Save your own copy</p>
            </div>
            <button
              class="destination"
              :aria-label="
                showerName(sky.sky.shower.id, sky.sky.exploration?.activity === 'seasonal') +
                ' · Observation settings'
              "
              @click="go(() => $emit('settings'))"
            >
              <Mountain :size="16" aria-hidden="true" />{{
                showerName(sky.sky.shower.id, sky.sky.exploration?.activity === 'seasonal')
              }}
            </button>

            <button class="destination" @click="requestExit(() => go(() => $emit('aurora')))">
              <Waves :size="18" aria-hidden="true" /><span
                >Aurora · {{ sky.aurora?.enabled ? auroraPresets[sky.aurora.preset] : 'Off' }}</span
              >
            </button>
            <p v-if="sky.clouds">Clouds · {{ weatherLabel(sky.clouds) }}</p>
          </div>
          <div class="group" v-if="editing">
            <OpeningFields
              v-if="page === 'edit' || file"
              v-model="form"
              :at="at"
              :epoch="epoch"
              :framed-lead="framedLead"
              v-model:tab="tab"
              v-model:selected="selectedId"
              v-model:lead="lead"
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

            <p v-if="turned" class="caution">Looking around · Opening camera unchanged</p>
          </div>
          <p class="feedback" role="status" v-if="feedback && !(editing && linked)">
            {{ feedback }}
          </p>
          <div v-if="editing && opening && fast" class="caution">{{ hints[0] }}</div>
          <details v-if="editing && opening" class="more-opening">
            <summary>Opening details</summary>
            <p>
              {{ meteorTime(at) }} ·
              {{
                opening.time.kind === 'absolute'
                  ? 'Fixed UTC'
                  : fromOpening(at - epoch) + ' from start'
              }}
            </p>
            <p v-for="line in hints" :key="line">{{ line }}</p>
            <p v-if="file">
              {{ sky.sky.site.latitudeDeg }}° latitude · {{ sky.sky.site.longitudeDeg }}° longitude
              · {{ sky.sky.site.elevationM }} m
            </p>
          </details>
          <div class="group opening" v-if="opening && !editing">
            <div class="row">
              <h4>Opening</h4>
              <button @click="editOpening">
                <Pencil :size="14" />{{ parked ? 'Resume opening draft' : 'Edit opening' }}
              </button>
            </div>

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
              <button @click="begin('preview')"><Eye :size="15" />Preview</button>
              <button v-if="app.scenarioOpening.value" @click="play">
                <Play :size="15" />Replay opening
              </button>
            </div>
            <p v-for="line in hints" :key="line" :class="line === aurora?.status ? '' : 'caution'">
              {{ line }}
            </p>
          </div>
          <div
            class="group sequence"
            v-if="opening && (!file || prepared)"
            v-show="page !== 'edit' || tab === 'meteor' || showingAll || !linked"
          >
            <div class="row" v-if="editing || events.length || author.state.undo">
              <component :is="editing ? 'h3' : 'h4'" class="section-heading">
                {{
                  events.length && !showingAll
                    ? 'Selected meteor'
                    : 'Authored meteors · ' + events.length
                }}
              </component>
              <button
                v-if="events.length > 1"
                :aria-pressed="showingAll"
                @click="showingAll = !showingAll"
              >
                {{ showingAll ? 'Selected only' : 'All ' + events.length }}
              </button>
              <button
                v-if="research && !editing && (events.length || author.state.undo)"
                @click="manage(() => author.list(selectedId ?? undefined))"
              >
                Manage
              </button>
            </div>
            <FirstMeteor v-if="research && !events.length && !editing" @leave="go()" />
            <p v-else-if="!events.length">
              {{
                file
                  ? 'No authored meteors in this file.'
                  : 'Return to Scenario to inspect a meteor for editing.'
              }}
            </p>
            <template v-else>
              <details class="reading-guide">
                <summary>Reading the sequence</summary>
                <p>
                  Times show entry from the opening. Framing estimates use the luminous path.
                  {{
                    app.environmentalFlashes.value
                      ? 'Off-camera fireballs can still light the scene.'
                      : 'Environmental flashes are off in this tab.'
                  }}
                </p>
              </details>
            </template>
            <article
              v-for="(item, i) in events"
              v-show="showingAll || selectedId === item.event.definition.id"
              :class="{ focused: selectedId === item.event.definition.id }"
              @focusin="selectedId = item.event.definition.id"
              :key="item.event.entry.id"
              ref="cards"
              :data-event="item.event.definition.id"
              tabindex="-1"
              :aria-label="item.description"
            >
              <div class="event-title">
                <strong
                  >{{ i + 1 }} · <bdi>{{ item.label }}</bdi></strong
                ><span class="ui-number">{{ fromOpening(item.offset) }}</span>
              </div>
              <p>
                {{ standalone(item.event.entry.massMg, 'mg', { significantDigits: 4 }) }} ·
                {{ item.event.definition.time.kind === 'absolute' ? 'Fixed UTC' : 'From start' }} ·
                <span :class="item.status === 'In frame' ? 'feedback' : 'caution'">{{
                  item.status
                }}</span>
              </p>
              <p
                v-if="
                  shape !== 'portrait' &&
                  item.status !== framing(item.study, opening.view, 390 / 844)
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
                  @click="requestExit(() => go(() => author.play(item.event)))"
                >
                  {{ sky.presentation.flights ? 'Watch' : 'Enable flights and watch' }}
                </button>
                <button
                  :aria-description="item.description"
                  @click="requestExit(() => go(() => author.inspect(item.event)))"
                >
                  {{ research ? 'Inspect' : 'Replay' }}
                </button>
                <button
                  :aria-description="item.description"
                  v-if="research"
                  @click="manage(() => author.edit(item.event))"
                >
                  Edit
                </button>
                <button
                  :disabled="!!item.hidden"
                  @click="frame(item.study)"
                  :aria-description="item.description"
                >
                  {{ frameShortcut }}
                </button>
              </div>
              <div v-else class="row">
                <button
                  :aria-description="item.description"
                  :disabled="!ready || !!item.hidden || item.study.estimate.receivedMs < at"
                  @click="chooseEvent(item.event.definition.id)"
                >
                  Preview peak
                </button>
                <button
                  v-if="!file && page === 'preview'"
                  :aria-description="item.description"
                  :disabled="!!item.hidden"
                  @click="frame(item.study)"
                >
                  {{ frameShortcut }}
                </button>
                <button
                  v-else-if="file"
                  :disabled="!!item.hidden"
                  @click="setView(item.study.frame(aspect, opening.view.fov) ?? opening.view)"
                >
                  Frame meteor
                </button>
              </div>
              <details v-if="!editing">
                <summary>{{ research ? 'Details and actions' : 'Details' }}</summary>
                <p>
                  {{ meteorTime(item.event.entry.utcMs) }} · {{ item.event.definition.role }} ·
                  {{ item.event.definition.placement ? 'Relocated' : 'Original location' }}
                </p>
                <div v-if="research" class="row">
                  <button @click="manage(() => author.rename(item.event))">Rename</button>
                  <button
                    :disabled="events.length >= meteorLimit"
                    @click="manage(() => author.edit(item.event, true))"
                  >
                    Duplicate
                  </button>
                  <button class="ui-danger" @click="manage(() => author.remove(item.event))">
                    {{
                      item.event.definition.role === 'replacement' ? 'Restore original' : 'Remove'
                    }}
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
        <div class="cw-foot foot">
          <template v-if="editing">
            <button @click="cancel">Cancel</button>
            <small
              v-if="pendingLead && opening"
              class="caution pending-lead"
              id="pending-lead"
              role="status"
            >
              Lead not applied. <span>Apply keeps {{ meteorTime(at) }}.</span>
            </small>
            <button
              class="ui-primary"
              :aria-describedby="pendingLead && opening ? 'pending-lead' : undefined"
              :disabled="!opening || (!!file && !ready)"
              @click="confirm"
            >
              {{ file ? 'Use in file' : 'Apply opening' }}
              <span v-if="pendingLead && opening" class="apply-time" aria-hidden="true">{{
                meteorTime(at).slice(11)
              }}</span>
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
            <button v-if="library.canSave && library.active" @click="save(true)">
              Save a copy
            </button>
            <button
              v-if="library.active"
              ref="shareButton"
              :aria-description="library.dirty ? 'Shares the saved version only.' : undefined"
              :class="library.dirty ? '' : 'ui-primary'"
              @click="share"
            >
              <Share2 :size="15" />Share saved sky
            </button>
          </template>
        </div>
      </div>

      <template #timeline>
        <LinkedTimeline
          :events="timeline"
          :selected="selectedId"
          :opening-ms="at"
          :cursor="editing ? preview.cursor.value : undefined"
          :feedback="editing ? feedback : ''"
          :until="until"
          :disabled="editing && !ready"
          @select="chooseEvent"
          @seek="preview.seek($event)"
        >
          <OpeningTransport
            v-if="editing"
            linked
            :preview="preview"
            :at="at"
            :valid="!!opening"
            :until="until"
            :turned="turned"
            @replay="rewind"
            @use-view="useView"
          />
        </LinkedTimeline>
      </template>
    </CarbonWorkspace>
  </div>
</template>
<style scoped>
.scene,
.dismiss {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.dismiss {
  background: transparent;
  cursor: default;
}
.scene :deep(.cw-panel button:not(.carbon-icon, .ui-icon)),
.scene :deep(.bar button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: var(--carbon-row);
  padding: 5px 9px;
  border-radius: var(--carbon-control);
  color: var(--text);
  background: var(--control);
  border: none;
  font: 550 13px/1.28 var(--carbon-sans);
  min-width: 0;
  overflow-wrap: anywhere;
}
.scene :deep(.cw-panel button.ui-primary),
.scene :deep(.bar button:is(.ui-primary, .changed)) {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.scene :deep(.cw-panel button:not(:disabled):hover) {
  filter: brightness(1.2);
}
.scene :deep(.cw-panel button.ui-danger) {
  color: var(--carbon-warning);
}
.scene :deep(.cw-panel button:disabled) {
  opacity: 0.52;
  cursor: default;
}
.scene :deep(.cw-panel .ui-segments button) {
  background: transparent;
}
.scene :deep(.cw-panel .ui-segments button[aria-pressed='true']) {
  background: var(--carbon-selected);
}
.scene :deep(.cw-head .size) {
  display: none !important;
}
.content {
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-wrap: anywhere;
}
.content > * {
  flex: none;
}
h2,
h3,
h4,
p {
  margin: 0;
}
h3 {
  font-size: 17px;
  letter-spacing: -0.3px;
}
h4,
.section-heading {
  font-size: 14px;
}
.group {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.group:not(:first-child) {
  border-top: 1px solid var(--line);
  padding-top: 12px;
}
.intro {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.intro > div,
.intro > p {
  grid-column: 1/-1;
}
.scene :deep(.cw-panel button.destination) {
  justify-content: flex-start;
  font-size: 12px;
  text-align: left;
  padding: 7px;
  gap: 6px;
}
.destination :deep(svg) {
  flex: none;
}
.destination span {
  flex: 1;
}
.destination small {
  display: block;
  font-size: 11px;
  color: var(--muted);
}
.row,
.event-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.row :is(h3, h4),
.event-title strong {
  flex: 1;
  min-width: 80px;
}
.row:not(:has(h3, h4)) button {
  flex: 1 1 auto;
}
.event-title .ui-number {
  font-size: 12px;
}
.readout strong {
  font-size: 16px;
  color: #aae6d1;
}
.readout p {
  margin-top: 4px;
}
p,
.more-opening,
summary {
  font-size: 13px;
  line-height: 1.36;
  color: var(--muted);
}
summary {
  cursor: pointer;
  min-height: 28px;
  padding-block: 5px;
}
article {
  display: grid;
  gap: 7px;
  padding: 10px;
  background: var(--carbon-field);
  border-radius: 4px;
}
.scene .cw-fill article .row button {
  background: var(--carbon-selected);
}
article:focus-visible {
  background: var(--carbon-selected);
}
article:focus-visible .event-title {
  text-decoration: underline;
}
.feedback {
  color: #aae6d1;
}
.caution {
  color: var(--carbon-warning);
}
.foot {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.pending-lead {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.apply-time {
  display: none;
}
.scene .foot button:not(.ui-primary) {
  background: transparent;
}
.scene .foot button.ui-primary {
  margin-left: auto;
  order: 2;
}
.scene .foot button.ui-primary:only-child {
  flex: 1;
}
@media (max-width: 760px), (max-height: 600px) {
  .scene :deep(.cw-panel button:not(.carbon-icon, .ui-icon)),
  .scene :deep(.bar button) {
    min-height: 33px;
    padding: 4px 6px;
    font-size: 12px;
  }
  .content {
    padding: 10px 12px;
    gap: 9px;
  }
  .scene :deep(.cw-head button.size) {
    display: inline-flex !important;
    min-width: 28px;
    height: 32px;
    padding: 0;
    flex: none;
    background: transparent;
  }

  .group {
    gap: 7px;
  }
  .scene .foot {
    padding: 6px 10px;
  }
  .scene .foot svg {
    display: none;
  }
  .scene :deep(.cw-phone .cw-stack) {
    max-height: min(640px, var(--cw-room) - var(--cw-nav) - var(--cw-pad));
  }
  .scene :deep(.cw-phone.cw-detached .cw-stack) {
    max-height: min(540px, var(--cw-room) - var(--cw-nav) - var(--cw-pad) - var(--cw-lift));
  }
  .scene.editing:not(.expanded) :deep(.cw-phone .cw-stack) {
    max-height: min(420px, var(--cw-room) - 160px);
  }
  .scene.editing:not(.expanded) :deep(.cw-phone.cw-detached .cw-stack) {
    max-height: min(228px, var(--cw-room) - 160px - var(--cw-lift));
  }
  .scene.editing:not(.expanded):not(.linked) :deep(.cw-phone .cw-stack) {
    bottom: calc(var(--cw-bottom) + 104px);
    max-height: min(365px, var(--cw-room) - 238px);
  }
  .scene.editing :deep(.cw-side:not(.cw-plain)) {
    --cw-col: min(268px, 46vw);
  }
  .scene.editing :deep(.cw-side .content) {
    padding: 7px 9px;
  }
  .scene :deep(.cw-wide .size) {
    display: none !important;
  }
}
@media (orientation: landscape) and (min-width: 560px) {
  .scene :deep(.cw-head button.size) {
    display: none !important;
  }
}
@media (max-width: 345px) {
  .intro {
    grid-template-columns: minmax(0, 1fr);
  }
  .scene .cw-fill .foot button {
    padding-inline: 4px;
    font-size: 11px;
  }
}
:root[data-keyboard] .scene :deep(.cw-phone .cw-stack),
:root[data-keyboard] .scene.editing:not(.expanded) :deep(.cw-phone.cw-detached .cw-stack),
:root[data-keyboard] .scene.editing:not(.expanded):not(.linked) :deep(.cw-phone .cw-stack) {
  max-height: var(--cw-room);
  bottom: var(--cw-bottom);
}
.intro {
  grid-template-columns: auto 1fr;
  gap: 8px;
}
.intro > div {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 3px 10px;
}
.intro > div h3 {
  flex: 1 1 148px;
}
.intro > div p {
  order: 1;
  flex: 0 1 auto;
  font-size: 12px;
}
.intro > div small {
  order: 2;
  flex: 1 0 100%;
  color: var(--muted);
}
.intro .destination {
  white-space: normal;
  justify-self: start;
}
.intro button.destination svg {
  width: 16px;
  height: 16px;
}
.scene :deep(.cw-panel .opening-tools button) {
  white-space: nowrap;
  padding: 3px 6px;
  gap: 5px;
}
.scene :deep(.cw-panel .opening-tools svg) {
  flex: none;
  width: 14px;
  height: 14px;
}

.scene :deep(.cw-panel .opening-tools button[aria-pressed='true']) {
  background: var(--carbon-selected);
}
.sequence .reading-guide {
  order: 2;
}
.sequence .reading-guide summary {
  font-size: 12px;
}
.sequence article .event-title {
  font-size: 14px;
}
.scene :deep(.opening-playback .bar svg) {
  flex: none;
}
.content {
  gap: 10px;
}
.content .group {
  gap: 7px;
}
.content .group:not(:first-child) {
  padding-top: 9px;
}
.opening .readout {
  display: flex;
  gap: 4px 10px;
  align-items: center;
  flex-wrap: wrap;
}
.opening .readout p {
  margin: 0;
  font-size: 12px;
}
.opening .readout strong {
  font-size: 14px;
}
@media (max-width: 760px), (max-height: 600px) {
  .scene :deep(.cw-panel .opening-tools button) {
    padding-block: 0;
    min-height: 31px;
  }
  .editing .content {
    padding-block: 7px;
  }
  .scene :deep(.cw-panel .opening-tools) {
    padding: 2px;
  }
  .scene :deep(.opening-playback .bar button) {
    padding-inline: 5px;
    min-height: 31px;
  }
}
@media (max-width: 760px) and (orientation: portrait), (max-width: 559px) {
  .scene.editing:not(.expanded) :deep(.cw-phone.cw-detached .cw-stack) {
    max-height: min(209px, var(--cw-room) - 125px - var(--cw-lift));
  }
  .scene.editing:not(.expanded):not(.linked) :deep(.cw-phone .cw-stack) {
    max-height: min(325px, var(--cw-room) - 215px);
  }
  .scene.editing:not(.expanded) :deep(.cw-phone.cw-attached .cw-stack) {
    max-height: min(419px, var(--cw-room) - 115px);
  }
}
@media (max-height: 600px) and (min-width: 560px) {
  .scene.editing :deep(.opening-playback .bar button) {
    font-size: 11px;
    min-width: 23px;
    padding: 3px;
    gap: 1px;
  }
  .scene.editing :deep(.opening-playback .bar) {
    gap: 2px;
    flex-wrap: nowrap;
  }
  .scene.editing :deep(.cw-attached .tl-scale) {
    display: none;
  }
  .scene.editing :deep(.cw-attached .linked) {
    padding: 5px 9px;
  }
  .scene.editing :deep(.cw-attached .tl-head) {
    margin-bottom: 4px;
  }
  .scene.editing :deep(.cw-attached .opening-playback) {
    margin-block: 0;
    padding-top: 4px;
  }
  .scene.editing :deep(.cw-attached .cw-body) {
    min-height: 55px;
  }
  .scene.editing :deep(.cw-panel .opening-tools button) {
    font-size: 12px;
  }
}
/* Keep selection, entry offsets, scrubbing and playback in reach. Bring the
   thumbnails back on fold, expansion or detachment. */
@media (max-width: 760px), (max-height: 600px) {
  .scene.adjusting:not(.expanded) :deep(.cw-attached:not(.cw-folded) .event-frame),
  .scene.adjusting:not(.expanded) :deep(.cw-attached:not(.cw-folded) .tl-scale),
  .scene.adjusting:not(.expanded) :deep(.cw-attached .meteor > b) {
    display: none;
  }
  .scene.adjusting:not(.expanded) :deep(.cw-attached:not(.cw-folded) .tl-event) {
    min-height: 36px;
    padding-block: 2px;
  }
  .scene.adjusting:not(.expanded) :deep(.cw-attached .meteor > .field) {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 8px;
  }
  .scene.adjusting:not(.expanded) :deep(.cw-attached:not(.cw-folded) .tl-label b) {
    display: block;
  }
  .scene.adjusting:not(.expanded) :deep(.cw-attached:not(.cw-folded) .tl-head) {
    margin-bottom: 4px;
  }
  .scene.adjusting:not(.expanded) :deep(.cw-attached:not(.cw-folded) .opening-playback) {
    margin-top: 0;
    padding-top: 4px;
  }
  .pending-lead {
    order: -1;
    flex-basis: 100%;
  }
}
@media (max-height: 360px) and (min-width: 560px) {
  /* Keep the actual opening time beside the decision, even if the preview
     has been scrubbed away from it. The description still reads in full. */
  .scene.adjusting .foot button:has(.apply-time) {
    flex-direction: column;
    gap: 0;
    line-height: 1.15;
  }
  .apply-time {
    display: block;
    font-variant-numeric: tabular-nums;
    font-weight: 450;
  }
  .scene.adjusting .pending-lead {
    flex-basis: 0;
    order: 0;
    text-align: center;
  }
  .scene.adjusting .pending-lead span {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
</style>
