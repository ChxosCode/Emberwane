<script setup lang="ts">
import { computed, inject, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  Copy,
  Ellipsis,
  Eye,
  FileUp,
  History,
  Library,
  Lock,
  MapPin,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from '@lucide/vue'
import type { LibrarySummary, WorkspaceSummary } from '../persistence'
import type { Scenario } from '../scenarios'
import { landscapes } from '../landscapes/registry'
import { previousSessionOwner } from '../observer/previousSession'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import { observationContext } from '../observer/savedObservationContext'
import {
  crossingOpening,
  localMoment,
  openingMoment,
  observationPlace,
  playbackLabel,
} from '../observer/savedOpening'
import { scenarioFileReview } from '../observer/scenarioFileReview'
import type { ScenarioLibraryController } from '../observer/libraryTypes'
import { trackEditorFocus, revealEditor } from '../observer/keyboardViewport'
import { autosavedAt, resumeLabel, savedIdentities } from './workspaceLabels'
import ObservationPhoto from './ObservationPhoto.vue'
import ObservationDock from './ObservationDock.vue'

const { library: lib } = defineProps<{ library: ScenarioLibraryController }>()
const app = inject(observationContext)!
const rail = useCarbonWorkspace()
const root = useTemplateRef('root')
const field = useTemplateRef('field')
const picker = useTemplateRef('picker')
const main = useTemplateRef('main')
const expanded = ref(false)
const selection = shallowRef<LibrarySummary>()
const options = shallowRef<LibrarySummary>()
const review = ref(false)
const preview = ref(false)
const frame = ref(false)
const autoplay = ref(false)

const list = computed(() => lib.page === 'list')
const updating = computed(() => lib.page === 'update' && !!lib.original)
const capture = shallowRef<Scenario>()
const error = computed(() => !!capture.value && !lib.name.trim())
const previous = computed(() => lib.recentWork)
const earlier = computed(() => lib.workspaces.filter((v) => v.owner !== previousSessionOwner))
const identities = computed(() => savedIdentities(lib.items))
const heading = computed(() =>
  list.value
    ? options.value
      ? 'Saved observation'
      : 'Library'
    : review.value
      ? 'Review update'
      : updating.value
        ? 'Save changes'
        : lib.page === 'copy'
          ? 'Save as new'
          : 'Save observation',
)
const crossing = computed(() => {
  const sky = capture.value
  if (!sky || !lib.canUseCurrentView) return null
  const replay = app.inspection.replayOnly ? app.inspection.active : null
  return crossingOpening(
    sky,
    app.lastViewed.value,
    app.terrain.value,
    window.innerWidth / Math.max(1, window.innerHeight),
    replay,
  )
})
const draft = computed(() => {
  const s = capture.value
  if (!s) return
  const opening = frame.value && crossing.value ? crossing.value.opening : s.opening
  return { ...s, opening: { ...opening, autoplay: autoplay.value } }
})
const warning = computed(
  () =>
    draft.value &&
    scenarioFileReview(draft.value).warnings.find((item) => item !== 'Out of season'),
)
const curve = computed(() =>
  crossing.value?.curve
    .map((p) => (p.x * 100).toFixed(3) + ',' + (30 - 26 * p.y).toFixed(2))
    .join(' '),
)
const old = computed(() => lib.original?.scenario)
function place(s: Scenario) {
  return observationPlace(s.sky).name
}
function facts(s: Scenario) {
  const t = openingMoment(s)
  return place(s) + ' · ' + t.day + ' · ' + t.time
}
function caption(item: LibrarySummary) {
  const t = localMoment(item.openingUtcMs, item.zone)
  return (item.placeName ?? landscapes[item.landscapeId].name) + ' · ' + t.short
}
function sessionLabel(item: WorkspaceSummary) {
  const time = localMoment(item.utcMs, item.zone)
  return (
    (item.name ?? item.placeName ?? landscapes[item.landscapeId].name) +
    ' · ' +
    time.day +
    ' · ' +
    time.short
  )
}
function blocked(work: WorkspaceSummary) {
  return lib.isCurrent(work) || lib.isParked(work) || lib.busy || lib.demo || lib.canResolve
}
function begin() {
  lib.begin(lib.active ? 'update' : 'create')
}
function picked() {
  const input = picker.value,
    file = input?.files?.[0]
  if (!input || !file) return
  input.value = ''
  lib.reviewImport(file)
}
function save(copy = false) {
  if (!draft.value || lib.busy) return
  if (!lib.name.trim()) {
    field.value?.focus()
    return
  }
  if (updating.value && !copy && !review.value) {
    review.value = true
    void nextTick(() => root.value?.querySelector<HTMLButtonElement>('.obs-back')?.focus())
    return
  }
  lib.saveSnapshot(
    draft.value.opening,
    updating.value && !copy ? 'replace' : 'new',
    frame.value ? crossing.value?.peak : undefined,
  )
}
function focusCard(id: string) {
  void nextTick(() =>
    main.value
      ?.querySelector<HTMLButtonElement>('[data-record="' + id + '"]')
      ?.focus({ preventScroll: true }),
  )
}
function back() {
  if (review.value) {
    review.value = false
    void nextTick(() => field.value?.focus())
    return
  }
  if (options.value) {
    const id = options.value.id
    options.value = undefined
    focusCard(id)
    return
  }
  lib.back()
}
function details(item: LibrarySummary) {
  options.value = item
  void nextTick(() => root.value?.querySelector<HTMLButtonElement>('.obs-back')?.focus())
}
function closePreview(action?: 'open' | 'details') {
  const row = selection.value
  preview.value = false
  selection.value = undefined
  // Roll back the borrowed renderer before asking the live observer to commit.
  void nextTick(() => {
    if (!row || !lib.host) return
    if (action === 'open') lib.open(row)
    else if (action === 'details') details(row)
    else focusCard(row.id)
  })
}
function handleEscape(e: KeyboardEvent) {
  if (!options.value && !review.value) return
  e.preventDefault()
  e.stopPropagation()
  back()
}
watch(root, (el, _, cleanup) => {
  if (el)
    cleanup(
      trackEditorFocus(el, () => {
        if (field.value && document.activeElement === field.value) revealEditor(field.value)
      }),
    )
})
watch(
  () => lib.page,
  () => {
    options.value = selection.value = undefined
    review.value = preview.value = frame.value = false
    capture.value = undefined
  },
)
watch(
  [() => lib.page, () => lib.busy, () => lib.error],
  async () => {
    if (lib.busy) return
    const init = !list.value && !capture.value && lib.opening
    if (init) {
      capture.value = init
      autoplay.value = lib.original?.scenario.opening.autoplay ?? false
    }
    await nextTick()
    if (!root.value?.closest('dialog[open]')) return
    if (lib.error) root.value.querySelector<HTMLButtonElement>('[role="alert"] button')?.focus()
    else if (init) {
      field.value?.focus()
      field.value?.select()
    } else if (list.value) root.value.querySelector<HTMLButtonElement>('.obs-close')?.focus()
  },
  { immediate: true },
)
</script>
<template>
  <div
    ref="root"
    class="saved-view cw-fill"
    :class="{ 'save-form': !list }"
    @keydown.esc="handleEscape"
  >
    <div class="cw-head">
      <button
        v-if="review || options || lib.host === 'explore' || !list"
        type="button"
        class="obs-back small-icon"
        :disabled="lib.busy && !lib.preparing"
        aria-label="Back"
        @click="back"
      >
        <ArrowLeft :size="17" />
      </button>
      <Library v-else :size="17" aria-hidden="true" />
      <h2 id="scenario-library-title">{{ heading }}</h2>
      <button
        v-if="list && !options"
        type="button"
        class="small-icon"
        aria-label="Refresh library"
        :disabled="lib.busy"
        @click="lib.begin('list')"
      >
        <RefreshCw :size="16" />
      </button>
      <button
        class="obs-close small-icon"
        type="button"
        :aria-label="list ? 'Close library' : 'Cancel'"
        :disabled="lib.busy && !lib.preparing"
        @click="lib.warning || lib.preparing ? lib.close() : rail.protectDrafts(lib.close)"
      >
        <X :size="18" />
      </button>
    </div>
    <div v-if="lib.preparing" class="cw-body block">
      <p role="status">{{ lib.progressText }}</p>
      <button @click="lib.back()">Cancel</button>
    </div>
    <template v-else>
      <div ref="main" class="cw-body">
        <div v-if="lib.error" class="problem" role="alert">
          <p>{{ lib.error }}</p>
          <button v-if="lib.conflict && lib.canReload" @click="lib.reload()">
            Reload saved observation
          </button>
          <button
            v-else-if="!lib.conflict && lib.retryLabel"
            :disabled="lib.busy"
            @click="lib.retry()"
          >
            {{ lib.retryLabel }}
          </button>
          <p v-if="lib.conflict">Save as new to keep your changes separately.</p>
        </div>
        <p v-if="lib.notice" role="status">{{ lib.notice }}</p>
        <p v-if="lib.busy" role="status">
          {{ list ? 'Checking library…' : capture ? 'Saving…' : 'Checking observation…' }}
        </p>
        <template v-if="list">
          <input
            ref="picker"
            type="file"
            hidden
            accept=".json,application/json"
            aria-label="Observation file"
            @change="picked"
          />
          <div v-show="!options" class="block">
            <aside v-if="lib.checkpointIssue || lib.workError" class="problem">
              {{ lib.checkpointIssue || lib.workError }}
              <button v-if="lib.checkpointAction" @click="lib.checkWork()">
                {{ lib.canResolve ? 'Resolve conflict' : lib.checkpointAction }}
              </button>
            </aside>
            <div v-if="previous && !lib.demo" class="private-line">
              <button
                class="resume"
                :disabled="blocked(previous)"
                :aria-label="blocked(previous) ? 'Previous session' : 'Resume previous session'"
                @click="lib.resume(previous)"
              >
                <History :size="19" aria-hidden="true" />
                <span
                  ><strong>Previous session</strong><small>{{ sessionLabel(previous) }}</small>
                  <small
                    ><Lock :size="12" aria-hidden="true" /> Private to this browser</small
                  ></span
                >
                <b>{{
                  lib.isCurrent(previous) ? 'Current' : lib.isParked(previous) ? 'Parked' : 'Resume'
                }}</b>
              </button>
              <button
                aria-label="Discard previous session"
                class="small-icon"
                :disabled="blocked(previous)"
                @click="lib.reviewDiscard(previous)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
            <div class="subhead">
              <strong>Saved · {{ lib.items.length }}</strong>
              <button
                v-if="lib.canSave && !lib.demo"
                class="text-action"
                :disabled="lib.busy"
                @click="begin"
              >
                <Plus :size="15" />Save this view
              </button>
            </div>
            <div v-if="lib.items.length" class="gallery">
              <div v-for="row in lib.items" :key="row.id" class="tile">
                <button
                  class="photo-main"
                  :data-record="row.id"
                  :aria-label="
                    'Preview ' +
                    row.name +
                    ' · ' +
                    caption(row) +
                    (identities.has(row.id) ? ' · ' + identities.get(row.id) : '')
                  "
                  :disabled="lib.busy || lib.demo"
                  @click="selection = row"
                >
                  <ObservationPhoto :item="row" :library="lib" />
                  <span class="tile-title"
                    ><strong dir="auto">{{ row.name }}</strong
                    ><small>{{ caption(row) }}</small
                    ><small v-if="identities.has(row.id)">{{ identities.get(row.id) }}</small></span
                  >
                  <span v-if="lib.photos.peak(row)" class="badge"
                    ><Sparkles :size="12" />3 s lead-in</span
                  >
                  <span v-else-if="row.openingPlaying" class="badge"
                    ><Play :size="11" fill="currentColor" />{{ row.openingRate }}×</span
                  >
                </button>
                <button
                  class="small-icon more"
                  :aria-label="'Options for ' + row.name"
                  :disabled="lib.busy"
                  @click="details(row)"
                >
                  <Ellipsis :size="16" />
                </button>
              </div>
            </div>
            <p v-else-if="!lib.busy && !lib.error" class="empty">
              No saved observations yet. Save this view to return to this moment and camera.
            </p>
            <small v-if="lib.items.length"
              ><Eye :size="14" aria-hidden="true" /> Select a sky to preview it.</small
            >
            <p v-if="lib.demo">Start an astronomical observation to open saved skies.</p>
            <details v-if="earlier.length">
              <summary>Earlier studies</summary>
              <div v-for="work in earlier" :key="work.workspaceId" class="archived">
                <small>{{ autosavedAt(work) }}</small>
                <button :disabled="blocked(work)" @click="lib.resume(work)">
                  {{ resumeLabel(work) }}
                </button>
                <button :disabled="blocked(work)" @click="lib.reviewDiscard(work)">
                  Discard work
                </button>
              </div>
            </details>
            <div
              v-for="problem in lib.workspaceProblems"
              :key="problem.owner ?? 'legacy'"
              class="problem"
            >
              <p>Private session · {{ problem.message }}</p>
              <button v-if="problem.reviewable" @click="lib.reviewUnavailable(problem.owner)">
                Review work
              </button>
            </div>
            <p v-for="issue in lib.problems" :key="issue.id" class="problem">
              Unavailable observation · {{ issue.message }}
            </p>
          </div>
          <div v-if="options" class="block">
            <button
              class="detail-image"
              aria-label="Preview observation"
              :disabled="lib.busy || lib.demo"
              @click="selection = options"
            >
              <ObservationPhoto :item="options" :library="lib" /><Eye :size="19" />
            </button>
            <h3 dir="auto">{{ options.name }}</h3>
            <p>
              {{ options.placeName ?? landscapes[options.landscapeId].name }} ·
              {{ localMoment(options.openingUtcMs, options.zone).day }} ·
              {{ localMoment(options.openingUtcMs, options.zone).time }}
            </p>
            <p>
              {{ landscapes[options.landscapeId].name }} ·
              {{ playbackLabel(options.openingPlaying, options.openingRate) }}
            </p>
            <p v-if="!options.lunarEclipses">
              This observation uses the original Moon model. Choose Duplicate to enable eclipse
              lighting in a copy.
            </p>
            <div class="management">
              <button :disabled="lib.busy" @click="lib.edit('rename', options)">
                <Pencil />Rename
              </button>
              <button :disabled="lib.busy || !lib.canSave" @click="lib.edit('duplicate', options)">
                <Copy />Duplicate
              </button>
              <button :disabled="lib.busy" @click="lib.reviewExport(options)">
                <Share2 />Export
              </button>
              <button :disabled="lib.busy" @click="lib.edit('delete', options)">
                <Trash2 />Delete
              </button>
            </div>
            <button :disabled="lib.busy || lib.demo" class="primary" @click="selection = options">
              Preview
            </button>
          </div>
        </template>
        <div v-else-if="draft && capture" class="block">
          <p v-if="lib.visitDecision">{{ lib.visitDecision.afterSave }}</p>
          <p v-else-if="lib.warning" class="problem">{{ lib.warning }}</p>
          <p v-else-if="lib.temporary && !lib.inspecting">
            This visit saves separately. Your previous observation stays parked.
          </p>
          <p v-if="lib.inspecting">
            This moment saves the view you left for replay.<template v-if="crossing">
              Frame meteor centers this crossing.</template
            >
          </p>
          <template v-if="review && old && updating">
            <h3 dir="auto">{{ lib.name }}</h3>
            <div class="compare-opening">
              <ObservationPhoto v-if="lib.original" :library="lib" :item="lib.original" />
              <div>
                <small>Saved opening</small><strong>{{ facts(old) }}</strong
                ><small
                  >{{ old.opening.view.fov.toFixed(1) }}° ·
                  {{ playbackLabel(old.opening.autoplay, old.opening.rate) }}</small
                >
              </div>
            </div>
            <div class="compare-opening">
              <div>
                <small>New opening</small><strong>{{ facts(draft) }}</strong>
                <small
                  >{{ draft.opening.view.fov.toFixed(1) }}° ·
                  {{ playbackLabel(autoplay, draft.opening.rate) }}</small
                >
              </div>
              <button @click="preview = true"><Play :size="13" />Preview</button>
            </div>
            <p>
              Update replaces “{{ lib.original?.name }}” and its opening. Save as new keeps both.
            </p>
          </template>
          <template v-else>
            <div class="location">
              <MapPin :size="15" />{{ place(draft) }}<small>{{ openingMoment(draft).day }}</small>
            </div>
            <label
              >Observation name
              <input
                ref="field"
                v-model="lib.name"
                :readonly="lib.busy"
                :aria-invalid="error"
                :aria-describedby="error ? 'obs-name-error' : undefined"
                @keydown.enter.prevent="save()"
              />
            </label>
            <small v-if="error" id="obs-name-error" role="alert"
              >Enter a name to save this observation.</small
            >
            <div v-if="crossing" role="group" aria-label="Opening moment" class="segmented">
              <button :aria-pressed="!frame" @click="frame = false"><Camera />This moment</button>
              <button :aria-pressed="frame" @click="frame = true"><Sparkles />Frame meteor</button>
            </div>
            <div v-if="frame && crossing" class="curve">
              <span>Start</span><span>3 s to first light</span><span>Meteor</span>
              <svg
                aria-label="Relative meteor light"
                role="img"
                preserveAspectRatio="none"
                viewBox="0 0 100 32"
              >
                <polyline
                  :points="'0,30 ' + curve"
                  fill="none"
                  stroke="currentColor"
                  vector-effect="non-scaling-stroke"
                  stroke-width="1.5"
                />
              </svg>
              <small>{{ openingMoment(draft).time.split(' ')[0] }}</small><small>{{
                localMoment(crossing.end, observationPlace(draft.sky).zone).time.split(' ')[0]
              }}</small>
            </div>
            <div class="timing">
              <div>
                <strong>{{ openingMoment(draft).time }}</strong><small>{{
                  playbackLabel(autoplay, draft.opening.rate)
                }}</small>
              </div>
              <button
                role="switch"
                :aria-checked="autoplay"
                class="switch"
                @click="autoplay = !autoplay"
              >
                Play on open<i />
              </button>
            </div>
            <small v-if="warning">{{ warning }}</small>
          </template>
        </div>
      </div>
      <div v-if="list && !options" class="cw-foot">
        <button :disabled="lib.busy" @click="picker?.click()">
          <FileUp :size="15" />Import observation
        </button>
      </div>
      <div v-if="!list && draft" class="cw-foot">
        <button v-if="!review" :disabled="lib.busy" class="test" @click="preview = true">
          <Play :size="13" />Preview
        </button>
        <button v-if="updating" :disabled="lib.busy || !lib.name.trim()" @click="save(true)">
          Save as new
        </button>
        <button
          class="primary"
          :disabled="lib.conflict || lib.busy || !lib.name.trim()"
          @click="save()"
        >
          <component :is="review ? Check : Bookmark" :size="15" />{{
            updating
              ? review
                ? 'Update'
                : 'Review update'
              : lib.page === 'copy'
                ? 'Save as new'
                : 'Save observation'
          }}
        </button>
      </div>
    </template>
    <ObservationDock
      v-if="selection"
      v-model:expanded="expanded"
      :library="lib"
      :item="selection"
      @select="selection = $event"
      @close="closePreview()"
      @open="closePreview('open')"
      @options="closePreview('details')"
    />
    <ObservationDock
      v-if="preview && draft"
      v-model:expanded="expanded"
      :library="lib"
      :draft="draft"
      v-bind="frame && crossing ? { peak: crossing.peak } : {}"
      @close="closePreview()"
    />
  </div>
</template>
<style scoped>
.saved-view {
  font-size: 14px;
  line-height: 1.4;
  color: var(--carbon-text);
}
button,
input {
  font-family: inherit;
  color: inherit;
  font-size: 13px;
}
button,
.location,
.subhead,
.resume,
.timing,
.compare-opening,
.segmented,
.private-line,
.curve,
.switch,
.badge {
  display: flex;
  align-items: center;
  gap: 7px;
}
button {
  min-height: var(--carbon-row);
  padding: 0 12px;
  justify-content: center;
  border: 0;
  background: var(--carbon-field);
  border-radius: 4px;
  font-weight: 510;
}
button:enabled:hover {
  background: var(--carbon-selected);
}
button:disabled {
  opacity: 0.5;
}
button.primary {
  color: var(--carbon-ink);
  background: var(--carbon-main);
  font-weight: 590;
}
button.primary:enabled:hover {
  background: white;
}
.saved-view h3,
.saved-view p {
  margin: 0;
  overflow-wrap: anywhere;
}
.saved-view h3 {
  font-size: 17px;
}
.saved-view p {
  color: var(--carbon-soft);
  font-size: 13px;
}
small,
label {
  color: var(--carbon-soft);
  font-size: 12.4px;
}
small {
  display: block;
  overflow-wrap: anywhere;
}
small svg {
  vertical-align: middle;
}
.saved-view .cw-head {
  gap: 8px;
}
.small-icon {
  flex: none;
  min-width: var(--carbon-row);
  padding: 0;
  background: transparent;
}
.saved-view .cw-body {
  padding: 12px;
}
.saved-view .cw-foot {
  padding: 10px 12px;
  gap: 7px;
  flex-wrap: wrap;
}
.saved-view .cw-foot .test {
  margin-right: auto;
}
.block {
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.block > * {
  flex: none;
}
.private-line {
  background: var(--carbon-field);
  gap: 2px;
  border-radius: 5px;
  padding-right: 4px;
}
.resume {
  flex: 1;
  text-align: left;
  gap: 10px;
  min-width: 0;
  padding: 10px;
}
.resume > span {
  min-width: 0;
  flex: auto;
  display: grid;
  gap: 2px;
}
.resume small {
  font-size: 12px;
  font-weight: 410;
}
.resume b {
  font-weight: 570;
  font-size: 12px;
}
.resume svg {
  flex: none;
}
.resume:disabled {
  opacity: 0.8;
}
.subhead,
.timing,
.compare-opening,
.location {
  justify-content: space-between;
}
.text-action {
  padding-inline: 6px;
  background: none;
}
.gallery,
.management {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.tile,
.detail-image {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 5px;
}
.photo-main {
  width: 100%;
  min-height: 118px;
  aspect-ratio: 1.36;
  display: block;
  text-align: left;
  padding: 0;
  position: relative;
  overflow: hidden;
}
.photo-main .obs-photo,
.detail-image .obs-photo {
  position: absolute;
  inset: 0;
}
.tile-title {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: grid;
  gap: 2px;
  padding: 30px 9px 9px;
  background: linear-gradient(transparent, #06080bd9 51%, #06080bf5);
  color: white;
}
.tile-title strong,
.tile-title small {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tile-title strong {
  font-size: 14px;
  font-weight: 560;
}
.tile-title small {
  font-size: 12px;
  color: #e5e9ed;
}
.photo-main:focus-visible .tile-title {
  background: var(--carbon-focus);
  color: var(--carbon-focus-text);
}
.photo-main:hover .obs-photo {
  filter: brightness(1.2);
}
.more,
.badge {
  position: absolute;
  top: 5px;
  background: #12151aeb;
  color: #fff;
}
.more {
  right: 5px;
}
.badge {
  left: 5px;
  font-size: 11px;
  padding: 4px 6px;
  gap: 4px;
  border-radius: 4px;
}
.detail-image {
  height: 150px;
}
.detail-image > svg {
  position: absolute;
  right: 8px;
  bottom: 8px;
}
.management svg,
.segmented svg {
  width: 16px;
}
.problem {
  margin-bottom: 9px;
}
.problem p,
.problem,
small[role='alert'] {
  color: var(--carbon-warning);
}
.problem button {
  margin-top: 7px;
}
summary {
  cursor: pointer;
  padding-block: 9px;
}
.archived {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.archived small {
  width: 100%;
}
.empty {
  padding: 12px 0;
}
.location small {
  margin-left: auto;
}
label {
  display: grid;
  gap: 6px;
}
.saved-view input:not([type='file']) {
  width: 100%;
  min-height: 42px;
  font-size: 16px;
  background: var(--carbon-deep);
  color: var(--carbon-text);
  border: 0;
  box-shadow: inset 0 0 0 1px var(--carbon-line);
  padding: 0 11px;
  border-radius: 4px;
}
.segmented {
  background: var(--carbon-deep);
  padding: 3px;
  gap: 4px;
  border-radius: 5px;
}
.segmented button {
  flex: 1;
  background: transparent;
  color: var(--carbon-soft);
  padding: 4px;
}
.segmented button[aria-pressed='true'] {
  background: var(--carbon-selected);
  color: var(--carbon-text);
}
.timing small {
  margin-top: 3px;
}
.switch {
  background: none;
  padding-inline: 0;
  gap: 10px;
}
.switch i {
  background: var(--carbon-edge);
  width: 32px;
  height: 18px;
  padding: 3px;
  border-radius: 12px;
}
.switch i:before {
  content: '';
  display: block;
  background: white;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
.switch[aria-checked='true'] i {
  background: var(--carbon-main);
}
.switch[aria-checked='true'] i:before {
  margin-left: 14px;
  background: var(--carbon-ink);
}
.curve {
  justify-content: space-between;
  border-radius: 5px;
  flex-wrap: wrap;
  background: var(--carbon-deep);
  font-size: 12px;
  padding: 8px 10px;
}
.curve svg {
  width: 100%;
  height: 25px;
}
.compare-opening {
  gap: 12px;
}
.compare-opening .obs-photo {
  height: 61px;
  width: 94px;
  border-radius: 4px;
}
.compare-opening div {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 3px;
}
.compare-opening strong {
  font-size: 13px;
}
:global(.cw-stage[data-page='library']:has(.save-form):not(.cw-phone, .cw-side) .cw-stack) {
  left: auto;
  right: var(--cw-right);
  width: min(380px, 100% - var(--cw-start) - var(--cw-right));
  top: var(--cw-top);
  bottom: auto;
}
:global(.cw-phone .cw-stack:has(.saved-view)) {
  height: auto;
}
@media (max-width: 380px), (max-height: 490px) {
  .saved-view .cw-body {
    padding: 9px;
  }
  .resume {
    padding: 8px;
    gap: 5px;
  }
  .photo-main {
    min-height: 111px;
  }
  .gallery {
    gap: 7px;
  }
  .tile-title {
    padding: 28px 7px 6px;
  }
  .tile-title strong {
    font-size: 13px;
  }
  .saved-view .cw-foot {
    padding: 7px;
    gap: 5px;
  }
  .saved-view .cw-foot button {
    padding: 0 7px;
    font-size: 12px;
  }
  .saved-view .cw-foot button:has(+ button:not(.primary)) svg,
  .resume > svg {
    display: none;
  }
  .segmented button,
  .switch {
    font-size: 12px;
  }
  .management button {
    padding-inline: 4px;
  }
}
@media (max-height: 410px) {
  .block {
    gap: 8px;
  }
  .saved-view .cw-foot button {
    min-height: 36px;
    padding-inline: 6px;
  }
  .saved-view .cw-foot svg {
    display: none;
  }
}
</style>
