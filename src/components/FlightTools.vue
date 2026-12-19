<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useShortcuts, useShortcutTitle } from '../observer/shortcuts'
import { ChevronDown, ChevronRight, PanelsTopLeft } from '@lucide/vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import { flightToolFor, flightTools, toggleTool } from '../observer/flightTools'
import { useCompactPanel } from '../observer/usePanelFocus'
import { flightToolsQuery } from '../observer/compactLayout'
import { useNavigationSurfaces } from '../observer/navigationSurfaces'
import PanelClose from './PanelClose.vue'

const { inspection: ui } = defineProps<{ inspection: FlightInspection }>()
const dialog = ref<HTMLDialogElement | null>(null)
const compact = useCompactPanel(flightToolsQuery)
const shortcuts = useShortcuts()
const shortcut = useShortcutTitle()
const surfaces = useNavigationSurfaces()
const nav = ref<HTMLElement | null>(null)
const active = computed(() => flightToolFor(ui.panel))
const gain = computed(() =>
  ui.thermal && ui.appearance.illumination.mode === 'inspect'
    ? ui.appearance.illumination.gain
    : null,
)
function choose(tool: (typeof flightTools)[number]) {
  dialog.value?.close()
  // In the chooser a destination always opens. Retain the mounted editor
  // and its exact subsection, including Material and Breakup.
  if (compact.value && active.value === tool) {
    surfaces.reopenTool(true)
    return
  }
  ui.panel = toggleTool(ui.panel, tool)
}
watch(compact, async (small) => {
  const inside = nav.value?.contains(document.activeElement)
  dialog.value?.close()
  await nextTick()
  if (!inside || document.querySelector('dialog[open]')) return
  const target = small ? '.trigger' : '.strip [aria-pressed="true"]'
  const first =
    nav.value?.querySelector<HTMLElement>(target) ??
    nav.value?.querySelector<HTMLElement>('.strip button')
  first?.focus({ preventScroll: true })
})
</script>
<template>
  <nav ref="nav" class="flight-tools" aria-label="Flight tools">
    <button
      v-if="compact"
      type="button"
      class="trigger glass"
      aria-label="Tools"
      :aria-description="active?.label"
      aria-haspopup="dialog"
      @click="dialog?.showModal()"
    >
      <component :is="active?.icon ?? PanelsTopLeft" :size="16" />
      <span>Tools</span><span v-if="active" class="tool-name">{{ active.label }}</span>
      <ChevronDown :size="14" />
      <small v-if="gain" class="boost">×{{ gain }}</small>
    </button>
    <dialog ref="dialog" aria-labelledby="tool-title" @click.self="dialog?.close()">
      <h2 id="tool-title">Flight tools</h2>
      <PanelClose class="close" label="Close tools" @click="dialog?.close()" />
      <div id="compact-tools"></div>
    </dialog>
    <Teleport to="#compact-tools" :disabled="!compact" defer>
      <div class="destinations ui-controls" :class="compact ? 'list' : 'strip glass'">
        <button
          v-for="tool in flightTools"
          :key="tool.id"
          :aria-pressed="active === tool"
          :aria-keyshortcuts="shortcuts ? tool.shortcut : undefined"
          :aria-description="tool.description"
          :aria-label="tool.id === 'experiment' ? 'Edit experiment' : tool.label"
          :title="shortcut(tool.description, tool.shortcut)"
          @click="choose(tool)"
        >
          <component :is="tool.icon" class="symbol" :size="16" />
          <span
            >{{ tool.label
            }}<small v-if="compact"
              >{{ tool.description
              }}{{ tool.requiresThermal && !ui.thermal ? ' · Needs Thermal' : '' }}</small
            ></span
          >
          <ChevronRight v-if="compact" :size="16" />
          <small v-if="!compact && tool.id === 'illumination' && gain" class="boost"
            >×{{ gain }}</small
          >
        </button>
      </div>
    </Teleport>
  </nav>
</template>
<style scoped>
.flight-tools {
  pointer-events: auto;
  min-width: 0;
  margin-inline: auto;
}
.strip {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-panel);
}
.strip button {
  position: relative;
  white-space: nowrap;
  min-height: 32px;
  font-size: var(--size-note);
  padding-inline: var(--space-2);
}
.strip button:not([aria-pressed='true']):not(:hover) {
  background: none;
}
.strip .symbol {
  color: var(--secondary);
}
.strip button[aria-pressed='true'] .symbol {
  color: var(--mint);
}
.boost {
  position: absolute;
  top: calc(100% - 5px);
  right: 0;
  background: var(--control);
  padding: 2px 4px;
  border-radius: 6px;
  color: var(--action-hover);
  font-size: var(--size-axis);
}
.trigger {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: var(--icon-size);
  padding: 0 12px;
  border-radius: 100px;
  font-size: var(--size-body);
}
.trigger:has(.tool-name) {
  color: var(--mint);
}
.tool-name {
  border-left: 1px solid var(--line-strong);
  padding-left: var(--space-2);
}
dialog {
  padding: var(--space-5);
  width: min(380px, 94vw);
}
dialog[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
#compact-tools {
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.list {
  display: grid;
  gap: var(--space-1);
}
.list button {
  text-align: left;
  justify-content: start;
  gap: var(--space-3);
  min-height: var(--target);
  padding: var(--space-2);
}
.list button svg {
  flex: none;
}
.list button svg:last-child {
  margin-left: auto;
}
.list small {
  display: block;
  margin-top: 2px;
  color: var(--secondary);
  font-size: var(--size-note);
  font-weight: 400;
}
@media (max-width: 1419px) {
  .strip .symbol {
    display: none;
  }
}
/* Reserve room for spaced labels beside the example exits at both
   breakpoints, including the point where the icons return. */
@media (max-width: 1499px) {
  .strip button {
    padding-inline: var(--space-1);
  }
}
@media (max-width: 980px) and (min-width: 761px), (max-width: 580px) {
  .tool-name {
    display: none;
  }
}
@media (max-width: 580px) {
  .trigger {
    gap: 3px;
    padding: 0 6px;
  }
}
@media (max-width: 399px) {
  .trigger {
    padding: 0 8px;
  }
  .trigger svg:last-of-type {
    display: none;
  }
}
@media (max-width: 349px) {
  .trigger {
    gap: 2px;
    padding: 0 8px;
    font-size: var(--size-note);
  }
  .trigger svg {
    display: none;
  }
}
</style>
