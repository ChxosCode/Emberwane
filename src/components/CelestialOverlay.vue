<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { GuideAnchor, GuideFrame } from '../renderer/guides'
import { labelLayout, type Obstacle } from '../renderer/guidesLayout'

const props = defineProps<{ frame: GuideFrame | null }>()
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
const placed = computed(() => props.frame && layout(props.frame, obstacles.value, measure))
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
  obstacles.value = areas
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
</template>

<style scoped>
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
