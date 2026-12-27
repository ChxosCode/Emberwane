<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { BookOpen, RefreshCw, ScanEye } from '@lucide/vue'
import type { ViewSnapshot } from '../observer/readingSummary'
import { watchReadingCoverage } from '../observer/readingCoverage'
import ReadingValue from './ReadingValue.vue'
import PanelClose from './PanelClose.vue'

const props = defineProps<{
  snapshot: ViewSnapshot
  inspecting: boolean
  paired: boolean
  status: string
}>()
const emit = defineEmits<{ refresh: []; help: []; dismiss: [] }>()
const panel = useTemplateRef('panel')
// A paired reading is in a native modal dialog, which already makes the HUD inert.
watch(
  () => (props.paired ? null : panel.value),
  (element, _, cleanup) => {
    const hud = element?.closest('main')?.querySelector<HTMLElement>('.hud')
    if (element && hud) cleanup(watchReadingCoverage(element, hud))
  },
  { flush: 'post' },
)
const revision = ref(0)
const axes = ['Azimuth', 'Altitude', 'Field of view']
const camera = computed(() => props.snapshot.context.filter(([name]) => axes.includes(name)))
// Keep direction-specific readings (including cloud transmission and a
// selected object) in sight. The slower-changing site data can fold away.
const background = new Set(['Sky at zenith', 'Extinction', 'Sun altitude', 'Moon altitude'])
const groups = computed(() =>
  props.inspecting
    ? props.snapshot.sections
    : props.snapshot.sections.map((section) => ({
        ...section,
        rows: section.rows.filter(([name]) => !background.has(name)),
      })),
)
const other = computed(() =>
  props.inspecting
    ? props.snapshot.context
    : [
        ...props.snapshot.sections.flatMap((section) =>
          section.rows.filter(([name]) => background.has(name)),
        ),
        ...props.snapshot.context.filter(([name]) => !axes.includes(name)),
      ],
)
function refresh() {
  emit('refresh')
  revision.value++
}
defineExpose({
  focus: () => panel.value?.querySelector('button')?.focus({ preventScroll: true }),
  containsFocus: () => panel.value?.contains(document.activeElement),
})
</script>
<template>
  <div
    ref="panel"
    role="region"
    class="snapshot carbon-surface carbon-box"
    :class="{ inspecting, paired }"
    aria-labelledby="current-view"
  >
    <div class="snapshot-title">
      <h2 id="current-view"><ScanEye :size="17" aria-hidden="true" />Current view</h2>
      <small>{{ status }}</small>
      <PanelClose label="Close current view" @click="emit('dismiss')" />
    </div>
    <div class="snapshot-head">
      <div>
        {{ revision ? 'Updated' : 'Captured' }} <span class="ui-number">{{ snapshot.stamp }}</span>
      </div>
      <button type="button" class="ui-button" @click="refresh">
        <RefreshCw :size="14" aria-hidden="true" />Refresh
      </button>
      <span class="ui-sr-only" aria-live="polite" aria-atomic="true">
        <span v-if="revision" :key="revision">Snapshot refreshed.</span>
      </span>
    </div>
    <div
      class="readings ui-scroll"
      tabindex="0"
      aria-label="Captured measurements"
      role="group"
      @keydown.up.stop
      @keydown.down.stop
      @keydown.left.stop
      @keydown.right.stop
      @keydown.space.stop
    >
      <p v-if="snapshot.status" class="status">{{ snapshot.status }}</p>
      <dl v-if="!inspecting" class="angles">
        <div v-for="[name, value] in camera" :key="name" :class="{ primary: name === 'Altitude' }">
          <dt>{{ name }}</dt>
          <dd><ReadingValue :text="value" /></dd>
        </div>
      </dl>
      <div v-for="group in groups" :key="group.title" class="group">
        <h3 v-if="inspecting">{{ group.title }}</h3>
        <p v-if="group.summary"><ReadingValue :text="group.summary" /></p>
        <dl v-if="group.rows.length">
          <template v-for="[name, value] in group.rows" :key="name">
            <dt>{{ name }}</dt>
            <dd><ReadingValue :text="value" /></dd>
          </template>
        </dl>
      </div>
      <details :open="inspecting">
        <summary>Observation details</summary>
        <dl>
          <template v-for="[name, value] in other" :key="name">
            <dt>{{ name }}</dt>
            <dd><ReadingValue :text="value" /></dd>
          </template>
        </dl>
      </details>
    </div>
    <button v-if="!paired" class="guide ui-button" @click="emit('help')">
      <BookOpen :size="15" aria-hidden="true" />Reading guide
    </button>
  </div>
</template>
<style scoped>
/* Preserve geometry, local inert bindings and focus restoration on close. */
:global(.hud [data-behind-reading]) {
  visibility: hidden;
}
.snapshot {
  position: fixed;
  z-index: 7;
  --inset: max(var(--carbon-gap), env(safe-area-inset-left));
  --base: max(var(--visible-bottom), var(--carbon-gap) + 60px);
  inset: auto auto var(--base) var(--inset);
  width: min(342px, 100vw - 2 * var(--inset));
  max-height: calc(100dvh - var(--base) - max(var(--visible-top), var(--carbon-gap) + 60px));
  display: flex;
  flex-direction: column;
  user-select: text;
  overflow-wrap: anywhere;
  overflow-anchor: none;
  overflow: hidden;
  font-size: 13px;
  line-height: 1.42;
  pointer-events: auto;
}
.snapshot.inspecting:not(.paired) {
  width: min(404px, 100vw - 2 * var(--inset));
  left: auto;
  right: max(var(--carbon-gap), env(safe-area-inset-right));
}
.snapshot-title,
.snapshot-head,
h2 {
  display: flex;
  align-items: center;
  gap: 8px;
}
.snapshot-title,
.snapshot-head {
  justify-content: space-between;
  padding: 5px 12px;
  flex: none;
}
.snapshot-title {
  background: var(--carbon-deep);
  padding-right: 6px;
  border-bottom: 1px solid var(--line);
}
.snapshot-title button {
  width: var(--carbon-row);
  height: var(--carbon-row);
  background: transparent;
}
.snapshot-title button:hover {
  background: var(--carbon-hover);
}
.snapshot h2 {
  font: 600 15px/1.25 var(--font-ui);
  margin: 0 auto 0 0;
  padding: 0;
}
.snapshot-head,
.snapshot-title small,
dt {
  font-size: 13px;
  color: var(--secondary);
}
.snapshot-head {
  padding-block: 10px;
}
.snapshot-head span.ui-number {
  display: block;
  color: var(--text);
  font-size: 13px;
}
.snapshot-head button {
  flex: none;
}
.readings {
  padding: 0 13px 8px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scroll-padding-block: 10px;
}
.group {
  padding-block: 10px;
}
.group + .group,
summary,
.angles {
  border-top: 1px solid var(--line);
}
h3 {
  margin: 0;
  font-size: var(--size-section);
  color: var(--text);
}
p {
  margin: 4px 0 0;
}
.status {
  color: var(--carbon-warning);
  margin: 4px 0;
}
dl {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 8px;
  margin: 8px 0 0;
}
.angles {
  padding-top: 10px;
  grid-template-columns: 34% 1fr;
  gap: 2px 10px;
  margin: 0;
}
.angles div {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  align-items: center;
}
.angles .primary {
  grid-column: 1;
  grid-row: 1/3;
  display: block;
}
.angles dd {
  font: 14px var(--font-mono);
}
.angles .primary dd {
  text-align: left;
  font-size: 24px;
}
dd {
  margin: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
summary {
  cursor: pointer;
  font-weight: 550;
  line-height: 1.4;
  min-height: var(--carbon-row);
  padding-block: 10px;
}
.guide {
  flex: none;
  margin: 0 12px 10px;
}
@media (max-width: 760px), (max-height: 600px) {
  .snapshot {
    --base: max(var(--visible-bottom), 12px);
    inset: auto max(12px, env(safe-area-inset-right)) var(--base) auto;
    max-height: calc(var(--available-height) - 24px);
  }
  .snapshot-title {
    padding-block: 0;
  }
}
@media (max-width: 760px) and (orientation: portrait) {
  .snapshot,
  .snapshot.inspecting:not(.paired) {
    --base: max(var(--visible-bottom), 72px);
    width: calc(100vw - 2 * var(--inset));
    max-height: calc(var(--available-height) - 204px);
  }
}
@media (max-height: 440px) {
  .snapshot-head {
    padding-block: 5px;
  }
  .snapshot {
    max-height: calc(var(--available-height) - 16px);
  }
  .guide {
    margin-bottom: 6px;
  }
}
/* Use the left area reserved for a compact editor. Playback and More
   keep their normal covered-panel layout on the right. */
@media (orientation: landscape) and (min-width: 560px) and (max-height: 600px),
  (orientation: landscape) and (min-width: 560px) and (max-width: 760px) {
  .snapshot.inspecting:not(.paired) {
    inset-inline: var(--inset) auto;
    width: min(380px, 46vw, 100vw - var(--inset) - max(12px, env(safe-area-inset-right)) - 228px);
    max-height: calc(var(--available-height) - 24px);
  }
  .snapshot:not(.inspecting) {
    inset-inline: max(12px, env(safe-area-inset-left)) auto;
    width: min(336px, 100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 290px);
    max-height: calc(var(--available-height) - 24px);
  }
}
@media (min-width: 761px) and (min-height: 601px) {
  :global(.hud:has(.carbon-sky:not(.folded)) ~ .snapshot:not(.paired)) {
    left: auto;
    right: max(var(--carbon-gap), env(safe-area-inset-right));
  }
}
@media (min-width: 1061px) and (min-height: 601px) {
  :global(
    .hud:has(.carbon-sky:not(.folded)):has(.entries-panel:not(.folded)) ~ .snapshot:not(.paired)
  ) {
    margin-inline: auto;
    inset-inline: 0;
  }
}
@media (max-width: 500px) and (max-height: 460px) {
  .snapshot,
  .snapshot.inspecting:not(.paired) {
    /* Include the outermost 4px desktop controls at extreme zoom. */
    --base: max(var(--visible-bottom), 4px);
    inset-inline: max(4px, env(safe-area-inset-left)) max(4px, env(safe-area-inset-right));
    width: auto;
    max-height: calc(var(--available-height) - 8px);
  }
}
</style>
