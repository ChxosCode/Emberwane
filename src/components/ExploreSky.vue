<script setup lang="ts">
import { research } from '../exploration/research'
import eclipsePhoto from '../assets/opportunities/eclipse-copper.jpg?no-inline'
import UnifiedGuide from './discovery/UnifiedGuide.vue'
import { useGuide } from '../opportunities/guide'
import { observingVisits } from '../exploration/visits'
import { meteorActionsKey } from '../observer/meteorActions'
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowLeft,
  ChevronRight,
  Clapperboard,
  Compass,
  FolderOpen,
  History,
  LogOut,
  Play,
  Save,
  SlidersHorizontal,
  Sparkles,
  Waves,
} from '@lucide/vue'
import { examples, type ExampleId, type ExampleStatus } from '../observer/examples'
import type { CalculationPhase } from '../observer/calculationTiming'
import type { LibraryAction, ScenarioLibraryController } from '../observer/libraryTypes'
import PanelClose from './PanelClose.vue'
import CarbonWorkspace from './CarbonWorkspace.vue'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import WorkspaceFold from './WorkspaceFold.vue'
import { exampleArtwork } from './exampleArtwork'
import CometArtwork from './CometArtwork.vue'
import { autosavedAt, resumeLabel, showerName, skyName, workspaceLabel } from './workspaceLabels'

const author = inject(meteorActionsKey)!
const rail = useCarbonWorkspace()
const props = defineProps<{
  library: ScenarioLibraryController
  inspecting: boolean
  map: boolean
  zone: string
  example: ExampleId | null
  origin: string
  physicsPhase: CalculationPhase
  skyPhase: CalculationPhase
  status: ExampleStatus
  error: string
  flights: boolean
}>()
const emit = defineEmits<{
  live: [section: 'sky' | 'find']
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
const destinations: Record<string, readonly ExampleId[]> = research
  ? {
      Watch: [
        ...observingVisits.Skies,
        ...observingVisits.Meteors.slice(0, 3),
        ...observingVisits.Comets,
        'demo',
      ],
      Investigate: ['inspect', 'inspectPerseid', 'fireball', 'train'],
      Compare: ['landscapes', 'split', 'erosion'],
    }
  : observingVisits
const filters = ['All', ...Object.keys(destinations)]
const selected = ref('All')
const visibleExamples = computed(() =>
  selected.value === 'All'
    ? Object.values(destinations).flat()
    : (destinations[selected.value] ?? []),
)
const teasers: Record<ExampleId, string> = {
  winter: 'Three Geminids under an aurora',
  watch: 'December in Chicago · 7 s to first light',
  watchPerseids: 'August in Chicago · Look south',
  moonlit: 'Compare the effect of moonlight',
  sky: 'Stars over Chicago without meteors',
  galaxy: 'The Galactic center from Chile',
  cometNeowise: 'Duluth · July 2020 · Twin dust bands',
  cometHaleBopp: 'Kelso Dunes · March 1997 · Two tails',
  cometMcnaught: 'The Entrance · January 2007 · Setting fan',
  demo: 'Frequent synthetic meteors',
  inspect: 'Compare models at the Thermal peak',
  inspectPerseid: 'Check the Empirical peak',
  fireball: 'Light from a hypothetical 1 kg meteor',
  train: 'Glowing gas one minute after flight',
  landscapes: 'One meteor over prairie and valley',
  split: 'Track eight fragments',
  erosion: 'Follow the slower grains',
}
function plays(id: ExampleId) {
  return ['watch', 'sky', 'composition', 'demo'].includes(examples[id].action)
}
type Choice = ExampleId | 'custom'
function label(id: Choice) {
  if (id === 'custom') return 'Custom observation'
  return (props.example === id ? 'Restart ' : '') + examples[id].label
}
function description(id: Choice) {
  if (id === 'custom')
    return props.example && props.map
      ? 'Open observation settings for this example.'
      : 'Choose a place, time and viewing conditions.'
  return (plays(id) ? 'Plays · ' : 'Paused · ') + examples[id].description
}
const options = ref<HTMLElement | null>(null)
const standalone = ref<HTMLDialogElement | null>(null)
const listing = ref<HTMLButtonElement | null>(null)
const fallback = ref<HTMLElement | null>(null)
const inside = computed(() => props.library.host === 'explore')
// Never expose a second route through an active replacement warning or
// an inspector save. The current dialog still owns cancellation.
const plain = computed(
  () =>
    props.inspecting ||
    // Save and continue still belongs to the replacement prompt while
    // entering a name. The underlying editor remains held until it settles.
    !!props.library.warning ||
    [
      'guard',
      'discardWork',
      'unavailableWork',
      'discardUnavailable',
      'delete',
      'replaceWork',
      'conflictWork',
      'resumeWork',
    ].includes(props.library.page),
)
function leaveWorkspace() {
  if (props.library.host) props.library.close()
  close()
}
const guiding = ref(false)
const guide = useGuide()
const examplesOpen = ref(false)
const unified = ref<InstanceType<typeof UnifiedGuide>>()
const backToGuide = ref<HTMLButtonElement>()
const guideVisible = computed(() => guiding.value && !examplesOpen.value)
function eclipseExample() {
  examplesOpen.value = false
  guide.eclipses(undefined, true)
}
function examplesPage(open: boolean) {
  if (open) guide.pauseSearch()
  else if (!guide.items.length) void guide.retry()
  examplesOpen.value = open
  void nextTick(() => {
    if (open) backToGuide.value?.focus()
    else chooser.value?.querySelector<HTMLButtonElement>('[aria-label="Guided examples"]')?.focus()
  })
}
function dismiss() {
  if (inside.value) return props.library.back()
  if (guiding.value && examplesOpen.value) return examplesPage(false)
  if (unified.value?.back()) return
  rail.protectDrafts(close)
}
defineExpose({ show, close })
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
function show(event?: MouseEvent, collection = false) {
  if (!chooser.value || chooser.value.open) return
  // Give the native dialog a return target on browsers that leave focus
  // on the sky after a pointer click. A rail handoff has its own opener.
  if (event?.currentTarget instanceof HTMLButtonElement)
    event.currentTarget.focus({ preventScroll: true })
  selected.value = 'All'
  guiding.value = !research && props.map && !props.inspecting
  examplesOpen.value = collection
  chooser.value.showModal()
  holding = true
  emit('open')
  if (guiding.value)
    void nextTick(() => {
      const focus = examplesOpen.value
        ? backToGuide.value
        : chooser.value?.querySelector<HTMLButtonElement>('[aria-label="Close Explore"]')
      focus?.focus({ preventScroll: true })
    })
  options.value?.scrollTo(0, 0)
  options.value?.parentElement?.scrollTo(0, 0)
}
function release() {
  if (!holding) return
  holding = false
  guiding.value = false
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
  rail.protectDrafts(() => {
    close()
    emit('aurora')
  })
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
  else if (props.example) emit('launch', id, close)
  else rail.protectDrafts(() => emit('launch', id, close))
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
    <dialog
      ref="chooser"
      class="chooser carbon-dialog carbon-surface"
      :class="{ library: inside, catalog: inside && library.page === 'list' }"
      :aria-label="inside ? undefined : 'Explore the sky'"
      :aria-labelledby="inside ? 'scenario-library-title' : undefined"
      :aria-describedby="inside || guideVisible ? undefined : 'visit-note'"
      @click.self="inside ? library.back() : rail.protectDrafts(close)"
      @cancel.prevent="dismiss"
      @close="!chooser?.open && release()"
    >
      <!-- Move the entire surface so nested library controls and their
           workspace header always have the same fold state. -->
      <Teleport defer to="#scenario-standalone" :disabled="library.host !== 'standalone'">
        <CarbonWorkspace
          :page="library.host ? 'library' : 'explore'"
          :held-zone="guideVisible && !library.host ? zone : undefined"
          :preview-place="guideVisible && !library.host ? guide.previewPlace : undefined"
          :plain="!!library.host && plain"
          :locked="!!library.host && (library.busy || library.page !== 'list')"
          @live="emit('live', $event)"
          @leave="leaveWorkspace"
        >
          <UnifiedGuide
            v-if="guideVisible && !library.host"
            ref="unified"
            @examples="examplesPage(true)"
          />
          <div v-show="!library.host && !guideVisible" class="cw-fill destinations">
            <div class="cw-head">
              <button
                v-if="guiding"
                ref="backToGuide"
                type="button"
                class="carbon-icon"
                aria-label="Back to guide"
                @click="examplesPage(false)"
              >
                <ArrowLeft />
              </button>
              <Compass v-else :size="16" aria-hidden="true" />
              <h2>{{ guiding ? 'Guided examples' : 'Explore' }}</h2>
              <button
                v-if="example || origin"
                class="leave ui-button"
                aria-describedby="visit-note"
                @click="choose($event, 'leave')"
              >
                <LogOut :size="16" aria-hidden="true" />Leave example
              </button>
              <WorkspaceFold v-if="!library.host" />
              <PanelClose label="Close Explore" autofocus @click="rail.protectDrafts(close)" />
            </div>
            <div ref="options" class="groups">
              <div class="quick">
                <button
                  class="ui-button"
                  aria-label="Custom observation"
                  :aria-description="description('custom')"
                  @click="choose($event, 'custom')"
                >
                  <SlidersHorizontal :size="15" aria-hidden="true" />Custom observation
                </button>
                <button
                  ref="listing"
                  class="ui-button browse"
                  :aria-label="research ? 'My scenarios' : 'Library'"
                  :aria-description="
                    library.count === null
                      ? 'Open and manage skies stored in this browser.'
                      : library.count + ' saved in this browser.'
                  "
                  @click="visit($event, 'list')"
                >
                  <FolderOpen :size="16" aria-hidden="true" />{{
                    research ? 'My scenarios' : 'Library'
                  }}
                </button>
              </div>
              <div
                v-if="
                  library.active ||
                  library.importedTitle ||
                  library.checkpointStatus ||
                  library.demo
                "
                class="identity"
              >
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
                <span
                  v-if="library.checkpointStatus && !library.checkpointIssue"
                  class="work-status"
                >
                  {{ library.checkpointStatus }}
                </span>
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
                  <span
                    >{{ workspaceLabel[recent.kind] }} ·
                    {{ showerName(recent.showerId, recent.seasonal) }}</span
                  >
                  <span class="saved-at">{{ autosavedAt(recent) }}</span>
                  <span v-if="recent.diverged" class="difference"
                    >Uses a different sky configuration.</span
                  >
                </div>
                <button
                  class="ui-button"
                  :aria-label="research ? resumeLabel(recent, true) : 'Resume previous session'"
                  :aria-description="
                    recent.diverged
                      ? 'Opens paused with a different sky configuration.'
                      : 'Opens paused at your working position.'
                  "
                  @click="resume"
                >
                  <History :size="16" aria-hidden="true" />
                  {{ research ? 'Resume work' : 'Resume previous session' }}
                </button>
              </div>
              <div role="group" aria-label="Filter examples" class="filters">
                <button
                  v-for="filter in filters"
                  :key="filter"
                  type="button"
                  class="ui-button"
                  :aria-pressed="selected === filter"
                  @click="selected = filter"
                >
                  {{ filter }}
                </button>
              </div>
              <div class="options" role="group" aria-label="Guided examples">
                <button
                  v-if="guiding && (selected === 'All' || selected === 'Skies')"
                  type="button"
                  class="visit ui-button"
                  aria-label="Total lunar eclipse in Chicago"
                  @click="eclipseExample"
                >
                  <img :src="eclipsePhoto" alt="" loading="lazy" />
                  <span
                    ><strong>Total lunar eclipse</strong
                    ><small>Chicago · 14 March 2025 · Open Prairie</small></span
                  >
                  <ChevronRight aria-hidden="true" :size="15" />
                </button>
                <button
                  v-for="id in visibleExamples"
                  :key="id"
                  type="button"
                  class="visit ui-button"
                  :class="{
                    feature: (research ? id === 'winter' : id === 'watch') && selected === 'All',
                  }"
                  :aria-current="example === id ? 'true' : undefined"
                  :aria-label="label(id)"
                  :aria-description="description(id)"
                  @click="choose($event, id)"
                >
                  <img
                    v-if="exampleArtwork[id]"
                    :src="exampleArtwork[id]"
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <CometArtwork v-else class="comet-art" :example="id" />
                  <span
                    ><strong>{{ label(id) }}</strong
                    ><small>{{ teasers[id] }}</small></span
                  >
                  <component :is="plays(id) ? Play : ChevronRight" aria-hidden="true" :size="15" />
                </button>
              </div>
              <p id="visit-note">
                <template v-if="example || origin">Leave to restore {{ origin }}</template>
                <template v-else
                  >Examples are temporary. Leave an example to restore your sky.</template
                >
              </p>
            </div>
            <div class="personal-actions ui-controls" role="group" aria-label="Your sky">
              <button
                v-if="research && map && !inspecting"
                aria-haspopup="dialog"
                aria-description="Compose the sky, set an opening and preview sharing."
                @click="openComposer"
              >
                <Clapperboard :size="16" aria-hidden="true" />Scenario
              </button>
              <button
                v-if="map && !inspecting"
                class="ui-icon"
                title="Aurora"
                aria-label="Aurora"
                aria-description="Adjust the aurora in this sky."
                @click="openAurora"
              >
                <Waves :size="16" aria-hidden="true" />
              </button>
              <button
                v-if="research && (author.events.value.length || author.state.undo)"
                class="ui-icon"
                title="Authored meteors"
                aria-label="Authored meteors"
                aria-haspopup="dialog"
                @click="authoredMeteors"
              >
                <Sparkles :size="16" aria-hidden="true" />
              </button>
              <button
                v-if="!research && library.canSave && !library.demo"
                class="ui-button"
                @click="visit($event, library.active ? 'update' : 'create')"
              >
                <Save :size="16" aria-hidden="true" />Save observation
              </button>
              <button
                v-else-if="research && library.canSave && !library.active && !library.importedTitle"
                class="ui-button"
                :disabled="library.demo"
                aria-description="Save the observation and opening view in this browser."
                @click="visit($event, 'create')"
              >
                <Save :size="16" aria-hidden="true" />Save current sky
              </button>
              <template v-else-if="research && library.canSave">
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
            </div>
          </div>
          <template v-if="library.host">
            <component :is="library.component" v-if="library.component" :library="library" />
            <section v-else ref="fallback">
              <h2 id="scenario-library-title">Library</h2>
              <p v-if="library.error" role="alert">{{ library.error }}</p>
              <p v-else role="status">Loading the library…</p>
              <div class="progress-actions">
                <button class="ui-button" @click="library.back()">Cancel</button>
                <button v-if="library.error" class="ui-primary" @click="library.retry()">
                  Retry
                </button>
              </div>
            </section>
          </template>
        </CarbonWorkspace>
      </Teleport>
    </dialog>
    <dialog
      id="scenario-standalone"
      ref="standalone"
      class="library carbon-dialog carbon-surface"
      :aria-labelledby="library.host === 'standalone' ? 'scenario-library-title' : undefined"
      @click.self="library.back()"
      @cancel.prevent="library.back()"
    ></dialog>
    <dialog
      class="progress carbon-surface carbon-prompt"
      ref="progress"
      aria-labelledby="loading-title"
      @cancel.prevent="emit('leave', close)"
    >
      <section>
        <h2 id="loading-title" class="ui-heading">
          {{ example ? examples[example].label : 'Explore' }}
        </h2>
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
  display: contents;
  pointer-events: auto;
}
.progress {
  width: min(450px, 94vw);
  text-align: left;
}
.library[open] {
  visibility: visible;
  pointer-events: auto;
}
.destinations {
  container: chooser / inline-size;
}
.groups {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 12px;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  gap: 12px;
  scroll-padding-block: 6px;
}
.groups > * {
  flex: none;
}
.quick,
.filters,
.personal-actions,
.work-card,
.identity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.quick,
.identity,
.work-card,
.personal-actions {
  flex-wrap: wrap;
}
.identity,
.work-card,
.options small,
#visit-note {
  font-size: var(--size-note);
  color: var(--secondary);
  line-height: 1.38;
  overflow-wrap: anywhere;
}
.identity strong {
  font-size: 14px;
  color: var(--text);
}
#visit-note {
  margin: 0;
}
.quick button,
.personal-actions button,
.filters button,
.leave,
.work-card button {
  min-height: var(--carbon-row);
  border: none;
  font-weight: 550;
  font-size: 13px;
  padding-inline: 8px;
}
.personal-actions {
  padding: 8px 12px;
  gap: 4px;
  border-top: 1px solid var(--line);
  background: var(--carbon-deep);
  flex: none;
}
.personal-actions:empty {
  display: none;
}
.personal-actions button:not(.ui-primary) {
  background: transparent;
}
.personal-actions .ui-icon {
  padding: 0;
}
.personal-actions button:first-child {
  margin-right: auto;
}
.personal-actions button:hover:not(.ui-primary),
.filters button:hover,
.visit:hover {
  background: var(--carbon-hover);
}
.quick button {
  white-space: normal;
}
.work-card {
  background: var(--rest);
  border-radius: var(--carbon-control);
  padding: 10px;
}
.work-card button {
  background: var(--selected);
}
.work-summary,
.issue span {
  flex: 1 1 135px;
  min-width: 0;
}
.work-summary {
  display: grid;
  gap: 2px;
}
.work-summary strong {
  font-size: 14px;
  color: var(--text);
}
.work-summary .difference,
.issue {
  color: var(--carbon-warning);
}
.filters {
  padding: 3px;
  border-radius: 4px;
  background: var(--carbon-deep);
  gap: 2px;
}
.filters button {
  flex: 1;
  color: var(--secondary);
  background: transparent;
  padding-inline: 3px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.filters button:nth-child(3) {
  flex-grow: 1.4;
}
.filters [aria-pressed='true'] {
  color: var(--text);
  background: var(--selected);
}
.filters [aria-pressed='true']::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}
.options {
  display: grid;
  gap: 7px;
  grid-template-columns: minmax(0, 1fr);
}
.visit {
  position: relative;
  display: flex;
  gap: 12px;
  justify-content: flex-start;
  text-align: left;
  padding: 7px;
  border: none;
  overflow: hidden;
  min-height: 69px;
}
.visit img,
.visit .comet-art {
  width: 76px;
  height: 55px;
  object-fit: cover;
  border-radius: 3px;
  flex: none;
}
.visit span {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 3px;
}
.visit strong {
  font-size: 14px;
  font-weight: 560;
}
.visit svg,
.quick svg {
  flex: none;
}
.visit[aria-current] {
  background: var(--selected);
}
.feature {
  align-items: flex-end;
  min-height: 120px;
  padding: 16px;
  isolation: isolate;
}
.feature img,
.feature::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -2;
}
.feature::after {
  content: '';
  background: linear-gradient(to bottom, #0b0c0f33, #0b0c0fee);
  z-index: -1;
}
.feature strong {
  font-size: 18px;
  font-weight: 580;
  letter-spacing: -0.4px;
}
.feature small {
  color: #f5f5f4;
}
.feature:is(:focus-visible, :hover) img {
  opacity: 0.65;
}
.feature:focus-visible :is(img, strong, small),
.feature:focus-visible::after {
  color: inherit;
}
.feature:focus-visible img,
.feature:focus-visible::after {
  display: none;
}
@media (forced-colors: active) {
  .visit img,
  .visit .comet-art,
  .feature::after {
    display: none;
  }
  .filters [aria-pressed='true']::before {
    content: '✓';
    width: auto;
    height: auto;
  }
}
@container chooser (max-width:353px) {
  .quick button {
    flex: 1;
    padding: 5px;
  }
  .quick button svg,
  .personal-actions button:not(.ui-icon) svg,
  .leave svg {
    display: none;
  }
  .personal-actions {
    padding: 5px;
  }
  .personal-actions button:not(.ui-icon) {
    padding-inline: 5px;
  }
  .visit {
    gap: 7px;
  }
  .visit img:not(.feature img),
  .visit .comet-art {
    width: 58px;
  }
  .filters button {
    font-size: 12px;
  }
}
@container chooser (max-width:318px) {
  .filters button,
  .filters button:nth-child(3) {
    flex: 1 1 auto;
    gap: 3px;
    min-width: min-content;
    padding-inline: 2px;
  }
  .filters {
    flex-wrap: wrap;
  }
  .filters [aria-pressed='true']::before {
    width: 4px;
    height: 4px;
  }
  .quick {
    align-items: stretch;
  }
}
@media (pointer: coarse) {
  .groups .filters button,
  .groups .quick button {
    min-height: 44px;
  }
}
@media (max-height: 450px), (max-width: 359px) {
  .groups {
    gap: 7px;
    padding: 8px;
  }
  .personal-actions {
    padding: 4px 6px;
    max-height: 26dvh;
    overflow: auto;
  }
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
</style>
