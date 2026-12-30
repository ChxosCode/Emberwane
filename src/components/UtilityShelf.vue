<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { Ellipsis, Move, ScanEye, CircleQuestionMark, Pause, Play } from '@lucide/vue'
import CurrentView from './CurrentView.vue'
import PanelClose from './PanelClose.vue'
import { availableFocusTarget, useCompactPanel } from '../observer/usePanelFocus'
import { useShortcuts } from '../observer/shortcuts'
import type { ViewSnapshot } from '../observer/readingSummary'

const props = defineProps<{
  currentView: (cameraHeld?: boolean) => ViewSnapshot
  playing: boolean
  held: boolean
  inspecting: boolean
  compact: boolean
  study: boolean
}>()
const emit = defineEmits<{ hold: [boolean]; fallback: [] }>()
const shortcuts = useShortcuts()
const narrow = useCompactPanel('(max-width: 900px), (max-height: 600px)')
const tools = [
  { id: 'view', name: 'Current view', icon: ScanEye },
  { id: 'camera', name: 'Camera', icon: Move },
  { id: 'help', name: 'Help', icon: CircleQuestionMark },
  { id: 'more', name: 'More', icon: Ellipsis },
] as const
type Destination = (typeof tools)[number]['id']
type Tool = Exclude<Destination, 'view'>
const active = ref<Tool | null>(null)
const title = computed(() =>
  active.value === 'more'
    ? props.inspecting
      ? 'More actions'
      : 'Viewing utilities'
    : active.value === 'camera'
      ? 'Camera'
      : 'Help',
)
const destinations = computed(() =>
  tools.filter(({ id }) => {
    if (props.study) return id === 'camera'
    return id !== 'more' || !props.inspecting || props.compact
  }),
)
const status = computed(() =>
  active.value === 'camera' || props.held
    ? 'Time held'
    : props.playing
      ? 'Playing'
      : 'Playback paused',
)
const dialog = useTemplateRef('dialog')
const menuBody = useTemplateRef('menuBody')
const reading = useTemplateRef('reading')
const snapshot = shallowRef<ViewSnapshot | null>(null)
const cameraVisited = ref(false)
const helpVisited = ref(false)
let resume: HTMLElement | null = null
let opener: HTMLElement | null = null
let readingOrigin: HTMLElement | null = null

function focused() {
  const el = document.activeElement
  return el instanceof HTMLElement && el !== document.body ? el : null
}
function restore(target: HTMLElement | null) {
  if (document.querySelector('dialog[open]')) return
  if (target && availableFocusTarget(target)) target.focus({ preventScroll: true })
  else emit('fallback')
}

function dismissReading(restoreFocus = true) {
  if (!snapshot.value) return false
  snapshot.value = null
  if (!active.value) endVisit()
  const original = readingOrigin
  readingOrigin = null
  if (restoreFocus) {
    if (active.value) focusTool()
    else void nextTick(() => restore(original))
  }
  return true
}
function endVisit() {
  helpVisited.value = cameraVisited.value = false
}
function close(restoreFocus = true) {
  if (!active.value) return
  const camera = active.value === 'camera'
  active.value = null
  // Moving to the reading is still part of this visit. Retain corrections
  // and the selected reference topic until the last surface closes.
  if (!snapshot.value) endVisit()
  if (camera) emit('hold', false)
  dialog.value?.close()
  const previous = opener
  opener = null
  if (restoreFocus)
    void nextTick(() => {
      if (active.value) return
      if (snapshot.value) reading.value?.focus()
      else if (camera && !props.compact && previous?.getAttribute('aria-label') === 'More') {
        restore(document.querySelector<HTMLElement>('.hud button[aria-label="Camera"]'))
      } else restore(previous)
    })
}
function reset() {
  dismissReading(false)
  close(false)
}
onBeforeUnmount(reset)

function focusTool(target: HTMLElement | null = null) {
  const menu = dialog.value
  if (!menu?.open) return
  if (target && menu.contains(target) && availableFocusTarget(target)) {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center' })
    return
  }
  const autofocus =
    active.value === 'camera' ? menu.querySelector<HTMLElement>('[autofocus]') : null
  const control = autofocus ?? menu.querySelector<HTMLElement>('.utility-close')
  control?.focus({ preventScroll: true })
}
function show(next: Destination, launcher?: EventTarget | null) {
  const from = active.value
  // A WebKit pointer click may leave focus on the previous control.
  const source = launcher instanceof HTMLElement ? launcher : focused()
  if (next === 'view') {
    const origin = from ? opener : source
    if (!snapshot.value) {
      readingOrigin = origin
      snapshot.value = props.currentView(from === 'camera')
    }
    if (from) close(false)
    void nextTick(() => reading.value?.focus())
    return
  }
  // Opening a native dialog blurs More. Save the intended focus target first.
  const target = next === 'more' ? resume : null
  resume = null
  if (!from) opener = source
  if ((from === 'camera') !== (next === 'camera')) emit('hold', next === 'camera')
  active.value = next
  if (next === 'camera') cameraVisited.value = true
  if (next === 'help') helpVisited.value = true
  void nextTick(() => {
    if (active.value !== next || !dialog.value) return
    if (!dialog.value.open) dialog.value.showModal()
    if (next === 'more') menuBody.value?.scrollTo(0, 0)
    focusTool(target)
  })
}

// When a rotation parks the reading behind the shelf, move keyboard focus
// to the frontmost tool. Never replace the captured data on reflow.
watch(narrow, (small) => {
  if (small && active.value && reading.value?.containsFocus()) focusTool()
})

// Close before dispatching an action so native dialog focus returns to More
// before an action opens another dialog, starts a study or hides the interface.
function activate(event: MouseEvent) {
  const button = event.target instanceof Element && event.target.closest('button')
  if (
    button &&
    !button.matches(':disabled') &&
    (button.closest('.jumps') ||
      !button.matches('[aria-pressed], [aria-expanded], #more-camera .ui-icon'))
  )
    close(false)
}

function focusOnOpen(target: HTMLElement, launcher: HTMLButtonElement | null): boolean {
  const menu = dialog.value
  if (!launcher || !menu || menu.open || !menu.contains(target) || target.matches(':disabled'))
    return false
  launcher.focus({ preventScroll: true })
  if (document.activeElement !== launcher) return false
  resume = target
  launcher.addEventListener('blur', () => (resume = null), { once: true })
  return true
}

// Teleport keeps the actual button or select, but moving it drops DOM focus.
// Only hand off if it crossed the menu boundary and nobody else took focus.
function beforeReflow(focused: Element | null) {
  const menu = dialog.value
  const source = resume ?? focused
  if (
    (active.value && active.value !== 'more') ||
    !menu ||
    !(source instanceof HTMLElement) ||
    source === document.body
  )
    return
  const inside = menu.contains(source)
  const exit = source.dataset.exit
  const action = source.dataset.name ?? source.getAttribute('aria-label')
  const tool = action === 'Camera' || action === 'Help' ? action : null
  return (launcher: HTMLButtonElement | null) => {
    const active = document.activeElement
    if (active !== document.body && active !== focused && active !== launcher) return
    if (document.querySelector('dialog[open]') && !menu.open) return
    // Inline exits are remounted. A grouped desktop exit belongs to a
    // separate dialog, so focus its launcher without opening a second menu.
    // Help and Camera move to the shared rail, not the action list.
    if (tool) {
      if (!inside) {
        const button = menu.querySelector<HTMLElement>('[data-name="' + tool + '"]')
        if (button) focusOnOpen(button, launcher)
      } else if (!menu.open) {
        const button = Array.from(
          document.querySelectorAll<HTMLElement>('.hud [aria-label="' + tool + '"]'),
        ).find(availableFocusTarget)
        button?.focus({ preventScroll: true })
      }
      return
    }
    const target = exit
      ? (document.querySelector<HTMLElement>(`[data-exit="${exit}"]`) ?? source)
      : source
    if (!inside) {
      focusOnOpen(target, launcher)
    } else if (!menu.contains(target)) {
      const destination = target.closest('#workspace-exits')
        ? document.querySelector<HTMLButtonElement>('[aria-controls="workspace-exits"]')
        : target
      if (destination && availableFocusTarget(destination)) {
        close(false)
        destination.focus({ preventScroll: true })
      } else if (menu.open) {
        menu.querySelector('button')?.focus()
      }
    }
  }
}
function closeMore() {
  if (active.value === 'more') close(false)
}
defineExpose({
  hasReading: computed(() => !!snapshot.value),
  show,
  reset,
  dismissReading,
  closeMore,
  beforeReflow,
  focusOnOpen,
})
</script>
<template>
  <!-- A single snapshot moves into the native top layer for the duration
       of a utility visit. No resampling, even on viewport changes. -->
  <Teleport defer to="#utility-reading" :disabled="!active">
    <CurrentView
      v-if="snapshot"
      v-show="!active || !narrow"
      ref="reading"
      :snapshot="snapshot"
      :paired="!!active"
      :inspecting="inspecting"
      :status="status"
      @refresh="snapshot = currentView(active === 'camera')"
      @help="show('help')"
      @dismiss="dismissReading()"
    />
  </Teleport>
  <dialog
    ref="dialog"
    class="utility-shelf carbon-surface"
    :data-tool="active"
    aria-labelledby="utility-title"
    aria-describedby="utility-status"
    @click.self="close()"
    @cancel.prevent="close()"
    @close="!dialog?.open && close()"
  >
    <div id="utility-reading"></div>
    <div class="utility-frame">
      <div class="utility-head">
        <h2 id="utility-title">{{ title }}</h2>
        <span id="utility-status"
          ><component :is="status === 'Playing' ? Play : Pause" :size="12" aria-hidden="true" />{{
            status
          }}</span
        >
        <PanelClose
          class="utility-close"
          :label="'Close ' + title.toLowerCase()"
          @click="close()"
        />
      </div>
      <nav v-if="destinations.length > 1" aria-label="Utilities" class="utility-nav">
        <button
          v-for="item in destinations"
          :key="item.id"
          :data-name="item.name"
          type="button"
          :aria-current="item.id === active ? 'page' : undefined"
          :aria-keyshortcuts="shortcuts && item.id === 'view' ? 'S' : undefined"
          :aria-description="
            item.id === 'view' && snapshot ? 'Return to captured reading' : undefined
          "
          @click="show(item.id)"
        >
          <component :is="item.icon" :size="17" aria-hidden="true" />
          <span>{{ item.name }}</span>
        </button>
      </nav>
      <div class="utility-main">
        <div v-if="cameraVisited" v-show="active === 'camera'" class="utility-content">
          <slot name="camera" />
        </div>
        <div v-if="helpVisited" v-show="active === 'help'" class="utility-content">
          <slot name="help" :visible="active === 'help'" />
        </div>
        <div
          ref="menuBody"
          v-show="active === 'more'"
          class="actions ui-controls ui-scroll"
          @click.capture="activate"
        >
          <div id="more-exits"></div>
          <div id="more-playback" class="ui-controls"></div>
          <div id="more-camera" class="ui-controls"></div>
          <div id="more-scenario">
            <strong>{{ inspecting ? 'Work' : 'Observation' }}</strong>
          </div>
          <div id="more-display"><strong>Display</strong></div>
        </div>
      </div>
    </div>
  </dialog>
</template>
<style scoped>
.utility-shelf {
  --target: var(--carbon-row);
  --start: max(var(--visible-top), calc(var(--carbon-gap) + 62px));
  --end: max(var(--visible-bottom), calc(var(--carbon-gap) + 62px));
  --room: calc(100dvh - var(--start) - var(--end));
  position: fixed;
  inset: var(--start) max(var(--carbon-gap), env(safe-area-inset-right)) auto auto;
  width: 414px;
  max-height: var(--room);
  margin: 0;
  overflow: visible;
  pointer-events: auto;
  background: transparent;
  border: none;
  box-shadow: none;
  border-radius: var(--carbon-radius);
}
/* A translated native dialog would move the fixed reading during entry. */
.utility-shelf[open] {
  animation: none;
}
.utility-shelf[open] .utility-frame {
  animation: ui-enter var(--dialog-time) ease-out;
}
.utility-shelf::backdrop {
  background: transparent;
  backdrop-filter: none;
}
/* Keep the utility destinations next in the Tab order after Close,
   whether they sit above the actions or on the right. */
.utility-frame {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto minmax(0, 1fr);
  max-height: var(--room);
  border-radius: inherit;
  overflow: hidden;
  background: var(--carbon-panel);
  box-shadow: var(--carbon-shadow);
}
.utility-main {
  grid-column: 1;
  grid-row: -2;
  min-height: 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.utility-head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 6px 5px 14px;
  background: var(--carbon-deep);
  border-bottom: 1px solid var(--line);
}
h2 {
  font-size: 15px;
  letter-spacing: -0.15px;
  margin: 0 auto 0 0;
  padding: 0;
}
#utility-status {
  font-size: 12px;
  color: var(--carbon-soft);
  display: flex;
  align-items: center;
  gap: 5px;
}
.utility-head .utility-close {
  width: var(--carbon-row);
  height: var(--carbon-row);
  flex: none;
  background: transparent;
}
.utility-content {
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.utility-content :deep(.help-body) {
  width: 100%;
}
.utility-nav {
  grid-row: 1 / -1;
  grid-column: 2;
  display: flex;
  flex-direction: column;
  padding: 6px;
  gap: 3px;
  flex: none;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--carbon-deep);
  border-left: 1px solid var(--line);
  width: 78px;
}
.utility-nav button {
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  font: 500 12px/1.2 var(--font-ui);
  text-align: center;
  color: var(--secondary);
  border-radius: var(--carbon-control);
  min-height: 54px;
  padding: 5px 3px;
  flex: none;
  width: 100%;
  overflow-wrap: anywhere;
}
.utility-nav button:hover,
.utility-close:hover {
  background: var(--carbon-hover);
}
.utility-nav button[aria-current] {
  background: var(--carbon-selected);
  color: var(--text);
  font-weight: 600;
}
.utility-nav button[aria-current] svg {
  stroke-width: 2.6;
}
.utility-nav button[aria-current] span::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  margin: 0 4px 2px 0;
  border-radius: 50%;
  background: currentColor;
}
@media (max-height: 280px) {
  .utility-head #utility-status {
    font-size: 11px;
  }
}
.actions {
  padding: 12px;
  display: grid;
  gap: 12px;
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding-block: 6px;
}
.actions > div {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.actions > div:not(:has(button, select, input)) {
  display: none;
}
.actions strong {
  font-size: 13px;
  font-weight: 500;
  color: var(--secondary);
  margin: 0 6px 3px;
}
.actions :deep(button),
.actions :deep(select) {
  min-height: var(--target);
  overflow-wrap: anywhere;
}
:is(#more-display, #more-scenario) :deep(button) {
  justify-content: flex-start;
  gap: 10px;
  padding-inline: 10px;
}
:is(#more-display, #more-scenario) :deep(svg) {
  width: 17px;
  height: 17px;
  flex: none;
}
@media (min-width: 761px) and (min-height: 601px) {
  .utility-shelf[data-tool='help'] {
    width: 476px;
  }
  .utility-shelf[data-tool='more'] {
    width: 368px;
  }
}
@media (max-height: 600px), (max-width: 760px) {
  .utility-shelf {
    --start: max(10px, var(--visible-top));
    --end: max(10px, var(--visible-bottom));
    width: min(412px, 100vw - 24px);
    inset: auto max(12px, env(safe-area-inset-right)) var(--end) auto;
  }
  .utility-head {
    padding-block: 0;
  }
  .utility-nav {
    padding: 4px;
    width: 72px;
  }
  .actions {
    padding: 9px;
  }
}
@media (max-width: 760px) and (orientation: portrait), (max-width: 519px) {
  .utility-shelf {
    --end: max(12px, var(--visible-bottom));
    width: calc(100vw - 24px);
  }
  .utility-frame {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  .utility-nav {
    grid-row: 1;
    grid-column: 1;
    border-left: none;
    border-bottom: 1px solid var(--line);
    width: 100%;
    flex-direction: row;
  }
  .utility-nav button {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    gap: 3px;
    padding: 3px;
  }
}
@media (max-height: 440px) and (min-width: 520px) {
  .utility-shelf[data-tool='more'],
  .utility-shelf[data-tool='help'] {
    width: min(560px, 100vw - 24px);
  }
  .utility-shelf[data-tool='camera'] {
    width: min(412px, 100vw - 24px);
  }
  .actions :is(#more-display, #more-scenario):has(button) {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
  }
  .actions strong {
    grid-column: 1/-1;
  }
}
@media (max-height: 275px), (max-width: 519px) and (max-height: 400px) {
  .utility-nav button {
    min-height: 36px;
  }
  .utility-head {
    padding-left: 7px;
  }
  .utility-head .utility-close {
    height: 36px;
    min-height: 36px;
  }
}
:global(html[data-keyboard] .utility-shelf[data-tool='camera']) {
  --start: max(4px, var(--visible-top));
  --end: max(4px, var(--visible-bottom));
}
/* A software keyboard can leave as little as one field and its correction. */
:global(html[data-short-keyboard] .utility-shelf[data-tool='camera'] .utility-nav) {
  display: none;
}
:global(html[data-short-keyboard] .utility-shelf[data-tool='camera'] .utility-head) {
  padding-block: 0;
}
:global(html[data-short-keyboard] .utility-shelf[data-tool='camera'] .controls) {
  padding-block: 4px;
}
</style>
