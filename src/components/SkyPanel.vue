<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import {
  Activity,
  List,
  Orbit,
  ArrowLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  LocateFixed,
  Minus,
  MoonStar,
  Mountain,
  Search,
  SlidersHorizontal,
  Sparkles,
  Telescope,
  Waves,
  X,
} from '@lucide/vue'
import { landscapes } from '../landscapes/registry'
import { useLandscape } from '../observer/useLandscape'
import { useAurora } from '../observer/useAurora'
import { conditionsSummary } from '../observer/conditionPresets'
import { useCelestial } from '../observer/useCelestial'
import { useShortcutTitle } from '../observer/shortcuts'
import { decimal, magnitude } from '../observer/measurements'
import { availableFocusTarget } from '../observer/usePanelFocus'
import { useNavigationSurface } from '../observer/navigationSurfaces'
import { compactQuery } from '../observer/compactLayout'
import type { Observer } from '../observer/scenarioPreview'
import type { Environment, Conditions } from '../simulation/visibility/environment'
import type { SkySnapshot } from '../astronomy/observation'
import type { View } from '../observer/view'
import type { AppearanceSettings } from '../simulation/appearance'
import SkyDisplay from './SkyDisplay.vue'
import CloudPresetControl from './CloudPresetControl.vue'
import CloudQuality from './CloudQuality.vue'
import DiskScale from './DiskScale.vue'
import CloudRange from './CloudRange.vue'
import AuroraRange from './AuroraRange.vue'
import { cloudRanges } from '../simulation/clouds/config'
import SkyGuideControls from './SkyGuideControls.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import GuidedMeteors from './carbon/GuidedMeteors.vue'
import GuidedPins from './carbon/GuidedPins.vue'
import type { Channel } from './carbon/adjustments'
import { research } from '../exploration/research'
import type { FeaturedMeteor } from '../observer/examples'
import ResearchHighlights from './carbon/ResearchHighlights.vue'
import CarbonHighlights from './carbon/CarbonHighlights.vue'
import CarbonAstronomy from './carbon/CarbonAstronomy.vue'
import CarbonComposition from './carbon/CarbonComposition.vue'
import {
  skyDestination,
  skyTitles,
  useSkyPages,
  type CarbonSection,
  type CloudTab,
  type SkyPage,
} from './carbon/skyRoutes'
import '../styles/mapPanels.css'
import './carbon/sky.css'

const props = defineProps<{
  title: string
  app: Observer
  example?: boolean
  mixed: boolean
  composed?: boolean
  visible: boolean
  canReturnToDemo: boolean
  restoreLabel: string
  sky: SkySnapshot
  optics: Environment
  view: View
  marker: { x: number; y: number } | null
}>()
const emit = defineEmits<{
  center: []
  demo: []
  compose: []
  settings: []
  travel: [editor: 'time' | 'location']
  activity: []
  replay: [meteor: FeaturedMeteor]
  explore: []
  look: [az: number, alt: number]
}>()
const conditions = defineModel<Conditions>('conditions', { required: true })
const entries = defineModel<boolean>('entries', { required: true })
const flights = defineModel<boolean>('flights', { required: true })
const enhanced = defineModel<boolean>('enhanced', { required: true })
const spectral = defineModel<boolean>('spectral', { required: true })
const skyOptics = defineModel<AppearanceSettings['optics']>('skyOptics', { required: true })
const flashes = defineModel<boolean>('flashes', { required: true })
const paths = defineModel<boolean>('paths', { required: true })
const active = computed(() => entries.value || flights.value)

const expanded = defineModel<boolean>('expanded', { required: true })
const nav = useCelestial()
const shortcut = useShortcutTitle()
const landscape = useLandscape()
const aurora = useAurora()
const auroraSummary = computed(() => {
  if (!aurora.config.enabled) return 'Off'
  return aurora.config.placement.kind === 'oval' ? 'Oval · Kp ' + aurora.config.kp : 'Creative'
})

const routes = useSkyPages()
const { page, history } = routes
const section = ref<CarbonSection | null>(null)
const inComposition = computed(() => page.value === 'overview')
const live = computed(() => (inComposition.value ? section.value : page.value))
const cloudTab = ref<CloudTab>('weather')
const isConditions = computed(() => live.value === 'conditions' || live.value === 'display')
const folded = ref(false)
const pinKey = ref<Channel>()
const pinGroup = useTemplateRef('pinGroup')
const foldedLive = computed(() =>
  live.value === 'shower' && !research
    ? 'shower'
    : live.value === 'aurora' && aurora.config.enabled
      ? 'aurora'
      : live.value === 'clouds' && props.app.clouds.saved?.enabled
        ? 'clouds'
        : null,
)
const quiet = computed(() => props.app.travel.natural && !props.app.travel.season)
const showerName = computed(() => (quiet.value ? null : props.sky.shower.name))
const body = useTemplateRef('body')
const panel = useTemplateRef('panel')
const shortcutBar = useTemplateRef('shortcutBar')
const composition = useTemplateRef('composition')
const conditionControls = useTemplateRef('conditionControls')
const visitedConditions = ref(false)
const cameFromFind = computed(() => history.value.at(-1)?.page === 'find')
const parentTitle = computed(() => {
  const previous = history.value.at(-1)
  if (!previous) return skyTitles.highlights
  if (previous.page === 'find') return 'results'
  if (previous.cloudTab) return skyTitles.clouds
  return skyTitles[previous.page]
})
const backLabel = computed(() => 'Back to ' + parentTitle.value)
const foldLabel = computed(() =>
  inComposition.value ? composition.value?.selectedLabel || 'In this sky' : skyTitles[page.value],
)

// Editors own their drafts until the observation changes. The same instances
// move between Highlights and the current composition, including on rotation.
function lazyEditor<T>(read: () => Promise<{ default: T }>) {
  const component = shallowRef<T>()
  const failed = ref(false)
  let request: Promise<void> | undefined
  function load() {
    if (component.value) return
    if (request) return request
    failed.value = false
    request = read()
      .then(
        (module) => {
          component.value = module.default
        },
        () => {
          failed.value = true
        },
      )
      .finally(() => {
        request = undefined
      })
    return request
  }
  return { component, failed, load }
}
const {
  component: editor,
  failed,
  load: loadAurora,
} = lazyEditor(() => import('./AuroraPanel.vue'))
const {
  component: cloudEditor,
  failed: cloudFailure,
  load: loadClouds,
} = lazyEditor(() => import('./CloudEditor.vue'))

watch(live, (target) => {
  if (target === 'aurora') void loadAurora()
  if (target === 'clouds') void loadClouds()
  if (isConditions.value) visitedConditions.value = true
})

function focusLauncher() {
  document.getElementById('carbon-sky-toggle')?.focus({ preventScroll: true })
}
function focusPage() {
  if (
    !props.visible ||
    !expanded.value ||
    page.value === 'find' ||
    document.querySelector('dialog[open]')
  )
    return
  panel.value?.focus({ preventScroll: true })
}

function go(target: SkyPage, event?: MouseEvent) {
  if (target === 'overview') {
    section.value = null
    composition.value?.reset()
  }
  // WebKit does not always move focus to a clicked button. Save the
  // launcher while the event is active, before the page changes.
  const active = event?.currentTarget ?? document.activeElement
  routes.open(
    target,
    active instanceof HTMLElement && active !== document.body ? active : null,
    inComposition.value ? composition.value?.editorScroll() : body.value?.scrollTop,
    inComposition.value
      ? { section: section.value, meteorId: composition.value?.selectedId ?? null }
      : null,
    live.value === 'clouds' ? cloudTab.value : null,
  )
  folded.value = false
  expanded.value = true
  nav.findOpen = target === 'find'
  void nextTick(() => {
    if (body.value) body.value.scrollTop = 0
    focusPage()
  })
}
async function openDestination(destination: string, event?: MouseEvent) {
  const target = skyDestination(destination)
  if (!target) return
  go(target, event)
  if (target === 'clouds')
    cloudTab.value = destination === 'cloudPlacements' ? 'placements' : 'weather'
  if (destination === 'cloudWind' || destination === 'cloudSeed') await loadClouds()
  if (destination === 'auroraSeed') await loadAurora()
  await nextTick()
  if (
    page.value !== target ||
    !props.visible ||
    !expanded.value ||
    document.querySelector('dialog[open]')
  )
    return
  if (
    destination === 'brightness' ||
    destination === 'clarity' ||
    destination === 'landscape' ||
    destination === 'referenceObserver' ||
    destination === 'observerSeed'
  ) {
    conditionControls.value?.focusCondition(destination)
    return
  }
  // Find opens a control, never a layer. When switched off, leave the
  // named enable button focused beside the preset and activation hint.
  const selectors: Record<string, string> = {
    cloudWind: '[data-cloud-wind], [data-cloud-start]',
    cloudSeed: '[data-cloud-seed], [data-cloud-start]',
    auroraSeed: aurora.config.enabled ? '.sky-aurora .seed input' : '.sky-aurora .layer-toggle',
    cloudQuality: '#cloud-quality',
    diskScale: '#disk-scale button[aria-pressed="true"]',
  }
  const selector = selectors[destination]
  if (!selector) return
  const focus = panel.value?.querySelector<HTMLElement>(selector)
  const details = focus?.closest('details')
  if (details) details.open = true
  if (focus && availableFocusTarget(focus)) {
    focus.focus({ preventScroll: true })
    const region = focus.closest('#disk-scale') ?? focus
    region.scrollIntoView({ block: 'nearest' })
  }
}
function restoreCloudFocus(origin: HTMLElement | null) {
  if (
    live.value !== 'clouds' ||
    !expanded.value ||
    !props.visible ||
    document.querySelector('dialog[open]')
  )
    return
  if (origin && availableFocusTarget(origin)) {
    origin.focus({ preventScroll: true })
    origin.scrollIntoView({ block: 'nearest' })
  } else {
    const selected = panel.value?.querySelector<HTMLElement>(
      '.sky-clouds [data-placement][aria-pressed="true"]',
    )
    if (selected && availableFocusTarget(selected)) selected.focus()
    else focusPage()
  }
}
function openMeteor(id: string) {
  go('overview')
  void nextTick(() => composition.value?.selectMeteor(id))
}
function openFind(event?: MouseEvent) {
  go('find', event)
}
function findComets(event: MouseEvent) {
  nav.query = 'comets'
  openFind(event)
}
function openAurora() {
  go('aurora')
}
function openHighlights() {
  go('highlights')
}

// An object detail card can borrow the viewport. Leave its results and
// parent stack in place for Back to results without showing a folded chip.
function suspend() {
  folded.value = false
  expanded.value = false
  nav.findOpen = false
}
function close() {
  suspend()
  routes.open('highlights')
  section.value = null
  void nextTick(focusLauncher)
}
function pin(key: Channel) {
  fold()
  pinKey.value = key
}
function fold() {
  pinKey.value = undefined
  expanded.value = false
  folded.value = true
  nav.findOpen = false
  void nextTick(() => shortcutBar.value?.querySelector('button')?.focus({ preventScroll: true }))
}
function resume() {
  if (page.value === 'find') {
    openFind()
    return
  }
  folded.value = false
  expanded.value = true
  void nextTick(focusPage)
}
function back() {
  const previous = routes.back()
  if (!previous) {
    close()
    return
  }
  if (previous.position) {
    const { section: target, meteorId } = previous.position
    if (meteorId !== composition.value?.selectedId) {
      composition.value?.reset()
      if (meteorId) composition.value?.selectMeteor(meteorId)
    }
    section.value = target
  }
  if (previous.cloudTab) cloudTab.value = previous.cloudTab
  nav.findOpen = previous.page === 'find'
  void nextTick(() => {
    if (!expanded.value || !props.visible || page.value !== previous.page || page.value === 'find')
      return
    if (previous.position) composition.value?.restoreEditorScroll(previous.scroll)
    else if (body.value) body.value.scrollTop = previous.scroll
    if (previous.opener && availableFocusTarget(previous.opener)) {
      previous.opener.focus({ preventScroll: true })
    } else focusPage()
  })
}
function leaveLive() {
  if (inComposition.value) section.value = null
  else back()
}
watch(
  () => nav.findOpen,
  (open) => {
    if (open && (page.value !== 'find' || !expanded.value)) openFind()
    if (!open && page.value === 'find' && expanded.value) back()
  },
)
watch(expanded, (open) => {
  if (open) folded.value = false
  else if (nav.findOpen) nav.findOpen = false
})
function revealObject() {
  if (!window.matchMedia('(max-width:1060px), (max-height:600px)').matches) return
  fold()
}
function look(azimuth: number, altitude: number) {
  emit('look', azimuth, altitude)
  if (window.matchMedia(compactQuery).matches) fold()
}
function centerRadiant() {
  emit('center')
  revealObject()
}
function dismiss() {
  if (pinGroup.value?.dismiss()) return
  if (folded.value) return close()
  if (inComposition.value && composition.value?.dismissSelection()) return
  back()
}
useNavigationSurface(
  () => (expanded.value ? panel.value : folded.value ? shortcutBar.value : null),
  { dismiss },
)
defineExpose({
  folded,
  openSection: (section: 'sky' | 'find') => (section === 'sky' ? openHighlights() : openFind()),
  openOverview: () => go('overview'),
  compositionMeteor: () =>
    inComposition.value && expanded.value ? composition.value?.selectedId : null,
  openAurora,
  openDestination,
  restoreCloudFocus,
  openMeteor,
  openFind,
  openHighlights,
  close,
  back,
  suspend,
  resume,
})
</script>

<template>
  <div
    v-if="marker && !quiet"
    class="marker"
    :style="{ left: marker.x + '%', top: marker.y + '%' }"
    data-testid="radiant-marker"
  >
    <span>{{ active ? sky.shower.guide.streamLabel : sky.shower.singular }} radiant</span>
  </div>

  <div
    v-show="folded && !expanded"
    ref="shortcutBar"
    class="carbon-box sky-folded"
    :class="{ 'folded-live': foldedLive }"
  >
    <GuidedPins
      v-if="!research && foldedLive && folded"
      ref="pinGroup"
      :app="app"
      :layer="foldedLive"
      :initial="pinKey"
      @resume="resume"
      @close="close"
    />
    <template v-else>
      <div class="folded-head">
        <button type="button" class="carbon-button" @click="resume">
          <ChevronUp :size="16" aria-hidden="true" /><span>{{ foldLabel }}</span
          ><span v-if="foldedLive">Edit</span>
        </button>
        <button
          type="button"
          class="carbon-icon"
          aria-label="Close folded sky controls"
          @click="close"
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <AuroraRange
        v-if="folded && foldedLive === 'aurora'"
        name="Brightness"
        :value="aurora.config.brightness"
        @change="aurora.patch({ brightness: $event })"
      />
      <CloudRange
        v-if="folded && foldedLive === 'clouds'"
        name="Coverage"
        :value="app.clouds.current.coverage"
        :text="app.clouds.current.coverage + ' / ' + cloudRanges.coverage[2]"
        :min="cloudRanges.coverage[1]"
        :max="cloudRanges.coverage[2]"
        :step="cloudRanges.coverage[3]"
        :disabled="app.clouds.pending"
        @preview="app.clouds.slide({ kind: 'controls', patch: { coverage: $event } })"
        @commit="app.clouds.finishSlider"
        @discard="app.clouds.cancel"
      />
    </template>
  </div>
  <aside
    v-show="expanded"
    ref="panel"
    id="sky-details"
    class="panel map-panel ui-drawer carbon-sky carbon-box"
    :data-guided="research ? undefined : page"
    tabindex="-1"
    aria-label="Sky map details"
    :class="{ folded: !expanded, 'sky-composition': inComposition, 'sky-search': page === 'find' }"
  >
    <div v-show="page === 'find'" class="carbon-search-host">
      <slot name="find" :back-label="backLabel" />
    </div>
    <div v-show="inComposition" class="navigator-host">
      <CarbonComposition
        ref="composition"
        :app="app"
        :title="title"
        :section="section"
        :visible="visible && expanded && inComposition"
        :from-find="cameFromFind"
        :parent-title="parentTitle"
        @section="section = $event"
        @back="back"
        @close="close"
        @fold="fold"
        @compose="emit('compose')"
        @find="openFind"
      />
    </div>
    <div v-show="!inComposition && page !== 'find'" class="sky-head">
      <button
        v-if="page !== 'highlights'"
        class="carbon-icon"
        type="button"
        :aria-label="backLabel"
        :title="backLabel"
        @click="back"
      >
        <ArrowLeft aria-hidden="true" />
      </button>
      <Orbit v-if="!research && page === 'highlights'" aria-hidden="true" :size="17" />
      <h2>{{ research && page === 'highlights' ? 'Sky' : skyTitles[page] }}</h2>
      <button
        v-if="!research && page === 'highlights'"
        type="button"
        class="carbon-button guided-list"
        @click="go('list', $event)"
      >
        <List aria-hidden="true" /> View all
      </button>
      <button
        v-show="research && page === 'highlights'"
        type="button"
        class="carbon-button sky-find"
        @click="openFind"
      >
        <Search aria-hidden="true" /><span>Find objects, places and controls</span>
      </button>
      <template v-if="page !== 'highlights'">
        <button
          type="button"
          class="carbon-icon"
          aria-label="Find objects, places and controls"
          @click="openFind"
        >
          <Search aria-hidden="true" />
        </button>
        <button type="button" class="carbon-icon" aria-label="Fold sky controls" @click="fold">
          <Minus aria-hidden="true" />
        </button>
      </template>
      <button type="button" class="carbon-icon" aria-label="Close sky controls" @click="close">
        <X aria-hidden="true" />
      </button>
    </div>
    <div v-show="!inComposition && page !== 'find'" ref="body" class="map-details">
      <CarbonHighlights
        v-if="!research"
        v-show="page === 'highlights' || page === 'list'"
        :visible="visible && expanded && (page === 'highlights' || page === 'list')"
        :list="page === 'list'"
        :featured="app.featured.value"
        :season="app.travel.season"
        :fixed-shower="app.travel.natural ? null : sky.shower.name"
        :flights="flights"
        :count="app.authored.value.events.length"
        :clouds="app.clouds.saved?.enabled ? app.clouds.label : ''"
        @open="go"
        @replay="emit('replay', $event)"
        @activity="emit('activity')"
        @explore="emit('explore')"
        @identify="suspend"
      />
      <ResearchHighlights
        v-else
        v-show="page === 'highlights'"
        :shower="showerName"
        :active="flights"
        :count="app.authored.value.events.length"
        :clouds="app.clouds.saved?.enabled ? app.clouds.label : ''"
        @open="go"
      />
      <div v-show="page === 'atmosphere'" class="carbon-page">
        <button
          type="button"
          class="settings-link"
          aria-label="Sky conditions"
          :aria-description="
            conditionsSummary(conditions) +
            ' · ' +
            landscapes[landscape.id].name +
            ' · Natural light and appearance'
          "
          @click="go('conditions', $event)"
        >
          <SlidersHorizontal :size="17" />
          <span
            >Sky conditions<small
              >{{ conditionsSummary(conditions) }} · {{ landscapes[landscape.id].name }}</small
            ><small
              >{{ decimal(optics.zenith.skyMag, 1, true) }} mag/arcsec² · Limit
              {{ magnitude(optics.zenith.limit, 1) }} mag</small
            >
            <small v-if="conditions.limit !== null" class="override">Manual limit</small>
          </span>
          <ChevronRight :size="15" />
        </button>
        <CloudPresetControl :clouds="app.clouds" :available="optics.conditions.atmosphere === 2" />
        <button
          type="button"
          class="carbon-button sky-row"
          aria-label="Edit clouds"
          aria-description="Weather, wind, clouds and clearings"
          @click="go('clouds', $event)"
        >
          <SlidersHorizontal :size="17" aria-hidden="true" />
          Edit clouds
          <ChevronRight :size="15" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="settings-link aurora-link"
          aria-label="Aurora"
          :aria-description="auroraSummary + ' · Adjust placement, movement, light and color.'"
          @click="go('aurora', $event)"
        >
          <Waves :size="17" aria-hidden="true" />
          Aurora
          <span :class="{ enabled: aurora.config.enabled }">{{ auroraSummary }}</span>
          <ChevronRight :size="15" aria-hidden="true" />
        </button>
      </div>
      <div v-show="page === 'stars'" class="carbon-page">
        <button type="button" class="carbon-button sky-row" @click="findComets">
          <Search aria-hidden="true" />Find comets<ChevronRight aria-hidden="true" />
        </button>
        <button type="button" class="carbon-button sky-row" @click="go('guides', $event)">
          <Sparkles aria-hidden="true" />Sky guides<ChevronRight aria-hidden="true" />
        </button>
        <button type="button" class="carbon-button sky-row" @click="go('display', $event)">
          <MoonStar aria-hidden="true" />Sky display<ChevronRight aria-hidden="true" />
        </button>
        <button type="button" class="carbon-button sky-row" @click="openFind">
          <Search aria-hidden="true" />Find in sky<ChevronRight aria-hidden="true" />
        </button>
      </div>
      <Teleport defer to="#carbon-composition-editor" :disabled="!inComposition">
        <div class="live-sky">
          <div v-show="live === 'place'" class="carbon-page">
            <CarbonAstronomy
              :sky="sky"
              :view="view"
              :optics="optics"
              :visible="visible && expanded && live === 'place'"
              @reveal="revealObject"
            />
            <button
              type="button"
              class="carbon-button sky-row"
              aria-haspopup="dialog"
              @click="emit('travel', 'time')"
            >
              <Telescope aria-hidden="true" />Change time<ChevronRight aria-hidden="true" />
            </button>
            <button
              type="button"
              class="carbon-button sky-row"
              aria-haspopup="dialog"
              @click="emit('travel', 'location')"
            >
              <LocateFixed aria-hidden="true" />Change location<ChevronRight aria-hidden="true" />
            </button>
            <button
              type="button"
              class="carbon-button sky-row"
              aria-label="Landscape"
              :aria-description="landscapes[landscape.id].name"
              @click="openDestination('landscape', $event)"
            >
              <Mountain aria-hidden="true" />Landscape<small>{{
                landscapes[landscape.id].name
              }}</small
              ><ChevronRight aria-hidden="true" />
            </button>
            <button
              type="button"
              class="carbon-button sky-row"
              aria-label="Sky conditions"
              :aria-description="conditionsSummary(conditions)"
              @click="go('conditions', $event)"
            >
              <SlidersHorizontal aria-hidden="true" />Sky conditions<small>{{
                conditionsSummary(conditions)
              }}</small
              ><ChevronRight aria-hidden="true" />
            </button>
            <button
              v-if="research && composed"
              type="button"
              class="carbon-button sky-row"
              aria-label="Compose scenario"
              aria-haspopup="dialog"
              @click="emit('compose')"
            >
              <Clapperboard aria-hidden="true" />Scenario<ChevronRight aria-hidden="true" />
            </button>
            <button
              v-if="canReturnToDemo && !example"
              type="button"
              class="carbon-button sky-row"
              @click="emit('demo')"
            >
              <ArrowLeft aria-hidden="true" />Return to demo
            </button>
          </div>
          <GuidedMeteors
            v-if="!research && live === 'shower'"
            :app="app"
            :sky="sky"
            :quiet="quiet"
            v-model:flights="flights"
            v-model:flashes="flashes"
            @activity="emit('activity')"
            @pin="pin"
            @center="centerRadiant"
            @explore="emit('explore')"
          />
          <div v-if="research" v-show="live === 'shower'" class="carbon-page meteor-display">
            <p v-if="!app.travel.natural">
              This observation uses a fixed shower. Seasonal switching is off.
            </p>
            <p v-if="quiet">
              No supported showers are active on this date. Try August for the Perseids or December
              for the Geminids.
            </p>
            <button
              v-else-if="sky.radiant && sky.radiant.altitudeDeg >= 0"
              class="center"
              type="button"
              :aria-label="'Center ' + sky.shower.singular + ' radiant'"
              :title="'Center ' + sky.shower.singular + ' radiant'"
              @click="centerRadiant"
            >
              <LocateFixed :size="20" />
              <span
                >{{ sky.shower.singular }} radiant{{
                  active ? ' · ' + sky.shower.guide.streamLabel : ''
                }}<small
                  >{{ sky.radiant.azimuthDeg.toFixed(1) }}° AZ ·
                  {{ sky.radiant.altitudeDeg.toFixed(1) }}° ALT</small
                ></span
              >
            </button>
            <p v-else>
              {{ sky.shower.name }} ·
              {{
                sky.radiant
                  ? 'Below horizon'
                  : !active && !sky.shower.guide.calendar
                    ? 'Calendar guide unavailable'
                    : 'Out of season'
              }}
            </p>
            <button
              class="entries"
              type="button"
              :aria-pressed="flights"
              :title="shortcut('Toggle luminous flights', 'V')"
              @click="flights = !flights"
            >
              <Sparkles :size="17" /> {{ mixed || quiet ? 'Meteor' : sky.shower.singular }} flights
              <i></i>
            </button>
            <p v-if="restoreLabel && !active">
              Restorable in this tab · {{ restoreLabel }}. Turn on
              {{ mixed || quiet ? 'Meteor' : sky.shower.singular }} flights, then choose Meteor
              activity → Restore last experiment.
            </p>
            <h3 class="section-title">Display</h3>
            <SkyDisplay
              v-if="flights"
              v-model:enhanced="enhanced"
              v-model:spectral="spectral"
              v-model:sky-optics="skyOptics"
              v-model:paths="paths"
              v-model:flashes="flashes"
            />
            <button
              class="entries"
              type="button"
              :aria-pressed="entries"
              :aria-description="
                (mixed ? 'Generated and authored' : quiet ? 'Meteor' : sky.shower.singular) +
                ' atmospheric crossings at 120 km, independent of meteor visibility.'
              "
              :title="shortcut('Mark crossings at 120 km', 'G')"
              @click="entries = !entries"
            >
              <Activity :size="17" /> Entry markers <i></i>
            </button>

            <button
              v-if="active && (!quiet || mixed || restoreLabel)"
              type="button"
              class="carbon-button sky-row"
              @click="emit('activity')"
            >
              <Activity aria-hidden="true" />Meteor activity<ChevronRight aria-hidden="true" />
            </button>
            <button
              v-if="mixed"
              type="button"
              class="carbon-button sky-row"
              @click="go('overview', $event)"
            >
              <Sparkles aria-hidden="true" />Authored meteors<ChevronRight aria-hidden="true" />
            </button>
            <button
              type="button"
              class="carbon-button sky-row"
              aria-haspopup="dialog"
              @click="emit('settings')"
            >
              <Telescope aria-hidden="true" />Shower settings<ChevronRight aria-hidden="true" />
            </button>
          </div>
          <div v-show="live === 'guides'" class="carbon-page">
            <SkyGuideControls :season="!quiet && !!sky.radiant" @identify="revealObject" />
          </div>
          <div
            v-if="visitedConditions"
            v-show="isConditions"
            class="carbon-page"
            :class="{ 'display-only': live === 'display' }"
          >
            <ConditionsPanel
              ref="conditionControls"
              map
              v-model="conditions"
              :optics="optics"
              @back="leaveLive"
              @look="look"
            />
            <template v-if="live === 'display'">
              <DiskScale />
              <CloudQuality />
              <button type="button" class="carbon-button sky-row" @click="go('conditions', $event)">
                Sky conditions<ChevronRight aria-hidden="true" />
              </button>
              <button
                type="button"
                class="carbon-button sky-row"
                @click="emit('settings')"
                aria-haspopup="dialog"
              >
                Edit observation settings<ChevronRight aria-hidden="true" />
              </button>
              <div class="sky-display-actions">
                <small>Applies live</small>
                <button class="carbon-primary" type="button" @click="leaveLive">Done</button>
              </div>
            </template>
          </div>
          <div v-show="live === 'clouds'" class="carbon-page sky-clouds">
            <component
              :is="cloudEditor"
              v-if="cloudEditor"
              v-model:tab="cloudTab"
              @pin="pin"
              :app="app"
              :available="optics.conditions.atmosphere === 2"
              :visible="visible && expanded && live === 'clouds'"
              @quality="openDestination('cloudQuality', $event)"
              @locate="revealObject"
            />
            <div v-else-if="live === 'clouds'" class="editor-loading">
              <p role="status">
                {{
                  cloudFailure
                    ? 'Cloud controls could not load. Your sky is unchanged.'
                    : 'Loading cloud controls…'
                }}
              </p>
              <button type="button" class="carbon-button" v-if="cloudFailure" @click="loadClouds">
                Retry
              </button>
            </div>
          </div>
          <div v-show="live === 'aurora'" class="carbon-page sky-aurora">
            <component
              v-if="editor"
              :is="editor"
              @pin="pin"
              :visible="visible && expanded && live === 'aurora'"
              :site="sky.site"
              :optics="optics"
              @back="leaveLive"
              @found="revealObject"
            />
            <div v-else-if="live === 'aurora'" class="editor-loading">
              <p role="status">
                {{
                  failed
                    ? 'Aurora controls could not load. Your sky is unchanged.'
                    : 'Loading aurora controls…'
                }}
              </p>
              <button v-if="failed" class="carbon-button" type="button" @click="loadAurora">
                Retry
              </button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </aside>
</template>
<style scoped>
.marker {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 30px;
  height: 30px;
  border: 1px solid var(--accent);
  box-shadow: 0 0 8px #0006;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
.marker::before {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
}
@media (forced-colors: active) {
  .marker {
    forced-color-adjust: none;
    --accent: CanvasText;
    box-shadow:
      0 0 0 1px Canvas,
      inset 0 0 0 1px Canvas;
  }
  .marker span {
    forced-color-adjust: auto;
  }
}
.marker span {
  position: absolute;
  top: -30px;
  color: #ffbd79;
  white-space: nowrap;
  font-size: var(--size-body);
  background: var(--sky-backing);
  border-radius: var(--radius-control);
  padding: 2px var(--space-1);
}

.folded-head {
  display: flex;
  align-items: center;
  gap: 4px;
}
.folded-head .carbon-button {
  flex: 1;
  justify-content: flex-start;
}
.folded-head .carbon-button span + span {
  margin-left: auto;
  background: var(--carbon-field);
  padding: 4px 8px;
  font-weight: 450;
  font-size: 13px;
  border-radius: 3px;
}
.hud.carbon .sky-folded.folded-live {
  flex-direction: column;
  align-items: stretch;
  width: 302px;
  max-width: calc(100vw - 2 * var(--carbon-gap));
  padding: 4px 8px;
}
.folded-live label {
  padding: 0 8px 5px;
  font-size: 13px;
}
</style>
