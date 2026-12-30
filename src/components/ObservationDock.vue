<script setup lang="ts">
import {
  computed,
  effectScope,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
  type EffectScope,
} from 'vue'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Ellipsis,
  Eye,
  Pause,
  Play,
  RotateCcw,
  X,
} from '@lucide/vue'
import type { LibrarySummary, LocalScenario } from '../persistence'
import type { Scenario } from '../scenarios'
import type { ScenarioLibraryController } from '../observer/libraryTypes'
import { observationContext } from '../observer/savedObservationContext'
import { useScenarioPreview } from '../observer/scenarioPreview'
import { localMoment, openingMoment, observationPlace } from '../observer/savedOpening'
import { defaultLeadSeconds } from '../observer/openingSession'
import { resolveTime } from '../scenarios'
import { landscapes } from '../landscapes/registry'
import ObservationPhoto from './ObservationPhoto.vue'

const props = defineProps<{
  library: ScenarioLibraryController
  draft?: Scenario
  peak?: number
  item?: LibrarySummary
}>()
const emit = defineEmits<{
  close: []
  open: [item: LibrarySummary]
  options: [item: LibrarySummary]
  select: [item: LibrarySummary]
}>()
const expanded = defineModel<boolean>('expanded', { required: true })
const app = inject(observationContext)!
const dialog = useTemplateRef('dialog')
const strip = useTemplateRef('strip')
const toggle = useTemplateRef('toggle')
const loaded = shallowRef<LocalScenario>()
const issue = ref('')
const engine = shallowRef<ReturnType<typeof useScenarioPreview>>()
const items = computed(() => props.library.items)
const index = computed(() => items.value.findIndex((i) => i.id === props.item?.id))
const sky = computed(() => props.draft ?? loaded.value?.scenario)
const time = computed(() => (sky.value ? openingMoment(sky.value) : null))
const failure = computed(() => issue.value || engine.value?.error.value)
const ready = computed(() => !!engine.value?.ready.value && !failure.value)
const peakTime = computed(() => (props.item ? props.library.photos.peak(props.item) : props.peak))
const stopAt = () => peakTime.value
const playing = computed(() => engine.value?.playing.value)
const crossingStatus = computed(() => {
  const at = engine.value?.cursor.value
  const scene = sky.value
  if (!ready.value || !scene || at === undefined || peakTime.value === undefined) return ''
  if (!playing.value) return at >= peakTime.value ? 'Peak held' : ''
  const remaining =
    resolveTime(scene.sky.epochUtcMs, scene.opening.time) + defaultLeadSeconds * 1000 - at
  return remaining > 0 ? 'First light in ' + (remaining / 1000).toFixed(1) + ' s' : 'Crossing'
})
const showStrip = computed(() => expanded.value && !!props.item && items.value.length > 1)
const clock = computed(() =>
  sky.value && engine.value?.cursor.value !== undefined
    ? localMoment(engine.value.cursor.value, observationPlace(sky.value.sky).zone).time
    : '',
)
const title = computed(() => props.item?.name ?? props.library.name)
const site = computed(() => (sky.value ? observationPlace(sky.value.sky).name : ''))
let sequence = 0
let scope: EffectScope | undefined
function measure() {
  const el = dialog.value
  if (el && engine.value)
    engine.value.rect.value = {
      left: 0,
      top: 0,
      width: Math.max(1, innerWidth),
      height: Math.max(1, innerHeight),
    }
}
function stop() {
  sequence++
  scope?.stop()
  scope = undefined
  engine.value = undefined
  loaded.value = undefined
}
async function load() {
  stop()
  issue.value = ''
  const current = sequence
  try {
    if (props.item) {
      const record = await props.library.readPreview(props.item)
      if (current !== sequence) return
      loaded.value = record
    }
    const source = sky.value
    if (!source) throw Error('This observation is unavailable.')
    const session = (scope = effectScope())
    // Cancel both async preparation and its renderer hooks when stepping to a new record.
    const preview = session.run(() => useScenarioPreview(app, source, stopAt))!
    engine.value = preview
    measure()
    if (props.draft && (props.peak !== undefined || source.opening.autoplay)) {
      session.run(() =>
        watch(
          preview.ready,
          (value) => {
            if (value) preview.toggle()
          },
          { once: true },
        ),
      )
    }
    await preview.start(source.opening)
  } catch (error) {
    if (current === sequence)
      issue.value = error instanceof Error ? error.message : 'Unable to preview this observation.'
  }
}
function again() {
  if (sky.value && engine.value)
    engine.value.seek(resolveTime(sky.value.sky.epochUtcMs, sky.value.opening.time), true)
}
function step(direction: number) {
  const item = items.value[(index.value + direction + items.value.length) % items.value.length]
  if (item) emit('select', item)
}
async function center() {
  await nextTick()
  const el = strip.value
  const thumb = el?.querySelector<HTMLElement>('[aria-pressed=true]')
  if (el && thumb) el.scrollLeft = thumb.offsetLeft - (el.clientWidth - thumb.offsetWidth) / 2
}
function escape() {
  if (showStrip.value) {
    expanded.value = false
    toggle.value?.focus()
  } else emit('close')
}
function keys(e: KeyboardEvent) {
  if (!props.item || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    e.stopPropagation()
    step(e.key === 'ArrowLeft' ? -1 : 1)
  }
}
function label(item: LibrarySummary) {
  const name = item.placeName ?? landscapes[item.landscapeId].name
  const same = items.value.filter((i) => (i.placeName ?? landscapes[i.landscapeId].name) === name)
  if (same.length === 1) return name
  const at = localMoment(item.openingUtcMs, item.zone)
  return same.some(
    (i) => i.id !== item.id && localMoment(i.openingUtcMs, i.zone).short === at.short,
  )
    ? item.name
    : name + ' · ' + at.short
}
const size = new ResizeObserver(() => {
  measure()
  void center()
})
onMounted(() => {
  app.holdComposition(true)
  dialog.value!.showModal()
  size.observe(dialog.value!)
  void load()
  void center()
})
watch(
  () => props.item,
  () => {
    void load()
    void center()
  },
  { flush: 'sync' },
)
watch(showStrip, center)
watch(
  () => app.graphics.value.stage,
  (v) => {
    if (v !== 'ready') emit('close')
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  stop()
  size.disconnect()
  dialog.value?.close()
  app.holdComposition(false)
})
</script>
<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="obs-dock carbon-surface"
      :aria-label="item ? 'Saved sky preview' : 'Opening preview'"
      @keydown="keys"
      @cancel.prevent="escape"
    >
      <div class="dock-top">
        <button class="dock-panel" autofocus @click="emit('close')">
          <template v-if="item"><ArrowLeft :size="17" />Library</template
          ><template v-else><X :size="16" />Close preview</template>
        </button>
        <div class="dock-panel eye">
          <Eye :size="16" />{{ crossingStatus || 'Preview'
          }}<span v-if="item && !crossingStatus">{{ index + 1 }} / {{ items.length }}</span>
        </div>
      </div>
      <div v-if="!ready" class="dock-wait" :class="{ failed: failure }">
        <p v-if="failure" role="alert">{{ failure }}</p>
        <p v-else role="status">{{ engine?.pending.value || 'Preparing preview…' }}</p>
        <button v-if="failure" @click="load">Retry</button>
      </div>
      <section
        class="dock-panel dock-bottom"
        :class="{ single: !item }"
        aria-label="Opening controls"
      >
        <nav ref="strip" v-if="showStrip" class="dock-photos" aria-label="Saved skies">
          <button
            v-for="row in items"
            :key="row.id"
            :aria-label="'Preview ' + row.name + ' · ' + label(row)"
            :aria-pressed="row.id === item?.id"
            @click="emit('select', row)"
          >
            <ObservationPhoto :library="library" :item="row" />
            <Check v-if="row.id === item?.id" :size="17" aria-hidden="true" />
            <span class="dock-label">{{ label(row) }}</span>
          </button>
        </nav>
        <div class="dock-row">
          <div class="dock-identity">
            <div role="status" aria-atomic="true">
              <strong dir="auto">{{ title }}</strong>
              <small v-if="time">{{ site }} · {{ time.day }} · {{ time.short }}</small>
            </div>
            <button
              v-if="item && stopAt() !== undefined"
              :disabled="!ready"
              class="crossing"
              :aria-label="crossingStatus ? 'Play crossing again' : 'Preview crossing'"
              @click="again"
            >
              <component :is="crossingStatus ? RotateCcw : Play" :size="13" /><span>{{
                crossingStatus ? 'Again' : 'Crossing'
              }}</span>
            </button>
            <button
              v-if="item"
              class="square"
              aria-label="Observation options"
              @click="emit('options', item)"
            >
              <Ellipsis :size="18" />
            </button>
          </div>
          <div class="dock-controls" v-if="item">
            <template v-if="items.length > 1">
              <button class="square" aria-label="Previous saved sky" @click="step(-1)">
                <ChevronLeft :size="19" />
              </button>
              <button class="square" aria-label="Next saved sky" @click="step(1)">
                <ChevronRight :size="19" />
              </button>
              <button
                ref="toggle"
                class="browse"
                :aria-expanded="expanded"
                @click="expanded = !expanded"
              >
                {{ expanded ? 'Hide strip' : 'Browse' }}
                <component :is="expanded ? ChevronDown : ChevronUp" :size="15" />
              </button>
            </template>
            <button class="direct" :disabled="!ready" @click="emit('open', item)">
              <component
                :is="(sky?.opening.autoplay ?? item.openingPlaying) ? Play : Pause"
                :size="13"
                fill="currentColor"
              />{{ (sky?.opening.autoplay ?? item.openingPlaying) ? 'Open & play' : 'Open paused' }}
            </button>
          </div>
          <div v-else class="dock-controls">
            <time>{{ ready ? clock : '…' }}</time>
            <button v-if="peak !== undefined" :disabled="!ready" @click="again">
              <RotateCcw :size="15" />Again
            </button>
            <button v-else :disabled="!ready" @click="engine?.toggle()">
              <component :is="playing ? Pause : Play" :size="15" />{{ playing ? 'Pause' : 'Play' }}
            </button>
            <button class="direct" @click="emit('close')"><ArrowLeft :size="15" />Back</button>
          </div>
        </div>
      </section>
    </dialog>
  </Teleport>
</template>
<style scoped>
:global(body:has(.obs-dock[open]) dialog.carbon-dialog[open]) {
  opacity: 0;
  pointer-events: none;
}
:global(body:has(.obs-dock[open]) dialog.carbon-dialog::backdrop) {
  background: transparent;
  backdrop-filter: none;
}
dialog.obs-dock[open] {
  --gap: max(12px, env(safe-area-inset-left), env(safe-area-inset-right));
  --row: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  position: fixed;
  inset: var(--visible-top, 0) 0 auto;
  background: transparent;
  padding: max(var(--gap), env(safe-area-inset-top)) var(--gap)
    max(var(--gap), env(safe-area-inset-bottom));
  margin: 0;
  width: 100%;
  height: var(--available-height, 100dvh);
  max-height: none;
  max-width: none;
  border: none;
  box-sizing: border-box;
  gap: 10px;
  overflow: auto;
}
.obs-dock::backdrop {
  background: transparent;
  backdrop-filter: none;
}
dialog.obs-dock[open] {
  border-radius: 0;
  border: none;
  box-shadow: none;
}
.obs-dock .dock-bottom {
  padding: 0;
}
.dock-top,
.dock-controls,
.dock-identity,
.eye,
.dock-row {
  display: flex;
  align-items: center;
  gap: 7px;
}
.dock-top {
  justify-content: space-between;
  width: 100%;
  z-index: 3;
}
.dock-panel {
  border-radius: var(--carbon-radius);
  background: var(--carbon-panel);
  box-shadow: var(--carbon-shadow);
  color: var(--carbon-text);
}
.eye,
button {
  font: 500 13px/1.24 var(--carbon-sans);
  color: inherit;
  min-height: var(--row);
  justify-content: center;
  white-space: nowrap;
}
.eye {
  padding-inline: 13px;
}
.eye span {
  padding-left: 10px;
  margin-left: 4px;
  border-left: 1px solid var(--carbon-line);
}
button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  padding: 0 12px;
  background: var(--carbon-field);
  border-radius: 4px;
}
button:enabled:hover {
  background: var(--carbon-hover);
}
button:disabled {
  opacity: 0.55;
}
.dock-bottom {
  margin-top: auto;
  width: min(633px, 100%);
  z-index: 2;
  container-type: inline-size;
}
.dock-row {
  padding: 9px;
  justify-content: space-between;
  gap: 10px;
}
.dock-identity {
  min-width: 0;
  flex: 1;
  padding-left: 3px;
}
.dock-identity div {
  min-width: 0;
  flex: 1;
}
.dock-identity strong,
.dock-identity small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
strong {
  font-size: 16px;
  letter-spacing: -0.24px;
}
small,
time {
  font-size: 12px;
  color: var(--carbon-soft);
}
.square {
  min-width: var(--row);
  width: var(--row);
  padding: 0;
}
.dock-identity .square {
  background: transparent;
}
.browse {
  flex: auto;
  min-width: 93px;
}
.browse[aria-expanded='true'] {
  background: var(--carbon-selected);
}
.direct {
  margin-left: auto;
  min-width: 132px;
  font-weight: 600;
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.single .direct {
  min-width: 70px;
}
.direct:enabled:hover {
  background: white;
  color: #111;
}
.dock-photos {
  position: relative;
  display: flex;
  gap: 7px;
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--carbon-selected) transparent;
  padding: 9px;
  border-bottom: 1px solid var(--carbon-line);
  overscroll-behavior: contain;
}
.dock-photos button {
  padding: 0;
  position: relative;
  overflow: hidden;
  flex: 1 0 calc(25% - 5.25px);
  min-width: 0;
  height: 74px;
}
.obs-photo,
.dock-label {
  position: absolute;
  inset: 0;
  width: 100%;
}
.dock-label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  top: auto;
  background: linear-gradient(transparent, #06080ec4 55%, #07090def);
  color: white;
  font-size: 12px;
  font-weight: 560;
  padding: 18px 4px 6px;
}
.dock-photos button > svg {
  position: absolute;
  top: 5px;
  left: 5px;
  border-radius: 50%;
  padding: 2px;
  color: #16171a;
  background: #f2f3f5;
}
.dock-photos button:focus-visible .obs-photo {
  transform: scale(0.86);
}
.dock-photos button:focus-visible .dock-label {
  background: var(--carbon-focus);
  color: var(--carbon-focus-text);
}
.dock-wait {
  position: absolute;
  inset: 0;
  background: var(--carbon-deep);
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 12px;
  padding: 60px 18px 200px;
  text-align: center;
}
.dock-wait p {
  max-width: 34ch;
}
@media (max-width: 700px), (pointer: coarse) {
  .dock-bottom {
    max-width: 428px;
  }
  .dock-photos button {
    height: 65px;
  }
}
@media (min-width: 701px) and (pointer: fine) {
  .obs-dock[open] {
    --row: 39px;
    --gap: 18px;
  }
}
@container (max-width:575px) {
  .dock-row {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
  }
  .dock-identity {
    min-height: var(--row);
  }
  .dock-controls {
    gap: 5px;
  }
  .direct {
    min-width: 120px;
  }
  .dock-controls time {
    margin-right: auto;
  }
}
@container (max-width:355px) {
  .direct {
    min-width: 0;
    padding-inline: 9px;
  }
  .dock-controls button {
    font-size: 12px;
  }
  .direct svg,
  .browse svg {
    display: none;
  }
  .browse {
    min-width: 0;
    padding-inline: 4px;
  }
  .dock-photos .dock-label {
    font-size: 11px;
  }
}
@media (max-height: 480px) {
  .obs-dock[open] {
    --row: 38px;
    --gap: 8px;
  }
  .dock-wait {
    padding: 45px 12px 135px;
  }
  .dock-photos button {
    height: 55px;
  }
  .dock-photos {
    padding: 5px;
  }
  .dock-row {
    padding: 5px;
  }
}
@container (min-width:576px) and (max-width:640px) {
  .crossing span {
    display: none;
  }
}
@container (max-width:368px) {
  .crossing span {
    display: none;
  }
}
@media (max-width: 340px) {
  .dock-top button,
  .eye {
    font-size: 12px;
    padding-inline: 8px;
  }
  .eye > svg {
    display: none;
  }
}
</style>
