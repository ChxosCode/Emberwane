<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
  GalleryHorizontalEnd,
  Minus,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
} from '@lucide/vue'
import { civil } from '../../exploration/civil'
import { useGuide } from '../../opportunities/guide'
import type { Horizon, Opportunity } from '../../opportunities/types'
import { clock, day, photo, shortTitle, watchDuration, watchLabel } from './presentation'
import { visitTrack } from './visitTrack'
import { nextStop } from '../../opportunities/itinerary'
import SubjectNotice from './SubjectNotice.vue'

const g = useGuide()
const focus = useTemplateRef('focus')
const dock = useTemplateRef('dock')
const toggle = useTemplateRef('toggle')
const tray = useTemplateRef('tray')
const periods: Record<Horizon, string> = {
  night: 'This night',
  recent: 'Recent nights',
  upcoming: 'Upcoming',
  year: 'Year ahead',
  world: 'Worldwide',
  highlights: 'Highlights',
}
const local = computed(() => g.visitHorizon === 'night')
const photos = computed(() => g.browseMode === 'photos')
const position = computed(() => g.chain.findIndex((item) => item.id === g.current?.id))
const previous = computed(() => g.chain[position.value - 1])
const next = computed(() => nextStop(g.chain, position.value, local.value, g.utcNow))
const current = computed(() => g.current)
const back = useTemplateRef('back')
const forward = useTemplateRef('forward')

function description(item: Opportunity) {
  return [
    item.title,
    item.place.name,
    day(item, true),
    clock(item),
    civil(item.utcMs, item.place.zone).short,
  ].join(' · ')
}
function action(item: Opportunity) {
  return (item.id === current.value?.id ? 'Keep ' : 'Visit ') + description(item)
}
function subtitle(item: Opportunity) {
  if (!g.surprised && local.value) return day(item) + ' · ' + clock(item)
  return item.place.name + ' · ' + day(item, true)
}
const buttons = computed(() =>
  g.chain.map((item) => ({
    item,
    label: action(item),
    active: item.id === current.value?.id,
  })),
)
const timeline = computed(() => {
  if (!g.expanded || !local.value || photos.value) return []
  return visitTrack(g.chain)
})
// Reading the clock should not recalculate the gradients or labels.
const instant = computed(() => Math.floor(g.utcNow / 60000) * 60000)
const progress = computed(() => {
  const item = current.value
  if (!item?.playback || !g.watching) return 0
  const start = item.playback.startUtcMs ?? item.utcMs
  const fraction = (g.utcNow - start) / (item.playback.endUtcMs - start)
  return Math.min(100, Math.max(0, Math.round(fraction * 100)))
})
function fold(collapsed: boolean) {
  g.folded = collapsed
  g.expanded = false
  void nextTick(() =>
    (collapsed ? focus.value : (toggle.value ?? dock.value?.querySelector('button')))?.focus({
      preventScroll: true,
    }),
  )
}
function browse(expand: boolean) {
  g.expanded = expand
  void nextTick(() => {
    const target = expand
      ? tray.value?.querySelector<HTMLButtonElement>('[aria-current]')
      : toggle.value
    target?.focus({ preventScroll: true })
  })
}
function go(item: Opportunity) {
  if (item.id === current.value?.id) browse(false)
  else g.visit(item)
}
function keydown(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (event.key === 'Escape' && g.expanded) browse(false)
  else if (!g.surprised && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    const target = event.key === 'ArrowLeft' ? previous.value : next.value
    if (target && !event.repeat) go(target)
  } else return
  event.stopPropagation()
  event.preventDefault()
}
// A step button becomes disabled at the end of its route. Keep keyboard
// focus in the dock so another arrow key can move in the opposite direction.
watch([previous, next], () => {
  if (
    (!previous.value && document.activeElement === back.value) ||
    (!next.value && document.activeElement === forward.value)
  )
    toggle.value?.focus({ preventScroll: true })
})
watch(
  [() => g.expanded, photos, () => current.value?.id],
  () => {
    const strip = tray.value
    const active = strip?.querySelector<HTMLButtonElement>('[aria-current]')
    if (!strip || !active) return
    const box = active.getBoundingClientRect()
    const frame = strip.getBoundingClientRect()
    if (box.left < frame.left || box.right > frame.right)
      strip.scrollLeft += box.left - frame.left + (box.width - frame.width) / 2
    if (strip.contains(document.activeElement)) active.focus({ preventScroll: true })
  },
  { flush: 'post' },
)
</script>

<template>
  <button
    v-if="current && g.folded"
    type="button"
    ref="focus"
    class="carbon-box carbon-button visit-dock folded"
    @click="fold(false)"
  >
    <ChevronUp aria-hidden="true" />Visit controls
  </button>
  <section
    v-else-if="current"
    ref="dock"
    class="visit-dock carbon-box"
    aria-label="Visit controls"
    @keydown="keydown"
  >
    <div v-if="g.watching" class="progress" aria-hidden="true">
      <div :style="{ width: progress + '%' }"></div>
    </div>
    <div v-if="g.expanded && !g.surprised" class="drawer">
      <div class="caption">
        <span>{{ periods[g.visitHorizon] }}</span>
        <div class="modes" role="group" aria-label="Visit navigation">
          <button
            class="carbon-button"
            type="button"
            :aria-pressed="!photos"
            @click="g.browseMode = 'time'"
          >
            <Clock3 aria-hidden="true" />{{ local ? 'Times' : 'Dates' }}
          </button>
          <button
            class="carbon-button"
            type="button"
            :aria-pressed="photos"
            @click="g.browseMode = 'photos'"
          >
            <GalleryHorizontalEnd aria-hidden="true" />Photos
          </button>
        </div>
      </div>
      <div ref="tray" class="stops" role="group" aria-label="Jump to another observation">
        <div v-if="timeline.length" class="track">
          <div
            v-for="(span, i) in timeline"
            :key="i"
            class="segment"
            :style="{ flexGrow: span.minutes, backgroundImage: span.gradient }"
          >
            <button
              v-if="span.item"
              type="button"
              class="carbon-button mark"
              :aria-label="action(span.item)"
              :title="description(span.item)"
              :aria-current="span.item.id === current.id ? 'step' : undefined"
              @click="go(span.item)"
            >
              <span aria-hidden="true"></span>
              <time>{{ clock(span.item) }}</time>
            </button>
            <i
              v-if="span.cursor(instant)"
              aria-hidden="true"
              :style="{ left: span.cursor(instant) }"
            ></i>
          </div>
        </div>
        <template v-else>
          <button
            v-for="{ item, active, label } in buttons"
            :key="item.id"
            class="carbon-button tile"
            type="button"
            :aria-current="active ? 'step' : undefined"
            :aria-label="label"
            :title="description(item)"
            @click="go(item)"
          >
            <span v-if="photos" class="frame">
              <img :src="photo(item)" alt="" loading="lazy" draggable="false" />
              <Check v-if="active" aria-hidden="true" />
            </span>
            <small v-else>{{ day(item, true) }}</small>
            <b>{{ shortTitle(item) }}</b>
            <small v-if="photos">{{ local ? clock(item) : day(item, true) }}</small>
          </button>
        </template>
      </div>
    </div>
    <div class="steps">
      <button
        type="button"
        class="carbon-button guide"
        :aria-label="(g.surprised ? 'About ' : 'Back to guide · ') + description(current)"
        :title="g.surprised ? 'About ' + current.title : 'Back to guide · ' + current.title"
        @click="g.surprised ? g.about() : g.show()"
      >
        <BookOpen v-if="!g.surprised" aria-hidden="true" />
        <span>
          <b>{{ g.surprised ? current.title : shortTitle(current) }}</b>
          <small>{{ subtitle(current) }}</small>
        </span>
      </button>
      <button
        v-if="g.surprised"
        type="button"
        class="carbon-primary"
        :disabled="g.surprising"
        @click="g.surprise()"
      >
        <Shuffle aria-hidden="true" />{{ g.surprising ? 'Finding…' : 'Another' }}
      </button>
      <template v-else-if="g.chain.length > 1">
        <button
          type="button"
          ref="back"
          class="carbon-icon"
          :aria-label="previous ? 'Previous · ' + description(previous) : 'First stop'"
          :title="previous ? 'Previous · ' + description(previous) : 'First stop'"
          :disabled="!previous"
          @click="previous && go(previous)"
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          ref="toggle"
          class="carbon-button browse"
          :aria-expanded="g.expanded"
          @click="browse(!g.expanded)"
        >
          {{ g.expanded ? 'Hide' : 'Browse' }}
          <component :is="g.expanded ? ChevronDown : ChevronUp" aria-hidden="true" />
        </button>
        <button
          type="button"
          ref="forward"
          class="carbon-icon"
          :aria-label="next ? 'Next · ' + description(next) : 'Last stop'"
          :title="
            next
              ? 'Next · ' + description(next)
              : local
                ? 'No later opening this night'
                : 'Last stop'
          "
          :disabled="!next"
          @click="next && go(next)"
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </template>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Fold visit controls"
        title="Fold visit controls"
        @click="fold(true)"
      >
        <Minus aria-hidden="true" />
      </button>
    </div>
    <SubjectNotice v-if="g.disabledReason" :item="current" />
    <div
      v-else-if="
        !current.eclipse &&
        current.playback &&
        current.visibility !== 'blocked' &&
        (!g.surprised || g.watching || g.finished)
      "
      class="watch"
    >
      <button type="button" class="carbon-primary" @click="g.watch()">
        <Pause v-if="g.watching" aria-hidden="true" />
        <RotateCcw v-else-if="g.finished" aria-hidden="true" />
        <Play v-else aria-hidden="true" />
        {{
          g.watching
            ? 'Stop'
            : (g.finished ? watchLabel(current).replace(/^Watch/, 'Replay') : watchLabel(current)) +
              ' · ' +
              current.playback.speed +
              '×'
        }}
      </button>
      <small>{{ g.finished ? 'Replay complete' : watchDuration(current).split(' · ')[0] }}</small>
    </div>
  </section>
</template>

<style scoped>
.visit-dock {
  position: absolute;
  inset-inline: 0;
  bottom: calc(100% + 10px);
  margin-inline: auto;
  width: min(100%, 425px);
  --space: 156px;
  max-height: max(52px, calc(100dvh - var(--space) - var(--visible-top) - var(--visible-bottom)));
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 5px;
  font-variant-numeric: tabular-nums;
  text-shadow: none;
}
.visit-dock.folded {
  width: fit-content;
  padding: 4px 12px;
  flex-direction: row;
  min-height: max(38px, var(--carbon-row));
  font-size: 13px;
}
.visit-dock button {
  min-height: max(38px, var(--carbon-row));
  font-size: 13px;
  gap: 5px;
}
.visit-dock svg {
  width: 16px;
  height: 16px;
}
.steps,
.watch,
.caption,
.modes,
.stops {
  display: flex;
  align-items: center;
  gap: 4px;
}
.steps .guide {
  min-width: 0;
  flex: 1;
  justify-content: start;
  text-align: left;
  gap: 9px;
  padding: 3px 6px;
  min-height: max(42px, var(--carbon-row));
}
.guide span {
  min-width: 0;
}
.visit-dock small,
.visit-dock b {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.visit-dock small {
  color: var(--carbon-soft);
  font-size: 12px;
  font-weight: 400;
}
.guide b {
  font-size: 13.5px;
  font-weight: 580;
  margin-bottom: 2px;
}
.steps button:is(.browse, :disabled),
.stops .tile {
  background: var(--carbon-field);
}
/* Let the next photo peek into the frame when there are more than four. */
.stops:has(> :nth-child(5)) .tile {
  min-width: 96px;
}
.steps .carbon-icon {
  width: 36px;
  min-width: 36px;
}
.visit-dock .carbon-icon:disabled {
  opacity: 0.36;
}
.steps .browse {
  min-width: 82px;
}
.steps .browse svg {
  width: 14px;
}
.watch {
  margin: 5px 4px 2px 0;
  gap: 7px;
}
.watch button {
  flex: 1;
}
.watch small {
  flex: none;
}
.progress {
  flex: none;
  height: 3px;
  background: var(--carbon-line);
  margin-bottom: 4px;
}
.progress div {
  background: var(--carbon-main);
  height: 100%;
}
.drawer {
  padding: 4px 3px 8px;
}
.caption {
  justify-content: space-between;
  margin: 0 0 8px 5px;
  font-size: 13px;
  color: var(--carbon-soft);
}
.modes {
  gap: 2px;
  background: var(--carbon-deep);
  padding: 2px;
  border-radius: var(--carbon-control);
}
.modes button {
  padding-inline: 7px;
  font-size: 12px;
  min-height: var(--carbon-row);
}
.stops {
  overflow-x: auto;
  scrollbar-width: thin;
  overscroll-behavior-inline: contain;
}
.stops .tile {
  padding: 7px 2px;
  min-width: 86px;
  flex: 1;
  align-items: stretch;
  flex-direction: column;
  gap: 3px;
}
.tile b,
.tile small {
  font-size: 11.5px;
}
.tile:has(.frame) {
  padding: 0 0 4px;
}
.frame {
  position: relative;
  height: 57px;
}
.frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--carbon-control);
}
.frame svg {
  position: absolute;
  left: 4px;
  top: 4px;
  background: var(--carbon-main);
  color: var(--carbon-ink);
  padding: 2px;
  stroke-width: 3;
  border-radius: 50%;
}
.modes button[aria-pressed='true'],
.stops .tile[aria-current] {
  background: var(--carbon-selected);
  font-weight: 600;
}
.tile[aria-current]:not(:has(.frame)) b {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.track {
  display: flex;
  flex: 1;
  padding-block: 9px 23px;
}
.segment {
  flex-basis: 0;
  min-width: 48px;
  height: 16px;
  position: relative;
}
.segment:first-child {
  border-radius: 3px 0 0 3px;
  min-width: 24px;
}
.segment:last-child {
  border-radius: 0 3px 3px 0;
  min-width: 24px;
}
.segment .mark {
  position: absolute;
  right: 0;
  top: -8px;
  transform: translateX(50%);
  width: 48px;
  height: 46px;
  padding: 0;
  z-index: 1;
  color: var(--carbon-soft);
  font-size: 12px;
  gap: 0;
}
.mark span {
  position: absolute;
  top: 12px;
  height: 8px;
  width: 8px;
  border-radius: 100%;
  background: #f5f5f4;
  box-shadow: 0 1px 3px #080909aa;
}
.mark time {
  position: absolute;
  bottom: 0;
  color: inherit;
  font: inherit;
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
}
.mark[aria-current] time {
  color: var(--carbon-text);
  font-weight: 650;
}
.mark[aria-current] span {
  border-radius: 2px;
  height: 14px;
  width: 5px;
  top: 9px;
}
.segment i {
  position: absolute;
  pointer-events: none;
  height: 24px;
  width: 4px;
  top: -4px;
  border-radius: 3px;
  background: #fff;
  transform: translateX(-50%);
  box-shadow: 0 1px 3px #080909aa;
  z-index: 2;
}
@media (hover: hover) {
  .visit-dock .carbon-button:hover {
    background: var(--carbon-hover);
  }
}
@media (orientation: portrait) and (max-width: 760px), (max-width: 559px) {
  .visit-dock {
    --space: 262px;
    bottom: calc(100% + 8px);
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-width: 720px) {
  .visit-dock {
    left: 72px;
    width: min(100% - 72px, 425px);
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-height: 443px) and (max-width: 720px) {
  :global(.hud:has(.essentials.extended) .visit-dock) {
    left: 128px;
    width: min(100% - 128px, 425px);
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .steps {
    gap: 3px;
  }
  .steps .carbon-icon {
    width: 35px;
    min-width: 35px;
  }
  .steps .browse {
    min-width: 76px;
    padding-inline: 6px;
  }
  .steps .guide {
    gap: 7px;
    padding-inline: 4px;
  }
  .stops {
    gap: 3px;
  }
  .stops .tile {
    min-width: 85px;
  }
}
@media (max-width: 362px) {
  .steps .carbon-icon {
    width: 32px;
    min-width: 32px;
  }
  .guide b {
    font-size: 12px;
  }
  .steps .guide {
    padding-inline: 2px;
    gap: 4px;
  }
  .steps .browse {
    min-width: 70px;
    font-size: 12px;
  }
  .steps .guide svg {
    width: 14px;
  }
  .caption {
    margin-left: 0;
    font-size: 12px;
  }
  .watch button {
    font-size: 12px;
  }
}
@media (max-height: 500px) {
  .frame {
    height: 34px;
  }
  .drawer {
    padding-block: 2px 4px;
  }
  .caption {
    margin-bottom: 3px;
  }
}
@media (max-height: 380px) {
  .drawer {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    padding-block: 0 3px;
  }
  .caption {
    margin: 0;
  }
  .caption > span {
    display: none;
  }
  .modes {
    flex-direction: column;
  }
  .modes button {
    width: 100%;
    min-height: 32px;
    padding-inline: 4px;
  }
  .visit-dock .steps button,
  .watch button {
    min-height: 36px;
  }
  .watch {
    margin-block: 3px 0;
  }
  .frame {
    height: 26px;
  }
}
@media (max-width: 559px) and (max-height: 430px) {
  .visit-dock {
    --space: 204px;
  }
}
@media (forced-colors: active) {
  .visit-dock button[aria-pressed='true'] {
    text-decoration: underline;
  }
  .mark span,
  .segment i {
    background: ButtonText;
  }
}
</style>
