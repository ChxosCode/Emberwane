<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import {
  Activity,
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
import SkyGuideControls from './SkyGuideControls.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import CarbonHighlights from './carbon/CarbonHighlights.vue'
import CarbonAstronomy from './carbon/CarbonAstronomy.vue'
import CarbonComposition from './carbon/CarbonComposition.vue'
import {
  skyDestination,
  skyTitles,
  useSkyPages,
  type CarbonSection,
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
  activity: []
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
const isConditions = computed(() => live.value === 'conditions' || live.value === 'display')
const folded = ref(false)
const body = useTemplateRef('body')
const panel = useTemplateRef('panel')
const shortcutBar = useTemplateRef('shortcutBar')
const composition = useTemplateRef('composition')
const editor = shallowRef<(typeof import('./AuroraPanel.vue'))['default']>()
const failed = ref(false)
const opening = ref(false)
const visitedConditions = ref(false)
let entryOpener: HTMLElement | null = null
const cameFromFind = computed(() => history.value.at(-1)?.page === 'find')
const foldLabel = computed(() =>
  inComposition.value ? composition.value?.selectedLabel || 'In this sky' : skyTitles[page.value],
)

// Editors own their drafts until the observation changes. The same instances
// move between Highlights and the current composition, including on rotation.
async function loadAurora() {
  if (editor.value || opening.value) return
  opening.value = true
  failed.value = false
  try {
    editor.value = (await import('./AuroraPanel.vue')).default
  } catch {
    failed.value = true
  } finally {
    opening.value = false
  }
}

watch(live, (target) => {
  if (target === 'aurora') void loadAurora()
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

function go(target: SkyPage) {
  if (target !== 'aurora') entryOpener = null
  if (target === 'overview') {
    section.value = null
    composition.value?.reset()
  }
  const active = document.activeElement
  routes.open(
    target,
    active instanceof HTMLElement && active !== document.body ? active : null,
    body.value?.scrollTop,
    inComposition.value
      ? { section: section.value, meteorId: composition.value?.selectedId ?? null }
      : null,
  )
  folded.value = false
  expanded.value = true
  nav.findOpen = target === 'find'
  void nextTick(() => {
    if (body.value) body.value.scrollTop = 0
    focusPage()
  })
}
function openDestination(destination: string) {
  const target = skyDestination(destination)
  if (target) go(target)
}
function openMeteor(id: string) {
  go('overview')
  void nextTick(() => composition.value?.selectMeteor(id))
}
function openFind() {
  go('find')
}
function openAurora() {
  // Explore returns focus to its trigger as the modal closes.
  const origin = document.activeElement
  if (origin instanceof HTMLElement && origin.matches('[aria-label="Explore"]'))
    entryOpener = origin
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
function fold() {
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
  nav.findOpen = previous.page === 'find'
  void nextTick(() => {
    if (!expanded.value || !props.visible || page.value !== previous.page || page.value === 'find')
      return
    if (body.value) body.value.scrollTop = previous.scroll
    const external = entryOpener
    entryOpener = null
    if (external && availableFocusTarget(external)) {
      external.focus({ preventScroll: true })
    } else if (previous.opener && availableFocusTarget(previous.opener)) {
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
  if (folded.value) return close()
  if (inComposition.value && composition.value?.dismissSelection()) return
  back()
}
useNavigationSurface(
  () => (expanded.value ? panel.value : folded.value ? shortcutBar.value : null),
  { dismiss },
)
defineExpose({
  openAurora,
  openDestination,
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
    v-if="marker"
    class="marker"
    :style="{ left: marker.x + '%', top: marker.y + '%' }"
    data-testid="radiant-marker"
  >
    <span>{{ active ? sky.shower.guide.streamLabel : sky.shower.singular }} radiant</span>
  </div>

  <div v-show="folded && !expanded" ref="shortcutBar" class="carbon-box sky-folded">
    <button type="button" class="carbon-button" @click="resume">
      <ChevronUp :size="16" aria-hidden="true" /><span>{{ foldLabel }}</span>
    </button>
    <button type="button" class="carbon-icon" aria-label="Close folded sky controls" @click="close">
      <X aria-hidden="true" />
    </button>
  </div>
  <aside
    v-show="expanded"
    ref="panel"
    id="sky-details"
    class="panel map-panel ui-drawer carbon-sky carbon-box"
    tabindex="-1"
    aria-label="Sky map details"
    :class="{ folded: !expanded, 'sky-composition': inComposition, 'sky-search': page === 'find' }"
  >
    <div v-show="page === 'find'" class="carbon-search-host"><slot name="find" /></div>
    <div v-show="inComposition" class="navigator-host">
      <CarbonComposition
        ref="composition"
        :app="app"
        :title="title"
        :section="section"
        :visible="visible && expanded && inComposition"
        :from-find="cameFromFind"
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
        :aria-label="cameFromFind ? 'Back to results' : 'Back to sky map'"
        @click="back"
      >
        <ArrowLeft aria-hidden="true" />
      </button>
      <h2>{{ skyTitles[page] }}</h2>
      <button
        v-show="page === 'highlights'"
        type="button"
        class="carbon-button sky-find"
        aria-label="Find in sky"
        @click="openFind"
      >
        <Search aria-hidden="true" /><span>Find objects and controls</span>
      </button>
      <template v-if="page !== 'highlights'">
        <button
          type="button"
          class="carbon-icon"
          aria-label="Find objects and controls"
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
        v-show="page === 'highlights'"
        :shower="sky.shower.name"
        :count="app.authored.value.events.length"
        @open="go"
      />
      <div v-show="page === 'atmosphere'" class="carbon-page">
        <button
          type="button"
          class="settings-link"
          aria-label="Sky conditions"
          :aria-description="
            landscapes[landscape.id].name +
            ' · Landscape, sky appearance, sky brightness and observer settings'
          "
          @click="go('conditions')"
        >
          <SlidersHorizontal :size="17" />
          <span
            >Sky conditions<small>{{ landscapes[landscape.id].name }}</small
            ><small
              >{{ decimal(optics.zenith.skyMag, 1, true) }} mag/arcsec² · Limit
              {{ magnitude(optics.zenith.limit, 1) }} mag</small
            >
            <small
              v-if="!conditions.sunlight || !conditions.moonlight || conditions.limit !== null"
              class="override"
              >{{
                [
                  !conditions.sunlight && 'Forced night',
                  !conditions.moonlight && 'Moon off',
                  conditions.limit !== null && 'Manual limit',
                ]
                  .filter(Boolean)
                  .join(' · ')
              }}</small
            >
          </span>
          <ChevronRight :size="15" />
        </button>
        <CloudPresetControl :clouds="app.clouds" :available="optics.conditions.atmosphere === 2" />
        <button
          type="button"
          class="settings-link aurora-link"
          aria-label="Aurora"
          :aria-description="auroraSummary + ' · Adjust placement, movement, light and color.'"
          @click="go('aurora')"
        >
          <Waves :size="17" aria-hidden="true" />
          Aurora
          <span :class="{ enabled: aurora.config.enabled }">{{ auroraSummary }}</span>
          <ChevronRight :size="15" aria-hidden="true" />
        </button>
      </div>
      <div v-show="page === 'stars'" class="carbon-page">
        <button type="button" class="carbon-button sky-row" @click="go('guides')">
          <Sparkles aria-hidden="true" />Sky guides<ChevronRight aria-hidden="true" />
        </button>
        <button type="button" class="carbon-button sky-row" @click="go('display')">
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
              @click="emit('settings')"
            >
              <Telescope aria-hidden="true" />Time &amp; place<ChevronRight aria-hidden="true" />
            </button>
            <button type="button" class="carbon-button sky-row" @click="go('display')">
              <Mountain aria-hidden="true" />Landscape<small>{{
                landscapes[landscape.id].name
              }}</small
              ><ChevronRight aria-hidden="true" />
            </button>
            <button
              type="button"
              class="carbon-button sky-row"
              aria-label="Sky conditions"
              @click="go('conditions')"
            >
              <SlidersHorizontal aria-hidden="true" />Sky conditions<small>{{
                landscapes[landscape.id].name
              }}</small
              ><ChevronRight aria-hidden="true" />
            </button>
            <button
              v-if="composed"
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
          <div v-show="live === 'shower'" class="carbon-page meteor-display">
            <button
              v-if="sky.radiant && sky.radiant.altitudeDeg >= 0"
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
              <Sparkles :size="17" /> {{ mixed ? 'Meteor' : sky.shower.singular }} flights <i></i>
            </button>
            <p v-if="restoreLabel && !active">
              Restorable in this tab · {{ restoreLabel }}. Turn on
              {{ mixed ? 'Meteor' : sky.shower.singular }} flights, then choose
              {{ sky.shower.name }} activity → Restore last experiment.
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
                (mixed ? 'Generated and authored' : sky.shower.singular) +
                ' atmospheric crossings at 120 km, independent of meteor visibility.'
              "
              :title="shortcut('Mark crossings at 120 km', 'G')"
              @click="entries = !entries"
            >
              <Activity :size="17" /> Entry markers <i></i>
            </button>

            <button
              v-if="active"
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
              @click="go('overview')"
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
            <SkyGuideControls :season="!!sky.radiant" @identify="revealObject" />
          </div>
          <div
            v-if="visitedConditions"
            v-show="isConditions"
            class="carbon-page"
            :class="{ 'display-only': live === 'display' }"
          >
            <ConditionsPanel
              map
              v-model="conditions"
              :optics="optics"
              @back="leaveLive"
              @look="look"
            />
            <template v-if="live === 'display'">
              <button type="button" class="carbon-button sky-row" @click="go('conditions')">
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
          <div v-show="live === 'aurora'" class="carbon-page sky-aurora">
            <component
              v-if="editor"
              :is="editor"
              :visible="visible && expanded && live === 'aurora'"
              :site="sky.site"
              :optics="optics"
              @back="leaveLive"
              @found="revealObject"
            />
            <div v-else-if="live === 'aurora'" class="aurora-loading">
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
</style>
