<script setup lang="ts">
import ObserverSwitch from './ObserverSwitch.vue'
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import {
  Activity,
  ArrowLeft,
  ArrowUp,
  Atom,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Forward,
  Layers,
  Maximize2,
  MoveHorizontal,
  PanelLeftOpen,
  Repeat2,
  RotateCcw,
  Star,
  Sun,
  Wind,
  X,
} from '@lucide/vue'
import type { FlightObserver } from '../simulation/flights/observer'
import type { FlightSample } from '../simulation/solutions'
import type { Environment } from '../simulation/visibility/environment'
import { sumInventory } from '../simulation/composition'
import { ageLabel, targetCrossing } from '../observer/recoveryPlot'
import { createSurfaceProbe } from '../observer/surfacePlot'
import { useActionLayout } from '../observer/compactLayout'
import { useShortcutTitle } from '../observer/shortcuts'
import { useGrip } from '../observer/useGrip'
import type { Terrain } from '../observer/terrain'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { Recovery, RecoverySlot } from '../observer/useRecovery'
import {
  chooseReading,
  restoreReadings,
  readingLabels,
  summaryMetrics,
  flightValue,
  trainValue,
  recoveryValue,
  targetStatus,
  type SummaryKey,
  type SummarySelection,
  type SummaryWorkspace,
} from '../observer/summaryReadings'

const props = defineProps<{
  workspace: SummaryWorkspace
  selection: SummarySelection
  inspection: FlightInspection
  folded: boolean
  reopenLabel?: string
  study?: Recovery
  sample?: FlightSample | null | undefined
  receivedMag?: number | null
  observer?: FlightObserver
  peakEnvironment?: Environment | null
  terrain?: Terrain
}>()
const emit = defineEmits<{ reopen: []; switch: [slot: RecoverySlot] }>()
const { compact, rail } = useActionLayout()
const shortcut = useShortcutTitle()
const { cue, events } = useGrip(
  () => rail.value,
  (delta) =>
    delta === 'tap' || (compact.value && (rail.value ? delta > 0 : delta < 0)) ? true : null,
  () => emit('reopen'),
)
const ui = props.inspection
const study = computed(() => props.study)
const reopenName = computed(
  () =>
    props.reopenLabel ??
    (study.value
      ? 'Observer ' + study.value.slot + ' settings'
      : props.workspace === 'train'
        ? 'Train settings'
        : 'Open editor'),
)
const root = useTemplateRef('root')
const dialog = useTemplateRef('dialog')
const id = useId()
const index = ref<number | null>(null)
const keys = computed(() => props.selection.cells)
const selected = computed(() => (index.value === null ? null : keys.value[index.value]))
const icons = {
  power: Activity,
  mag: Eye,
  height: ArrowUp,
  speed: Forward,
  sodium: Atom,
  brightness: Sun,
  rec: Eye,
  src: Sun,
  drift: Wind,
  len: MoveHorizontal,
  width: Maximize2,
  deposit: Layers,
  margin: Star,
  loss: Activity,
  exposure: Sun,
  cross: Clock,
}
const tests: Partial<Record<SummaryKey, string>> = {
  rec: 'train-flux',
  drift: 'train-drift',
  margin: 'eye-margin',
}

// Keep a selected diagnostic in its position even when the new model
// temporarily cannot supply it. Choosing a reading never changes the model.
function requiresThermal(key: SummaryKey) {
  return (key === 'sodium' || key === 'brightness') && !ui.thermal
}
const options = computed(() =>
  (Object.keys(summaryMetrics[props.workspace]) as SummaryKey[]).filter(
    (key) => !index.value || key !== keys.value[0],
  ),
)
const target = computed(() => study.value?.readings?.target)
const status = computed(() => {
  const s = study.value
  if (s?.notice) return s.failed ? 'Update failed' : 'Updating…'
  return targetStatus(target.value)
})
const crossing = computed(() => {
  const s = study.value
  if (!s?.history || !s.environment || !s.observer || s.notice || !props.terrain || !ui.thermal)
    return '—'
  const result = targetCrossing(ui, s, props.terrain)
  switch (result.kind) {
    case 'already':
      return 'Already above'
    case 'none':
      return 'None in 10 min'
    case 'blocked':
      return 'Unknown'
    case 'recovered':
      return ageLabel(result.utcMs - s.history.endMs)
  }
})
const probe = computed(() => {
  const { observer, terrain, peakEnvironment: env } = props
  if (!ui.thermal || !observer || !terrain || !env) return null
  return createSurfaceProbe(
    ui.thermal,
    observer,
    terrain,
    ui.appearance.illumination,
    env.conditions.extinction,
    env.sky.site.elevationM,
    { settings: ui.appearance.surface, env, emission: ui.selectedEmission },
  )
})
const addedLux = computed(() => probe.value?.(ui.utcMs).addedLux)
const sodium = computed(() => ui.materialEmission?.signals(ui.utcMs, ui.componentId).sodium)
const deposited = computed(() =>
  ui.trainRecord ? sumInventory(ui.trainRecord.depositedMg) : undefined,
)

function reading(key: SummaryKey) {
  switch (key) {
    case 'rec':
    case 'src':
    case 'drift':
    case 'len':
    case 'width':
    case 'deposit': {
      const sample = ui.trainSample
      const matches = sample?.utcMs === ui.utcMs && sample.entryId === ui.trainRecord?.entryId
      return trainValue(key, matches ? sample : null, () => deposited.value)
    }
    case 'margin':
    case 'loss':
    case 'cross':
    case 'exposure': {
      const s = study.value
      if (!s || s.notice) return '—'
      return recoveryValue(key, target.value, s.state, () => crossing.value)
    }
    default:
      if (!ui.active) return '—'
      return flightValue(
        key,
        props.sample,
        props.receivedMag,
        () => sodium.value,
        () => addedLux.value,
      )
  }
}
function label(key: SummaryKey, primary: boolean) {
  if (key === 'rec') return compact.value ? 'Site · rel.' : 'Received · rel.'
  if (key === 'src') return 'Source · rel.'
  if (key === 'mag' && primary && !compact.value) return 'Received mag.'
  if (key === 'speed') return 'Speed'
  return readingLabels[key][(primary && !compact.value) || props.workspace === 'recovery' ? 0 : 1]
}
function description(key: SummaryKey) {
  const position = keys.value.indexOf(key)
  if (position >= 0 && position !== index.value) return 'Swap with reading ' + (position + 1)
  if (requiresThermal(key)) return 'Requires a Thermal flight or trial'
  if (key === 'cross' && crossing.value === 'Unknown') return 'Search stopped at an obstruction'
  if ((key === 'height' || key === 'speed') && props.sample?.components)
    return 'Leading component · ' + readingLabels[key][2]
  return readingLabels[key][2]
}
const metrics = computed(() =>
  keys.value.map((key, i) => ({ key, text: reading(key), label: label(key, i === 0) })),
)
const choices = computed(() =>
  index.value === null
    ? []
    : options.value.map((key) => ({
        key,
        text: reading(key),
        label: readingLabels[key][0],
        hint: description(key),
        position: keys.value.indexOf(key),
      })),
)

function position() {
  const picker = dialog.value,
    anchor = root.value
  if (!picker?.open || !anchor) return
  const box = anchor.getBoundingClientRect()
  const viewport = window.visualViewport
  // The dialog is in the top layer. Its anchor respects the cutout, but an
  // independently positioned list could extend behind the home indicator.
  const style = getComputedStyle(picker)
  const inset = (edge: string) =>
    Math.max(8, parseFloat(style.getPropertyValue('--picker-' + edge)) || 0)
  const left = inset('left')
  const top = inset('top')
  const x = (viewport?.offsetLeft ?? 0) + left,
    y = (viewport?.offsetTop ?? 0) + top
  const width = (viewport?.width ?? innerWidth) - left - inset('right'),
    height = (viewport?.height ?? innerHeight) - top - inset('bottom')
  const w = Math.min(box.width, width)
  picker.style.width = w + 'px'
  picker.style.left = Math.min(Math.max(x, box.left), x + width - w) + 'px'
  const above = box.top - y - 6,
    below = y + height - box.bottom - 6
  const fit = Math.max(above, below) >= Math.min(height, 210)
  picker.style.maxHeight = (fit ? Math.min(height, Math.max(above, below)) : height) + 'px'
  const h = picker.offsetHeight
  const start = below >= h ? box.bottom + 6 : above >= h ? box.top - h - 6 : y + (height - h) / 2
  picker.style.top = Math.max(y, Math.min(y + height - h, start)) + 'px'
  picker.querySelector('.choice:focus-visible')?.scrollIntoView({ block: 'nearest' })
}
let resize: ResizeObserver | undefined
let opener: HTMLElement | null = null
async function open(i: number, event: MouseEvent) {
  opener = event.currentTarget as HTMLElement
  index.value = i
  await nextTick()
  const picker = dialog.value
  if (!picker || !root.value) return
  picker.showModal()
  position()
  picker.querySelector<HTMLElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true })
  resize = new ResizeObserver(position)
  resize.observe(root.value)
  // A cutout can move the summary without resizing it. Watch both corners
  // separately so a left/right swap still registers at the same usable width.
  for (const corner of picker.querySelectorAll('.safe-corner')) resize.observe(corner)
  window.addEventListener('resize', position)
  window.visualViewport?.addEventListener('resize', position)
  window.visualViewport?.addEventListener('scroll', position)
}
function end() {
  index.value = null
  resize?.disconnect()
  window.removeEventListener('resize', position)
  window.visualViewport?.removeEventListener('resize', position)
  window.visualViewport?.removeEventListener('scroll', position)
  if (opener?.isConnected && !document.querySelector('dialog[open]'))
    opener.focus({ preventScroll: true })
  opener = null
}
function close() {
  dialog.value?.close()
}
function choose(key: SummaryKey, promote = false) {
  if (index.value === null) return
  chooseReading(props.selection, promote ? 0 : index.value, key)
  close()
}
function reset() {
  restoreReadings(props.selection)
  close()
}
function move(event: KeyboardEvent) {
  const controls = dialog.value?.querySelectorAll<HTMLButtonElement>('button.choice:enabled')
  if (!controls?.length) return
  const i = Array.from(controls).indexOf(event.target as HTMLButtonElement)
  let next: number
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowRight':
      next = (i + 1) % controls.length
      break
    case 'ArrowUp':
    case 'ArrowLeft':
      next = (i + controls.length - 1) % controls.length
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = controls.length - 1
      break
    default:
      return
  }
  event.preventDefault()
  controls[next]?.focus()
}
onBeforeUnmount(() => {
  opener = null
  close()
  end()
})
</script>

<template>
  <section
    ref="root"
    class="scientific-summary"
    :class="{ horizontal: workspace === 'recovery', stacked: workspace !== 'recovery', folded }"
    aria-label="Flyout summary"
  >
    <slot />
    <div v-if="study" class="observer-row">
      <ObserverSwitch :slot-id="study.slot" @switch="emit('switch', $event)" />
      <div class="star-name">
        <strong>{{ study.target.hip ? 'HIP ' + study.target.hip : 'Test star' }}</strong>
        <small>{{ study.settings.mode }}</small>
      </div>
      <span class="result" :class="{ dim: status !== 'Meets threshold' }">{{ status }}</span>
    </div>
    <div
      v-if="workspace === 'flight' && ui.thermalPreview && ui.current === 'thermal'"
      class="previous"
    >
      {{ ui.thermalPreview }}
    </div>
    <div class="strip">
      <div class="cells">
        <button
          v-for="(item, i) in metrics"
          :key="i"
          type="button"
          class="measure"
          :class="{ lead: i === 0, support: i !== 0, long: item.text.length >= 10 }"
          :aria-label="
            (i === 0 ? 'Primary' : 'Supporting') +
            ' measurement ' +
            (i + 1) +
            ', ' +
            readingLabels[item.key][0]
          "
          :aria-describedby="id + '-value-' + i"
          aria-haspopup="dialog"
          :aria-expanded="index === i"
          :aria-controls="id + '-picker'"
          :data-measurement="item.key"
          :title="
            readingLabels[item.key][0] +
            ' · ' +
            (i ? 'Change reading or make primary' : 'Change primary reading')
          "
          @click="open(i, $event)"
        >
          <span class="quantity">{{ item.label }}</span>
          <span
            class="number"
            :class="{ dim: item.key === 'margin' && status !== 'Meets threshold' }"
            :id="id + '-value-' + i"
            :data-testid="tests[item.key]"
            >{{ item.text }}</span
          >
          <ChevronDown aria-hidden="true" :size="13" />
        </button>
      </div>
      <button
        type="button"
        v-if="folded"
        data-resize-editor
        data-testid="summary-reopen"
        class="restore"
        :aria-label="reopenName"
        :aria-description="study ? 'Observer ' + study.slot : undefined"
        aria-expanded="false"
        :title="shortcut(reopenName, 'K')"
        :data-grip-direction="cue"
        v-on="events"
      >
        <component
          :is="rail ? PanelLeftOpen : compact ? ChevronUp : ChevronDown"
          :size="16"
          aria-hidden="true"
        />
      </button>
    </div>
    <dialog
      ref="dialog"
      :id="id + '-picker'"
      class="picker carbon-surface"
      :aria-labelledby="id + '-title'"
      @click.self="close"
      @close="end"
      @keydown="move"
    >
      <span aria-hidden="true" class="safe-corner top-left" />
      <span aria-hidden="true" class="safe-corner bottom-right" />
      <div v-if="selected" class="pick-head">
        <h2 :id="id + '-title'">
          {{ index === 0 ? 'Primary reading' : readingLabels[selected][0] }}
        </h2>
        <button
          type="button"
          aria-description="Restore the default readings for this workspace"
          title="Restore default readings"
          @click="reset"
        >
          <RotateCcw aria-hidden="true" :size="14" />Default
        </button>
        <button type="button" aria-label="Close measurements" @click="close">
          <X :size="16" aria-hidden="true" />
        </button>
      </div>
      <div v-if="selected" class="choices">
        <button
          type="button"
          v-if="index && keys[0]"
          class="choice promote"
          @click="choose(selected, true)"
        >
          <ArrowLeft aria-hidden="true" :size="16" />
          <span
            ><strong>Make primary</strong
            ><small>Swap with {{ readingLabels[keys[0]][0].toLowerCase() }}</small></span
          >
          <span class="number">{{ reading(selected) }}</span>
          <ArrowUp aria-hidden="true" :size="16" />
        </button>
        <button
          type="button"
          v-for="item in choices"
          :key="item.key"
          class="choice"
          :aria-pressed="selected === item.key"
          :disabled="requiresThermal(item.key) && selected !== item.key"
          :aria-label="item.label"
          :aria-description="item.hint + ' · ' + item.text"
          @click="choose(item.key)"
        >
          <component :is="icons[item.key]" :size="16" aria-hidden="true" />
          <span
            ><strong>{{ item.label }}</strong
            ><small>{{ item.hint }}</small></span
          >
          <span class="number">{{ item.text }}</span>
          <Check v-if="selected === item.key" aria-hidden="true" :size="16" />
          <Repeat2 v-else-if="item.position >= 0" aria-hidden="true" :size="16" />
        </button>
      </div>
    </dialog>
  </section>
</template>
<style scoped>
.scientific-summary {
  container: summary / inline-size;
  position: relative;
  flex: none;
  min-width: 0;
  width: 100%;
  color: var(--carbon-text);
  font: 400 14px/1.3 var(--carbon-sans);
  font-variant-numeric: tabular-nums;
  background: color-mix(in srgb, var(--carbon-panel) 45%, var(--carbon-field));
  border-bottom: 1px solid var(--carbon-line);
  pointer-events: auto;
  text-align: left;
}
button {
  pointer-events: auto;
  min-width: 0;
  border-radius: var(--carbon-control);
}
button:enabled:hover,
.measure[aria-expanded='true'] {
  background: var(--carbon-selected);
}
.observer-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 14px 3px;
}
.star-name {
  display: grid;
  line-height: 1.25;
  gap: 2px;
}
.star-name small {
  font-size: 12px;
  color: var(--carbon-soft);
  text-transform: capitalize;
}
.result {
  margin-left: auto;
  color: #96e4be;
  font-weight: 550;
  font-size: 13px;
  text-align: right;
}
.previous {
  padding: 7px 13px 0;
  color: var(--carbon-warning);
  font-size: 13px;
}
/* At short heights the calculation controls borrow exactly the summary's
   space. Keeping its measurements laid out preserves the projected sky. */
.scientific-summary:has(.calculation-panel) .strip {
  visibility: hidden;
}
.strip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px;
}
.cells {
  display: grid;
  align-items: stretch;
  gap: 2px 6px;
  flex: 1;
  min-width: 0;
  grid-template-columns: 42% minmax(0, 1fr);
}
.horizontal .cells {
  grid-template-columns: 1.28fr 1fr;
  gap: 3px;
}
.measure {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 13px;
  align-content: center;
  justify-content: stretch;
  align-items: center;
  justify-items: stretch;
  gap: 4px 3px;
  min-height: 55px;
  padding: 7px 10px;
  text-align: left;
  line-height: 1.2;
  font-weight: 500;
}
.quantity {
  grid-column: 1;
  grid-row: 1;
  color: var(--carbon-soft);
  font-size: 12.5px;
  letter-spacing: -0.2px;
  overflow-wrap: anywhere;
}
.number {
  font: 500 14px/1.25 var(--carbon-mono);
  letter-spacing: -0.42px;
  color: var(--carbon-text);
  overflow-wrap: anywhere;
  white-space: normal;
}
.measure .number {
  grid-column: 1/-1;
  grid-row: 2;
}
.measure svg {
  grid-column: 2;
  grid-row: 1;
  color: var(--carbon-soft);
}
.measure[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.lead {
  background: var(--carbon-hover);
}
.lead .quantity {
  color: var(--carbon-text);
  font-size: 13px;
  font-weight: 600;
}
.lead .number {
  font-size: 20px;
  font-weight: 650;
  color: #acf0d4;
}
.number.dim,
.result.dim {
  color: var(--carbon-warning);
}
.long .number {
  font-size: 13px;
}
.long.lead .number {
  font-size: 16px;
}
.stacked .lead {
  grid-row: 1/3;
  padding-inline: 12px;
  gap: 6px 2px;
  min-height: 64px;
}
.stacked .lead:not(.long) .number {
  font-size: 22px;
}
.stacked .support {
  grid-template-columns: minmax(0, 1fr) auto 13px;
  min-height: 32px;
  gap: 4px;
  padding: 3px 6px;
  position: relative;
}
.stacked .support .number {
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
  font-size: 13px;
}
.stacked .support svg {
  grid-column: 3;
  grid-row: 1;
}
.stacked .support + .support:before {
  content: '';
  position: absolute;
  top: -1.5px;
  left: 6px;
  width: calc(100% - 14px);
  height: 1px;
  background: var(--carbon-line);
}
.restore {
  align-self: center;
  flex: none;
  min-width: 34px;
  min-height: 39px;
  touch-action: none;
  background: var(--carbon-field);
  color: var(--carbon-text);
}
.restore[data-grip-direction] {
  background: var(--carbon-selected);
}
.picker {
  --picker-left: env(safe-area-inset-left);
  --picker-right: env(safe-area-inset-right);
  --picker-top: env(safe-area-inset-top);
  --picker-bottom: env(safe-area-inset-bottom);
  position: fixed;
  inset: auto;
  margin: 0;
  min-width: 0;
  max-width: none;
  padding: 5px 6px 7px;
  background: var(--carbon-panel);
  border: 0;
  border-radius: var(--carbon-radius);
  box-shadow: var(--carbon-shadow);
  overflow: auto;
  color: var(--carbon-text);
  font: 400 14px/1.3 var(--carbon-sans);
}
.picker::backdrop {
  background: #0002;
  backdrop-filter: none;
}
.picker[open] {
  display: flex;
  flex-direction: column;
}
.safe-corner {
  position: absolute;
  inset: 0 auto auto 0;
  visibility: hidden;
  pointer-events: none;
}
.top-left {
  width: var(--picker-left);
  height: var(--picker-top);
}
.bottom-right {
  width: var(--picker-right);
  height: var(--picker-bottom);
}
.pick-head {
  padding: 2px 3px 6px 9px;
  display: flex;
  align-items: center;
  gap: 7px;
  border-bottom: 1px solid var(--carbon-line);
  flex: none;
}
.pick-head h2 {
  font-size: 14px;
  font-weight: 600;
  margin: 0 auto 0 0;
}
.pick-head button {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: var(--carbon-row);
  min-width: var(--carbon-row);
  gap: 6px;
  padding-inline: 5px;
  color: var(--carbon-soft);
  font-size: 13px;
}
.choices {
  display: grid;
  overflow-y: auto;
  overscroll-behavior: contain;
  flex: 1 1 auto;
  min-height: 0;
  padding-top: 4px;
  gap: 2px;
}
.choice {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto 16px;
  justify-items: start;
  text-align: left;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 5px 9px;
  color: var(--carbon-soft);
}
.choice strong,
.choice small {
  display: block;
  white-space: normal;
  overflow-wrap: anywhere;
}
.choice strong {
  font-size: 14px;
  font-weight: 550;
  color: var(--carbon-text);
}
.choice small {
  font-size: 12px;
  font-weight: 400;
  color: var(--carbon-soft);
}
.choice .number {
  font-size: 13px;
  letter-spacing: -0.25px;
}
.promote {
  background: var(--carbon-field);
}
.promote strong,
.choice[aria-pressed='true'] .number,
.choice[aria-pressed='true'] svg {
  color: #b3ebd0;
}
.scientific-summary button:focus-visible span,
.scientific-summary button:focus-visible strong,
.scientific-summary button:focus-visible small,
.scientific-summary button:focus-visible svg {
  color: inherit !important;
}
@container summary (max-width: 380px) {
  .strip {
    padding: 6px 7px;
    min-height: 56px;
  }
  .measure {
    min-height: 48px;
    padding: 5px 6px;
    gap: 3px;
  }
  .measure .quantity {
    font-size: 12px;
  }
  .measure .number {
    font-size: 14px;
  }
  .stacked .cells {
    grid-template-columns: 40% minmax(0, 1fr);
    gap: 3px;
  }
  .stacked .support {
    min-height: 36px;
    gap: 3px;
    padding: 3px 5px;
  }
  .stacked .support .number {
    font-size: 12.5px;
  }
  .stacked .lead {
    padding-inline: 8px;
  }
  .stacked .lead:not(.long) .number {
    font-size: 19px;
  }
  .horizontal .cells {
    grid-template-columns: 1.15fr 1fr;
  }
  .observer-row {
    padding: 6px 10px 1px;
    gap: 9px;
  }
  .star-name strong {
    font-size: 13px;
  }
  .result {
    font-size: 12px;
  }
  .choice {
    gap: 7px;
    padding-inline: 7px;
  }
  .choice .number {
    font-size: 12px;
  }
}
@container summary (max-width: 320px) {
  .strip {
    gap: 4px;
    padding-inline: 4px;
  }
  .measure .number,
  .stacked .support .number {
    font-size: 12px;
  }
  .stacked .lead:not(.long) .number {
    font-size: 16px;
  }
  .stacked .support {
    padding-inline: 2px;
  }
  .observer-row {
    padding: 5px;
    gap: 6px;
  }
  .choice {
    gap: 4px;
    grid-template-columns: minmax(0, 1fr) auto 16px;
  }
  .choice > svg:first-child {
    display: none;
  }
  .pick-head {
    padding-left: 3px;
    gap: 3px;
  }
}
@media (max-height: 440px) and (orientation: landscape) {
  .strip {
    padding-block: 3px;
    min-height: 0;
  }
  .stacked .support {
    min-height: 31px;
  }
  .stacked .lead {
    min-height: 60px;
  }
  .observer-row {
    padding-block: 3px 0;
  }
  .star-name small {
    display: none;
  }
  .horizontal .measure {
    min-height: 39px;
  }
  .picker .choice {
    min-height: 40px;
  }
  .pick-head button {
    min-height: 32px;
    min-width: 32px;
  }
}
@media (forced-colors: active) {
  .number,
  .lead .number,
  .number.dim,
  .result,
  .promote strong,
  .choice[aria-pressed='true'] .number {
    color: CanvasText;
  }
  .lead {
    outline: 1px solid ButtonText;
    outline-offset: -2px;
  }
}
</style>
