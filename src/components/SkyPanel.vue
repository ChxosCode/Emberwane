<script setup lang="ts">
import { landscapes } from '../landscapes/registry'
import { useLandscape } from '../observer/useLandscape'
import { useAurora } from '../observer/useAurora'
import { useStars } from '../observer/useStars'
import { useCelestial } from '../observer/useCelestial'
import { useShortcutTitle } from '../observer/shortcuts'
import '../styles/mapPanels.css'
import { decimal, magnitude } from '../observer/measurements'
import { usePanelFocus } from '../observer/usePanelFocus'
import { useNavigationSurface } from '../observer/navigationSurfaces'
import { compactQuery } from '../observer/compactLayout'
import {
  ChevronDown,
  ChevronRight,
  LocateFixed,
  ArrowLeft,
  Activity,
  Sparkles,
  MapPin,
  SlidersHorizontal,
  Waves,
} from '@lucide/vue'
import { computed, nextTick, ref, shallowRef, watch, useTemplateRef } from 'vue'
import SkyDisplay from './SkyDisplay.vue'
import SkyFinder from './SkyFinder.vue'
import SkyGuideControls from './SkyGuideControls.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import type { Environment, Conditions } from '../simulation/visibility/environment'
import { DEFAULT_ATMOSPHERE, enuDirectionToEcef, rayEllipsoidInterval } from '../astronomy/earth'
import { horizontalToEnu } from '../astronomy/frames'
import { planetsAt } from '../astronomy/planets'
import type { SkySnapshot } from '../astronomy/observation'
import type { View } from '../observer/view'
import { elapsedTime } from '../observer/playback'
import type { AppearanceSettings } from '../simulation/appearance'

const shortcut = useShortcutTitle()
const landscape = useLandscape()
const aurora = useAurora()
const auroraSummary = computed(() => {
  if (!aurora.config.enabled) return 'Off'
  return aurora.config.placement.kind === 'oval' ? 'Oval · Kp ' + aurora.config.kp : 'Creative'
})
const stars = useStars()
const nav = useCelestial()
const props = defineProps<{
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
const emit = defineEmits<{ center: []; demo: []; compose: []; look: [az: number, alt: number] }>()
const conditions = defineModel<Conditions>('conditions', { required: true })
const adjusting = ref<'conditions' | 'aurora' | null>(null)
const editor = shallowRef<(typeof import('./AuroraPanel.vue'))['default']>()
const failed = ref(false)
const panel = useTemplateRef('panel')
const handle = useTemplateRef('handle')
const body = useTemplateRef('body')
const guides = useTemplateRef('guides')
usePanelFocus(panel, () => adjusting.value, 'Sky conditions')
watch(adjusting, async (page) => {
  panel.value?.scrollTo(0, 0)
  body.value?.scrollTo(0, 0)
  if (page) return
  await nextTick()
  if (panel.value?.contains(document.activeElement))
    document.activeElement?.scrollIntoView({ block: 'nearest' })
})
const expanded = defineModel<boolean>('expanded', { required: true })
// Leave the editor mounted after the first visit so returning to the map,
// hiding the HUD and inspecting a meteor all preserve an unfinished seed.
async function loadAurora() {
  failed.value = false
  try {
    editor.value = (await import('./AuroraPanel.vue')).default
  } catch {
    failed.value = true
  }
}
function openAurora() {
  expanded.value = true
  adjusting.value = 'aurora'
  if (!editor.value) void loadAurora()
  void nextTick(() => panel.value?.focus({ preventScroll: true }))
}
defineExpose({ openAurora })
useNavigationSurface(() => (expanded.value ? panel.value : null), {
  dismiss() {
    if (adjusting.value) adjusting.value = null
    else if (!guides.value?.dismiss()) {
      expanded.value = false
      handle.value?.focus({ preventScroll: true })
    }
  },
})
const entries = defineModel<boolean>('entries', { required: true })
const flights = defineModel<boolean>('flights', { required: true })
const enhanced = defineModel<boolean>('enhanced', { required: true })
const spectral = defineModel<boolean>('spectral', { required: true })
const skyOptics = defineModel<AppearanceSettings['optics']>('skyOptics', { required: true })
const flashes = defineModel<boolean>('flashes', { required: true })
const paths = defineModel<boolean>('paths', { required: true })
const active = computed(() => entries.value || flights.value)
const astronomyOpen = ref(false)
// Keep all five ephemerides out of the collapsed panel and inspection loop.
const planets = computed(() => planetsAt(props.sky).filter((body) => body.altitudeDeg >= 0))

function look(azimuth: number, altitude: number) {
  emit('look', azimuth, altitude)
  // In portrait and short landscape the map obscures the centered object.
  // Folding keeps the settings and scroll position ready for the next visit.
  if (window.matchMedia(compactQuery).matches) {
    expanded.value = false
    handle.value?.focus({ preventScroll: true })
  }
}

function revealObject() {
  if (!window.matchMedia('(max-width: 1060px), (max-height: 600px)').matches) return
  expanded.value = false
  handle.value?.focus({ preventScroll: true })
}
function centerPlanet(name: string) {
  nav.center('planet:' + name)
  revealObject()
}

function bearing(degrees: number) {
  return ((Math.round(degrees * 10) % 3600) / 10).toFixed(1)
}
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const location = computed(() => {
  const { latitudeDeg: lat, longitudeDeg: lng } = props.sky.site
  if (lat === 41.8781 && lng === -87.6298) return 'Chicago'
  return [
    Math.abs(lat).toFixed(2) + '° ' + (lat < 0 ? 'S' : 'N'),
    Math.abs(lng).toFixed(2) + '° ' + (lng < 0 ? 'W' : 'E'),
  ].join(' · ')
})
const rangeKm = computed(() => {
  const direction = horizontalToEnu({
    azimuthDeg: props.view.azimuth,
    altitudeDeg: props.view.altitude,
  })
  const ray = enuDirectionToEcef(direction, props.sky.site)
  return rayEllipsoidInterval(props.sky.observerEcefKm, ray, DEFAULT_ATMOSPHERE.topKm)?.farKm
})
</script>

<template>
  <SkyFinder @chosen="revealObject" />
  <div
    v-if="marker"
    class="marker"
    :style="{ left: marker.x + '%', top: marker.y + '%' }"
    data-testid="radiant-marker"
  >
    <span>{{ active ? sky.shower.guide.streamLabel : sky.shower.singular }} radiant</span>
  </div>
  <aside
    ref="panel"
    tabindex="-1"
    class="panel map-panel ui-panel ui-drawer"
    :class="{ folded: !expanded }"
    aria-label="Sky map details"
  >
    <button
      ref="handle"
      class="summary map-head"
      :aria-label="'Sky map ' + dateFormat.format(sky.utcMs)"
      aria-description="Find objects and adjust guides, sky conditions, aurora and display."
      :aria-expanded="expanded"
      aria-controls="sky-details"
      @click="expanded = !expanded"
    >
      <span>Sky map</span>{{ dateFormat.format(sky.utcMs) }}<ChevronDown :size="16" />
    </button>
    <div
      v-show="expanded"
      ref="body"
      id="sky-details"
      class="map-details"
      :class="{ 'aurora-open': adjusting === 'aurora' }"
    >
      <component
        v-if="editor"
        :is="editor"
        v-show="adjusting === 'aurora'"
        :visible="adjusting === 'aurora' && expanded && visible"
        :site="sky.site"
        :optics="optics"
        @back="adjusting = null"
        @found="revealObject"
      />
      <div v-else-if="adjusting === 'aurora'" class="aurora-loading">
        <button class="ui-button" @click="adjusting = null">
          <ArrowLeft :size="16" aria-hidden="true" /> Back to sky map
        </button>
        <p role="status">
          {{
            failed
              ? 'Aurora controls could not load. Your sky is unchanged.'
              : 'Loading aurora controls…'
          }}
        </p>
        <button v-if="failed" class="ui-button" @click="loadAurora">Retry</button>
      </div>
      <ConditionsPanel
        v-if="adjusting === 'conditions'"
        map
        v-model="conditions"
        :optics="optics"
        @back="adjusting = null"
        @look="look"
      />
      <template v-else-if="!adjusting">
        <button
          v-if="composed"
          class="ui-button"
          type="button"
          aria-haspopup="dialog"
          aria-label="Compose scenario"
          @click="$emit('compose')"
        >
          <Sparkles :size="15" aria-hidden="true" /> Scenario
        </button>
        <SkyGuideControls ref="guides" :season="!!sky.radiant" @identify="revealObject" />
        <div class="site">
          <MapPin :size="16" />{{ location }}
          <span class="ui-number">{{ sky.site.elevationM }} m</span>
        </div>
        <details
          :open="astronomyOpen"
          @toggle="astronomyOpen = ($event.currentTarget as HTMLDetailsElement).open"
        >
          <summary>Astronomical details</summary>
          <dl class="ui-readings">
            <dt>Local sidereal time</dt>
            <dd>{{ elapsedTime(sky.localSiderealDeg * 240) }}</dd>
            <dt>Solar longitude <small>J2000</small></dt>
            <dd>{{ sky.solarLongitudeJ2000Deg.toFixed(2) }}°</dd>
            <dt>Sun altitude</dt>
            <dd>{{ sky.sun.altitudeDeg.toFixed(1) }}°</dd>
            <dt>
              Moon <small>{{ Math.round(optics.moon.fraction * 100) }}% lit</small>
            </dt>
            <dd>{{ optics.moon.altitudeDeg.toFixed(1) }}°</dd>
            <dt title="Distance along the center of your view to the model’s upper boundary">
              Range to {{ DEFAULT_ATMOSPHERE.topKm }} km layer
            </dt>
            <dd>{{ rangeKm?.toFixed(1) }} km</dd>
          </dl>
          <section
            class="planets"
            aria-label="Planets above the horizon"
            v-if="visible && expanded && astronomyOpen"
          >
            <h3 class="section-title">Planets above the horizon</h3>
            <template v-if="planets.length">
              <table>
                <thead>
                  <tr>
                    <th>Planet</th>
                    <th>Azimuth</th>
                    <th>Altitude</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="body in planets" :key="body.name">
                    <th scope="row">
                      <button
                        type="button"
                        :aria-label="'Center ' + body.name"
                        :title="'Center ' + body.name"
                        @click="centerPlanet(body.name)"
                      >
                        <LocateFixed :size="15" aria-hidden="true" />{{ body.name }}
                      </button>
                    </th>
                    <td class="ui-number">{{ bearing(body.azimuthDeg) }}°</td>
                    <td class="ui-number">{{ body.altitudeDeg.toFixed(1) }}°</td>
                  </tr>
                </tbody>
              </table>
              <small>{{
                stars.planets
                  ? 'Terrain and glare can limit visibility.'
                  : 'Planets are hidden in Sky conditions.'
              }}</small>
            </template>
            <small v-else>All five planets are below the horizon.</small>
          </section>
        </details>
        <button
          class="settings-link"
          aria-label="Sky conditions"
          :aria-description="
            landscapes[landscape.id].name +
            ' · Landscape, sky appearance, sky brightness and observer settings'
          "
          @click="adjusting = 'conditions'"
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
        <button
          class="settings-link aurora-link"
          aria-label="Aurora"
          :aria-description="auroraSummary + ' · Adjust placement, movement, light and color.'"
          @click="openAurora"
        >
          <Waves :size="17" aria-hidden="true" />
          Aurora
          <span :class="{ enabled: aurora.config.enabled }">{{ auroraSummary }}</span>
          <ChevronRight :size="15" aria-hidden="true" />
        </button>
        <button
          v-if="sky.radiant && sky.radiant.altitudeDeg >= 0"
          class="center"
          :aria-label="'Center ' + sky.shower.singular + ' radiant'"
          :title="'Center ' + sky.shower.singular + ' radiant'"
          @click="$emit('center')"
        >
          <LocateFixed :size="20" />
          <span
            >{{ sky.shower.singular }} radiant{{ active ? ' · ' + sky.shower.guide.streamLabel : ''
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
          :aria-pressed="flights"
          :title="shortcut('Toggle luminous flights', 'V')"
          @click="flights = !flights"
        >
          <Sparkles :size="17" /> {{ mixed ? 'Meteor' : sky.shower.singular }} flights <i></i>
        </button>
        <p v-if="restoreLabel && !active">
          Restorable in this tab · {{ restoreLabel }}. Turn on
          {{ mixed ? 'Meteor' : sky.shower.singular }} flights, then choose {{ sky.shower.name }} →
          Restore last experiment.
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
        <button v-if="canReturnToDemo && !example" class="demo" @click="$emit('demo')">
          <ArrowLeft :size="15" />Return to demo
        </button>
      </template>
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
.panel {
  position: absolute;
  top: calc(var(--top) + var(--icon-size) + 22px);
  left: max(var(--edge), env(safe-area-inset-left));
  scroll-padding-block: 48px var(--space-2);
  width: min(280px, 100vw - 2 * var(--edge));
  max-height: calc(100% - var(--top) - var(--icon-size) - 144px);
  overflow: auto;
  pointer-events: auto;
  padding: 0 var(--panel-pad);
}
@media (min-width: 861px) {
  .panel {
    max-height: calc(100% - var(--top) - var(--icon-size) - 132px);
  }
}
.site {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--size-body);
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
  flex-wrap: wrap;
}
.site span {
  margin-left: auto;
  color: var(--secondary);
  font-size: var(--size-note);
}
.site svg {
  color: var(--mint);
}
summary {
  font-size: var(--size-note);
  cursor: pointer;
  color: var(--secondary);
  padding-block: var(--space-2);
}
summary:hover {
  color: var(--text);
}
.section-title {
  font-size: var(--size-note);
  margin: var(--space-2) 0 var(--space-1);
  font-weight: 500;
  color: var(--secondary);
}
.planets {
  border-top: 1px solid var(--line);
  margin-bottom: var(--space-3);
}
.planets table {
  width: 100%;
  border-spacing: 0 var(--space-1);
  font-size: var(--size-body);
  text-align: right;
}
.planets th {
  font-weight: 400;
}
.planets th:first-child {
  text-align: left;
}
.planets th button {
  color: var(--mint);
  gap: var(--space-1);
  min-height: var(--control-height);
}
.planets th button:hover {
  color: var(--action-hover);
}
.planets thead,
.planets small {
  font-size: var(--size-note);
  color: var(--secondary);
}
.settings-link {
  gap: 10px;
  text-align: left;
  padding: 10px 8px;
  margin-bottom: var(--space-2);
  background: var(--rest);
  border-radius: 10px;
}
.settings-link svg:first-child {
  color: var(--mint);
}
.settings-link svg:last-child {
  margin-left: auto;
}
.settings-link small {
  display: block;
  margin-top: 3px;
  font-size: var(--size-note);
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
.settings-link .override {
  color: #ffbb78;
}
.aurora-link {
  min-height: var(--control-height);
}
.aurora-link span {
  color: var(--secondary);
  font-size: var(--size-note);
  margin-left: auto;
}
.aurora-link span.enabled {
  color: var(--mint);
}
.aurora-link svg:last-child {
  margin-left: 0;
}
.aurora-loading {
  display: grid;
  gap: var(--space-2);
  padding-block: var(--space-2);
}
button {
  display: flex;
  width: 100%;
  align-items: center;
  font-size: var(--size-body);
}
button:not([aria-pressed]):hover {
  color: var(--accent);
}
.summary {
  gap: var(--space-3);
  height: 45px;
}
.summary span {
  color: var(--accent);
  margin-right: auto;
  font-weight: 550;
  font-size: var(--size-title);
}
.summary[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
dl {
  margin: 0;
  padding: 14px 0;
  gap: var(--space-2);
  color: var(--secondary);
  border-top: 1px solid var(--line);
}
.center,
p {
  border-radius: 11px;
  background: #ffa34915;
  padding: 10px;
  gap: var(--space-3);
  color: var(--action-hover);
  text-align: left;
  font-size: var(--size-body);
}
.center:hover {
  background: #ffa3492a;
}
.center small {
  display: block;
  margin-top: 3px;
  font-variant-numeric: tabular-nums;
  color: var(--text);
  font-size: var(--size-body);
}
.demo {
  justify-content: center;
  gap: 7px;
  padding: 14px 0;
  color: #d6d7df;
}
.entries {
  min-height: var(--control-height);
  gap: var(--space-2);
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
}
@media (max-height: 820px) {
  .entries {
    padding-block: var(--space-2);
  }
  dl {
    padding-block: 9px;
    row-gap: 7px;
  }
  .settings-link,
  .center {
    padding-block: var(--space-2);
  }
  .demo {
    padding-block: var(--space-2);
  }
}
@media (min-width: 861px) and (max-height: 760px) {
  .panel {
    --control-height: 34px;
    --size-body: 13px;
  }
  .panel .summary {
    height: 40px;
  }
}
@media (min-width: 761px) and (max-width: 860px) and (min-height: 501px) {
  .panel {
    max-height: calc(100% - var(--top) - var(--icon-size) - 164px);
  }
}

/* Preserve an unobstructed upper sky for live edits. Reuse the map's
   transport clearance and restore all available height for the keyboard. */
@media (max-width: 600px) and (orientation: portrait) {
  :root:not([data-keyboard='map']) .aurora-open {
    top: auto;
    bottom: calc(-1 * (var(--space-2) + max(48px, var(--map-height))));
    max-height: min(max(230px, 42dvh), max(48px, var(--map-height)));
  }
}

@media (pointer: coarse) {
  .planets th button,
  .entries,
  .demo,
  summary {
    min-height: var(--target);
  }
}
</style>
