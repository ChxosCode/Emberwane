<script setup lang="ts">
import { computed, ref } from 'vue'
import { useShortcuts, useShortcutTitle } from '../observer/shortcuts'
import { ChevronDown, ChevronUp, ChevronRight, Grid2X2, Eye, Wind } from '@lucide/vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import { flightToolFor, flightTools, toggleTool } from '../observer/flightTools'
import { useNavigationSurfaces } from '../observer/navigationSurfaces'
import { draggedSize, type SheetSize } from '../observer/useInspectorLayout'
import { useGrip } from '../observer/useGrip'
import PanelClose from './PanelClose.vue'

const {
  inspection: ui,
  size,
  compact,
  rail,
  title,
} = defineProps<{
  inspection: FlightInspection
  size: SheetSize
  compact: boolean
  rail: boolean
  title: string
}>()
const emit = defineEmits<{ resize: [size: SheetSize | 'reopen']; train: []; recovery: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const shortcuts = useShortcuts()
const shortcut = useShortcutTitle()
const surfaces = useNavigationSurfaces()
const active = computed(() => flightToolFor(ui.panel))
const folded = computed(() => size === 'collapsed')
const primary = flightTools.filter((t) => t.id === 'models' || t.id === 'experiment')
const lightingTools = flightTools.filter((t) =>
  ['emission', 'appearance', 'illumination'].includes(t.id),
)
const specialist = computed(() => !!active.value && lightingTools.includes(active.value))
const groups = [
  ['Read and compare', flightTools.slice(0, 2)],
  ['Experiment and render', flightTools.slice(2, 6)],
] as const
const afterFlight = flightTools.find((tool) => tool.id === 'after')!
const studyReason = computed(() => {
  if (ui.canStudy) return ''
  if (ui.thermalReason) return ui.thermalReason
  if (ui.pending.includes('experiment')) return 'Waiting for the experiment result.'
  if (ui.current === 'experiment' && ui.errors.experiment)
    return 'The trial failed. Review the result in Experiment.'
  if (ui.errors.thermal) return 'Thermal failed. Close Tools to review the calculation.'
  if (ui.pending.includes('thermal')) return 'Waiting for the Thermal result.'
  return 'Both studies need Thermal. Choose it in After flight.'
})
function study(destination: 'train' | 'recovery') {
  if (!ui.canStudy) return
  dialog.value?.close()
  if (destination === 'train') emit('train')
  else emit('recovery')
}
const gain = computed(() =>
  ui.thermal && ui.appearance.illumination.mode === 'inspect'
    ? ui.appearance.illumination.gain
    : null,
)
function showWatch() {
  ui.panel = null
  emit('resize', 'reopen')
}
function choose(tool: (typeof flightTools)[number], fromMenu = false) {
  dialog.value?.close()
  if (active.value === tool && surfaces.reopenTool(fromMenu)) return
  ui.panel = toggleTool(ui.panel, tool)
}
const { cue, events } = useGrip<SheetSize | 'reopen'>(
  () => rail,
  (delta) => {
    if (delta === 'tap') return folded.value ? 'reopen' : 'collapsed'
    if (rail) return delta < 0 === folded.value ? null : folded.value ? 'reopen' : 'collapsed'
    const next = draggedSize(size, delta)
    return next === size ? null : next
  },
  (next) => emit('resize', next),
)
</script>
<template>
  <nav class="flight-tools" :class="{ specialist }" aria-label="Flight tools">
    <button
      type="button"
      class="watch"
      aria-label="Watch"
      title="Watch"
      :aria-pressed="!ui.panel"
      @click="showWatch"
    >
      <Eye /><span v-if="!specialist">Watch</span>
    </button>
    <button
      v-for="tool in specialist ? lightingTools : primary"
      :key="tool.id"
      type="button"
      :aria-pressed="active === tool"
      :aria-description="tool.description"
      :aria-label="tool.id === 'experiment' ? 'Edit experiment' : tool.label"
      :title="tool.label + ' · ' + tool.description"
      @click="choose(tool)"
    >
      <component :is="tool.icon" /><span>{{ tool.label }}</span>
    </button>
    <button
      type="button"
      class="trigger"
      aria-label="Tools"
      title="Flight tools"
      :aria-description="active?.label"
      aria-haspopup="dialog"
      :data-active="!!ui.panel && !specialist && (!active || !primary.includes(active))"
      @click="dialog?.showModal()"
    >
      <Grid2X2 /><span>Tools</span><small v-if="gain">×{{ gain }}</small>
    </button>
    <div class="editor-handle">
      <button
        type="button"
        data-resize-editor
        class="handle-grip"
        :aria-label="
          compact && ui.panel
            ? (folded ? 'Reopen ' : 'Collapse ') + title
            : folded
              ? 'Open editor'
              : 'Fold editor'
        "
        :aria-expanded="!folded"
        :aria-keyshortcuts="shortcuts ? 'K' : undefined"
        :title="shortcut(folded ? 'Open editor' : 'Fold editor', 'K')"
        :data-grip-direction="cue"
        v-on="events"
      >
        <component :is="folded !== (compact && !rail) ? ChevronDown : ChevronUp" />
        <span>{{ folded ? 'Open' : 'Fold' }}</span>
      </button>
    </div>
    <dialog
      ref="dialog"
      class="carbon-surface"
      aria-labelledby="tool-title"
      @click.self="dialog?.close()"
    >
      <h2 id="tool-title">Flight tools</h2>
      <PanelClose class="close" label="Close tools" @click="dialog?.close()" />
      <div class="destinations">
        <section>
          <h3>
            <button
              type="button"
              :aria-pressed="active === afterFlight"
              :aria-label="afterFlight.label"
              aria-description="Study details and Thermal setup"
              @click="choose(afterFlight, true)"
            >
              {{ afterFlight.label }}
              <span>Details</span><ChevronRight />
            </button>
          </h3>
          <p v-if="studyReason" id="study-reason">{{ studyReason }}</p>
          <button
            type="button"
            aria-label="Train"
            :aria-describedby="studyReason ? 'study-reason train-summary' : 'train-summary'"
            :disabled="!ui.canStudy"
            @click="study('train')"
          >
            <Wind />
            <span
              >Train<small id="train-summary"
                >{{ ui.trainEnabled ? 'Resume' : 'Follow' }} the glowing trail and adjust
                wind.</small
              ></span
            >
            <ChevronRight />
          </button>
          <button
            type="button"
            aria-label="Observer recovery"
            :aria-describedby="studyReason ? 'study-reason recovery-summary' : 'recovery-summary'"
            :disabled="!ui.canStudy"
            @click="study('recovery')"
          >
            <Eye />
            <span
              >Observer recovery<small id="recovery-summary"
                >Compare two observers after the flash.</small
              ></span
            >
            <ChevronRight />
          </button>
        </section>
        <section v-for="[label, tools] in groups" :key="label">
          <h3>{{ label }}</h3>
          <button
            v-for="tool in tools"
            :key="tool.id"
            type="button"
            :aria-pressed="active === tool"
            :aria-keyshortcuts="shortcuts ? tool.shortcut : undefined"
            :aria-description="tool.description"
            :aria-label="tool.id === 'experiment' ? 'Edit experiment' : tool.label"
            @click="choose(tool, true)"
          >
            <component :is="tool.icon" />
            <span
              >{{ tool.label
              }}<small
                >{{ tool.description
                }}{{ tool.requiresThermal && !ui.thermal ? ' · Needs Thermal' : '' }}</small
              ></span
            >
            <ChevronRight />
          </button>
        </section>
      </div>
    </dialog>
  </nav>
</template>
<style scoped>
.flight-tools {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px;
  background: var(--carbon-deep);
  border-radius: inherit;
  pointer-events: auto;
  container: tools / inline-size;
}
.flight-tools .editor-handle {
  margin: 0;
  padding: 0;
  position: static;
  border: 0;
  background: transparent;
}
.flight-tools .handle-grip::before {
  display: none;
}
.flight-tools > button,
.flight-tools .handle-grip {
  position: relative;
  min-height: var(--carbon-row);
  padding: 0 5px;
  min-width: 0;
  font-size: 13px;
  font-weight: 550;
  gap: 5px;
  flex: 1 1 auto;
  background: transparent;
  justify-content: center;
  border-radius: var(--carbon-control);
}
.flight-tools .handle-grip {
  color: var(--secondary);
  min-width: var(--carbon-row);
}
.flight-tools :is(button:hover, button[data-grip-direction]) {
  background: var(--carbon-hover);
}
.flight-tools > button[aria-pressed='true']::after,
.flight-tools > button[data-active='true']::after {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}
.flight-tools svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.trigger small {
  position: absolute;
  right: 0;
  top: -5px;
  background: var(--carbon-panel);
}
dialog {
  width: min(400px, 94vw);
  padding: 16px;
  background: var(--carbon-panel);
  color: var(--text);
}
dialog[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
.destinations {
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.destinations section {
  padding: 0;
}
.destinations p {
  margin: 0 0 6px;
}
.destinations h3 {
  margin: 12px 0 6px;
  color: var(--secondary);
  font-size: 13px;
}
.destinations h3 button {
  color: inherit;
  font-weight: inherit;
  gap: 4px;
}
.destinations h3 span {
  margin-left: auto;
  font-weight: 400;
}
.destinations h3 svg:last-child {
  margin: 0;
}
.destinations button {
  display: flex;
  align-items: center;
  text-align: left;
  justify-content: start;
  width: 100%;
  min-height: 44px;
  padding: 8px;
  gap: 12px;
  white-space: normal;
}
.destinations svg:last-child {
  margin-left: auto;
}
.destinations small {
  display: block;
  color: var(--secondary);
  font-size: 13px;
  font-weight: 400;
}
@container tools (max-width:404px) {
  .flight-tools > button:not(.trigger) svg,
  .flight-tools .handle-grip span,
  .trigger span {
    display: none;
  }
  .flight-tools > button.trigger {
    flex: 0 0 var(--carbon-row);
  }
}
@container tools (max-width:324px) {
  .flight-tools > button,
  .flight-tools .handle-grip {
    padding: 0 2px;
    gap: 2px;
    font-size: 12px;
  }
  .flight-tools > button[aria-pressed='true']::after {
    width: 4px;
    height: 4px;
  }
}
@container tools (max-width:270px) {
  .flight-tools > button.trigger,
  .flight-tools .handle-grip {
    min-width: 32px;
    flex-basis: 32px;
  }
  .flight-tools > button {
    padding-inline: 0;
  }
}

.flight-tools.specialist .watch,
.flight-tools.specialist .trigger {
  flex: 0 0 var(--carbon-row);
}
.flight-tools.specialist .trigger span,
.flight-tools.specialist > button:not(.trigger, .watch) svg,
.flight-tools.specialist .handle-grip span {
  display: none;
}
.flight-tools.specialist .watch svg {
  display: block;
}
.flight-tools.specialist > button:not(.trigger, .watch) {
  padding-inline: 3px;
  letter-spacing: -0.15px;
}
@container tools (max-width: 372px) {
  .flight-tools.specialist > button[aria-pressed='true']::after {
    display: none;
  }
  .flight-tools.specialist .watch,
  .flight-tools.specialist .trigger,
  .flight-tools.specialist .handle-grip {
    flex-basis: 34px;
    min-width: 34px;
  }
}
@container tools (max-width: 348px) {
  .flight-tools.specialist .watch {
    display: none;
  }
  .flight-tools.specialist > button:not(.trigger) {
    font-size: 12px;
    padding-inline: 1px;
  }
}
@container tools (max-width: 304px) {
  .flight-tools.specialist .trigger,
  .flight-tools.specialist .handle-grip,
  .flight-tools.specialist > button[aria-pressed='false'] {
    min-width: 36px;
    flex: 0 0 36px;
  }
  .flight-tools.specialist > button[aria-pressed='false'] span {
    display: none;
  }
  .flight-tools.specialist > button[aria-pressed='false'] svg {
    display: block;
  }
}
</style>
