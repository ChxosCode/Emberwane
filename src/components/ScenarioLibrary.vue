<script lang="ts">
// The controller defers both the repository and its views until first use.
export { openLibrary, suggestCopyName } from '../persistence'
export { readScenarioFile, reviewSavedSky, encodeScenarioFile } from '../scenarios/file'
export { sharingDraft, sharedScenario } from '../observer/sharedScenario'
export { downloadBlob } from '../observer/download'
</script>

<script setup lang="ts">
import { previousSessionOwner } from '../observer/previousSession'
import SavedObservations from './SavedObservations.vue'
import { weatherLabel } from '../observer/observationWeather'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import {
  ArrowLeft,
  Check,
  Ellipsis,
  FileUp,
  FolderOpen,
  Save,
  Share2,
  TriangleAlert,
} from '@lucide/vue'
import { landscapes } from '../landscapes/registry'
import { revealEditor, trackEditorFocus } from '../observer/keyboardViewport'
import type { LibraryEdit, ScenarioLibraryController } from '../observer/libraryTypes'
import { scenarioStamp as stamp } from '../observer/scenarioFileReview'
import type { LibrarySummary, WorkspaceSummary } from '../persistence'
import { unavailableMessage } from '../observer/workspaceFeedback'
import { resolveTime } from '../scenarios'
import { useShower } from '../observer/shower'
import {
  autosavedAt,
  resumeLabel,
  savedIdentities,
  showerName,
  skyName,
  workspaceLabel,
} from './workspaceLabels'
import PanelClose from './PanelClose.vue'
import WorkspaceFold from './WorkspaceFold.vue'
import { savedArtwork } from './exampleArtwork'
import ScenarioFileReview from './ScenarioFileReview.vue'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'

const { library } = defineProps<{ library: ScenarioLibraryController }>()
const rail = useCarbonWorkspace()
const titles = {
  list: 'My scenarios',
  importFile: 'Open scenario file',
  exportFile: 'Export saved sky',
  create: 'Save scenario',
  copy: 'Save a copy',
  update: 'Save underlying sky',
  rename: 'Rename scenario',
  duplicate: 'Duplicate scenario',
  delete: 'Delete scenario?',
  guard: 'Unsaved sky',
  resumeWork: 'Resume work',
  unavailableWork: 'Unavailable autosave',
  discardUnavailable: 'Discard unavailable autosave?',
  discardWork: 'Discard work?',
  conflictWork: 'Unfinished work',
  replaceWork: 'Replace previous work?',
}
const submitLabels = {
  create: 'Save',
  copy: 'Save a copy',
  update: 'Save changes',
  rename: 'Rename',
  duplicate: 'Duplicate',
  delete: 'Delete',
}
const named = computed(() => ['create', 'copy', 'rename', 'duplicate'].includes(library.page))
const saving = computed(() => ['create', 'copy', 'update'].includes(library.page))
const visit = computed(() => (library.page === 'guard' ? library.visitDecision : null))
function openedAt() {
  if (!library.opening) return ''
  const { sky, opening } = library.opening
  return stamp(resolveTime(sky.epochUtcMs, opening.time))
}
const shower = useShower()
const identities = computed(() => savedIdentities(library.items))
const selectedIdentity = computed(() => {
  const id = library.selected?.id ?? library.selectedWork?.owner ?? library.unavailable?.owner
  return id && identities.value.get(id)
})
interface LibraryRow {
  key: string
  name: string
  sky: LibrarySummary | null
  work: WorkspaceSummary | null
  problem: ScenarioLibraryController['workspaceProblems'][number] | undefined
}
// Keep the saved order independent of writes to a private workspace.
const rows = computed(() => {
  const work = new Map(library.workspaces.map((item) => [item.owner, item]))
  const unavailable = new Map(library.workspaceProblems.map((problem) => [problem.owner, problem]))
  const result: LibraryRow[] = library.items.map((sky) => ({
    key: 'sky-' + sky.id,
    name: sky.name,
    sky,
    work: work.get(sky.id) ?? null,
    problem: unavailable.get(sky.id),
  }))
  const unnamed = work.get(null)
  const problem = unavailable.get(null)
  if (unnamed || problem)
    result.unshift({
      key: 'unnamed',
      name: 'Unnamed sky',
      sky: null,
      work: unnamed ?? null,
      problem,
    })
  return result
})
// Named saves retain their own sort order. Only promote an available
// checkpoint that does not already belong to this visit.
const latest = computed(() => {
  if (library.demo) return null
  const work = library.workspaces.find((w) => !library.isCurrent(w) && !library.isParked(w))
  if (!work || work.owner === null) return null
  const row = rows.value.find((item) => item.work?.workspaceId === work.workspaceId)
  return row ? { row, work } : null
})
const problems = computed(() => {
  const parents = new Set(library.items.map((item) => item.id))
  return library.workspaceProblems.filter(({ owner }) => owner !== null && !parents.has(owner))
})
function resumeHint(work: WorkspaceSummary) {
  const note = work.diverged ? 'Uses a different sky configuration. ' : ''
  return note + 'Opens paused. ' + autosavedAt(work)
}

const root = useTemplateRef('root')
const list = useTemplateRef('list')
const field = useTemplateRef('field')
const cancel = useTemplateRef('cancel')
const stop = useTemplateRef('stop')
const back = useTemplateRef('back')
const picker = useTemplateRef('picker')
const meteorCount = (n = 0) => (n === 1 ? '1 authored meteor' : n + ' authored meteors')
function auroraLabel(mode: LibrarySummary['auroraMode']) {
  switch (mode) {
    case 'oval':
      return 'Auroral oval'
    case 'creative':
      return 'Creative aurora'
    case 'off':
      return 'Aurora off'
    default:
      return 'No aurora'
  }
}
type Contents = Pick<LibrarySummary, 'authoredCount' | 'auroraMode' | 'cloudsEnabled'>
// Include both sides of a difference (including zero or absent layers)
// while keeping the saved and working summaries to one line each.
function contents(current: Contents, other: Contents | null) {
  const parts = []
  if (current.authoredCount || other?.authoredCount) parts.push(meteorCount(current.authoredCount))
  if (current.cloudsEnabled !== undefined || other?.cloudsEnabled !== undefined)
    parts.push(
      current.cloudsEnabled
        ? 'Clouds on'
        : current.cloudsEnabled === false
          ? 'Clouds off'
          : 'No clouds',
    )
  if (current.auroraMode || other?.auroraMode) parts.push(auroraLabel(current.auroraMode))
  return parts.join(' · ')
}
const importButton = useTemplateRef('importButton')
const filePage = computed(() => library.page === 'exportFile' || library.page === 'importFile')
function chooseFile() {
  picker.value?.click()
}
let fileOrigin: { offset: number; outer: number } | null = null
function picked() {
  const input = picker.value
  const file = input?.files?.[0]
  if (!input || !file) return
  input.value = ''
  if (library.page === 'list') {
    origin = null
    fileOrigin = { offset: list.value?.scrollTop ?? 0, outer: root.value?.scrollTop ?? 0 }
  }
  library.reviewImport(file)
}
const invalid = ref(false)
const expanded = ref<string | null>(null)

// Recheck the field when the software keyboard changes the dialog height.
// scroll-padding leaves the space occupied by the compact action row.
watch(root, (panel, _, onCleanup) => {
  if (!panel) return
  onCleanup(
    trackEditorFocus(panel, () => {
      const input = field.value ?? panel.querySelector<HTMLInputElement>('#file-title')
      if (input && document.activeElement === input) revealEditor(input)
    }),
  )
})

function submit() {
  if (library.busy || library.conflict) return
  invalid.value = named.value && !library.name.trim()
  if (invalid.value) field.value?.focus()
  else library.submit()
}

// Lists are re-sorted on save. Use the local ID for focus restoration even
// if another sky has the same name. After deletion, prefer the adjacent row.
type RowAction = 'more' | 'open' | 'resume' | 'review' | 'share'
let origin: { id: string; action: RowAction; index: number; offset: number; outer: number } | null =
  null
function choose(
  item: LibraryRow,
  action: LibraryEdit | 'open' | 'resume' | 'discardWork' | 'review' | 'share',
) {
  expanded.value = null
  origin = {
    id: item.key,
    action:
      action === 'open' || action === 'resume' || action === 'review' || action === 'share'
        ? action
        : 'more',
    index: rows.value.indexOf(item),
    offset: list.value?.scrollTop ?? 0,
    outer: root.value?.scrollTop ?? 0,
  }
  if (action === 'review') {
    if (item.problem?.reviewable) library.reviewUnavailable(item.problem.owner)
  } else if (action === 'resume') {
    if (item.work) library.resume(item.work)
  } else if (action === 'discardWork') {
    if (item.work) library.reviewDiscard(item.work)
  } else if (item.sky) {
    if (action === 'open') library.open(item.sky)
    else if (action === 'share') library.reviewExport(item.sky)
    else library.edit(action, item.sky)
  }
}
function rowButton(id: string, action: RowAction) {
  return Array.from(
    list.value?.querySelectorAll<HTMLButtonElement>('[data-' + action + ']') ?? [],
  ).find((button) => button.dataset[action] === id)
}
function toggle(item: LibraryRow) {
  expanded.value = expanded.value === item.key ? null : item.key
  if (expanded.value)
    void nextTick(() => list.value?.querySelector('.actions')?.scrollIntoView({ block: 'nearest' }))
}
function escape(event: KeyboardEvent) {
  if (!expanded.value) return
  event.preventDefault()
  event.stopPropagation()
  rowButton(expanded.value, 'more')?.focus()
  expanded.value = null
}
async function retryWork() {
  if (!library.checkpointAction.startsWith('Retry')) return library.checkWork()
  await library.retryWork()
  await nextTick()
  if (root.value?.closest('dialog[open]') && document.activeElement === document.body)
    cancel.value?.focus()
}
async function focusPage() {
  await nextTick()
  if (!root.value?.closest('dialog[open]')) return
  if (
    library.preparing ||
    (filePage.value && library.busy) ||
    (library.page === 'resumeWork' && !library.error)
  )
    stop.value?.focus()
  else if (fileOrigin && library.page === 'list' && !library.busy) {
    root.value.scrollTop = fileOrigin.outer
    if (list.value) list.value.scrollTop = fileOrigin.offset
    fileOrigin = null
    importButton.value?.focus()
  } else if (library.error) {
    const target =
      root.value.querySelector<HTMLButtonElement>('.problem button:enabled') ??
      cancel.value ??
      back.value ??
      root.value.querySelector<HTMLButtonElement>('.heading button:enabled')
    target?.focus()
  } else if (library.busy) return
  else if (filePage.value) {
    const input = root.value.querySelector<HTMLInputElement>('#file-title')
    if (input) {
      input.focus()
      input.select()
    } else root.value.querySelector<HTMLElement>('[data-file-summary]')?.focus()
  } else if (library.page === 'list') {
    if (origin && list.value) {
      root.value.scrollTop = origin.outer
      list.value.scrollTop = origin.offset
      const fallback = rows.value[Math.min(origin.index, rows.value.length - 1)]
      const focus =
        rowButton(origin.id, origin.action) ??
        rowButton(origin.id, 'review') ??
        rowButton(origin.id, 'more') ??
        (fallback && rowButton(fallback.key, 'more'))
      origin = null
      if (focus && !focus.disabled) {
        focus.focus()
        return
      }
    }
    if (back.value) back.value.focus()
    else root.value.querySelector<HTMLButtonElement>('.heading .ui-icon')?.focus()
  } else if (field.value) {
    field.value.focus()
    field.value.select()
  } else if (library.page === 'conflictWork' && root.value.scrollHeight > root.value.clientHeight) {
    // Avoid jumping past the two summaries on a short display.
    root.value.querySelector<HTMLButtonElement>('.heading button')?.focus()
  } else cancel.value?.focus()
}

watch(
  [() => library.page, () => library.busy, () => library.preparing, () => library.error],
  ([page], [previous]) => {
    if (page !== previous) {
      invalid.value = false
      expanded.value = null
      root.value?.scrollTo(0, 0)
    }
    // The default name can arrive after the repository opens. Select it
    // when editing becomes available.
    void focusPage()
  },
  { immediate: true },
)
</script>

<template>
  <SavedObservations
    v-if="library.guided && (library.page === 'list' || saving)"
    :library="library"
  />
  <div v-else ref="root" class="library-view cw-fill ui-controls" @keydown.esc="escape">
    <input
      ref="picker"
      hidden
      type="file"
      accept=".json,application/json"
      :aria-label="library.guided ? 'Observation file' : 'Scenario file'"
      @change="picked"
    />
    <div class="heading cw-head">
      <button
        ref="back"
        v-if="library.page !== 'list' || library.host === 'explore'"
        type="button"
        class="back ui-icon"
        :aria-label="library.page === 'list' ? 'Back to Explore' : 'Go back'"
        :disabled="library.busy && !library.preparing"
        @click="library.back()"
      >
        <ArrowLeft :size="16" aria-hidden="true" />
      </button>
      <FolderOpen v-else :size="16" aria-hidden="true" />
      <h2 id="scenario-library-title">
        {{
          visit
            ? visit.title
            : library.guided
              ? titles[library.page]
                  .replace('scenario', 'observation')
                  .replace('Resume work', 'Resume previous session')
              : library.page === 'update' && !library.inspecting
                ? 'Save changes'
                : titles[library.page]
        }}
      </h2>
      <WorkspaceFold
        v-if="
          !library.busy &&
          !library.inspecting &&
          ['list', 'exportFile', 'importFile', 'create', 'rename', 'duplicate', 'copy'].includes(
            library.page,
          )
        "
      />
      <PanelClose
        label="Close library"
        :disabled="library.busy && !library.preparing"
        @click="
          library.warning || library.preparing ? library.close() : rail.protectDrafts(library.close)
        "
      />
    </div>
    <div
      v-if="
        library.preparing ||
        (filePage && library.busy) ||
        (library.page === 'resumeWork' && !library.error)
      "
      class="progress"
    >
      <strong v-if="library.selectedWork">{{
        library.selectedWork.owner === previousSessionOwner
          ? 'Previous session'
          : skyName(library.selectedWork)
      }}</strong>
      <p role="status">
        {{
          library.progressText ||
          (library.page === 'resumeWork' ? 'Preparing your work…' : 'Preparing the opening sky…')
        }}
      </p>
      <button ref="stop" @click="library.back()">Cancel</button>
    </div>
    <ScenarioFileReview
      v-else-if="library.page === 'importFile' || library.page === 'exportFile'"
      :library="library"
      @choose="chooseFile"
    />
    <template v-else>
      <div v-if="library.error" class="problem">
        <p role="alert">{{ library.error }}</p>
        <div class="buttons">
          <template v-if="library.conflict">
            <button @click="library.conflictCopy()">Save a copy</button>
            <button v-if="library.canReload" @click="library.reload()">Reload</button>
          </template>
          <button v-else-if="library.retryLabel" :disabled="library.busy" @click="library.retry()">
            {{ library.retryLabel }}
          </button>
          <button v-if="library.page === 'resumeWork'" @click="library.back()">Back</button>
        </div>
      </div>
      <p v-if="library.notice" class="notice" role="status">{{ library.notice }}</p>
      <template v-if="library.page === 'list'">
        <div ref="list" class="list">
          <p v-if="library.demo">Start an astronomical observation to open or save a sky.</p>
          <p v-if="library.busy" role="status">Loading scenarios…</p>
          <p v-else-if="library.workBusy" role="status">Checking autosaves…</p>
          <div v-else-if="library.workError && !library.error" class="problem">
            <p role="alert">{{ library.workError }}</p>
            <button @click="library.begin('list')">Retry autosaves</button>
          </div>
          <div
            v-else-if="
              !rows.length && !library.error && !library.problems.length && !problems.length
            "
            class="empty"
          >
            <FolderOpen :size="30" aria-hidden="true" />
            <strong>No saved scenarios yet</strong>
            <p>Save a sky in this browser to revisit its time, view and conditions.</p>
          </div>
          <section v-if="latest" class="private" aria-label="Private work">
            <div class="name"><strong>Private work</strong><small>Only in this browser</small></div>
            <p dir="auto">{{ latest.row.name }}</p>
            <p v-if="latest.work.owner && identities.has(latest.work.owner)">
              {{ identities.get(latest.work.owner) }}
            </p>
            <div class="return">
              <div>
                <strong
                  >{{ workspaceLabel[latest.work.kind] }} ·
                  {{ showerName(latest.work.showerId, latest.work.seasonal) }}</strong
                >
                <p>{{ autosavedAt(latest.work) }}</p>
                <p v-if="latest.work.diverged" class="difference">
                  Different sky configuration ·
                  {{ showerName(latest.work.showerId, latest.work.seasonal) }} ·
                  {{ landscapes[latest.work.landscapeId].name }}
                </p>
              </div>
              <button
                class="resume"
                :data-resume="latest.row.key"
                :aria-label="resumeLabel(latest.work)"
                :aria-description="resumeHint(latest.work)"
                :disabled="library.busy || library.workBusy"
                @click="choose(latest.row, 'resume')"
              >
                Resume
              </button>
            </div>
            <p>Opens paused · Sky at {{ stamp(latest.work.utcMs) }}</p>
          </section>
          <template v-for="item in rows" :key="item.key">
            <div v-if="item.sky && item.sky === library.items[0]" class="saved-title">
              <strong>Saved skies · {{ library.count }}</strong
              ><small>In this browser</small>
            </div>
            <div
              class="row"
              :class="{ private: !item.sky }"
              role="group"
              :aria-label="item.name"
              :aria-description="item.sky ? identities.get(item.sky.id) : undefined"
            >
              <div v-if="!item.sky" class="name">
                <strong>Private work</strong><small>Only in this browser</small>
              </div>
              <div class="meta">
                <img
                  v-if="item.sky"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  :src="savedArtwork(item.sky)"
                />
                <div>
                  <div class="name">
                    <strong dir="auto">{{ item.name }}</strong>
                    <span v-if="item.sky && library.active?.id === item.sky.id"
                      ><Check :size="14" aria-hidden="true" />Current</span
                    >
                  </div>
                  <template v-if="item.sky">
                    <p v-if="identities.has(item.sky.id)" class="saved-identity">
                      {{ identities.get(item.sky.id) }}
                    </p>
                    <p>
                      {{ showerName(item.sky.showerId, item.sky.seasonal) }} ·
                      {{ landscapes[item.sky.landscapeId].name }}
                    </p>
                    <p>Opening · {{ stamp(item.sky.openingUtcMs) }}</p>
                    <p v-if="!item.sky.atmosphere">Original atmosphere</p>
                    <p v-if="contents(item.sky, item.work)">
                      Saved sky · {{ contents(item.sky, item.work) }}
                    </p>
                  </template>
                  <template v-else-if="item.work">
                    <p>
                      {{ showerName(item.work.showerId, item.work.seasonal) }} ·
                      {{ landscapes[item.work.landscapeId].name }}
                    </p>
                    <p>Sky · {{ stamp(item.work.utcMs) }}</p>
                    <p v-if="!library.isCurrent(item.work) && !library.isParked(item.work)">
                      Opens paused
                    </p>
                  </template>
                </div>
              </div>
              <div v-if="item.problem" class="autosave blocked-autosave">
                <strong
                  ><TriangleAlert :size="15" aria-hidden="true" /> Autosave unavailable</strong
                >
                <p>{{ item.problem.message }}</p>
                <p v-if="item.sky">You can still open the saved sky.</p>
              </div>
              <div
                v-else-if="item.work && (item !== latest?.row || contents(item.work, item.sky))"
                class="autosave"
              >
                <span v-if="item !== latest?.row">
                  {{ workspaceLabel[item.work.kind] }}
                  <template v-if="library.isCurrent(item.work)"> · Current work</template>
                  <template v-else-if="library.isParked(item.work)">
                    · Leave example to return</template
                  >
                </span>
                <p v-if="item !== latest?.row">{{ autosavedAt(item.work) }}</p>
                <p v-if="contents(item.work, item.sky)">
                  Working sky · {{ contents(item.work, item.sky) }}
                </p>
                <p v-if="item.work.diverged && item !== latest?.row" class="difference">
                  Different sky configuration ·
                  {{ showerName(item.work.showerId, item.work.seasonal) }} ·
                  {{ landscapes[item.work.landscapeId].name }}
                </p>
              </div>
              <div class="row-buttons">
                <button
                  v-if="item.sky"
                  class="open"
                  :data-open="item.key"
                  :aria-description="
                    [
                      item.name,
                      identities.get(item.sky.id),
                      'Opening · ' + stamp(item.sky.openingUtcMs),
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  "
                  :disabled="library.demo || library.busy"
                  @click="choose(item, 'open')"
                >
                  <FolderOpen :size="15" aria-hidden="true" />{{
                    item.sky.id === library.active?.id ? 'Reopen' : 'Open'
                  }}
                </button>
                <button
                  v-if="item.sky"
                  :data-share="item.key"
                  :aria-description="
                    ['Export the saved version of ' + item.name, identities.get(item.sky.id)]
                      .filter(Boolean)
                      .join(' · ')
                  "
                  :disabled="library.busy"
                  @click="choose(item, 'share')"
                >
                  <Share2 :size="15" aria-hidden="true" />Share
                </button>
                <button
                  v-if="item.problem?.reviewable"
                  class="review-button"
                  :data-review="item.key"
                  :aria-description="'Review the unavailable autosave for ' + item.name"
                  :disabled="library.busy || library.workBusy"
                  @click="choose(item, 'review')"
                >
                  Review work
                </button>
                <button
                  v-if="
                    item.work &&
                    item !== latest?.row &&
                    !library.isCurrent(item.work) &&
                    !library.isParked(item.work)
                  "
                  class="resume"
                  :data-resume="item.key"
                  :aria-label="resumeLabel(item.work)"
                  :aria-description="resumeHint(item.work)"
                  :disabled="library.demo || library.busy || library.workBusy"
                  @click="choose(item, 'resume')"
                >
                  Resume
                </button>
                <button
                  v-if="item.sky || item.work"
                  class="ui-icon"
                  :data-more="item.key"
                  :aria-label="'More actions for ' + item.name"
                  :aria-description="item.sky ? identities.get(item.sky.id) : undefined"
                  :aria-expanded="expanded === item.key"
                  :disabled="library.busy"
                  @click="toggle(item)"
                >
                  <Ellipsis :size="18" aria-hidden="true" />
                </button>
              </div>
              <div v-if="expanded === item.key" class="actions">
                <template v-if="item.sky">
                  <button @click="choose(item, 'rename')">Rename</button>
                  <button @click="choose(item, 'duplicate')">Duplicate</button>
                </template>
                <button
                  v-if="item.work"
                  class="ui-danger"
                  :aria-description="
                    item.sky
                      ? 'Remove the autosave and keep this saved sky.'
                      : 'Remove this unnamed autosave.'
                  "
                  :disabled="library.workBusy"
                  @click="choose(item, 'discardWork')"
                >
                  Discard work
                </button>
                <button
                  v-if="item.sky && !item.problem && !library.workError"
                  class="ui-danger"
                  :aria-description="
                    item.work ? 'Delete this saved sky and its autosave.' : 'Delete this saved sky.'
                  "
                  @click="choose(item, 'delete')"
                >
                  Delete
                </button>
              </div>
            </div>
          </template>
          <p v-for="(problem, i) in problems" :key="'work-' + i" class="unavailable">
            Autosave unavailable. {{ problem.message }}
          </p>
          <p v-for="(problem, i) in library.problems" :key="i" class="unavailable">
            Unavailable scenario · {{ problem.message }}
          </p>
        </div>
        <div class="tools-row">
          <button
            ref="importButton"
            v-if="!library.demo"
            :disabled="library.busy"
            @click="chooseFile"
          >
            <FileUp :size="16" aria-hidden="true" /> Open scenario file
          </button>
          <button
            v-if="!library.demo && !library.conflict && library.canSave"
            :disabled="library.busy"
            @click="library.begin(library.active ? 'copy' : 'create')"
          >
            <Save :size="16" aria-hidden="true" />
            {{ library.active || library.importedTitle ? 'Save a copy' : 'Save current sky' }}
          </button>
        </div>
      </template>
      <div
        v-else-if="library.page === 'unavailableWork' || library.page === 'discardUnavailable'"
        class="editor recovery-review"
      >
        <p v-if="library.busy" role="status">
          {{
            library.page === 'discardUnavailable'
              ? 'Discarding the reviewed autosave…'
              : 'Checking the autosave…'
          }}
        </p>
        <template v-else>
          <div v-if="library.unavailable" id="autosave-review-details">
            <div class="preview">
              <span>Private autosave</span>
              <strong>{{
                library.unavailable.owner === previousSessionOwner
                  ? 'Previous session'
                  : (library.unavailable.name ?? 'Unnamed sky')
              }}</strong>
              <p v-if="selectedIdentity">{{ selectedIdentity }}</p>
              <p v-if="library.unavailable.modifiedAt !== null">
                {{ autosavedAt({ modifiedAt: library.unavailable.modifiedAt }) }}
              </p>
            </div>
            <p v-if="library.page === 'unavailableWork'">
              {{ unavailableMessage(library.unavailable.reason) }}
            </p>
            <p v-else class="difference">
              This permanently removes only this autosave, including any experiments, studies and
              drafts it contains. This cannot be undone.
            </p>
            <p v-if="library.unavailable.owner !== null">
              The saved sky stays available. Exporting it cannot back up this private work.
            </p>
            <p v-else>The current sky and all named observations stay unchanged.</p>
            <p v-if="library.canPreserveLive">
              Your current edits are only in this tab. Save a separate copy to keep them.
            </p>
            <p v-if="library.page === 'discardUnavailable'">
              After removal, the next edit can start a new autosave.
            </p>
          </div>
          <div class="buttons">
            <button
              ref="cancel"
              class="ui-primary"
              :aria-describedby="library.unavailable ? 'autosave-review-details' : undefined"
              @click="library.keepWork()"
            >
              Keep work
            </button>
            <template v-if="library.unavailable">
              <template v-if="library.page === 'unavailableWork'">
                <button
                  v-if="library.canPreserveLive"
                  @click="library.begin(library.active ? 'copy' : 'create')"
                >
                  Save a copy
                </button>
                <button class="ui-danger" @click="library.confirmUnavailable()">
                  Discard unavailable autosave
                </button>
              </template>
              <button
                v-else
                class="ui-danger"
                aria-describedby="autosave-review-details"
                @click="library.discardUnavailable()"
              >
                Discard autosave
              </button>
            </template>
          </div>
        </template>
      </div>
      <div
        v-else-if="
          library.page === 'discardWork' ||
          library.page === 'conflictWork' ||
          library.page === 'replaceWork'
        "
        class="editor review"
      >
        <div class="comparison">
          <p v-if="library.busy || library.workBusy" role="status">
            {{
              library.page === 'conflictWork'
                ? 'Checking your work…'
                : library.page === 'discardWork'
                  ? 'Checking the autosave…'
                  : 'Replacing previous work…'
            }}
          </p>
          <template v-else-if="library.selectedWork">
            <div class="preview">
              <span>{{
                library.page === 'discardWork' ? 'Work to discard' : 'Previous work'
              }}</span>
              <strong>{{
                library.selectedWork.owner === previousSessionOwner
                  ? 'Previous session'
                  : skyName(library.selectedWork)
              }}</strong>
              <p v-if="selectedIdentity">{{ selectedIdentity }}</p>
              <p>
                {{ workspaceLabel[library.selectedWork.kind] }} ·
                {{ showerName(library.selectedWork.showerId, library.selectedWork.seasonal) }}
              </p>
              <p>{{ autosavedAt(library.selectedWork) }}</p>
              <p v-if="library.selectedWork.diverged" class="difference">
                Uses a different sky configuration.
              </p>
            </div>
            <div v-if="library.page !== 'discardWork'" class="preview current">
              <span>Current work</span>
              <strong>{{ workspaceLabel[library.currentKind] }} · {{ shower.name }}</strong>
              <p>Available in this tab only.</p>
            </div>
          </template>
        </div>
        <template v-if="library.page === 'conflictWork'">
          <p v-if="!library.error">
            Autosave is paused. Save a separate copy to keep both versions.
          </p>
          <p v-if="library.inspecting">Return to observation before resuming previous work.</p>
          <p v-else-if="library.selectedWork && library.isParked(library.selectedWork)">
            Choose Leave example to return to your previous work.
          </p>
          <div class="buttons choices">
            <button
              v-if="library.canSave"
              class="ui-primary"
              :disabled="library.busy"
              @click="library.begin(library.active ? 'copy' : 'create')"
            >
              Save current work as a copy
            </button>
            <template v-if="library.selectedWork">
              <button
                :disabled="
                  library.inspecting ||
                  library.busy ||
                  library.workBusy ||
                  !!library.error ||
                  library.isParked(library.selectedWork)
                "
                @click="library.resume(library.selectedWork)"
              >
                Resume previous work
              </button>
              <button
                class="ui-danger"
                :disabled="
                  library.busy || library.workBusy || !!library.error || !library.canResolve
                "
                @click="library.reviewReplace()"
              >
                Replace previous work
              </button>
            </template>
            <button ref="cancel" @click="library.back()">Decide later</button>
          </div>
        </template>
        <template v-else>
          <template v-if="library.selectedWork">
            <p v-if="library.page === 'discardWork'">
              {{
                library.selectedWork.owner === previousSessionOwner
                  ? 'Discard your private previous session, including unfinished fields?'
                  : 'Remove this autosave, including any study settings and unfinished fields?'
              }}
              <template v-if="library.selectedWork.owner !== null"
                >The saved sky will remain available.</template
              >
              This cannot be undone.
            </p>
            <p v-else>
              Replace the previous autosave with your current work?
              <template v-if="library.selectedWork.owner !== null"
                >The saved sky will stay unchanged.</template
              >
              This cannot be undone.
            </p>
            <p
              v-if="
                library.page === 'discardWork' &&
                (library.isCurrent(library.selectedWork) || library.isParked(library.selectedWork))
              "
            >
              Your open sky and edits stay in this tab. The next edit starts a new autosave.
            </p>
          </template>
          <div class="buttons">
            <button ref="cancel" :disabled="library.busy" @click="library.back()">Cancel</button>
            <button
              class="ui-danger"
              :disabled="
                library.busy || library.workBusy || !!library.error || !library.selectedWork
              "
              @click="library.page === 'discardWork' ? library.clearWork() : library.replaceWork()"
            >
              {{
                library.page === 'discardWork'
                  ? library.selectedWork?.owner === previousSessionOwner
                    ? 'Discard previous session'
                    : 'Discard work'
                  : 'Replace previous work'
              }}
            </button>
          </div>
        </template>
      </div>
      <div v-else-if="library.page === 'resumeWork'" class="editor">
        <p v-if="library.selectedWork">
          Unable to resume
          {{
            library.selectedWork.owner === previousSessionOwner
              ? 'Previous session'
              : skyName(library.selectedWork)
          }}. Your current sky is still open.
        </p>
      </div>
      <div v-else-if="library.page === 'guard'" class="editor">
        <p>{{ library.warning }}</p>
        <p v-if="!library.canSave" class="difference">
          {{ library.checkpointIssue || library.storageError }}
          {{
            visit ? 'Choose Keep exploring to stay in this visit.' : 'Cancel to keep this sky open.'
          }}
        </p>
        <div class="buttons decision">
          <button ref="cancel" @click="library.back()">
            {{ visit ? 'Keep exploring' : 'Cancel' }}
          </button>
          <button class="ui-danger" :disabled="library.busy" @click="library.discard()">
            {{ visit?.discard ?? 'Discard and continue' }}
          </button>
          <button
            v-if="library.canSave"
            class="ui-primary"
            :disabled="library.busy"
            @click="library.saveInstead()"
          >
            {{ visit?.save ?? 'Save and continue' }}
          </button>
        </div>
      </div>
      <form v-else class="editor" @submit.prevent="submit">
        <div v-if="named" class="field">
          <label for="scenario-name">Name</label>
          <input
            id="scenario-name"
            ref="field"
            class="ui-field"
            v-model="library.name"
            autocomplete="off"
            :readonly="library.busy"
            :aria-invalid="invalid"
            :aria-describedby="invalid ? 'name-error' : undefined"
            @input="invalid = false"
          />
          <p v-if="invalid" id="name-error" role="alert">Enter a name.</p>
        </div>
        <template v-if="library.page === 'delete'">
          <p>Remove “{{ library.selected?.name }}” from this browser? This cannot be undone.</p>
          <p v-if="selectedIdentity" class="saved-identity">{{ selectedIdentity }}</p>
          <p v-if="library.hasCheckpoint">This also deletes its private workspace.</p>
          <p v-if="library.selected?.id === library.active?.id">
            The current sky will stay open as an unnamed observation.
          </p>
        </template>
        <label v-if="library.canUpgradeAtmosphere" class="check"
          ><input type="checkbox" v-model="library.upgradeAtmosphere" :disabled="library.busy" />
          Use new atmosphere</label
        >
        <template v-if="library.canUpgradeEclipses">
          <label class="check">
            <input
              type="checkbox"
              v-model="library.upgradeEclipses"
              :disabled="library.busy"
              aria-describedby="eclipse-upgrade-note"
            />
            Use eclipse lighting
          </label>
          <small id="eclipse-upgrade-note"
            >The Moon and its surroundings will dim during lunar eclipses in this copy. The original
            keeps its lighting.</small
          >
        </template>
        <p v-if="library.upgrading" role="status">
          Save a copy of the last saved sky and its opening. Visibility and received peaks may
          change. Your current sky, unsaved changes and private studies stay where they are.
        </p>
        <template v-if="saving && !library.upgrading">
          <p
            v-if="library.page === 'update' && library.updateName && library.diverged"
            class="difference"
          >
            This work uses a different sky configuration. Save changes will replace the settings for
            “{{ library.updateName }}”. Save a copy to keep both skies.
            <label class="check" v-if="!library.replacingOpening || library.keepWorkingOpening">
              <input
                type="checkbox"
                v-model="library.keepWorkingOpening"
                :disabled="library.busy"
              />
              Replace the saved opening with this workspace’s opening
            </label>
            <span v-else>The new opening will also be saved.</span>
          </p>
          <p v-else-if="library.page === 'update' && library.active && !library.error">
            Save changes to “{{ library.active?.name }}” and
            {{ library.replacingOpening ? 'update' : 'keep' }} its opening.
          </p>
          <label v-if="library.page === 'copy' && library.canUseCurrentView" class="check">
            <input type="checkbox" v-model="library.currentView" :disabled="library.busy" />
            Use current time and view
          </label>
          <div v-if="library.opening" class="preview" aria-live="polite">
            <span>Opening</span>
            <strong>{{ openedAt() }}</strong>
            <p>
              {{
                showerName(
                  library.opening.sky.shower.id,
                  library.opening.sky.exploration?.activity === 'seasonal',
                )
              }}
              ·
              {{ landscapes[library.opening.sky.landscapeId].name }}
            </p>
            <p>
              Camera · {{ +library.opening.opening.view.azimuth.toFixed(2) }}° azimuth ·
              {{ +library.opening.opening.view.altitude.toFixed(2) }}° altitude ·
              {{ +library.opening.opening.view.fov.toFixed(2) }}° FOV
            </p>
            <p v-if="library.opening.clouds">Clouds · {{ weatherLabel(library.opening.clouds) }}</p>
            <p v-if="library.opening.aurora">
              {{
                auroraLabel(
                  library.opening.aurora.enabled ? library.opening.aurora.placement.kind : 'off',
                )
              }}
              · Seed {{ library.opening.aurora.seed }}
            </p>
            <p>
              {{ library.opening.opening.autoplay ? 'Plays' : 'Opens paused' }} at
              {{
                (library.page === 'update' && !library.replacingOpening) ||
                (library.page === 'copy' && !library.currentView && !library.replacingOpening)
                  ? 'the saved'
                  : 'this'
              }}
              time and view.
            </p>
          </div>
          <p v-if="library.inspecting">{{ library.inspectionSaveNote }}</p>
          <p v-else-if="library.recent && (library.page === 'create' || library.currentView)">
            Want to watch the meteor again? Rewind a few seconds before saving.
          </p>
        </template>
        <div
          v-if="
            saving &&
            !library.error &&
            library.inspecting &&
            (library.checkpointStatus || library.checkpointIssue)
          "
          class="work-state"
        >
          <template v-if="library.checkpointIssue">
            <p role="alert">{{ library.checkpointIssue }}</p>
            <button
              v-if="library.checkpointAction && library.checkpointAction !== 'Save a copy'"
              :disabled="library.busy"
              @click="retryWork"
              type="button"
            >
              {{ library.canResolve ? 'Resolve conflict' : library.checkpointAction }}
            </button>
          </template>
          <p v-else>{{ library.checkpointStatus }}</p>
        </div>
        <p v-if="library.page !== 'delete'" class="storage-note">
          Stored in this browser.<template v-if="library.page === 'duplicate'">
            Copies the saved version. Edits and private work stay with the original.</template
          >
        </p>
        <div class="buttons">
          <button ref="cancel" type="button" :disabled="library.busy" @click="library.back()">
            Cancel
          </button>
          <button
            v-if="
              library.page === 'update' &&
              library.canSave &&
              (library.inspecting || library.diverged) &&
              !library.conflict
            "
            type="button"
            :class="{ 'ui-primary': library.diverged }"
            :disabled="library.busy"
            @click="library.begin('copy')"
          >
            Save a copy
          </button>
          <button
            type="submit"
            :disabled="library.busy || library.conflict || !!library.error"
            :class="
              library.page === 'delete' || (library.page === 'update' && library.diverged)
                ? 'ui-danger'
                : 'ui-primary'
            "
          >
            {{
              library.busy
                ? 'Working…'
                : library.upgrading
                  ? 'Save a copy'
                  : submitLabels[library.page]
            }}
          </button>
        </div>
      </form>
    </template>
  </div>
</template>

<style scoped>
.library-view {
  --inset: 14px;
  --target: var(--carbon-row);
  --action-height: calc(var(--target) + 22px);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scroll-padding-block: var(--action-height);
  overflow-wrap: anywhere;
  container: library / inline-size;
}
.heading {
  position: sticky;
  top: 0;
  z-index: 3;
}
button,
input.ui-field {
  min-height: var(--target);
}
button:not(.ui-icon, .cw-fold) {
  padding-inline: 10px;
  font-size: 13px;
  font-weight: 550;
}
button svg {
  flex: none;
}
.tools-row,
.buttons,
.name,
.actions,
.row-buttons,
.check,
.saved-title,
.return {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}
.tools-row,
.return,
.saved-title,
.private .name {
  justify-content: space-between;
}
.library-view p {
  margin: 0;
  line-height: 1.4;
}
small,
.row p,
.private p,
.autosave,
.storage-note {
  font-size: 13px;
  line-height: 1.38;
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
strong {
  font-size: 14px;
  font-weight: 570;
}
.list {
  padding: 0 var(--inset);
  min-height: 66px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scroll-padding-block: 6px;
}
.saved-title,
.row {
  padding: 12px 0;
}
.saved-title {
  padding-bottom: 9px;
}
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 9px;
  border-top: 1px solid var(--line);
}
.meta {
  display: flex;
  align-items: center;
  gap: 11px;
}
.meta > div {
  min-width: 0;
  flex: 1;
}
.library-view .saved-identity {
  color: var(--text);
  font-size: var(--size-note);
  font-variant-numeric: tabular-nums;
}
.meta img {
  width: 58px;
  height: 44px;
  object-fit: cover;
  border-radius: 4px;
  flex: none;
}
.name {
  gap: 3px 8px;
}
.name strong {
  min-width: 0;
}
.name span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--secondary);
}
.private,
.autosave {
  padding: 11px;
  border-radius: 4px;
  background: var(--rest);
}
.private {
  margin-top: var(--inset);
}
.row.private {
  border: 0;
  padding: 10px;
}
.row.private .autosave {
  padding: 0;
}
.private > .name {
  margin-bottom: 2px;
}
.return {
  margin-top: 9px;
  padding: 9px 0 4px;
  border-top: 1px solid var(--line);
}
.return > div {
  flex: 1;
  min-width: 0;
}
.resume,
.review-button {
  background: var(--selected);
  color: var(--text);
}
.row-buttons .ui-icon {
  width: var(--carbon-row);
  height: var(--carbon-row);
  background: var(--rest);
}
.row-buttons .ui-icon:enabled:hover {
  background: var(--hover);
}
.actions {
  padding: 7px;
  background: var(--carbon-deep);
  border-radius: 4px;
  gap: 4px;
}
.actions .ui-danger {
  background: transparent;
}
.difference,
.autosave.blocked-autosave strong,
.private .difference,
.autosave .difference {
  color: var(--carbon-warning);
}
.blocked-autosave strong {
  display: flex;
  align-items: center;
  gap: 6px;
}
.tools-row {
  flex: none;
  padding: 9px var(--inset);
  background: var(--carbon-deep);
  border-top: 1px solid var(--line);
}
.tools-row:empty {
  display: none;
}
.tools-row button:last-child {
  margin-left: auto;
  background: transparent;
}
.tools-row button:last-child:hover {
  background: var(--hover);
}
.empty {
  text-align: center;
  padding: 26px 12px;
}
.empty svg {
  display: block;
  margin: 0 auto 9px;
}
.empty p {
  margin-top: 5px;
}
.problem,
.progress,
.editor {
  flex: none;
  padding: var(--inset);
}
.progress,
.problem {
  display: grid;
  gap: 12px;
}
.progress button {
  justify-self: end;
}
.buttons {
  justify-content: flex-end;
}
.buttons > button:first-child:not(:only-child) {
  margin-right: auto;
}
.problem {
  background: #ffb4960a;
}
.editor > p + p,
.editor > .preview + p {
  margin-top: 8px;
}
.work-state {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
}
.work-state p {
  font-size: 13px;
}
[role='alert'],
.unavailable,
.work-state [role='alert'] {
  color: var(--error);
}
.notice {
  padding: 8px var(--inset);
  background: var(--selected);
  flex: none;
}
.editor .buttons {
  margin-top: 14px;
}
.choices button {
  flex: 1 1 136px;
}
.choices button:first-child,
.choices button:last-child {
  flex-basis: 100%;
}
.comparison {
  display: grid;
  gap: 8px;
}
.comparison:not(:empty) {
  margin-bottom: 12px;
}
.comparison .preview {
  margin: 0;
}
.preview.current {
  background: var(--selected);
}
.decision button {
  flex-grow: 1;
}
.field {
  display: grid;
  gap: 5px;
  margin-bottom: 12px;
}
.field label {
  font-weight: 550;
}
.field input {
  font-size: 16px;
  user-select: text;
}
.check {
  min-height: var(--target);
  cursor: pointer;
  flex-wrap: nowrap;
  line-height: 1.4;
}
.check input {
  width: 18px;
  height: 18px;
  margin: 0;
  flex: none;
}
.preview {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  background: var(--rest);
  padding: 12px;
  border-radius: 4px;
  margin: 10px 0;
}
.preview :is(span, p) {
  font-size: 13px;
  color: var(--secondary);
}
.preview strong {
  font-family: var(--mono);
  font-size: 13px;
}
.editor .storage-note {
  margin-top: 10px;
}
form.editor {
  padding-bottom: 0;
}
form.editor .buttons {
  position: sticky;
  bottom: 0;
  margin-inline: calc(-1 * var(--inset));
  padding: 9px var(--inset);
  background: var(--carbon-deep);
  border-top: 1px solid var(--line);
}
@container library (max-width:352px) {
  .tools-row button:not(.ui-icon),
  .row-buttons button:not(.ui-icon),
  .buttons button {
    padding-inline: 6px;
  }
  .row-buttons button svg:not(.ui-icon svg),
  .tools-row button svg {
    display: none;
  }
  .tools-row,
  .row-buttons,
  .buttons {
    gap: 4px;
  }
  .meta img {
    width: 42px;
    height: 36px;
  }
}
@container library (max-width:315px) {
  .tools-row button:not(.ui-icon) {
    font-size: 12px;
    padding-inline: 4px;
  }
  .tools-row button {
    flex: 1 1 90px;
  }
  .private small,
  .private p,
  .row p {
    font-size: 12px;
  }
}
@media (max-height: 455px), (max-width: 420px) {
  .library-view {
    --inset: 10px;
  }
  .tools-row,
  form.editor .buttons {
    padding-block: 5px;
  }
  .row {
    gap: 6px;
    padding: 9px 0;
  }
}
@media (max-height: 455px) {
  .library-view {
    --inset: 8px;
  }
  .comparison:not(:empty) {
    margin-bottom: 6px;
  }
  .editor .buttons {
    margin-top: 7px;
  }
  .tools-row,
  .row-buttons,
  .buttons {
    gap: 4px;
  }
  .tools-row button svg,
  .row-buttons button.open svg {
    display: none;
  }
  button:not(.ui-icon, .cw-fold) {
    padding-inline: 6px;
  }
  .check {
    line-height: 1.28;
  }
  .preview {
    gap: 3px;
    padding: 7px;
  }
}
@media (max-height: 360px) {
  .saved-title {
    padding-block: 5px;
  }
  .meta img {
    display: none;
  }
  .meta strong {
    font-size: 13px;
    line-height: 1.28;
  }
  .name {
    line-height: 1.3;
  }
  .row {
    padding-block: 7px;
  }
  .tools-row button {
    padding: 3px;
  }
}
@media (max-height: 300px) {
  .list {
    flex: none;
    overflow: visible;
  }
  .heading,
  form.editor .buttons {
    position: static;
  }
}
:root[data-short-keyboard] form.editor .buttons {
  position: static;
}
</style>
