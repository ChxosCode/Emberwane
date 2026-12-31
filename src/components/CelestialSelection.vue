<script setup lang="ts">
import { useShower } from '../observer/shower'
import {
  ArrowLeft,
  Search,
  ChevronDown,
  Crosshair,
  Info,
  LocateFixed,
  Scan,
  Undo2,
} from '@lucide/vue'
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { CometId } from '../astronomy/comets/catalog'
import { cometExamples, type ExampleId } from '../observer/examples'
import { useCelestial } from '../observer/useCelestial'
import { useNavigationSurface } from '../observer/navigationSurfaces'
import { cometPlacement } from '../observer/cometPlacement'
import CometReadings from './CometReadings.vue'
import PanelClose from './PanelClose.vue'
import DiskScale from './DiskScale.vue'
import GuideIdentification from './carbon/GuideIdentification.vue'
import { research as researchMode } from '../exploration/research'

const props = withDefaults(
  defineProps<{
    research?: boolean
    lastMeteor?: boolean
    covered: boolean
    fromFind?: boolean
    activeExample?: ExampleId | null
  }>(),
  { research: researchMode },
)
const emit = defineEmits<{
  guide: []
  lastMeteor: []
  results: []
  visitComet: [id: CometId]
  observeComet: [id: CometId]
}>()
const shower = useShower()
const nav = useCelestial()
const expanded = ref(false)
const card = useTemplateRef('card')

// Selecting a disk in the sky opens a compact card. The clock's explicit
// details command should go straight to the measurements and scale.
async function showMoonDetails() {
  nav.select('moon')
  await nextTick()
  if (nav.selected?.id === 'moon') expanded.value = true
}
const target = computed(() => nav.selected)
const apparition = computed(() => !!target.value?.comet && !!target.value.position)
const framed = computed(() => nav.framed && target.value?.kind === 'constellation')
// At narrow angles the solar and lunar disks can exceed 200 CSS pixels.
// Fold the readings into the title without changing the camera or time.
const magnified = computed(() => {
  if (target.value?.kind !== 'moon' && target.value?.kind !== 'sun') return false
  const frame = nav.overlay
  return !!frame && frame.anchors.some((a) => a.selected && a.radius > 0.07 * frame.height)
})
const slim = computed(() => framed.value || magnified.value)
// Keep the eclipse stage visible at close range. An obstruction or a
// disabled Moon still takes priority over the stage in the folded card.
const lunarTitle = computed(() => !!target.value?.lunarNote && target.value.status === 'In view')
const guide = computed(
  () =>
    !props.research &&
    !choice.value &&
    !nav.identifying &&
    !slim.value &&
    !!target.value &&
    ['star', 'moon', 'planet', 'sun'].includes(target.value.kind),
)
const fromResults = ref(false)
let neighbor = false
function selectNeighbor(id: string) {
  if (id === target.value?.id) return
  if (props.fromFind) fromResults.value = true
  neighbor = true
  nav.selectNeighbor(id)
}
function guideBack() {
  nav.clear()
  emit('guide')
}
const opposite = ref(false)
const hovering = ref(false)
const bounds = shallowRef<DOMRect | null>(null)
defineExpose({ showMoonDetails, bounds })
const clearance = ref<number>()
const cometAnchor = computed(() =>
  apparition.value
    ? nav.overlay?.anchors.find((a) => a.selected && a.id === target.value?.id)
    : undefined,
)
const detailsId = computed(() =>
  target.value?.cometDetails ? 'celestial-details comet-sections' : 'celestial-details',
)
function readingComet() {
  const el = card.value
  return hovering.value || (!!el && (el.scrollTop > 0 || !!el.querySelector(':focus')))
}

function placeComet() {
  const el = card.value,
    frame = nav.overlay,
    anchor = cometAnchor.value
  if (!el || !frame || !anchor) {
    clearance.value = undefined
    return
  }
  const { width, height } = frame
  const side = height <= 600 ? width >= 560 : width >= 860
  const margin = side
    ? opposite.value
      ? width - el.offsetLeft - el.offsetWidth
      : el.offsetLeft
    : opposite.value
      ? el.offsetTop
      : height - el.offsetTop - el.offsetHeight
  const choice = cometPlacement({
    width,
    height,
    side,
    margin,
    anchor,
    cardWidth: el.offsetWidth,
    cardHeight: expanded.value && !side ? Math.min(320, el.scrollHeight) : el.offsetHeight,
    tail: nav.cometTailPixels(),
  })
  opposite.value = choice.opposite
  clearance.value = side ? undefined : choice.edge
}
// Measure on resize and docking changes only. At 2°, Castor can fall
// exactly behind the bottom card when looking toward the radiant.
watch(card, (el, _, cleanup) => {
  bounds.value = null
  if (!el) return
  const resize = new ResizeObserver(() => {
    bounds.value = el.getBoundingClientRect()
  })
  resize.observe(el)
  cleanup(() => resize.disconnect())
})
watch(
  [opposite, () => nav.overlay?.width, () => nav.overlay?.height],
  () => {
    bounds.value = card.value?.getBoundingClientRect() ?? null
  },
  { flush: 'post' },
)
watch(
  [() => nav.overlay, bounds, hovering],
  ([frame, box, pinned]) => {
    if (!frame || !box || pinned || !target.value || framed.value) return
    const point = frame.anchors.find((a) => a.selected && a.kind !== 'figure')
    if (!point) return
    const radius = Math.max(20, point.radius + 8)
    if (
      point.x < box.left - radius ||
      point.x > box.right + radius ||
      point.y < box.top - radius ||
      point.y > box.bottom + radius
    )
      return
    if (apparition.value) {
      if (!readingComet()) placeComet()
      return
    }
    const side = (guide.value && frame.width >= 860) || (frame.width >= 560 && frame.height <= 600)
    const offset = side ? frame.width / 2 - point.x : point.y - frame.height / 2
    if (Math.abs(offset) > 12) opposite.value = offset > 0
  },
  { flush: 'post' },
)
const choice = computed(() => nav.choices.length > 0)
const context = computed(() =>
  choice.value
    ? 'Identify object'
    : nav.identifying
      ? 'Identify'
      : target.value
        ? 'Selected object'
        : nav.canBack
          ? 'Previous view'
          : '',
)
const state = computed(() =>
  choice.value
    ? 'choices'
    : nav.identifying
      ? 'identify'
      : framed.value
        ? 'framed:' + target.value?.id
        : (target.value?.id ?? (nav.canBack ? 'back' : '')),
)

// Sample the plume on opening, disclosure or rotation. A changing clock
// must not cause the card to follow the tail while someone is reading.
watch(
  [
    card,
    state,
    expanded,
    () => cometAnchor.value?.id,
    () => nav.overlay?.width,
    () => nav.overlay?.height,
  ],
  () => {
    if (apparition.value) placeComet()
    else clearance.value = undefined
  },
  { flush: 'post' },
)
watch(
  () => nav.cometStatus,
  (status) => {
    if (status === 'ready' && apparition.value && !readingComet()) placeComet()
  },
  { flush: 'post' },
)

// Follow a committed choice, not the live coordinates. A one-second sky
// update must never reset the details disclosure or move keyboard focus.
watch(state, async (key) => {
  if (neighbor && guide.value) {
    neighbor = false
    return
  }
  neighbor = false
  fromResults.value = false
  const ownedFocus = card.value?.contains(document.activeElement)
  opposite.value = false
  hovering.value = false
  expanded.value = false
  await nextTick()
  if (key !== state.value) return
  if (card.value) {
    card.value.scrollTop = 0
    card.value.focus({ preventScroll: true })
  } else if (ownedFocus) {
    document
      .querySelector<HTMLElement>('[aria-controls="sky-details"]')
      ?.focus({ preventScroll: true })
  }
})

watch(
  expanded,
  () => {
    if (guide.value && card.value) {
      card.value.scrollTop = 0
      card.value.querySelector('.guide-content')?.scrollTo(0, 0)
    }
  },
  { flush: 'post' },
)

function close() {
  if (choice.value) nav.dismissChoices()
  else if (nav.identifying || target.value) nav.clear()
  else nav.forgetBack()
}
useNavigationSurface(() => card.value, {
  overlay: true,
  dismiss: () => {
    if (guide.value && expanded.value) {
      expanded.value = false
      return
    }
    if (nav.guideOrigin && target.value) {
      guideBack()
      return
    }
    close()
  },
})
function center(id: string) {
  expanded.value = false
  nav.center(id)
}
function coordinate(value: number, azimuth = false) {
  const rounded = Math.round(value * 10) / 10
  return (azimuth ? rounded % 360 : rounded).toFixed(1).replace('-', '−') + '°'
}
const firstReading = computed(() => {
  const t = target.value
  if (
    !t ||
    !t.position ||
    t.kind === 'constellation' ||
    t.kind === 'radiant' ||
    t.kind === 'galactic' ||
    t.kind === 'sun'
  )
    return null
  return t.details[0]
})
</script>

<template>
  <div v-if="!covered && nav.identifying && !choice" class="reticle" aria-hidden="true"></div>
  <section
    v-if="!covered && context"
    ref="card"
    data-guide-obstacle
    class="celestial-card ui-panel ui-drawer"
    :class="{
      'just-back': state === 'back',
      slim,
      magnified,
      'disk-card': !research && (target?.kind === 'moon' || target?.kind === 'sun'),
      expanded,
      opposite,
      apparition,
      guide,
    }"
    :style="clearance === undefined ? undefined : { '--comet-edge': clearance + 'px' }"
    @pointermove="hovering = $event.pointerType === 'mouse'"
    @pointerleave="hovering = false"
    tabindex="-1"
    :aria-label="context"
    :aria-describedby="target || choice || nav.identifying ? 'object-heading' : undefined"
  >
    <GuideIdentification
      v-if="guide && target"
      :target="target"
      v-model:expanded="expanded"
      :from-find="!!fromFind || fromResults"
      :last-meteor="!!lastMeteor"
      @close="close"
      @guide="guideBack"
      @results="emit('results')"
      @center="center(target.id)"
      @neighbor="selectNeighbor"
      @last-meteor="emit('lastMeteor')"
    />
    <template v-else>
      <div class="heading">
        <button
          v-if="nav.guideOrigin && target"
          type="button"
          class="carbon-icon"
          aria-label="Back to guide"
          @click="guideBack"
        >
          <ArrowLeft aria-hidden="true" />
        </button>
        <div id="object-heading" class="title">
          <h2 v-if="choice">Identify object</h2>
          <h2 v-else-if="nav.identifying">Identify in sky</h2>
          <button
            v-else-if="slim && target"
            class="figure-title"
            type="button"
            aria-controls="celestial-details"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
          >
            <span>
              <strong>{{ target.name }}</strong>
              <small v-if="lunarTitle">{{ target.subtitle }}</small>
              <small v-else>{{
                nav.note ? 'Partial figure' : target.enlarged ? 'Enhanced scale' : target.status
              }}</small>
            </span>
            <ChevronDown :size="16" aria-hidden="true" />
          </button>
          <template v-else-if="target">
            <h2>{{ target.name }}</h2>
            <small
              >{{ target.subtitle
              }}<template v-if="target.enlarged"> · Enhanced scale</template></small
            >
          </template>
        </div>
        <button
          v-if="target?.details.length && !slim"
          type="button"
          aria-label="Details"
          title="Details"
          class="compact-details ui-icon"
          :aria-controls="detailsId"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >
          <span v-if="apparition" class="detail-label">Details</span>
          <Info aria-hidden="true" />
        </button>
        <button
          v-if="slim && target"
          type="button"
          class="ui-icon aim"
          :disabled="!target.canCenter"
          :aria-label="'Center ' + target.name"
          :title="'Center ' + target.name"
          @click="center(target.id)"
        >
          <LocateFixed aria-hidden="true" />
        </button>
        <button
          v-if="nav.canBack && !choice && !nav.identifying"
          type="button"
          class="back ui-button"
          @click="nav.back()"
          title="Return to previous view"
          aria-label="Return to previous view"
        >
          <Undo2 :size="16" aria-hidden="true" /><span>{{
            state === 'back' ? 'Return to previous view' : 'Previous view'
          }}</span>
        </button>
        <button
          v-if="fromFind && target"
          type="button"
          class="ui-icon"
          aria-label="Back to results"
          title="Back to results"
          @click="emit('results')"
        >
          <Search aria-hidden="true" />
        </button>
        <PanelClose
          :label="state === 'back' ? 'Dismiss previous view' : 'Close identification'"
          @click="close"
        />
      </div>

      <div v-if="choice" class="choices">
        <button
          v-for="candidate in nav.choices"
          :key="candidate.id"
          class="ui-button"
          :aria-label="candidate.name"
          :aria-description="candidate.subtitle"
          @click="nav.select(candidate.id)"
        >
          <strong>{{ candidate.name }}</strong><small>{{ candidate.subtitle }}</small>
        </button>
      </div>
      <div v-else-if="nav.identifying" class="identify">
        <p>Tap a target or aim the crosshair in {{ nav.centerRegion }}.</p>
        <button type="button" class="ui-button" @click="nav.identifyCenter()">
          <Crosshair :size="16" aria-hidden="true" /> Identify center
        </button>
        <small v-if="nav.note" role="status">{{ nav.note }}</small>
      </div>
      <template v-else-if="target">
        <div class="summary" v-if="!slim">
          <span v-if="target.constellation && target.kind !== 'constellation'">{{
            target.constellation
          }}</span>
          <span v-if="firstReading && !(expanded && target.comet)"
            >{{ firstReading[0] }} {{ firstReading[1] }}</span
          >
          <span class="status">{{ target.status }}</span>
        </div>
        <small v-if="slim && expanded && !lunarTitle">{{ target.subtitle }}</small>
        <small v-if="expanded && target.lunarNote">{{ target.lunarNote }}</small>
        <div v-if="(!slim || expanded) && (target.position || target.comet)" class="readout">
          <span v-if="target.azimuthDeg !== null"
            >{{ target.comet ? 'Head az' : 'Az' }}
            <span class="ui-number">{{ coordinate(target.azimuthDeg, true) }}</span></span
          >
          <span v-if="target.altitudeDeg !== null"
            >Alt <span class="ui-number">{{ coordinate(target.altitudeDeg) }}</span></span
          >
          <button
            v-if="target.details.length && !slim"
            class="more"
            type="button"
            :aria-expanded="expanded"
            :aria-controls="detailsId"
            @click="expanded = !expanded"
          >
            Details <ChevronDown :size="15" aria-hidden="true" />
          </button>
        </div>
        <small v-if="target.distanceDeg !== null && (!slim || expanded)" class="distance"
          >{{ target.distanceDeg.toFixed(2) }}° from {{ shower.singular }} radiant</small
        >
        <DiskScale
          v-if="expanded && !research && (target.kind === 'moon' || target.kind === 'sun')"
          compact
          :close-up="magnified"
        />
        <CometReadings
          v-if="target.cometDetails"
          :key="target.id"
          :expanded="expanded"
          :readings="target.cometDetails"
        >
          <div class="comet-actions">
            <small v-if="target.position && nav.cometStatus === 'preparing'" role="status"
              >Preparing dust tail…</small
            >
            <div
              v-if="target.position && nav.cometStatus === 'failed'"
              role="status"
              class="actions"
            >
              <small>Dust tail unavailable.</small>
              <button type="button" class="ui-button" @click="nav.retryComet()">Retry dust</button>
            </div>
            <div v-if="target.position" class="actions">
              <button
                type="button"
                class="ui-button aim"
                :disabled="!target.canCenter"
                :aria-label="'Center ' + target.name"
                @click="center(target.id)"
              >
                <LocateFixed :size="16" aria-hidden="true" /> Center
              </button>
              <button
                v-if="target.canFrame"
                type="button"
                class="ui-button"
                @click="nav.frame(target.id)"
              >
                <Scan :size="16" aria-hidden="true" /> Frame tail
              </button>
              <button
                v-else-if="target.code && target.constellation"
                class="ui-button"
                type="button"
                @click="nav.showFigure(target.code)"
              >
                Show {{ target.constellation }}
              </button>
            </div>
          </div>
        </CometReadings>
        <dl v-else v-show="expanded" id="celestial-details" class="ui-readings">
          <template
            v-for="[name, value] in firstReading && !slim
              ? target.details.slice(1)
              : target.details"
            :key="name"
          >
            <dt>{{ name }}</dt>
            <dd>{{ value }}</dd>
          </template>
        </dl>
        <div v-if="target.comet && (expanded || !target.position)" class="actions comet-actions">
          <button
            v-if="activeExample !== cometExamples[target.comet]"
            type="button"
            class="ui-button"
            @click="emit('visitComet', target.comet)"
          >
            Visit example
          </button>
          <button type="button" class="ui-button" @click="emit('observeComet', target.comet)">
            Observe from here…
          </button>
        </div>
        <small v-if="nav.note && (!slim || expanded)" role="status">{{ nav.note }}</small>
        <div
          v-if="!target.comet && target.azimuthDeg !== null && (!slim || (magnified && expanded))"
          class="actions"
        >
          <button
            v-if="!magnified"
            type="button"
            class="ui-button aim"
            :disabled="!target.canCenter"
            :aria-label="'Center ' + target.name"
            @click="center(target.id)"
          >
            <LocateFixed :size="16" aria-hidden="true" /> Center
          </button>
          <button
            v-if="target.kind === 'constellation'"
            type="button"
            class="ui-button"
            :disabled="!target.canFrame"
            :aria-label="'Frame constellation ' + target.name"
            @click="nav.frame(target.id)"
          >
            <Scan :size="16" aria-hidden="true" /> Frame constellation
          </button>
          <button
            v-else-if="target.code && target.constellation"
            type="button"
            class="ui-button"
            @click="nav.showFigure(target.code)"
          >
            Show {{ target.constellation }}
          </button>
        </div>
      </template>
    </template>
  </section>
</template>

<style scoped>
.reticle {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 24px;
  height: 24px;
  background:
    linear-gradient(var(--mint), var(--mint)) center top/1px 7px,
    linear-gradient(var(--mint), var(--mint)) center bottom/1px 7px,
    linear-gradient(var(--mint), var(--mint)) left center/7px 1px,
    linear-gradient(var(--mint), var(--mint)) right center/7px 1px;
  background-repeat: no-repeat;
  filter: drop-shadow(0 1px 2px #000);
  pointer-events: none;
}
@media (forced-colors: active) {
  .reticle {
    forced-color-adjust: none;
    --mint: CanvasText;
    filter: drop-shadow(0 1px 1px Canvas);
  }
}
.compact-details,
.detail-label {
  display: none;
}
.celestial-card {
  --reserve-bottom: max(110px, calc(92px + env(safe-area-inset-bottom)), calc(98px + 1.75vw));
  --reserve-top: calc(var(--top) + var(--icon-size) + 85px);
  position: absolute;
  bottom: var(--reserve-bottom);
  left: 50%;
  transform: translateX(-50%);
  z-index: 1;
  width: min(330px, 100% - 2 * var(--edge));
  max-height: calc(100dvh - var(--reserve-bottom) - var(--reserve-top));
  padding: var(--space-3);
  pointer-events: auto;
  font-size: var(--size-body);
  overflow: auto;
  overflow-wrap: anywhere;
}
.celestial-card.opposite {
  bottom: auto;
  top: var(--reserve-top);
}
.heading,
.actions,
.readout,
.summary {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.heading {
  gap: var(--space-1);
}
.heading h2,
.figure-title strong {
  display: block;
  margin: 0;
  color: var(--action-hover);
  font: 550 var(--size-title)/1.25 var(--font-ui);
}
.title {
  margin-right: auto;
  min-width: 0;
}
.figure-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  text-align: left;
  min-height: var(--control-height);
  max-width: 100%;
}
.figure-title span {
  min-width: 0;
}
.figure-title svg {
  flex: none;
}
.figure-title[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.slim:not(.expanded) {
  padding-block: var(--space-2);
}
.slim:not(.expanded) .figure-title strong {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.back {
  flex: none;
}
.summary {
  margin-top: var(--space-2);
  color: var(--secondary);
  font-size: var(--size-note);
  flex-wrap: wrap;
  gap: 2px var(--space-2);
  font-variant-numeric: tabular-nums;
}
.summary .status {
  color: var(--mint);
  margin-left: auto;
}
.summary .status:only-child {
  margin-left: 0;
}
.readout {
  color: var(--secondary);
  font-size: var(--size-note);
  flex-wrap: wrap;
  gap: 0 var(--space-3);
}
.readout .ui-number {
  color: var(--text);
}
.more {
  margin-left: auto;
  color: var(--secondary);
  min-height: var(--control-height);
  display: flex;
  gap: var(--space-1);
  align-items: center;
}
.more:hover {
  color: var(--text);
}
.more[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
small {
  display: block;
  font-size: var(--size-note);
  color: var(--secondary);
  line-height: 1.4;
}
.distance {
  font-variant-numeric: tabular-nums;
}
dl {
  padding-block: var(--space-2);
  margin-block: var(--space-2);
  border-block: 1px solid var(--line);
  gap: var(--space-1) var(--space-2);
  grid-template-columns: minmax(0, auto) minmax(0, 1fr);
  font-size: var(--size-note);
}
.celestial-card.expanded {
  max-height: min(
    calc(100dvh - var(--reserve-bottom) - var(--reserve-top)),
    max(185px, 50dvh - var(--reserve-bottom) - 24px)
  );
}
@media (max-width: 559px), (min-height: 601px) and (max-width: 859px) {
  .apparition .compact-details {
    display: inline-flex;
  }
  .apparition .compact-details[aria-expanded='true'] {
    color: var(--mint);
    background: var(--selected);
  }
  .apparition .more {
    display: none;
  }
  .apparition.expanded .summary {
    margin-top: 0;
  }
  .apparition.expanded .readout {
    margin-block: var(--space-1);
  }
  .celestial-card.apparition {
    --reserved: var(--reserve-bottom);
    max-height: min(
      calc(100dvh - var(--reserve-bottom) - var(--reserve-top)),
      clamp(128px, calc(var(--comet-edge, 50dvh) - var(--reserved) - 24px), 320px)
    );
  }
  .celestial-card.apparition.opposite {
    --reserved: var(--reserve-top);
  }
}
@media (min-width: 380px) and (max-width: 859px) and (min-height: 601px) {
  .apparition .heading:not(:has(.back)) .compact-details {
    width: auto;
    padding-inline: var(--space-2);
  }
  .apparition .heading:not(:has(.back)) .detail-label {
    display: inline;
    font-size: var(--size-note);
  }
  .apparition .heading:not(:has(.back)) .detail-label + svg {
    display: none;
  }
}
@media (min-width: 860px) and (min-height: 601px) {
  .celestial-card.apparition {
    --reserve-top: calc(var(--top) + var(--icon-size) + 35px);
    left: var(--edge);
    transform: none;
    width: 356px;
    max-height: calc(100dvh - var(--reserve-bottom) - var(--reserve-top));
  }
  .celestial-card.apparition.opposite {
    left: auto;
    right: var(--edge);
    top: auto;
    bottom: var(--reserve-bottom);
  }
}
.expanded .heading {
  position: sticky;
  top: calc(-1 * var(--space-3));
  background: var(--panel);
  padding-top: var(--space-2);
  margin-top: calc(-1 * var(--space-2));
  padding-bottom: var(--space-1);
}
.expanded {
  scroll-padding-top: 70px;
}
.actions,
.choices {
  margin-top: var(--space-2);
}
.actions button {
  flex: auto;
}
.comet-actions button {
  min-width: 0;
  white-space: normal;
  padding-inline: var(--space-1);
}
.actions button:first-child {
  flex-shrink: 0;
}
.actions svg {
  flex: none;
}
.aim {
  background: var(--selected);
  border-color: var(--selection-line);
  color: var(--mint);
}
.aim:hover:enabled {
  border-color: var(--mint);
}
.choices {
  display: grid;
  gap: var(--space-1);
}
.choices button {
  justify-content: space-between;
  text-align: left;
  min-height: var(--target);
}
.choices strong {
  font-weight: 500;
}
.choices small {
  text-align: right;
}
.identify button {
  margin-top: var(--space-2);
  width: 100%;
}
.just-back {
  width: max-content;
  padding: var(--space-1);
}
.just-back button {
  background: none;
}
@media (max-width: 860px) {
  .celestial-card {
    --reserve-bottom: max(148px, calc(130px + env(safe-area-inset-bottom)));
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .celestial-card {
    --reserve-top: calc(117px + env(safe-area-inset-top));
    --reserve-bottom: max(120px, calc(112px + env(safe-area-inset-bottom)));
    --control-height: var(--target);
    padding: var(--space-2) var(--space-3);
  }
  .celestial-card.just-back {
    padding: var(--space-1);
  }
  .expanded .heading {
    top: calc(-1 * var(--space-2));
  }
  .readout {
    gap: 0 var(--space-2);
  }
  .heading .back span {
    display: none;
  }
  .heading .back {
    width: var(--target);
  }
  .just-back .heading .back {
    width: auto;
  }
  .just-back .heading .back span {
    display: inline;
  }
}
/* Carbon moves Sky, Find and Scenario above transport on a phone. Leave
   a gap to that row and to the compass at either end of a tall viewport. */
@media (max-width: 559px) and (min-height: 340px),
  (max-width: 760px) and (orientation: portrait) and (min-height: 340px) {
  .celestial-card {
    --reserve-bottom: calc(max(var(--carbon-gap), env(safe-area-inset-bottom)) + 128px);
    --reserve-top: calc(env(safe-area-inset-top) + 134px);
  }
}
@media (max-height: 680px) and (max-width: 559px) {
  .celestial-card:not(.expanded) .distance {
    display: none;
  }
  .summary {
    margin-top: 0;
  }
  .actions {
    margin-top: var(--space-1);
  }
}
@media (max-height: 600px) and (min-width: 560px) {
  .celestial-card {
    --reserve-bottom: calc(70px + env(safe-area-inset-bottom));
    left: max(var(--edge), env(safe-area-inset-left));
    transform: none;
    width: min(315px, 45vw);
  }
  /* The compass moves to the footer here. Use the free row for the
     measurements without pushing the camera actions below the fold. */
  .celestial-card.apparition {
    --reserve-top: calc(70px + env(safe-area-inset-top));
  }
  .celestial-card.just-back {
    width: max-content;
  }
  .celestial-card.expanded {
    max-height: calc(100dvh - var(--reserve-bottom) - var(--reserve-top));
  }
  .celestial-card.opposite {
    top: auto;
    bottom: var(--reserve-bottom);
    left: auto;
    right: max(var(--edge), env(safe-area-inset-right));
  }
}
/* Keep the title and camera actions in the first screenful of a short card.
   Open coordinates and catalog readings from the title row instead. */
@media (max-height: 420px) and (min-width: 560px), (max-height: 610px) and (max-width: 559px) {
  .celestial-card,
  .celestial-card.slim:not(.expanded) {
    padding: var(--space-1) var(--space-2);
  }
  .compact-details {
    display: inline-flex;
  }
  .compact-details[aria-expanded='true'] {
    color: var(--mint);
    background: var(--selected);
  }
  .more,
  .celestial-card:not(.expanded) :is(.distance, .readout, .summary > span:not(.status)) {
    display: none;
  }
  .summary {
    margin-top: 0;
  }
  .summary .status {
    margin-left: 0;
  }
  .expanded .heading {
    top: calc(-1 * var(--space-1));
  }
  .actions {
    margin-top: var(--space-1);
  }
  .celestial-card:not(.expanded) :is(.heading h2, .title small) {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
@media (max-width: 680px) and (min-width: 560px) and (max-height: 420px) {
  .celestial-card.slim:not(.expanded) {
    width: 244px;
    padding-inline: var(--space-1);
  }
  .celestial-card.magnified:not(.expanded) {
    width: 214px;
  }
  .magnified:not(.expanded) .figure-title {
    position: relative;
  }
  .magnified:not(.expanded) .figure-title svg {
    position: absolute;
    right: -3px;
    top: 4px;
    width: 12px;
  }
  .magnified:not(.expanded) .figure-title strong {
    padding-right: 10px;
    font-size: var(--size-section);
  }
  .slim:not(.expanded) .figure-title {
    gap: var(--space-1);
  }
}
.hud .celestial-card.guide {
  padding: 0;
  display: flex;
  flex-direction: column;
  width: min(344px, 100vw - 2 * var(--carbon-gap));
  max-height: min(
    calc(100dvh - var(--reserve-bottom) - var(--reserve-top)),
    max(160px, 50dvh - var(--reserve-bottom) - 16px)
  );
  scroll-padding-block: 55px;
  overflow-anchor: none;
}
@media (min-width: 860px) and (min-height: 601px) {
  .hud .celestial-card.guide {
    left: calc(var(--carbon-gap) + 82px);
    top: calc(var(--carbon-gap) + 63px);
    bottom: auto;
    transform: none;
    max-height: calc(100dvh - var(--reserve-bottom) - var(--carbon-gap) - 63px);
  }
  .hud .celestial-card.guide.opposite {
    left: auto;
    right: var(--carbon-gap);
  }
}
@media (max-width: 859px) and (min-height: 601px) {
  .hud .celestial-card.guide {
    --reserve-top: calc(68px + env(safe-area-inset-top));
    --reserve-bottom: calc(max(var(--carbon-gap), env(safe-area-inset-bottom)) + 125px);
    width: min(388px, 100vw - 2 * var(--carbon-gap));
    max-height: min(
      calc(100dvh - var(--reserve-bottom) - var(--reserve-top)),
      max(185px, 52dvh - 80px)
    );
  }
}
@media (max-height: 600px) and (min-width: 560px) {
  .hud .celestial-card.disk-card {
    --reserve-top: calc(72px + env(safe-area-inset-top));
  }
  .hud .celestial-card.disk-card:not(.opposite) {
    left: calc(max(var(--carbon-gap), env(safe-area-inset-left)) + 68px);
  }
  .hud .celestial-card.guide {
    width: min(342px, 45vw);
    max-height: calc(100dvh - var(--reserve-bottom) - 76px);
  }
}
/* The identification card can switch to the top to keep a selected star
   visible. Give it the same clearance as the open Sky sheet. */
:global(.hud.carbon:has(.celestial-card.guide) .carbon-footer.compact :is(.bearing, .fov)) {
  display: none;
}
</style>
