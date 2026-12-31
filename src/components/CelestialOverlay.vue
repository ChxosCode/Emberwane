<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { GuideAnchor, GuideFrame } from '../renderer/guides'
import { labelLayout, type Obstacle } from '../renderer/guidesLayout'

import { ChevronRight, LocateFixed } from '@lucide/vue'
import { research as researchMode } from '../exploration/research'
import { useCelestial } from '../observer/useCelestial'
import { markerSide } from '../observer/fieldGuide'
const props = withDefaults(defineProps<{ frame: GuideFrame | null; research?: boolean }>(), {
  research: researchMode,
})
const nav = useCelestial()
const size = ref(0)
const root = ref<HTMLElement | null>(null)
const obstacles = shallowRef<Obstacle[]>([])
const widths = new Map<string, number>()
const layout = labelLayout()
let font = ''
let context: CanvasRenderingContext2D | null = null

// These are the same CSS-pixel sizes as the overlay below. Canvas text
// metrics are cached per typeface and label, never measured via layout.
function measure(a: GuideAnchor, compact: boolean) {
  const figure = a.kind === 'figure'
  const size = compact ? (figure ? 13 : 12) : figure ? 15 : 13
  function width(text: string) {
    const key = size + ':' + text
    let w = widths.get(key)
    if (w === undefined) {
      if (context) context.font = '500 ' + size + 'px ' + font
      w = context?.measureText(text).width ?? text.length * size * 0.62
      widths.set(key, w)
    }
    return w
  }
  return Math.ceil(
    Math.max(
      width(a.name) + (figure ? a.name.length * size * 0.1 : 0),
      a.detail ? width(a.detail) : 0,
    ),
  )
}
const markers = computed(() => {
  if (props.research) return []
  const list = nav.fieldGuide === 'list'
  const label = nav.highlight
  const subject = props.frame?.anchors.find((a) => a.kind === 'star' && a.selected)
  const active = nav.fieldGuide
    ? nav.subjects
        .filter((s) => list || s.target.id === label?.target.id)
        .map((s) => ({ id: s.target.id, name: s.target.name, x: s.x, y: s.y }))
    : subject
      ? [subject]
      : []
  const held = obstacles.value.slice()
  return active.flatMap((item, index) => {
    const { id, x, y, name } = item
    const disks = nav.diskMarkers
    const radius = Math.max(8, disks.find((disk) => disk.id === id)?.r ?? 0)
    const length = (list ? 30 : Math.max(65, name.length * 8 + 40)) + radius - 8
    const side = markerSide(
      x,
      y,
      size.value,
      length,
      held.concat(disks.filter((disk) => disk.id !== id)),
    )
    if (
      !side ||
      held.some((o) => x > o.left - 12 && x < o.right + 12 && y > o.top - 12 && y < o.bottom + 12)
    )
      return []
    const occupied = {
      left: x + (side < 0 ? -length - 15 : -radius),
      right: x + (side > 0 ? length + 15 : radius),
      top: y - Math.max(19, radius),
      bottom: y + Math.max(19, radius),
    }
    held.push(occupied)
    const picked = !list || label?.target.id === id
    return [{ id, name, x, y, side, radius, occupied, picked, number: list ? index + 1 : 0 }]
  })
})
const placed = computed(() => {
  if (!props.frame) return null
  const present = new Set(markers.value.map((m) => m.id))
  const frame = present.size
    ? { ...props.frame, anchors: props.frame.anchors.filter((a) => !present.has(a.id)) }
    : props.frame
  return layout(frame, obstacles.value.concat(markers.value.map((m) => m.occupied)), measure)
})
function choose(id: string, picked: boolean) {
  if (!nav.fieldGuide) nav.center(id)
  else if (picked) nav.identifySubject(id)
  else nav.fieldPick = id
}
// Keep small type legible even when the drawing itself is very subtle.
const opacity = computed(() => Math.min(1, (props.frame?.opacity ?? 0) ** 0.25 + 0.12))

// The map panels can expand, disappear on inspection, or reflow as compact
// drawers. Observe only their bounds, not the geometry of individual labels.
const covers =
  'header,footer,.map-panel,.map-details,.ui-deck,.facts,.neighbors,.hint,.ui-drawer,.celestial-card,[data-guide-obstacle],.sky-status'
let resize: ResizeObserver | undefined
let changes: MutationObserver | undefined
let cardPosition: MutationObserver | undefined
let elements: Element[] = []
function measureHUD() {
  if (!root.value?.isConnected) return
  const areas: Obstacle[] = []
  for (const el of elements) {
    const box = el.getBoundingClientRect()
    if (box.width <= 0 || box.height <= 0) continue
    if (
      !areas.some(
        (b) =>
          b.left <= box.left && b.right >= box.right && b.top <= box.top && b.bottom >= box.bottom,
      )
    )
      areas.push(box)
  }
  size.value = root.value.clientWidth
  obstacles.value = areas
  nav.setGuideObstacles(areas)
}
function refresh() {
  const main = root.value?.closest('main')
  if (!main) return
  elements = Array.from(main.querySelectorAll(covers))
  resize?.disconnect()
  cardPosition?.disconnect()
  for (const el of elements) {
    resize?.observe(el)
    // The object card can change dock without changing its dimensions.
    if (el.matches('.celestial-card')) cardPosition?.observe(el, { attributeFilter: ['class'] })
  }
  resize?.observe(main)
  measureHUD()
}
watch(() => nav.fieldGuide, refresh, { flush: 'post' })
function fonts() {
  if (!root.value) return
  font = getComputedStyle(root.value).fontFamily
  widths.clear()
  measureHUD()
}
// Only the translated drawer can finish at a different position. A hover,
// slider, disclosure or focus cue never changes the label obstacles.
function drawerSettled(event: AnimationEvent) {
  if (
    event.animationName === 'ui-enter' &&
    event.target instanceof Element &&
    event.target.matches('.ui-drawer')
  )
    measureHUD()
}
onMounted(() => {
  context = document.createElement('canvas').getContext('2d')
  fonts()
  document.fonts.ready.then(fonts)
  resize = new ResizeObserver(measureHUD)
  cardPosition = new MutationObserver(measureHUD)
  const main = root.value?.closest('main')
  if (main) {
    changes = new MutationObserver((events) => {
      if (
        events.some(
          (e) =>
            !root.value?.contains(e.target) &&
            [...e.addedNodes, ...e.removedNodes].some(
              (el) => el instanceof Element && (el.matches(covers) || el.querySelector(covers)),
            ),
        )
      )
        refresh()
    })
    changes.observe(main, { subtree: true, childList: true })
    main.addEventListener('animationend', drawerSettled)
    main.addEventListener('animationcancel', drawerSettled)
  }
  refresh()
})
onBeforeUnmount(() => {
  resize?.disconnect()
  changes?.disconnect()
  cardPosition?.disconnect()
  const main = root.value?.closest('main')
  main?.removeEventListener('animationend', drawerSettled)
  main?.removeEventListener('animationcancel', drawerSettled)
})
function markerStyle(a: GuideAnchor) {
  const diameter = Math.max(22, a.radius * 2 + 8)
  return { left: a.x + 'px', top: a.y + 'px', width: diameter + 'px', height: diameter + 'px' }
}
</script>

<template>
  <div
    ref="root"
    class="sky-annotations"
    :class="{ daylight: frame?.daylight }"
    data-testid="celestial-overlay"
    aria-hidden="true"
    :style="{ opacity }"
  >
    <template v-if="placed">
      <i
        v-for="anchor in placed.markers"
        :key="'target-' + anchor.id"
        :data-testid="anchor.kind === 'radiant' ? 'radiant-marker' : 'celestial-reticle'"
        :data-target="anchor.id"
        class="target"
        :class="[anchor.kind, { active: anchor.selected }]"
        :style="markerStyle(anchor)"
      ></i>
      <span
        v-for="{ box, anchor } in placed.labels"
        :key="anchor.id"
        class="name"
        data-testid="celestial-label"
        :data-target="anchor.id"
        :class="[anchor.kind, { active: anchor.selected }]"
        :style="{
          transform: 'translate(' + box.left + 'px,' + box.top + 'px)',
          width: box.right - box.left + 'px',
        }"
      >
        {{ anchor.name }}
        <small v-if="anchor.detail">{{ anchor.detail }}</small>
      </span>
    </template>
  </div>
  <div v-if="markers.length" class="field-markers carbon-surface">
    <button
      v-for="marker in markers"
      :key="marker.id"
      type="button"
      :class="{ left: marker.side < 0, numbered: marker.number, chosen: marker.picked }"
      :aria-label="
        (nav.fieldGuide ? (marker.picked ? 'Identify ' : 'Highlight ') : 'Center ') +
        marker.name +
        ' in the sky'
      "
      :style="{
        left: marker.x + 'px',
        top: marker.y + 'px',
        '--marker-radius': marker.radius + 'px',
      }"
      @click="choose(marker.id, marker.picked)"
    >
      <i aria-hidden="true"></i>
      <span
        >{{ marker.number || marker.name
        }}<component
          v-if="!marker.number"
          :is="nav.fieldGuide ? ChevronRight : LocateFixed"
          :size="13"
          aria-hidden="true"
      /></span>
    </button>
  </div>
</template>

<style scoped>
.field-markers {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.field-markers button {
  display: flex;
  align-items: center;
  gap: 7px;
  position: absolute;
  pointer-events: auto;
  transform: translate(calc(0px - var(--marker-radius)), -50%);
  min-height: 44px;
  min-width: 44px;
  color: var(--carbon-text);
  padding: 0;
  font: 500 13px/1.25 var(--carbon-sans);
}
.field-markers button.left {
  transform: translate(calc(-100% + var(--marker-radius)), -50%);
  flex-direction: row-reverse;
}
.field-markers button i {
  width: calc(2 * var(--marker-radius));
  height: calc(2 * var(--marker-radius));
  border-radius: 50%;
  box-shadow:
    inset 0 0 0 1px #f5f6f8cb,
    0 1px 4px #0007;
}
.field-markers button span {
  display: flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  background: var(--carbon-field);
  border-radius: 4px;
  padding: 6px 8px;
  font-weight: 550;
  box-shadow: var(--carbon-shadow);
  white-space: nowrap;
}
.field-markers button.numbered span {
  padding: 0;
  border-radius: 50%;
  width: 26px;
  height: 26px;
}
.field-markers button.chosen span {
  background: var(--carbon-main);
  color: var(--carbon-ink);
  font-weight: 600;
}
.field-markers button:focus-visible span {
  color: var(--carbon-focus-text);
  background: var(--carbon-focus);
}
@media (forced-colors: active) {
  .field-markers button i {
    border: 1px solid CanvasText;
  }
}

.sky-annotations {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
  transition: opacity var(--state-time) ease-out;
  color: var(--text);
  --mark: var(--mint);
  --gold: var(--action-hover);
}
.target,
.name {
  position: absolute;
  display: block;
  animation: guide-in var(--state-time) ease-out;
}
.name {
  top: 0;
  left: 0;
  background: var(--sky-backing);
  border-radius: 4px;
  font-size: 13px;
  line-height: 19px;
  text-align: center;
  white-space: nowrap;
  text-shadow:
    0 1px 3px var(--background),
    0 0 6px var(--background),
    0 0 12px var(--background);
}
.name.figure {
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--mark);
}
.name.star {
  color: color-mix(in srgb, var(--text) 88%, transparent);
}
.name.planet {
  color: var(--mark);
  font-weight: 500;
}
.target {
  border: 1.25px solid currentColor;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  box-shadow:
    0 1px 4px #0007,
    inset 0 0 4px #0006;
}
.target.flight {
  border-style: dashed;
  width: 12px;
  height: 12px;
}
.target.radiant {
  border-style: dashed;
}
.radiant,
.flight,
.name.active,
.target.active {
  color: var(--gold);
  font-weight: 500;
}
.name small {
  display: block;
  font: inherit;
  color: var(--text);
}
.sky-annotations.daylight {
  color: var(--action-ink);
  --mark: #082c33;
  --gold: #5b2300;
}
.daylight .name {
  background: #ffffffda;
  text-shadow:
    0 0 4px #ffffffcf,
    0 1px 3px #ffffff9e;
}
@media (forced-colors: active) {
  .sky-annotations {
    opacity: 1 !important;
  }
  .sky-annotations .target {
    forced-color-adjust: none;
    color: CanvasText;
    box-shadow:
      inset 0 0 0 1px Canvas,
      0 0 0 1px Canvas;
  }
  .target.active {
    border-width: 3px;
    border-style: double;
  }
}
.daylight .name.star:not(.active),
.daylight .name small {
  color: #102338;
}
@keyframes guide-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .name {
    font-size: 12px;
    line-height: 17px;
  }
  .name.figure {
    font-size: 13px;
  }
}
</style>
