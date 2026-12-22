<script setup lang="ts">
import { inject } from 'vue'
import { meteorActionsKey } from '../observer/meteorActions'
import { useShower } from '../observer/shower'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowRight,
  Compass,
  NotebookText,
  ChartScatter,
  Crosshair,
  Flame,
  FolderOpen,
  Galaxy,
  History,
  LogOut,
  Orbit,
  Save,
  Telescope,
  Wind,
  Mountain,
  MoonStar,
  Star,
  Sparkles,
  Split,
  Waves,
} from '@lucide/vue'
import { examples, type ExampleId, type ExampleStatus } from '../observer/examples'
import type { CalculationPhase } from '../observer/calculationTiming'
import type { LibraryAction, ScenarioLibraryController } from '../observer/libraryTypes'
import PanelClose from './PanelClose.vue'
import { autosavedAt, resumeLabel, showerName, skyName, workspaceLabel } from './workspaceLabels'

const author = inject(meteorActionsKey)!
const props = defineProps<{
  library: ScenarioLibraryController
  inspecting: boolean
  map: boolean
  example: ExampleId | null
  origin: string
  physicsPhase: CalculationPhase
  skyPhase: CalculationPhase
  status: ExampleStatus
  error: string
  flights: boolean
}>()
const emit = defineEmits<{
  open: []
  close: []
  launch: [id: ExampleId, accept: () => void]
  settings: []
  aurora: []
  compose: []
  leave: [accept: () => void]
  retry: []
  restart: [which: 'physics' | 'sky']
}>()
const chooser = ref<HTMLDialogElement | null>(null)
const progress = ref<HTMLDialogElement | null>(null)
const stalled = computed(() =>
  props.physicsPhase === 'stalled' ? 'physics' : props.skyPhase === 'stalled' ? 'sky' : null,
)
const slow = computed(() => props.physicsPhase === 'slow' || props.skyPhase === 'slow')
const icons = {
  watch: Telescope,
  watchPerseids: Telescope,
  moonlit: MoonStar,
  winter: Waves,
  sky: Star,
  galaxy: Galaxy,
  demo: Sparkles,
  custom: Orbit,
  inspect: Crosshair,
  inspectPerseid: Crosshair,
  fireball: Flame,
  train: Wind,
  landscapes: Mountain,
  split: Split,
  erosion: ChartScatter,
}
const groups = [
  { title: '', ids: ['watch', 'watchPerseids', 'custom'] },
  { title: 'Explore the sky', ids: ['winter', 'moonlit', 'sky', 'galaxy', 'demo'] },
  { title: 'Investigate meteors', ids: ['inspect', 'inspectPerseid', 'fireball', 'train'] },
  { title: 'Compare', ids: ['landscapes', 'split', 'erosion'] },
] as const
type Choice = ExampleId | 'custom'
function label(id: Choice) {
  if (id === 'custom') return 'Custom observation'
  return (props.example === id ? 'Restart ' : '') + examples[id].label
}
function description(id: Choice) {
  if (id === 'custom')
    return props.example && props.map
      ? 'Open observation settings for this example.'
      : 'Choose a shower, place, time and conditions.'
  const { action, description } = examples[id]
  const plays =
    action === 'composition' || action === 'watch' || action === 'sky' || action === 'demo'
  return (plays ? 'Plays · ' : 'Paused · ') + description
}
const shower = useShower()
const mode = computed(() =>
  !props.map ? 'Demo shower' : props.flights ? shower.value.name : 'Sky map',
)
const options = ref<HTMLElement | null>(null)
const standalone = ref<HTMLDialogElement | null>(null)
const listing = ref<HTMLButtonElement | null>(null)
const fallback = ref<HTMLElement | null>(null)
const inside = computed(() => props.library.host === 'explore')
const recent = computed(() => {
  const { library } = props
  const work = library.recentWork
  if (
    !work ||
    library.demo ||
    library.canResolve ||
    library.isCurrent(work) ||
    library.isParked(work)
  )
    return null
  return work
})
let restore: (() => void) | null = null

// Keep the original choices mounted under the library. The outer scroll
// area is used only when a very short viewport also needs to scroll the note.
function visit(event: MouseEvent, action: LibraryAction | (() => void)) {
  const button = event.currentTarget
  const group = options.value
  const parent = group?.parentElement
  if (!(button instanceof HTMLButtonElement) || !group || !parent) return
  const top = group.scrollTop
  const outer = parent.scrollTop
  restore = () => {
    parent.scrollTop = outer
    group.scrollTop = top
    const target = button.isConnected ? button : listing.value
    target?.focus({ preventScroll: true })
  }
  if (typeof action === 'function') action()
  else props.library.begin(action)
}
function resume(event: MouseEvent) {
  const work = recent.value
  if (work) visit(event, () => props.library.resume(work))
}
async function retryWork() {
  const origin = document.activeElement
  await props.library.retryWork()
  await nextTick()
  // The retry control can disappear well after the first render.
  if (
    chooser.value?.open &&
    !inside.value &&
    !origin?.isConnected &&
    (document.activeElement === document.body || document.activeElement === chooser.value)
  )
    listing.value?.focus()
}
// Discovery can finish after the visitor has moved down the options. Keep the
// first choice still relative to the viewport, including when using Tab.
watch([recent, () => props.library.checkpointIssue], async () => {
  const group = options.value
  if (!group || !chooser.value?.open || inside.value) return
  const anchor = group.querySelector('.options')
  if (!anchor || (!group.scrollTop && !group.querySelector('.options :is(:focus,:hover)'))) return
  const top = anchor.getBoundingClientRect().top
  await nextTick()
  if (!inside.value && chooser.value?.open)
    group.scrollTop += anchor.getBoundingClientRect().top - top
})
watch(
  () => props.library.host,
  async (host, previous) => {
    if (host === 'standalone') standalone.value?.showModal()
    else standalone.value?.close()
    if (previous === 'explore' && !host) {
      await nextTick()
      if (chooser.value?.open) restore?.()
      restore = null
    }
  },
  { flush: 'post' },
)
watch(fallback, (panel) => panel?.querySelector('button')?.focus(), { flush: 'post' })
watch(
  () => props.library.closeSignal,
  () => close(),
)
let holding = false
function show() {
  if (!chooser.value || chooser.value.open) return
  chooser.value.showModal()
  holding = true
  emit('open')
  options.value?.scrollTo(0, 0)
  options.value?.parentElement?.scrollTo(0, 0)
}
function release() {
  if (!holding) return
  holding = false
  emit('close')
}
function close() {
  if (!chooser.value?.open) return
  chooser.value.close()
  // Let the destination take its own hold or bookmark the displayed instant
  // before resuming playback. A delayed close event may follow a reopen.
  queueMicrotask(() => {
    if (!chooser.value?.open) release()
  })
}
function authoredMeteors() {
  close()
  author.list()
}
function openComposer() {
  close()
  emit('compose')
}
function openAurora() {
  close()
  emit('aurora')
}
function choose(event: MouseEvent, id: Choice | 'leave') {
  if (id === 'custom') {
    close()
    emit('settings')
    return
  }
  // Keep Explore open beneath any confirmation. Native dialog cancellation
  // then restores the initiating choice, even on touch devices.
  if (event.currentTarget instanceof HTMLButtonElement)
    event.currentTarget.focus({ preventScroll: true })
  if (id === 'leave') emit('leave', close)
  else emit('launch', id, close)
}
onBeforeUnmount(release)
watch(
  () => props.status,
  (status) => {
    if (status === 'loading' || status === 'failed') {
      if (!progress.value?.open) progress.value?.showModal()
    } else progress.value?.close()
  },
  { flush: 'post' },
)
</script>
<template>
  <div class="explore">
    <button
      v-if="!inspecting"
      type="button"
      aria-label="Explore"
      aria-describedby="sky-mode"
      aria-haspopup="dialog"
      class="launch glass"
      :class="{ visiting: example }"
      @click="show"
    >
      <span class="mode" id="sky-mode">
        <span :title="mode">{{ mode }}</span>
        <span v-if="example" class="example">Example</span>
      </span>
      <span class="action"><Compass :size="17" aria-hidden="true" /> Explore</span>
    </button>
    <dialog
      ref="chooser"
      class="chooser"
      :class="{ library: inside, catalog: inside && library.page === 'list' }"
      :aria-label="inside ? undefined : 'Explore the sky'"
      :aria-labelledby="inside ? 'scenario-library-title' : undefined"
      :aria-describedby="inside ? undefined : 'visit-note'"
      @click.self="inside ? library.back() : close()"
      @cancel.prevent="inside ? library.back() : close()"
      @close="!chooser?.open && release()"
    >
      <div v-show="!inside" class="heading">
        <div>
          <h2>Explore</h2>
          <p v-if="example" class="current">{{ examples[example].label }}</p>
        </div>
        <button
          v-if="example"
          class="leave ui-button"
          aria-describedby="visit-note"
          @click="choose($event, 'leave')"
        >
          <LogOut :size="16" aria-hidden="true" />Leave example
        </button>
        <PanelClose label="Close Explore" autofocus @click="close()" />
      </div>
      <div v-show="!inside" class="destinations">
        <p id="visit-note">
          <template v-if="example">Leave to restore {{ origin }}</template>
          <template v-else
            >Examples are temporary. Leave an example to return to your sky and work in this
            tab.</template
          >
        </p>
        <div ref="options" class="groups">
          <div class="personal" role="group" aria-label="Your sky">
            <div class="identity">
              <strong>{{ library.active?.name ?? library.importedTitle ?? 'Your sky' }}</strong>
              <span v-if="library.active">
                {{ library.dirty ? 'Unsaved changes' : 'Sky saved in this browser' }}
                <template v-if="library.diverged"> · Different sky configuration</template>
              </span>
              <span v-else-if="library.importedTitle"
                >Opened from file ·
                {{ library.dirty ? 'Unsaved changes' : 'Not in your library' }}</span
              >
              <span v-else-if="library.demo">Start an observation to save a sky.</span>
              <span v-if="library.checkpointStatus && !library.checkpointIssue" class="work-status">
                {{ library.checkpointStatus }}
              </span>
            </div>
            <div class="personal-actions">
              <button
                v-if="map && !inspecting"
                class="ui-button"
                aria-haspopup="dialog"
                aria-description="Compose the sky, set an opening and preview sharing."
                @click="openComposer"
              >
                <NotebookText :size="16" aria-hidden="true" />Scenario
              </button>
              <button
                v-if="map && !inspecting"
                class="ui-button"
                aria-description="Adjust the aurora in this sky."
                @click="openAurora"
              >
                <Waves :size="16" aria-hidden="true" /> Aurora
              </button>
              <button
                v-if="author.events.value.length || author.state.undo"
                class="ui-button"
                aria-label="Authored meteors"
                aria-haspopup="dialog"
                @click="authoredMeteors"
              >
                <Sparkles :size="16" aria-hidden="true" /> Authored meteors
                <span>{{ author.events.value.length }}</span>
              </button>
              <button
                v-if="library.canSave && !library.active && !library.importedTitle"
                class="ui-button"
                :disabled="library.demo"
                aria-description="Save the observation and opening view in this browser."
                @click="visit($event, 'create')"
              >
                <Save :size="16" aria-hidden="true" />Save current sky
              </button>
              <template v-else-if="library.canSave">
                <button
                  v-if="library.active && library.dirty && !library.diverged"
                  class="ui-primary"
                  aria-description="Save deliberate changes to this scenario."
                  @click="visit($event, 'update')"
                >
                  Save changes
                </button>
                <button
                  :class="library.diverged ? 'ui-primary' : 'ui-button'"
                  aria-description="Make an independent copy of the current sky."
                  @click="visit($event, 'copy')"
                >
                  Save a copy
                </button>
                <button
                  v-if="library.active && library.dirty && library.diverged"
                  class="ui-button"
                  aria-description="Review the changes before updating this saved sky."
                  @click="visit($event, 'update')"
                >
                  Save changes
                </button>
              </template>
              <button
                ref="listing"
                class="ui-button browse"
                aria-label="My scenarios"
                :aria-description="
                  library.count === null
                    ? 'Open and manage skies stored in this browser.'
                    : library.count + ' saved in this browser.'
                "
                @click="visit($event, 'list')"
              >
                <FolderOpen :size="16" aria-hidden="true" />My scenarios
                <span v-if="library.count !== null">{{ library.count }}</span>
              </button>
            </div>
          </div>
          <div v-if="library.checkpointIssue || library.storageError" class="work-card issue">
            <span role="alert">{{ library.checkpointIssue || library.storageError }}</span>
            <button
              v-if="library.checkpointAction === 'Review work'"
              class="ui-button"
              @click="visit($event, library.checkWork)"
            >
              {{ library.canResolve ? 'Resolve conflict' : 'Review work' }}
            </button>
            <button
              v-else-if="library.checkpointAction.startsWith('Retry')"
              class="ui-button"
              @click="retryWork"
            >
              {{ library.checkpointAction }}
            </button>
          </div>
          <div v-if="recent" class="work-card">
            <div class="work-summary">
              <strong :title="skyName(recent)">{{ skyName(recent) }}</strong>
              <span>{{ workspaceLabel[recent.kind] }} · {{ showerName(recent.showerId) }}</span>
              <span class="saved-at">{{ autosavedAt(recent) }}</span>
              <span v-if="recent.diverged" class="difference"
                >Uses a different sky configuration.</span
              >
            </div>
            <button
              class="ui-button"
              :aria-label="resumeLabel(recent, true)"
              :aria-description="
                recent.diverged
                  ? 'Opens paused with a different sky configuration.'
                  : 'Opens paused at your working position.'
              "
              @click="resume"
            >
              <History :size="16" aria-hidden="true" /> Resume work
            </button>
          </div>
          <div
            v-for="group in groups"
            :key="group.title"
            class="options"
            :class="{ trio: group.ids.length === 3 }"
            role="group"
            :aria-label="group.title || 'Primary choices'"
          >
            <h3 v-if="group.title">{{ group.title }}</h3>
            <button
              v-for="id in group.ids"
              :key="id"
              :class="{
                highlight: id === 'watch' || id === 'watchPerseids',
                setup: id === 'custom',
              }"
              :aria-current="example === id ? 'true' : undefined"
              :aria-label="label(id)"
              :aria-describedby="'example-' + id"
              @click="choose($event, id)"
            >
              <component :is="icons[id]" class="symbol" :size="18" aria-hidden="true" />
              <strong>{{ label(id) }}</strong>
              <small :id="'example-' + id">{{ description(id) }}</small>
              <ArrowRight class="arrow" :size="16" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <Teleport v-if="library.host" defer to="#scenario-standalone" :disabled="inside">
        <component :is="library.component" v-if="library.component" :library="library" />
        <section v-else ref="fallback">
          <h2 id="scenario-library-title">Scenario library</h2>
          <p v-if="library.error" role="alert">{{ library.error }}</p>
          <p v-else role="status">Loading the library…</p>
          <div class="progress-actions">
            <button class="ui-button" @click="library.back()">Cancel</button>
            <button v-if="library.error" class="ui-primary" @click="library.retry()">Retry</button>
          </div>
        </section>
      </Teleport>
    </dialog>
    <dialog
      ref="standalone"
      id="scenario-standalone"
      class="library"
      :aria-labelledby="library.host === 'standalone' ? 'scenario-library-title' : undefined"
      @click.self="library.back()"
      @cancel.prevent="library.back()"
    ></dialog>
    <dialog ref="progress" aria-labelledby="loading-title" @cancel.prevent="emit('leave', close)">
      <section>
        <h2 id="loading-title">{{ example ? examples[example].label : 'Explore' }}</h2>
        <p v-if="status === 'failed'" role="alert">{{ error }}</p>
        <p v-else-if="stalled" role="status">
          No calculation progress for 30 seconds. You can wait or restart.
        </p>
        <p v-else-if="slow" role="status">
          This example is taking longer than usual. Your observation is held in this tab.
        </p>
        <p v-else role="status">
          {{ example === 'demo' ? 'Preparing the demo…' : 'Preparing the sky…' }}
        </p>
        <div class="progress-actions">
          <button class="ui-button" :aria-description="origin" @click="emit('leave', close)">
            Leave example
          </button>
          <button v-if="status === 'failed'" class="ui-primary" @click="emit('retry')">
            Retry
          </button>
          <button v-else-if="stalled" class="ui-primary" @click="emit('restart', stalled)">
            Restart calculation
          </button>
        </div>
      </section>
    </dialog>
  </div>
</template>
<style scoped>
.explore {
  pointer-events: auto;
}
.launch,
.mode,
.action {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.launch {
  border-radius: 999px;
  min-height: var(--target);
  padding-inline: var(--space-4) var(--space-3);
  gap: var(--space-3);
  font-size: var(--size-body);
  font-weight: 500;
  white-space: nowrap;
}
.launch:hover {
  border-color: var(--action);
}
.mode > span:first-child {
  max-width: clamp(100px, 32vw, 18em);
  overflow: hidden;
  text-overflow: ellipsis;
}
.example {
  color: var(--mint);
}
.example::before {
  content: '· ';
}
.action {
  color: var(--action-hover);
  border-left: 1px solid var(--line-strong);
  padding-left: var(--space-3);
}
dialog {
  width: min(450px, 94vw);
  text-align: left;
}
/* The choices scroll independently so the heading and both exits stay in reach. */
.chooser[open] {
  --inset: var(--space-5);
  container: chooser / inline-size;
  display: flex;
  flex-direction: column;
  width: min(824px, 94vw);
  overflow: hidden;
}
.library[open] {
  /* The sky HUD becomes inert while a scenario prepares. Its modal still
     owns the cancellation action and remains visible above the held sky. */
  visibility: visible;
  pointer-events: auto;
  width: min(458px, 94vw);
  overflow: auto;
  overscroll-behavior: contain;
}
.library[open]:has(.recovery-review) {
  width: min(500px, 94vw);
}
.library[open]:has(.file-review) {
  width: min(540px, 94vw);
}
.library[open].catalog {
  width: min(650px, 94vw);
}
.heading {
  flex: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: var(--space-2);
  padding: var(--space-2) var(--space-3) 0 var(--inset);
}
.heading h2 {
  margin: 0;
  padding: 0;
}
.heading p,
#visit-note {
  font-size: var(--size-note);
  line-height: 1.35;
}
#visit-note {
  padding: 0 var(--space-3) var(--space-3) var(--inset);
  border-bottom: 1px solid var(--line);
}
.destinations {
  display: contents;
}
.heading .current {
  color: var(--mint);
}
.heading .ui-icon {
  grid-column: 3;
  width: var(--target);
  height: var(--target);
}
.leave {
  min-height: var(--target);
  color: var(--action-hover);
}
.groups {
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: var(--space-4) var(--inset) var(--inset);
  scroll-padding-block: var(--space-2);
}
.personal,
.personal-actions,
.identity {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-2);
}
.personal {
  justify-content: space-between;
  margin-bottom: var(--space-3);
}
.identity {
  min-width: 0;
  font-size: var(--size-section);
  flex: 1 1 120px;
}
.identity strong {
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 550;
}
.identity span {
  font-size: var(--size-note);
  color: var(--secondary);
}
.identity .work-status {
  color: var(--mint);
  flex-basis: 100%;
}
.work-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--selected);
  font-size: var(--size-note);
  overflow-wrap: anywhere;
}
.work-card.issue {
  background: var(--rest);
}
.work-summary,
.work-card.issue span {
  flex: 1 1 134px;
  min-width: 0;
}
.work-summary {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px var(--space-2);
  color: var(--mint);
}
.work-summary strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: var(--size-section);
  font-weight: 550;
  color: var(--text);
}
.work-summary .saved-at {
  text-wrap: balance;
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
.work-summary .difference {
  color: var(--action-hover);
}
.work-card button {
  min-height: var(--target);
  border-color: var(--selection-line);
  color: var(--mint);
  padding-inline: var(--space-3);
}
.personal-actions button {
  min-height: var(--target);
  border-color: var(--line);
  padding-inline: var(--space-3);
}
.browse {
  color: var(--mint);
}
.browse span {
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
@container chooser (max-width: 490px) {
  .identity,
  .personal-actions {
    flex-basis: 100%;
  }
  .personal-actions button {
    flex-grow: 1;
    padding-inline: var(--space-2);
  }
  .work-card {
    padding: var(--space-2);
    gap: var(--space-1) var(--space-2);
  }
  .work-card button {
    flex-grow: 1;
    padding-inline: var(--space-2);
  }
}
@container chooser (max-width: 345px) {
  .personal-actions svg,
  .work-card svg {
    display: none;
  }
}
.options {
  display: grid;
  gap: var(--space-2);
}
.options + .options {
  margin-top: var(--space-4);
}
.options h3 {
  grid-column: 1 / -1;
  margin: 0;
  font-size: var(--size-section);
  font-weight: 550;
}
.options button {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) 16px;
  gap: var(--space-1) var(--space-2);
  align-items: center;
  justify-items: start;
  text-align: left;
  border-radius: var(--radius-control);
  border: 1px solid var(--line);
  padding: var(--space-2) var(--space-3);
  background: var(--rest);
}
.symbol,
.arrow {
  grid-row: 1 / span 2;
}
.arrow {
  grid-column: 3;
}
.options strong {
  font-size: var(--size-section);
  font-weight: 550;
}
.options small {
  grid-column: 2;
  line-height: 1.35;
  font-size: var(--size-note);
  text-wrap: pretty;
  color: var(--secondary);
}
@container chooser (min-width: 524px) {
  .options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .trio {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .trio button {
    grid-template-columns: 18px minmax(0, 1fr);
    align-content: start;
  }
  .trio .symbol {
    grid-row: 1;
  }
  .trio small {
    grid-column: 1 / -1;
  }
  .trio .arrow {
    display: none;
  }
}
.options .symbol {
  color: var(--mint);
}
.options .highlight {
  background: var(--action);
  color: var(--action-ink);
}
.options .highlight :is(.symbol, small) {
  color: inherit;
}
.options .highlight:hover {
  background: var(--action-hover);
}
.options button:not(.highlight):hover {
  background: var(--hover);
  border-color: var(--selection-line);
}
.options .setup {
  background: var(--selected);
  border-color: var(--selection-line);
}
.options .setup strong {
  color: var(--mint);
}
.progress-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-4);
}
[role='alert'] {
  color: var(--error);
}
/* Stack the context on mid-sized screens to leave room for the compass. */
@media (min-width: 761px) and (max-width: 1379px) and (min-height: 601px) {
  .visiting .mode {
    flex-direction: column;
    align-items: start;
    gap: 0;
    font-size: var(--size-note);
  }
  .example::before {
    content: none;
  }
}
@media (max-width: 480px) {
  .launch {
    flex-direction: column;
    align-items: start;
    gap: 1px;
    line-height: 1.12;
    border-radius: var(--radius-panel);
    padding: var(--space-1) var(--space-3);
  }
  .action {
    padding: 0;
    border: 0;
  }
  .mode {
    font-size: var(--size-note);
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .chooser[open] {
    --inset: var(--space-3);
  }
  .heading {
    padding: var(--space-1) var(--space-2) 0 var(--inset);
  }
  #visit-note {
    padding: 0 var(--space-2) var(--space-2) var(--inset);
  }
  .groups {
    padding-block-start: var(--space-2);
  }
  .options {
    gap: var(--space-1);
  }
  .options button {
    padding: var(--space-2);
  }
}
/* Leave room for complete choices when magnification makes the introductory
   text as tall as the menu. Both dismissal controls remain above the list. */
@media (max-height: 360px) and (max-width: 559px) {
  .destinations {
    display: block;
    overflow: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
  }
  .groups {
    overflow: visible;
  }
}
@media (max-width: 360px) {
  .leave svg {
    display: none;
  }
}
</style>
