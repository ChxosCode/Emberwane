<script setup lang="ts">
import { research } from '../../exploration/research'
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  ChevronRight,
  Clapperboard,
  Cloud,
  Diamond,
  Layers,
  MapPin,
  Minus,
  Mountain,
  Orbit,
  Search,
  SunMoon,
  Undo2,
  Waves,
  X,
} from '@lucide/vue'
import type { Observer } from '../../observer/scenarioPreview'
import { meteorTime } from '../../observer/meteorSummary'
import { useAurora } from '../../observer/useAurora'
import { auroraPresets } from '../../simulation/aurora/config'
import { conditionsSummary } from '../../observer/conditionPresets'
import { decimal } from '../../observer/measurements'
import { landscapes } from '../../landscapes/registry'
import type { AuthoredId } from '../../scenarios/meteors'
import { meteorLimit } from '../../scenarios/validation'
import { compositionEntries, compositionOrigin } from './compositionTrack'
import { skyTitles, type CarbonSection } from './skyRoutes'
import CarbonSequence from './CarbonSequence.vue'
import CarbonMeteor from './CarbonMeteor.vue'
import FirstMeteor from '../FirstMeteor.vue'

const props = defineProps<{
  app: Observer
  title: string
  section: CarbonSection | null
  visible: boolean
  fromFind?: boolean
  parentTitle: string
}>()
const emit = defineEmits<{
  section: [value: CarbonSection | null]
  back: []
  close: []
  fold: []
  find: [event: MouseEvent]
  compose: []
}>()
const app = props.app
const actions = app.authoring
const aurora = useAurora()
const media = window.matchMedia('(max-width: 939px), (max-height: 600px)')
const compact = ref(media.matches)
const rail = useTemplateRef('rail')
const body = useTemplateRef('body')
const backButton = useTemplateRef('backButton')
const detail = useTemplateRef('detail')
const railOpener = ref<HTMLElement | null>(null)
const sky = app.snapshot
const anchor = computed(() => (app.scenarioOpening.value ? 'opening' : 'start'))
const epoch = computed(() => {
  // An observation can be replaced in the same frame as its opening.
  void app.observationRevision.value
  return actions.epoch()
})
const origin = computed(() => compositionOrigin(epoch.value ?? 0, app.scenarioOpening.value))
const items = computed(() => compositionEntries(app.authored.value.events, origin.value))
const id = ref<AuthoredId | null>(null)
const selected = computed(() => items.value.find((item) => item.id === id.value))
const stackOverview = ref(false)
const overview = computed(() => !selected.value && !props.section)
const stackDetail = computed(() => compact.value && (!overview.value || stackOverview.value))
const selectedLabel = computed(() =>
  props.section ? skyTitles[props.section] : selected.value?.name || 'In this sky',
)
const paneTitle = computed(() =>
  !stackDetail.value
    ? 'In this sky'
    : selected.value
      ? 'Meteor'
      : props.section
        ? skyTitles[props.section]
        : 'Overview',
)
const parentLabel = computed(() =>
  stackDetail.value && !props.fromFind ? 'In this sky' : props.parentTitle,
)
const opening = app.scenarioOpening
const eventStamp = computed(() => meteorTime(origin.value))
const site = computed(() => {
  const s = sky.value?.site
  if (!s) return ''
  if (s.latitudeDeg === 41.8781 && s.longitudeDeg === -87.6298) return 'Chicago'
  return (
    decimal(Math.abs(s.latitudeDeg), 3) +
    '° ' +
    (s.latitudeDeg < 0 ? 'S' : 'N') +
    ' · ' +
    decimal(Math.abs(s.longitudeDeg), 3) +
    '° ' +
    (s.longitudeDeg < 0 ? 'W' : 'E')
  )
})
const startDate = computed(() =>
  epoch.value === undefined ? '' : meteorTime(epoch.value).slice(0, 10),
)
const activeItems = computed(
  () =>
    [
      {
        section: 'shower',
        title: 'Meteor shower',
        name:
          research && !app.travel.natural
            ? (sky.value?.shower.name ?? '')
            : (app.travel.season ?? 'None in season'),
        icon: Orbit,
      },
      {
        section: 'aurora',
        title: 'Aurora',
        name: aurora.config.enabled ? auroraPresets[aurora.config.preset] : 'Off',
        icon: Waves,
      },
      {
        section: 'clouds',
        title: 'Clouds',
        name: app.clouds.label,
        icon: Cloud,
      },
    ] as const,
)
const environment = computed(
  () =>
    [
      {
        section: 'display',
        title: 'Landscape',
        name: landscapes[app.scenery.id].name,
        icon: Mountain,
      },
      {
        section: 'conditions',
        title: 'Sky conditions',
        name: conditionsSummary(app.conditions.value).split(' · ')[0],
        icon: SunMoon,
      },
      { section: 'place', title: 'Time & place', name: site.value, icon: MapPin },
    ] as const,
)
const focusSelection = () => {
  const node = rail.value?.querySelector<HTMLButtonElement>('[aria-current="true"]')
  if (node && node.offsetWidth) {
    node.focus({ preventScroll: true })
    node.scrollIntoView({ block: 'nearest' })
  }
}
function resize() {
  const wasHidden = compact.value
  compact.value = media.matches
  if (!props.visible || wasHidden === compact.value) return
  const fromRail = rail.value?.contains(document.activeElement)
  const fromDetail = body.value?.contains(document.activeElement)
  void nextTick(() => {
    if (stackDetail.value && fromRail) backButton.value?.focus({ preventScroll: true })
    else if (compact.value && !stackDetail.value && fromDetail) focusSelection()
  })
}
media.addEventListener('change', resize)
onBeforeUnmount(() => media.removeEventListener('change', resize))
function present() {
  void nextTick(() => {
    if (!props.visible) return
    if (body.value) body.value.scrollTop = 0
    if (compact.value || !rail.value?.contains(document.activeElement)) {
      if (detail.value) detail.value.focus()
      else backButton.value?.focus({ preventScroll: true })
    }
  })
}
function openSection(section: CarbonSection | null) {
  railOpener.value =
    document.activeElement instanceof HTMLElement && rail.value?.contains(document.activeElement)
      ? document.activeElement
      : null
  id.value = null
  stackOverview.value = !section && compact.value
  emit('section', section)
  present()
}
function selectMeteor(key: string) {
  const event = app.authored.value.find(key)
  if (!event) return false
  if (rail.value?.contains(document.activeElement))
    railOpener.value = document.activeElement as HTMLElement
  emit('section', null)
  stackOverview.value = false
  id.value = event.definition.id
  present()
  return true
}
function reset() {
  id.value = null
  stackOverview.value = false
  railOpener.value = null
  emit('section', null)
}
function dismissSelection() {
  if (detail.value?.collapse()) return true
  if (!stackDetail.value || props.fromFind) return false
  const opener = railOpener.value
  const previous = id.value
  reset()
  void nextTick(() => {
    const target = previous
      ? rail.value?.querySelector<HTMLButtonElement>('[data-item="' + CSS.escape(previous) + '"]')
      : opener
    if (target?.isConnected) target.focus({ preventScroll: true })
    else backButton.value?.focus({ preventScroll: true })
  })
  return true
}
function back() {
  if (!dismissSelection()) emit('back')
}
function returned(next: AuthoredId | null) {
  const revision = app.observationRevision.value
  id.value = next
  void nextTick(() => {
    if (!props.visible || revision !== app.observationRevision.value) return
    if (next && compact.value) {
      if (!body.value?.contains(document.activeElement)) detail.value?.focus()
    } else focusSelection()
  })
}
watch(items, () => {
  if (id.value && !selected.value) id.value = null
})
watch(
  () => props.section,
  (section) => {
    if (section) id.value = null
  },
)
watch(app.observationRevision, reset)
function editorScroll() {
  return body.value?.scrollTop ?? 0
}
function restoreEditorScroll(top: number) {
  if (body.value) body.value.scrollTop = top
}
defineExpose({
  selectMeteor,
  reset,
  dismissSelection,
  selectedLabel,
  selectedId: id,
  editorScroll,
  restoreEditorScroll,
})
</script>

<template>
  <div class="composition" role="region" aria-label="In this sky">
    <div class="top">
      <button
        type="button"
        class="carbon-button back"
        ref="backButton"
        :aria-label="'Back to ' + parentLabel"
        @click="back"
      >
        <ArrowLeft :size="16" aria-hidden="true" /><span>{{ parentLabel }}</span>
      </button>
      <h2>{{ paneTitle }}</h2>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Find objects and controls"
        @click="emit('find', $event)"
      >
        <Search :size="17" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="carbon-icon"
        :aria-label="research ? 'Fold composition' : 'Fold observation details'"
        @click="emit('fold')"
      >
        <Minus :size="17" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="carbon-icon"
        :aria-label="research ? 'Close composition' : 'Close observation details'"
        @click="emit('close')"
      >
        <X :size="17" aria-hidden="true" />
      </button>
    </div>
    <div class="panes" :class="{ stack: compact }">
      <nav ref="rail" v-show="!stackDetail" class="rail ui-scroll" aria-label="Working sky">
        <button
          v-if="!compact"
          type="button"
          class="carbon-button tool overview"
          :aria-current="overview || undefined"
          @click="openSection(null)"
        >
          <Layers :size="17" aria-hidden="true" /> Overview
          <Check v-if="overview" class="check" :size="15" aria-hidden="true" />
        </button>
        <div class="current">
          <button
            v-for="item in activeItems"
            :key="item.section"
            type="button"
            class="carbon-button tool"
            :aria-current="section === item.section || undefined"
            :aria-description="item.name"
            @click="openSection(item.section)"
          >
            <component :is="item.icon" :size="17" aria-hidden="true" /><span
              >{{ item.title }}<small aria-hidden="true">{{ item.name }}</small></span
            >
            <Check v-if="section === item.section" class="check" :size="15" aria-hidden="true" />
          </button>
        </div>
        <section v-if="research || items.length" class="events" aria-label="Authored meteors">
          <div v-if="items.length" class="caption">
            <strong>Authored meteors</strong
            ><span :title="'Entry from ' + anchor">{{
              compact ? 'Entry from ' + anchor : 'Entry'
            }}</span>
          </div>
          <FirstMeteor v-if="research && !items.length && visible" />
          <p v-if="research && items.length >= meteorLimit - 4" class="note">
            {{ items.length }} of {{ meteorLimit }} slots used.
          </p>
          <button
            v-for="item in items"
            :key="item.id"
            class="carbon-button event"
            type="button"
            :data-item="item.id"
            :aria-current="item.id === id || undefined"
            :aria-label="item.facts.label"
            :aria-description="'Entry ' + item.stamp + ' from ' + anchor"
            @click="selectMeteor(item.id)"
          >
            <Diamond
              :size="12"
              aria-hidden="true"
              :fill="item.id === id ? 'currentColor' : 'none'"
            />
            <bdi
              >{{ item.name }}<small v-if="item.facts.order"> · {{ item.facts.order }}</small></bdi
            >
            <small v-if="compact">{{ item.mass }}</small>
            <time :title="item.facts.stamp">{{ item.stamp }}</time>
            <ChevronRight v-if="compact" :size="14" aria-hidden="true" />
          </button>
          <p v-if="research && actions.state.notice" class="note" role="status">
            {{ actions.state.notice }}
          </p>
          <button
            v-if="research && actions.state.undo"
            type="button"
            class="carbon-button undo"
            @click="actions.undo"
          >
            <Undo2 :size="15" aria-hidden="true" /> Undo meteor change
          </button>
        </section>
        <section class="environment" aria-label="Observation controls">
          <div class="caption" v-if="compact"><strong>Observation</strong></div>
          <button
            v-for="item in environment"
            :key="item.section"
            type="button"
            class="carbon-button tool"
            :aria-current="section === item.section || undefined"
            :aria-label="item.title"
            :aria-description="item.name ?? ''"
            @click="openSection(item.section)"
          >
            <component :is="item.icon" :size="17" aria-hidden="true" /><span
              >{{ item.title }}<small>{{ item.name }}</small></span
            >
            <Check v-if="section === item.section" class="check" :size="15" aria-hidden="true" />
            <ChevronRight v-else-if="compact" :size="14" aria-hidden="true" />
          </button>
          <button
            v-if="compact"
            class="carbon-button tool overview"
            type="button"
            @click="openSection(null)"
          >
            <Layers :size="17" aria-hidden="true" />{{
              research ? 'Opening details' : 'Observation details'
            }}<ChevronRight class="check" :size="14" aria-hidden="true" />
          </button>
        </section>
      </nav>
      <div ref="body" v-show="!compact || stackDetail" class="page ui-scroll">
        <div id="carbon-composition-editor" v-show="section !== null"></div>
        <CarbonMeteor
          v-if="selected && !section"
          ref="detail"
          :key="selected.id"
          :item="selected"
          :items="items"
          :sky="app.authored.value"
          :compact="compact"
          @select="selectMeteor"
          @watch="emit('close')"
          @returned="returned"
        >
          <CarbonSequence
            v-if="research && items.length"
            :items="items"
            :selected="selected.id"
            :origin="origin"
            :anchor="anchor"
            :cursor="actions.cursor"
            :visible="visible"
            @select="selectMeteor"
          />
        </CarbonMeteor>
        <div v-else-if="!section" class="summary">
          <div class="identity">
            <h3>{{ props.title }}</h3>
            <small>{{ site }} · {{ startDate }}</small>
          </div>
          <dl v-if="opening" class="readings">
            <div>
              <dt>Opening UTC</dt>
              <dd>
                <time :datetime="new Date(origin).toISOString()">{{
                  eventStamp.startsWith(startDate)
                    ? eventStamp.slice(11, -4)
                    : eventStamp.slice(0, -4)
                }}</time>
              </dd>
            </div>
            <div>
              <dt>Playback at opening</dt>
              <dd>{{ opening.autoplay ? 'Autoplay' : 'Paused' }} · {{ opening.rate }}×</dd>
            </div>
            <div>
              <dt>View</dt>
              <dd>
                {{ decimal(opening.view.azimuth, 1) }}° AZ　{{ decimal(opening.view.altitude, 1) }}°
                ALT　{{ decimal(opening.view.fov, 1) }}° FOV
              </dd>
            </div>
          </dl>
          <p class="unset" v-else-if="research">
            <strong>Opening not set</strong><br />Use Scenario to choose the opening time and camera
            view.
          </p>
          <p class="unset" v-else>Save the current time and view to revisit this observation.</p>
          <CarbonSequence
            v-if="research && items.length"
            :items="items"
            :selected="null"
            :origin="origin"
            :anchor="anchor"
            :cursor="actions.cursor"
            :visible="visible && (!compact || stackDetail)"
            @select="selectMeteor"
          />
          <button
            type="button"
            class="carbon-button scenario"
            :aria-label="research ? 'Open Scenario' : 'Save observation'"
            aria-haspopup="dialog"
            @click="emit('compose')"
          >
            <component
              :is="research ? Clapperboard : BookmarkPlus"
              :size="17"
              aria-hidden="true"
            />{{ research ? 'Scenario' : 'Save observation'
            }}<ChevronRight class="check" :size="15" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.composition {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  max-height: inherit;
  background: var(--carbon-panel);
  color: var(--carbon-text);
  font: 400 14px/1.4 var(--carbon-sans);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.top,
.caption,
.readings > div {
  display: flex;
  align-items: center;
}
.top {
  flex: none;
  gap: 2px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--carbon-line);
}
.top h2,
.identity h3 {
  margin: 0;
  line-height: 1.3;
  font-family: inherit;
  letter-spacing: -0.3px;
  font-size: 16px;
  color: var(--carbon-text);
  font-weight: 600;
}
.top h2 {
  flex: 1;
  padding-left: 12px;
  margin-left: 5px;
  border-left: 1px solid var(--carbon-line);
}
.top .back {
  font-size: 13.5px;
  color: var(--carbon-soft);
  padding-inline: 6px;
}
.panes {
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
}
.rail,
.page {
  overflow: auto;
  overscroll-behavior: contain;
  min-height: 0;
  min-width: 0;
  scrollbar-width: thin;
  scrollbar-color: var(--carbon-edge) transparent;
}
.rail {
  background: var(--carbon-deep);
  border-right: 1px solid var(--carbon-line);
  padding: 7px 0;
}
.rail .tool,
.event,
.scenario {
  width: 100%;
  text-align: left;
  justify-content: flex-start;
  gap: 12px;
}
.rail .tool:not(.overview) {
  min-height: 47px;
}
.rail .overview {
  width: calc(100% - 14px);
  margin: 0 7px;
}
.rail .tool span,
.event bdi {
  flex: 1;
  min-width: 0;
}
.rail .tool small {
  display: block;
  font-weight: 400;
  font-size: 13px;
  color: var(--carbon-soft);
  margin-top: 1px;
}
.current,
.environment {
  padding-inline: 7px;
}
.current {
  margin-top: 7px;
}
.check {
  margin-left: auto;
}
.rail button svg {
  flex: none;
}
.events {
  padding: 7px 6px;
  border-block: 1px solid var(--carbon-line);
  margin-block: 7px;
}
.events .first-meteor {
  margin-inline: 8px;
}
.caption {
  margin: 2px 8px 4px;
  justify-content: space-between;
  color: var(--carbon-soft);
  gap: 4px;
  flex-wrap: wrap;
  font-size: 12px;
}
.caption strong {
  font-weight: 550;
}
.caption span {
  margin-left: auto;
}
.rail .event {
  padding-inline: 6px;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 450;
  letter-spacing: -0.18px;
}
.rail .event svg:first-child {
  width: 12px;
  height: 12px;
}
.rail .event[aria-current] svg {
  fill: currentColor;
}
.event small,
.event time {
  font-size: 13px;
  color: var(--carbon-soft);
  font-weight: 400;
}
.event time {
  font-family: var(--carbon-mono);
  letter-spacing: 0;
  max-width: 53%;
  text-align: right;
}
.event bdi small {
  font-size: 12px;
}
.rail .undo {
  font-size: 13px;
  justify-content: flex-start;
}
.note {
  color: var(--carbon-soft);
  font-size: 13px;
  padding: 6px 8px;
  margin: 0;
}
.summary {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}
.identity {
  padding: 18px 16px;
}
.identity h3 {
  font-size: 18px;
}
.identity small {
  color: var(--carbon-soft);
  font-size: 13px;
}
.readings {
  display: block;
  margin: 0;
  border-top: 1px solid var(--carbon-line);
  padding: 7px 16px;
}
.readings > div {
  min-height: 34px;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  padding-block: 6px;
}
dt,
.unset {
  font-size: 13px;
  color: var(--carbon-soft);
}
.readings dd {
  text-align: right;
  margin: 0 0 0 auto;
}
.readings time {
  font-family: var(--carbon-mono);
  font-size: 13px;
}
.unset {
  padding: 0 16px;
  margin: 0 0 14px;
}
.scenario {
  margin: auto 6px 7px;
  width: calc(100% - 12px);
}
.summary .scenario {
  min-height: 44px;
}
#carbon-composition-editor {
  min-width: 0;
}
.panes.stack {
  grid-template-columns: minmax(0, 1fr);
}
.stack .rail {
  border: none;
  background: transparent;
  padding: 0;
}
.stack .current {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding-bottom: 5px;
}
.stack .tool {
  gap: 9px;
}
.stack .events {
  margin: 0;
  padding-block: 5px;
}
.stack .environment {
  padding: 5px 7px;
}
.stack .environment .tool span {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.stack .environment .tool small {
  margin-left: auto;
  margin-top: 0;
  text-align: right;
}
.stack .environment .tool:not(.overview) {
  min-height: var(--carbon-row);
}
.stack .environment .overview {
  width: 100%;
  margin: 0;
}
.stack .event {
  gap: 9px;
  padding-inline: 10px;
}
.stack .event time {
  max-width: 35%;
}
@media (max-width: 939px), (max-height: 600px) {
  .top {
    padding: 3px 6px;
  }
  .top h2 {
    font-size: 14px;
    min-width: 0;
    margin-left: 1px;
    padding-left: 7px;
  }
  .top .back {
    font-size: 13px;
    padding: 0 3px;
    gap: 4px;
  }
  .top .carbon-icon {
    min-width: 44px;
    min-height: 44px;
  }
  .top .carbon-button {
    min-height: 44px;
  }
}
@media (max-width: 360px) {
  .stack .current {
    grid-template-columns: 1fr;
  }
  .stack .event small {
    display: none;
  }
  .stack .event {
    gap: 6px;
    padding-inline: 6px;
  }
  .stack .event time {
    font-size: 12.5px;
  }
  .top h2 {
    padding-left: 5px;
  }
}
@media (max-width: 359px), (max-height: 600px) and (max-width: 616px) {
  .top .back {
    min-width: 44px;
  }
  .top .back span {
    display: none;
  }
  .top h2 {
    padding-left: 7px;
  }
}
</style>
