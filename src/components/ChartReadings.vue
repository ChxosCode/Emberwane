<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import { TableProperties } from '@lucide/vue'
import PanelClose from './PanelClose.vue'
import ReadingValue from './ReadingValue.vue'
import type { ChartReading } from '../observer/chartReadings'
import { spokenMeasurement } from '../observer/readingSummary'

const props = defineProps<{
  descriptionId: string
  quantity: string
  time: string
  readings: readonly ChartReading[]
  interpret: () => string
  status?: string
  scaleNote?: string
  note?: string
  releases?: number
}>()
const emit = defineEmits<{ history: [] }>()
const panelId = useId()
const trigger = useTemplateRef('trigger')
const panel = useTemplateRef('panel')
const opened = ref(false)
// Sliders already expose their exact time as the value. Keep this description
// separate from the on-demand explanation and never announce playback ticks.
const description = computed(() => {
  const rows = props.readings.map(({ name, label }) => name + ' ' + label)
  const heading = props.quantity.replace(/ \([^()]+\)/, '')
  return spokenMeasurement(
    [props.status, heading, ...rows, props.scaleNote].filter(Boolean).join(' · '),
  )
})
const interpretation = computed(() => props.status || props.interpret())
function showHistory() {
  panel.value?.hidePopover()
  emit('history')
}

// This popover does not change the measured preview. Close it if the
// timeline disappears, so an invisible popover cannot consume Escape.
function position() {
  if (!panel.value || !trigger.value) return
  const { left, top, width } = trigger.value.getBoundingClientRect()
  if (!width || trigger.value.closest('[inert]')) {
    if (panel.value.matches(':popover-open')) panel.value.hidePopover()
    return
  }
  panel.value.style.setProperty('--left', left + 'px')
  panel.value.style.setProperty('--space', top - 8 + 'px')
}
const resize = new ResizeObserver(position)
function toggle(event: ToggleEvent) {
  resize.disconnect()
  opened.value = event.newState === 'open'
  if (!opened.value || !trigger.value) return
  position()
  resize.observe(trigger.value)
  resize.observe(document.documentElement)
}
onBeforeUnmount(() => resize.disconnect())
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="readings-button"
    :popovertarget="panelId"
    aria-label="Chart readings"
    title="Chart readings"
  >
    <TableProperties :size="16" aria-hidden="true" />
    <span>Chart readings</span>
  </button>
  <section
    ref="panel"
    :id="panelId"
    popover="auto"
    aria-label="Chart readings"
    class="readings-panel ui-panel"
    @beforetoggle="toggle"
    @toggle="panel?.scrollTo(0, 0)"
  >
    <div class="heading">
      <strong>Chart readings</strong>
      <PanelClose
        label="Close chart readings"
        :popovertarget="panelId"
        popovertargetaction="hide"
      />
    </div>
    <template v-if="opened">
      <p class="interpretation"><ReadingValue :text="interpretation" /></p>
      <p class="moment ui-number">{{ time }}</p>
      <p><ReadingValue :text="quantity" /></p>
      <dl class="ui-readings" v-if="readings.length">
        <template v-for="item in readings" :key="item.name">
          <dt>
            <svg width="24" height="8" class="ui-chart" aria-hidden="true">
              <path
                d="M0 4H24"
                :stroke="item.color"
                :stroke-dasharray="item.dash"
                stroke-width="2"
              />
            </svg>
            <ReadingValue :text="item.name" />
          </dt>
          <dd><ReadingValue :text="item.label" /></dd>
        </template>
      </dl>
      <p class="note" v-if="scaleNote">{{ scaleNote }}</p>
      <p class="note" v-if="note">{{ note }}</p>
    </template>
    <button v-if="releases" class="history" @click="showHistory">
      Open breakup history ({{ releases }})
    </button>
  </section>
  <span hidden :id="descriptionId" aria-live="off">{{ description }}</span>
</template>

<style scoped>
.readings-button {
  white-space: nowrap;
  flex: none;
  border-color: var(--line);
  font-size: var(--size-note);
}
.readings-button:has(+ :popover-open) {
  background: var(--selected);
  border-color: var(--selection-line);
  color: var(--mint);
}
.readings-panel {
  --safe-left: max(var(--space-3), env(safe-area-inset-left));
  --safe-right: max(var(--space-3), env(safe-area-inset-right));
  --safe-top: max(var(--space-3), env(safe-area-inset-top));
  --safe-bottom: max(var(--space-3), env(safe-area-inset-bottom));
  --width: min(322px, 100dvw - var(--safe-left) - var(--safe-right));
  --edge-y: clamp(var(--safe-top) + 88px, var(--space), 100dvh - var(--safe-bottom));
  position: fixed;
  margin: 0;
  inset: auto auto calc(100dvh - var(--edge-y))
    clamp(var(--safe-left), var(--left), 100dvw - var(--width) - var(--safe-right));
  background: var(--panel);
  width: var(--width);
  max-height: calc(var(--edge-y) - var(--safe-top));
  overflow: auto;
  scroll-padding-top: calc(var(--target) + var(--space-1));
  overflow-wrap: anywhere;
  padding: 0 var(--panel-pad) var(--panel-pad);
  pointer-events: auto;
  font: 400 var(--size-body)/1.35 var(--font-ui);
  text-align: left;
}
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  background: var(--panel);
  padding-top: var(--space-1);
}
.heading strong {
  color: var(--mint);
  font-size: var(--size-section);
  font-weight: 550;
}
.moment,
.note {
  font-size: var(--size-note);
  color: var(--muted);
}
.interpretation,
.moment {
  margin: 0 0 var(--space-2);
}
.ui-readings {
  border-top: 1px solid var(--line);
  margin-top: var(--space-2);
  padding-top: var(--space-2);
  grid-template-columns: minmax(0, 1fr) minmax(0, auto);
  overflow-wrap: anywhere;
}
dt {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
dt svg {
  flex: none;
}
.note,
.history {
  margin-top: var(--space-2);
}
.history {
  width: 100%;
}
@container (max-width: 860px) {
  .readings-button {
    width: var(--control-height);
    height: var(--control-height);
    padding: 0;
  }
  .readings-button span {
    display: none;
  }
}
@media (pointer: coarse) {
  .readings-button,
  .heading button,
  .history {
    min-width: var(--target);
    min-height: var(--target);
  }
}
</style>
