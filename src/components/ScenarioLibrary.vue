<script lang="ts">
// The controller defers both the repository and its views until first use.
export { openLibrary, suggestCopyName } from '../persistence'
export { readScenarioFile, reviewSavedSky, encodeScenarioFile } from '../scenarios/file'
export { sharingDraft, sharedScenario } from '../observer/sharedScenario'
export { downloadBlob } from '../observer/download'
</script>

<script setup lang="ts">
import { weatherLabel } from '../observer/observationWeather'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { ArrowLeft, Check, Ellipsis, FileUp, FolderOpen, Save, TriangleAlert } from '@lucide/vue'
import { landscapes } from '../landscapes/registry'
import { revealEditor, trackEditorFocus } from '../observer/keyboardViewport'
import type { LibraryEdit, ScenarioLibraryController } from '../observer/libraryTypes'
import { setupDate } from '../observer/setupDraft'
import type { LibrarySummary, WorkspaceSummary } from '../persistence'
import { unavailableMessage } from '../observer/workspaceFeedback'
import { resolveTime } from '../scenarios'
import { useShower } from '../observer/shower'
import { autosavedAt, resumeLabel, showerName, skyName, workspaceLabel } from './workspaceLabels'
import PanelClose from './PanelClose.vue'
import ScenarioFileReview from './ScenarioFileReview.vue'

const { library } = defineProps<{ library: ScenarioLibraryController }>()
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
function openedAt() {
  if (!library.opening) return ''
  const { sky, opening } = library.opening
  return stamp(resolveTime(sky.epochUtcMs, opening.time))
}
function stamp(utc: number) {
  return (
    setupDate(utc) +
    ' · ' +
    new Date(utc)
      .toISOString()
      .split('T')[1]!
      .replace(/(\.000)?Z$/, '') +
    ' UTC'
  )
}
const shower = useShower()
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
type RowAction = 'more' | 'open' | 'resume' | 'review'
let origin: { id: string; action: RowAction; index: number; offset: number; outer: number } | null =
  null
function choose(
  item: LibraryRow,
  action: LibraryEdit | 'open' | 'resume' | 'discardWork' | 'exportFile' | 'review',
) {
  expanded.value = null
  origin = {
    id: item.key,
    action: action === 'open' || action === 'resume' || action === 'review' ? action : 'more',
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
    else if (action === 'exportFile') library.reviewExport(item.sky)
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
    back.value?.focus()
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
  <div ref="root" class="library-view ui-controls" @keydown.esc="escape">
    <input
      ref="picker"
      hidden
      type="file"
      accept=".json,application/json"
      aria-label="Scenario file"
      @change="picked"
    />
    <div class="heading">
      <button
        ref="back"
        v-if="library.page === 'list'"
        type="button"
        class="back"
        aria-label="Back to Explore"
        :disabled="library.busy && !library.preparing"
        @click="library.back()"
      >
        <ArrowLeft :size="16" aria-hidden="true" /> Explore
      </button>
      <h2 id="scenario-library-title">
        {{
          library.page === 'update' && !library.inspecting ? 'Save changes' : titles[library.page]
        }}
      </h2>
      <PanelClose
        label="Close library"
        :disabled="library.busy && !library.preparing"
        @click="library.close()"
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
      <strong v-if="library.selectedWork">{{ skyName(library.selectedWork) }}</strong>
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
        <div class="tools-row">
          <p>
            <template v-if="library.count !== null"
              >{{ library.count }} {{ library.count === 1 ? 'scenario' : 'scenarios' }} · </template
            >Stored in this browser
          </p>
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
            <p>Save a sky to revisit its time, view and conditions.</p>
          </div>
          <div
            v-for="item in rows"
            :key="item.key"
            class="row"
            role="group"
            :aria-label="item.name"
          >
            <div class="meta">
              <div class="name">
                <strong>{{ item.name }}</strong>
                <span v-if="item.sky && library.active?.id === item.sky.id"
                  ><Check :size="14" aria-hidden="true" />Current</span
                >
              </div>
              <template v-if="item.sky">
                <p>
                  {{ showerName(item.sky.showerId) }} · {{ landscapes[item.sky.landscapeId].name }}
                </p>
                <p>Opening · {{ stamp(item.sky.openingUtcMs) }}</p>
                <p v-if="!item.sky.atmosphere">Original atmosphere</p>
                <p v-if="contents(item.sky, item.work)">
                  Saved sky · {{ contents(item.sky, item.work) }}
                </p>
              </template>
              <template v-else-if="item.work">
                <p>
                  {{ showerName(item.work.showerId) }} ·
                  {{ landscapes[item.work.landscapeId].name }}
                </p>
                <p>Sky · {{ stamp(item.work.utcMs) }}</p>
              </template>
              <div v-if="item.problem" class="autosave blocked-autosave">
                <strong
                  ><TriangleAlert :size="15" aria-hidden="true" /> Autosave unavailable</strong
                >
                <p>{{ item.problem.message }}</p>
                <p v-if="item.sky">You can still open the saved sky.</p>
              </div>
              <div v-else-if="item.work" class="autosave">
                <span>
                  {{ workspaceLabel[item.work.kind] }}
                  <template v-if="library.isCurrent(item.work)"> · Current work</template>
                  <template v-else-if="library.isParked(item.work)">
                    · Leave example to return</template
                  >
                </span>
                <p>{{ autosavedAt(item.work) }}</p>
                <p v-if="contents(item.work, item.sky)">
                  Working sky · {{ contents(item.work, item.sky) }}
                </p>
                <p v-if="item.work.diverged" class="difference">
                  Different sky configuration · {{ showerName(item.work.showerId) }} ·
                  {{ landscapes[item.work.landscapeId].name }}
                </p>
              </div>
            </div>
            <div class="row-buttons">
              <button
                v-if="item.sky"
                class="open"
                :data-open="item.key"
                :aria-description="item.name + ' · Opening · ' + stamp(item.sky.openingUtcMs)"
                :disabled="library.demo || library.busy"
                @click="choose(item, 'open')"
              >
                {{ item.sky.id === library.active?.id ? 'Reopen' : 'Open' }}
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
                v-if="item.work && !library.isCurrent(item.work) && !library.isParked(item.work)"
                class="resume"
                :data-resume="item.key"
                :aria-label="resumeLabel(item.work)"
                :aria-description="resumeHint(item.work)"
                :disabled="library.demo || library.busy || library.workBusy"
                @click="choose(item, 'resume')"
              >
                Resume
              </button>
            </div>
            <button
              v-if="item.sky || item.work"
              class="ui-icon"
              :data-more="item.key"
              :aria-label="'More actions for ' + item.name"
              :aria-expanded="expanded === item.key"
              :disabled="library.busy"
              @click="toggle(item)"
            >
              <Ellipsis :size="18" aria-hidden="true" />
            </button>
            <div v-if="expanded === item.key" class="actions">
              <template v-if="item.sky">
                <button @click="choose(item, 'rename')">Rename</button>
                <button @click="choose(item, 'duplicate')">Duplicate</button>
                <button @click="choose(item, 'exportFile')">Export saved sky</button>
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
          <p v-for="(problem, i) in problems" :key="'work-' + i" class="unavailable">
            Autosave unavailable. {{ problem.message }}
          </p>
          <p v-for="(problem, i) in library.problems" :key="i" class="unavailable">
            Unavailable scenario · {{ problem.message }}
          </p>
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
              <strong>{{ library.unavailable.name ?? 'Unnamed sky' }}</strong>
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
            <p v-else>The current sky and all named scenarios stay unchanged.</p>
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
              <strong>{{ skyName(library.selectedWork) }}</strong>
              <p>
                {{ workspaceLabel[library.selectedWork.kind] }} ·
                {{ showerName(library.selectedWork.showerId) }}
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
              Remove this autosave, including any study settings and unfinished fields?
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
              {{ library.page === 'discardWork' ? 'Discard work' : 'Replace previous work' }}
            </button>
          </div>
        </template>
      </div>
      <div v-else-if="library.page === 'resumeWork'" class="editor">
        <p v-if="library.selectedWork">
          Unable to resume {{ skyName(library.selectedWork) }}. Your current sky is still open.
        </p>
      </div>
      <div v-else-if="library.page === 'guard'" class="editor">
        <p>{{ library.warning }}</p>
        <p v-if="!library.canSave" class="difference">
          {{ library.checkpointIssue || library.storageError }} Cancel to keep this sky open.
        </p>
        <div class="buttons decision">
          <button ref="cancel" @click="library.back()">Cancel</button>
          <button class="ui-danger" :disabled="library.busy" @click="library.discard()">
            Discard and continue
          </button>
          <button
            v-if="library.canSave"
            class="ui-primary"
            :disabled="library.busy"
            @click="library.saveInstead()"
          >
            Save and continue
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
          <p v-if="invalid" id="name-error" role="alert">Enter a scenario name.</p>
        </div>
        <template v-if="library.page === 'delete'">
          <p>Remove “{{ library.selected?.name }}” from this browser? This cannot be undone.</p>
          <p v-if="library.hasCheckpoint">This also deletes its private workspace.</p>
          <p v-if="library.selected?.id === library.active?.id">
            The current sky will stay open as an unnamed observation.
          </p>
        </template>
        <template v-if="library.canUpgradeAtmosphere">
          <label class="check"
            ><input type="checkbox" v-model="library.upgradeAtmosphere" :disabled="library.busy" />
            Use new atmosphere</label
          >
          <p v-if="library.upgradeAtmosphere" role="status">
            Save a copy of the last saved sky and its opening. Visibility and received peaks may
            change. Your current sky, unsaved changes and private studies stay where they are.
          </p>
        </template>
        <template v-if="saving && !(library.canUpgradeAtmosphere && library.upgradeAtmosphere)">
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
              {{ showerName(library.opening.sky.shower.id) }} ·
              {{ landscapes[library.opening.sky.landscapeId].name }}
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
          <p v-if="library.inspecting">
            Save the underlying sky. Your experiment stays open in this tab.
          </p>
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
        <p v-if="library.page !== 'delete'" class="storage-note">Stored in this browser.</p>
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
                : library.canUpgradeAtmosphere && library.upgradeAtmosphere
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
  --inset: var(--space-5);
  display: flex;
  flex-direction: column;
  max-height: calc(var(--dialog-limit) - 2px);
  overflow: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  text-align: left;
}
button,
input.ui-field {
  min-height: var(--target);
}
button:not(.ui-icon) {
  padding-inline: var(--space-3);
}
button svg {
  flex: none;
}
button.ui-icon {
  width: var(--target);
}
.heading,
.tools-row,
.buttons,
.name,
.actions,
.row-buttons,
.check {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
.heading {
  flex: none;
  flex-wrap: nowrap;
  justify-content: space-between;
  padding: var(--space-2) var(--space-2) var(--space-2) var(--inset);
  border-bottom: 1px solid var(--line);
}
.heading h2 {
  padding: 0;
  margin: 0;
}
.heading:has(.back) {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
}
.heading .ui-icon {
  justify-self: end;
}
.heading .back {
  justify-self: start;
  text-align: center;
  margin-left: calc(-1 * var(--space-3));
  background: transparent;
  color: var(--mint);
}
.tools-row {
  flex: none;
  justify-content: space-between;
  padding: var(--space-2) var(--inset);
}
.tools-row button {
  color: var(--mint);
}
/* On a short screen scroll the library as a whole. Two independently
   scrolling areas would leave only a sliver of the scenario actions. */
@media (max-height: 450px) {
  .library-view:has(.tools-row) .list {
    flex: none;
    overflow: visible;
  }
}
@media (min-width: 451px) and (max-width: 640px) {
  .tools-row p {
    flex-basis: 100%;
  }
}
.tools-row p,
.row p,
.storage-note {
  font-size: var(--size-note);
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.tools-row p {
  margin-inline-end: auto;
}
.list {
  min-height: var(--target);
  overflow-y: auto;
  scrollbar-width: thin;
  padding: 0 var(--inset) var(--space-3);
}
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--space-2);
  padding-block: var(--space-3);
  border-top: 1px solid var(--line);
}
.meta {
  min-width: 0;
}
.autosave {
  margin-top: var(--space-2);
  padding-inline-start: var(--space-2);
  border-inline-start: 2px solid var(--selection-line);
  color: var(--mint);
  font-size: var(--size-note);
}
.difference,
.blocked-autosave,
.review-button {
  color: var(--action-hover);
}
.blocked-autosave {
  border-inline-start-color: var(--action);
}
.blocked-autosave strong {
  display: flex;
  gap: var(--space-1);
  align-items: center;
  font-size: var(--size-body);
}
.blocked-autosave p:last-child {
  color: var(--text);
}
.recovery-review p {
  margin: 0;
}
.recovery-review p + p {
  margin-block-start: var(--space-2);
}
.recovery-review .buttons {
  justify-content: start;
}
.recovery-review .ui-danger {
  margin-inline-start: auto;
}
@media (max-width: 520px) {
  .recovery-review .buttons button {
    width: 100%;
  }
}
.name {
  gap: var(--space-1) var(--space-2);
  margin-bottom: var(--space-1);
}
strong {
  font-size: var(--size-section);
  font-weight: 550;
}
.name span {
  display: inline-flex;
  gap: var(--space-1);
  align-items: center;
  color: var(--mint);
  font-size: var(--size-note);
}
.open,
.resume {
  color: var(--action-hover);
  border-color: var(--line-strong);
  min-width: 80px;
}
.resume {
  color: var(--mint);
  background: var(--selected);
  border-color: var(--selection-line);
}
.actions,
.buttons {
  justify-content: end;
}
.actions {
  grid-column: 1/-1;
  gap: var(--space-1);
}
.actions button {
  border-color: var(--line);
}
.actions .ui-danger {
  background: transparent;
}
.actions button:last-child:not(:only-child) {
  margin-inline-start: var(--space-2);
}
.empty {
  text-align: center;
  border-top: 1px solid var(--line);
  padding: var(--space-8) 0;
}
.empty svg {
  display: block;
  color: var(--mint);
  margin: 0 auto var(--space-3);
}
.empty p {
  margin-top: var(--space-1);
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
  gap: var(--space-3);
}
.progress button {
  justify-self: end;
}
.problem {
  background: #ffb4960a;
}
.work-state {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  margin-block-start: var(--space-2);
}
.work-state p {
  font-size: var(--size-note);
  color: var(--mint);
}
.work-state [role='alert'] {
  color: var(--error);
}
[role='alert'],
.unavailable {
  color: var(--error);
}
.notice {
  padding: var(--space-2) var(--inset);
  color: var(--mint);
  background: var(--selected);
}
.editor .buttons {
  margin-top: var(--space-4);
}
.choices button {
  flex: 1 1 140px;
}
.choices button:first-child,
.choices button:last-child {
  flex-basis: 100%;
}
.comparison {
  display: grid;
  gap: var(--space-2);
}
.comparison:not(:empty) {
  margin-bottom: var(--space-3);
}
.comparison .preview {
  margin: 0;
}
.preview.current {
  background: var(--rest);
}
.preview.current span {
  color: var(--action-hover);
}
.decision button {
  flex-grow: 1;
}
.field {
  display: grid;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}
.field label {
  font-weight: 500;
}
.field input {
  font-size: 16px;
  user-select: text;
}
.check {
  min-height: var(--target);
  cursor: pointer;
}
.check input {
  width: 18px;
  height: 18px;
  margin: 0;
}
.preview {
  display: grid;
  gap: var(--space-1);
  background: var(--selected);
  border-radius: var(--radius-control);
  padding: var(--space-3) var(--space-4);
  margin-bottom: var(--space-3);
}
.preview span {
  font-size: var(--size-note);
  color: var(--mint);
}
.preview strong {
  font-variant-numeric: tabular-nums;
}
.preview p {
  margin: 0;
  font-size: var(--size-note);
}
.editor .storage-note {
  margin-block-start: var(--space-3);
}
/* Leave a short input and the actions together when the keyboard pans the
   viewport. Longer explanations can scroll above the action row. */
@media (max-height: 450px) {
  .library-view:has(.recovery-review) {
    scroll-padding-block-end: 0;
  }
  .recovery-review .preview {
    margin-bottom: var(--space-2);
    padding-block: var(--space-2);
  }
  .recovery-review p + p {
    margin-block-start: var(--space-1);
  }
  .recovery-review .buttons {
    margin-top: var(--space-2);
  }
  .library-view {
    scroll-padding-block-end: calc(var(--target) + var(--space-4));
  }
  form.editor,
  .review:not(:has(.choices)) {
    padding-bottom: 0;
  }
  form.editor .buttons,
  .review:not(:has(.choices)) .buttons {
    position: sticky;
    bottom: 0;
    padding-block: var(--space-2);
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
}
@media (max-height: 450px) and (min-width: 520px) {
  .comparison:has(.current) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  form.editor:has(.field):has(.preview) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap: var(--space-3);
  }
  form.editor > .preview {
    grid-area: 1 / 2 / span 3 / 3;
    padding: var(--space-2) var(--space-3);
  }
  .editor .buttons {
    grid-column: 1/-1;
    margin-top: var(--space-2);
  }
  .editor .storage-note {
    margin-block-start: 0;
  }
}
@media (max-width: 520px), (max-height: 450px) {
  .library-view {
    --inset: var(--space-3);
  }
  .heading {
    padding-block: var(--space-1);
  }
  .row {
    gap: var(--space-1);
  }
}
@media (max-width: 450px) {
  .row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .row .ui-icon {
    grid-column: 2;
    grid-row: 1;
    align-self: start;
  }
  .row-buttons {
    grid-column: 1/-1;
    justify-self: start;
    margin-top: var(--space-1);
  }
  .row-buttons:empty {
    display: none;
  }
  .row-buttons button {
    min-width: 88px;
  }
  .actions button {
    flex: 1 1 auto;
  }
  .actions button:last-child:not(:only-child) {
    margin-inline-start: 0;
  }
  .tools-row p {
    flex-basis: 100%;
  }
  .tools-row button {
    flex: 1 1 130px;
    padding-inline: var(--space-2);
  }
}
@media (max-width: 360px) {
  .heading .back {
    padding-inline: var(--space-2);
    margin-left: calc(-1 * var(--space-2));
  }
  .heading .back svg {
    display: none;
  }
}
</style>
