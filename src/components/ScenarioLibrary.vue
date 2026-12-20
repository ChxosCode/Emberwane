<script lang="ts">
// The controller defers both the repository and its views until first use.
export { openLibrary, suggestCopyName } from '../persistence'
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { ArrowLeft, Check, Ellipsis, FolderOpen, Save } from '@lucide/vue'
import { landscapes } from '../landscapes/registry'
import { revealEditor, trackEditorFocus } from '../observer/keyboardViewport'
import type { LibraryEdit, ScenarioLibraryController } from '../observer/libraryTypes'
import { setupDate } from '../observer/setupDraft'
import type { LibrarySummary } from '../persistence'
import { resolveTime } from '../scenarios'
import { showerRegistry } from '../simulation/showers'
import PanelClose from './PanelClose.vue'

const { library } = defineProps<{ library: ScenarioLibraryController }>()
const titles = {
  list: 'My scenarios',
  create: 'Save scenario',
  copy: 'Save a copy',
  update: 'Save underlying sky',
  rename: 'Rename scenario',
  duplicate: 'Duplicate scenario',
  delete: 'Delete scenario?',
  guard: 'Unsaved sky',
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
  return setupDate(utc) + ' · ' + new Date(utc).toISOString().slice(11, 19) + ' UTC'
}
function shower(id: string) {
  return showerRegistry.list.find((s) => s.id === id)?.name ?? id
}

const root = useTemplateRef('root')
const list = useTemplateRef('list')
const field = useTemplateRef('field')
const cancel = useTemplateRef('cancel')
const stop = useTemplateRef('stop')
const back = useTemplateRef('back')
const invalid = ref(false)
const expanded = ref<string | null>(null)
const actions = ['rename', 'duplicate', 'delete'] as const

// Recheck the field when the software keyboard changes the dialog height.
// scroll-padding leaves the space occupied by the compact action row.
watch(root, (panel, _, onCleanup) => {
  if (!panel) return
  onCleanup(
    trackEditorFocus(panel, () => {
      if (field.value && document.activeElement === field.value) revealEditor(field.value)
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
let origin: { id: string; action: 'more' | 'open'; index: number; offset: number } | null = null
function choose(item: LibrarySummary, action: LibraryEdit | 'open') {
  expanded.value = null
  origin = {
    id: item.id,
    action: action === 'open' ? 'open' : 'more',
    index: library.items.indexOf(item),
    offset: list.value?.scrollTop ?? 0,
  }
  if (action === 'open') library.open(item)
  else library.edit(action, item)
}
function rowButton(id: string, action: 'more' | 'open') {
  return Array.from(
    list.value?.querySelectorAll<HTMLButtonElement>('[data-' + action + ']') ?? [],
  ).find((button) => button.dataset[action] === id)
}
function toggle(item: LibrarySummary) {
  expanded.value = expanded.value === item.id ? null : item.id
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
async function focusPage() {
  await nextTick()
  if (!root.value?.closest('dialog[open]')) return
  if (library.preparing) stop.value?.focus()
  else if (library.error) root.value.querySelector<HTMLButtonElement>('.problem button')?.focus()
  else if (library.busy) return
  else if (library.page === 'list') {
    if (origin && list.value) {
      list.value.scrollTop = origin.offset
      const fallback = library.items[Math.min(origin.index, library.items.length - 1)]
      const focus =
        rowButton(origin.id, origin.action) ?? (fallback && rowButton(fallback.id, 'more'))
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
      <h2 id="scenario-library-title">{{ titles[library.page] }}</h2>
      <PanelClose
        label="Close library"
        :disabled="library.busy && !library.preparing"
        @click="library.close()"
      />
    </div>
    <div v-if="library.preparing" class="progress">
      <p role="status">Preparing the opening sky…</p>
      <button ref="stop" @click="library.back()">Cancel</button>
    </div>
    <template v-else>
      <div v-if="library.error" class="problem">
        <p role="alert">{{ library.error }}</p>
        <div class="buttons">
          <template v-if="library.conflict">
            <button @click="library.conflictCopy()">Save a copy</button>
            <button v-if="library.canReload" @click="library.reload()">Reload</button>
          </template>
          <button v-else @click="library.retry()">Retry</button>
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
            v-if="!library.demo && !library.conflict"
            :disabled="library.busy"
            @click="library.begin(library.active ? 'copy' : 'create')"
          >
            <Save :size="16" aria-hidden="true" />
            {{ library.active ? 'Save a copy' : 'Save current sky' }}
          </button>
        </div>
        <div ref="list" class="list">
          <p v-if="library.demo">Start an astronomical observation to open or save a sky.</p>
          <p v-if="library.busy" role="status">Loading scenarios…</p>
          <div
            v-else-if="!library.items.length && !library.error && !library.problems.length"
            class="empty"
          >
            <FolderOpen :size="30" aria-hidden="true" />
            <strong>No saved scenarios yet</strong>
            <p>Save a sky to revisit its time, view and conditions.</p>
          </div>
          <div
            v-for="item in library.items"
            :key="item.id"
            class="row"
            role="group"
            :aria-label="item.name"
          >
            <div class="meta">
              <div class="name">
                <strong>{{ item.name }}</strong>
                <span v-if="library.active?.id === item.id"
                  ><Check :size="14" aria-hidden="true" />Current</span
                >
              </div>
              <p>{{ shower(item.showerId) }} · {{ landscapes[item.landscapeId].name }}</p>
              <p>{{ stamp(item.openingUtcMs) }}</p>
            </div>
            <button
              class="open"
              :data-open="item.id"
              :aria-description="item.name + ' · ' + stamp(item.openingUtcMs)"
              :disabled="library.demo || library.busy"
              @click="choose(item, 'open')"
            >
              {{ item.id === library.active?.id ? 'Reopen' : 'Open' }}
            </button>
            <button
              class="ui-icon"
              :data-more="item.id"
              :aria-label="'More actions for ' + item.name"
              :aria-expanded="expanded === item.id"
              :disabled="library.busy"
              @click="toggle(item)"
            >
              <Ellipsis :size="18" aria-hidden="true" />
            </button>
            <div v-if="expanded === item.id" class="actions">
              <button
                v-for="action in actions"
                :key="action"
                :class="{ 'ui-danger': action === 'delete' }"
                @click="choose(item, action)"
              >
                {{ submitLabels[action] }}
              </button>
            </div>
          </div>
          <p v-for="(problem, i) in library.problems" :key="i" class="unavailable">
            Unavailable scenario · {{ problem.message }}
          </p>
        </div>
      </template>
      <div v-else-if="library.page === 'guard'" class="editor">
        <p>{{ library.warning }}</p>
        <div class="buttons decision">
          <button ref="cancel" @click="library.back()">Cancel</button>
          <button class="ui-danger" :disabled="library.busy" @click="library.discard()">
            Discard and continue
          </button>
          <button class="ui-primary" :disabled="library.busy" @click="library.saveInstead()">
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
        <template v-if="saving">
          <p v-if="library.page === 'update' && library.active && !library.error">
            Save changes to “{{ library.active?.name }}” and keep its opening.
          </p>
          <label v-if="library.page === 'copy'" class="check">
            <input type="checkbox" v-model="library.currentView" :disabled="library.busy" />
            Use current time and view
          </label>
          <div v-if="library.opening" class="preview" aria-live="polite">
            <span>Opening</span>
            <strong>{{ openedAt() }}</strong>
            <p>
              {{ shower(library.opening.sky.shower.id) }} ·
              {{ landscapes[library.opening.sky.landscapeId].name }}
            </p>
            <p>
              {{ library.opening.opening.autoplay ? 'Plays' : 'Opens paused' }} at
              {{ library.page === 'create' || library.currentView ? 'this' : 'the saved' }} time and
              view.
            </p>
          </div>
          <p v-if="library.inspecting">
            Saves the underlying sky. Your experiment stays in this tab and will be lost on reload.
          </p>
          <p v-else-if="library.recent && (library.page === 'create' || library.currentView)">
            Want to watch the meteor again? Rewind a few seconds before saving.
          </p>
        </template>
        <p v-if="library.page !== 'delete'" class="storage-note">Stored in this browser.</p>
        <div class="buttons">
          <button ref="cancel" type="button" :disabled="library.busy" @click="library.back()">
            Cancel
          </button>
          <button
            v-if="library.page === 'update' && library.inspecting && !library.conflict"
            type="button"
            :disabled="library.busy"
            @click="library.begin('copy')"
          >
            Save a copy
          </button>
          <button
            type="submit"
            :disabled="library.busy || library.conflict || !!library.error"
            :class="library.page === 'delete' ? 'ui-danger' : 'ui-primary'"
          >
            {{ library.busy ? 'Working…' : submitLabels[library.page] }}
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
.tools-row p,
.row p,
.storage-note {
  font-size: var(--size-note);
  margin: 0;
  font-variant-numeric: tabular-nums;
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
.open {
  color: var(--action-hover);
  border-color: var(--line-strong);
  min-width: 80px;
}
.actions,
.buttons {
  justify-content: end;
}
.actions {
  grid-column: 1/-1;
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
.problem {
  background: #ffb4960a;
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
  .library-view {
    scroll-padding-block-end: calc(var(--target) + var(--space-4));
  }
  form.editor {
    padding-bottom: 0;
  }
  form.editor .buttons {
    position: sticky;
    bottom: 0;
    padding-block: var(--space-2);
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
}
@media (max-height: 450px) and (min-width: 520px) {
  form.editor:has(.field):has(.preview) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap: var(--space-3);
  }
  .editor .preview {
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
  .open {
    justify-self: start;
    min-width: 88px;
    margin-top: var(--space-1);
  }
  .actions button {
    flex: 1;
  }
  .tools-row button {
    width: 100%;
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
