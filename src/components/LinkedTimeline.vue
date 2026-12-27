<script setup lang="ts">
import { computed, ref, useTemplateRef, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ArrowUpRight, PanelLeftOpen } from '@lucide/vue'
import type { AuthoredId } from '../scenarios/meteors'
import { useCarbonWorkspace, type VisualEvent } from '../observer/carbonWorkspace'
import { useShortcuts } from '../observer/shortcuts'
import EventFrame from './EventFrame.vue'
import { linkedScale } from '../observer/linkedTimeline'
import { offsetText } from '../observer/meteorSchedule'
const props = defineProps<{
  events: readonly VisualEvent[]
  selected: AuthoredId | null
  openingMs: number
  cursor?: number | undefined
  until?: number
  disabled?: boolean
  feedback?: string
}>()
const emit = defineEmits<{ select: [id: AuthoredId]; seek: [ms: number] }>()
const rail = useCarbonWorkspace()
const shortcuts = useShortcuts()
const scale = computed(() => linkedScale(props.events, props.openingMs, props.until))
const now = computed(() => props.cursor ?? props.openingMs)
const strip = useTemplateRef('strip')
const lane = ref({ width: 0, scroll: 0, total: 0 })
function measure() {
  const el = strip.value
  if (el) lane.value = { width: el.clientWidth, scroll: el.scrollLeft, total: el.scrollWidth }
}
const resize = new ResizeObserver(measure)
function reveal() {
  const el = strip.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!el || !strip.value) return
  const body = strip.value
  if (
    el.offsetLeft < body.scrollLeft ||
    el.offsetLeft + el.offsetWidth > body.scrollLeft + body.clientWidth
  )
    body.scrollLeft = el.offsetLeft + (el.offsetWidth - body.clientWidth) / 2
  measure()
}
onMounted(() => {
  if (strip.value) resize.observe(strip.value)
  reveal()
})
watch(
  () => [props.selected, rail.attached, props.events.length],
  () => void nextTick(reveal),
)
onBeforeUnmount(() => resize.disconnect())
const lines = computed(() =>
  scale.value.ticks.map(({ event, position, center }) => {
    const { width, scroll, total } = lane.value
    return {
      id: event.id,
      position,
      center: width ? (100 * (((total + 6) * center) / 100 - 3 - scroll)) / width : center,
    }
  }),
)
function title(e: VisualEvent, n: number) {
  return (
    (e.description ??
      e.name + ' · Event ' + (n + 1) + ' · Entry ' + offsetText(e.entryMs - props.openingMs)) +
    (e.reason ? ' · ' + e.reason : '')
  )
}
</script>
<template>
  <div class="linked" role="group" aria-label="Event sequence">
    <div class="tl-head">
      <span>{{ cursor === undefined ? 'Opening' : 'Preview' }}</span>
      <strong class="ui-number">{{ new Date(now).toISOString().slice(11, 23) }}</strong>
      <small v-if="cursor !== undefined" role="status" :class="{ feedback }">{{
        feedback || 'Select a meteor to preview its peak'
      }}</small>
      <button
        type="button"
        class="carbon-button attach"
        :title="(rail.attached ? 'Detach timeline' : 'Attach timeline') + (shortcuts ? ' (A)' : '')"
        :aria-keyshortcuts="shortcuts ? 'A' : undefined"
        :aria-label="rail.attached ? 'Detach timeline' : 'Attach timeline'"
        @click="rail.attached = !rail.attached"
      >
        <component
          :is="rail.attached ? ArrowUpRight : PanelLeftOpen"
          :size="14"
          aria-hidden="true"
        />{{ rail.attached ? 'Detach' : 'Attach' }}
      </button>
    </div>
    <div class="tl-strip" ref="strip" @scroll.passive="measure">
      <button
        v-for="({ event: e }, index) of scale.ticks"
        :key="e.id"
        type="button"
        class="tl-event"
        :data-meteor="e.id"
        :aria-label="'Go to ' + title(e, index)"
        :title="title(e, index)"
        :aria-pressed="e.id === selected"
        :disabled="disabled"
        @click="emit('select', e.id)"
      >
        <slot name="thumbnail" :event="e"><EventFrame :item="e" /></slot>
        <span class="tl-label"
          ><b dir="auto">{{ e.name }}</b
          ><span class="ui-number">{{ offsetText(e.entryMs - openingMs) }}</span></span
        >
      </button>
    </div>
    <svg class="links" height="16" width="100%" aria-hidden="true">
      <line
        v-for="l in lines"
        :key="l.id"
        :x1="l.center + '%'"
        :x2="l.position + '%'"
        y1="0"
        y2="100%"
        :class="{ chosen: l.id === selected }"
      />
    </svg>
    <div class="axis">
      <span
        aria-hidden="true"
        v-for="l in lines"
        :key="l.id"
        :style="{ left: l.position + '%' }"
        :class="{ chosen: l.id === selected }"
      ></span>
      <i v-if="cursor === undefined" :style="{ left: scale.percent(openingMs) + '%' }"></i>
      <input
        v-else
        aria-label="Preview position"
        type="range"
        step="1"
        min="0"
        :max="Math.max(scale.last - openingMs, cursor - openingMs)"
        :value="cursor - openingMs"
        :style="{
          left: 'calc(' + scale.percent(openingMs) + '% - 7px)',
          width: 'calc(' + (100 - scale.percent(openingMs)) + '% + 14px)',
        }"
        :disabled="disabled"
        :aria-valuetext="offsetText(cursor - openingMs) + ' from opening'"
        @input="emit('seek', openingMs + ($event.target as HTMLInputElement).valueAsNumber)"
      />
    </div>
    <div class="tl-scale">
      <span>{{ offsetText(scale.first - openingMs) }}</span>
      <span>Entry from opening</span>
      <span>{{ offsetText(scale.last - openingMs) }}</span>
    </div>
    <slot />
  </div>
</template>
<style scoped>
.linked {
  padding: 10px 16px;
  min-width: 0;
  --tick: #afe7d2;
  container-type: inline-size;
  color: var(--text);
  font-size: 13px;
}
.tl-head,
.tl-strip,
.tl-event,
.tl-scale {
  display: flex;
  align-items: center;
  gap: 8px;
}
.tl-head {
  margin-bottom: 8px;
}
.tl-head small + .attach {
  margin-left: 4px;
}
.tl-head small {
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
}
.tl-head .feedback {
  color: var(--tick);
  overflow-wrap: anywhere;
}
.tl-head .attach {
  margin-left: auto;
  background: var(--control);
  font-size: 12px;
  padding: 0 8px;
  min-height: 30px;
}
.tl-strip {
  position: relative;
  overflow-x: auto;
  overscroll-behavior: contain;
  gap: 6px;
  scrollbar-width: thin;
  align-items: stretch;
}
.tl-event {
  justify-content: flex-start;
  flex: 1 0 110px;
  background: var(--control);
  min-width: 0;
  min-height: 56px;
  text-align: left;
  padding: 5px 7px;
  border-radius: 3px;
  white-space: nowrap;
  border: 0;
}
.tl-event:hover {
  background: var(--carbon-hover);
}
.tl-strip .tl-event[aria-pressed='true']:hover {
  background: #fff;
  color: var(--carbon-ink);
}
.tl-event[aria-pressed='true'] {
  color: var(--carbon-ink);
  background: var(--carbon-main);
}
.tl-label {
  display: grid;
  gap: 4px;
  min-width: 0;
  font-size: 13px;
}
.tl-label b,
.tl-label span {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 550;
}
.tl-label span {
  font: 12px var(--font-mono);
}
.ordinal {
  font: 12px var(--font-mono);
}
.links {
  display: block;
  color: #949ba5;
}
.links line {
  stroke: currentColor;
  stroke-width: 1px;
}
.links .chosen {
  stroke-width: 1.8px;
  color: var(--tick);
}
.axis {
  height: 13px;
  position: relative;
  border-top: 2px solid var(--carbon-edge);
}
.axis span,
.axis i {
  position: absolute;
  top: -4px;
  background: var(--carbon-soft);
  height: 7px;
  width: 2px;
}
.axis span.chosen,
.axis i {
  height: 10px;
  background: var(--tick);
}
.axis input {
  position: absolute;
  margin: 0;
  top: -13px;
  cursor: ew-resize;
  height: 25px;
  appearance: none;
  background: transparent;
  accent-color: var(--tick);
  min-width: 0;
}
.axis input::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--tick);
  box-shadow: 0 0 0 1px #222;
}
.axis input::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--tick);
}
.tl-scale {
  justify-content: space-between;
  color: var(--muted);
  font: 11px var(--font-mono);
}
.tl-scale span:nth-child(2) {
  font: 12px var(--font-ui);
}
@container (max-width:550px) {
  .tl-head {
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .tl-head .feedback {
    display: block;
    order: 1;
    flex-basis: 100%;
  }
  .tl-head small {
    display: none;
  }
  .tl-head .attach,
  .tl-head small + .attach {
    margin-left: auto;
  }
  .tl-head strong {
    font-size: 12px;
  }
  .tl-event {
    min-width: 82px;
    flex-basis: 82px;
    flex-direction: column;
    gap: 3px;
    padding: 4px;
    justify-content: center;
  }
  .tl-label {
    text-align: center;
    font-size: 11px;
    gap: 2px;
    width: 100%;
  }
  .tl-label span,
  .tl-scale {
    font-size: 10.5px;
  }
  .links {
    height: 10px;
  }
  .tl-scale span:nth-child(2) {
    font-size: 11px;
  }
}
@container (max-width:295px) {
  .tl-label b,
  .tl-scale span:nth-child(2) {
    display: none;
  }
  .tl-event {
    min-height: 40px;
    flex-basis: 70px;
    min-width: 70px;
  }
  .tl-head {
    margin-bottom: 5px;
  }
  .tl-head .attach {
    min-height: 26px;
  }
  .tl-head .attach svg {
    display: none;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .linked {
    padding: 7px 11px;
  }
}
</style>
