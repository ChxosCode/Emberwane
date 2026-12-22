<script setup lang="ts">
import { useShower } from '../observer/shower'
import { solverLimit } from '../observer/calculationFailure'
import PanelClose from './PanelClose.vue'
import { decimal, significant, standalone } from '../observer/measurements'
import { activityLabel, simulationSeedHint } from '../observer/activityReadings'
import { Activity, ChevronLeft, ChevronRight, Crosshair, Search, History } from '@lucide/vue'
import { computed, nextTick, ref, watch, useTemplateRef, inject, shallowRef } from 'vue'
import type { Entry } from '../simulation/arrivals'
import { ENTRY_KM } from '../simulation/arrivals'
import { MARKER_MS, MINUTE_MS, REGION_KM, type EntryWindow } from '../observer/entries'
import type { FlightInspection } from '../observer/useFlightInspection'
import SkyTimeline from './SkyTimeline.vue'
import { authoredLabel } from '../observer/authoredSky'
import { brightestEntry } from '../observer/flights'
import TimelinePicker from './TimelinePicker.vue'
import { nearestTick, retainTimelineFocus } from '../observer/timelineSelection'
import { useShortcutTitle, useShortcuts } from '../observer/shortcuts'
import '../styles/mapPanels.css'
import type { Environment, Conditions } from '../simulation/visibility/environment'
import type { LocalRank } from '../observer/skyProtocol'
import { skyServiceKey } from '../observer/skyService'
import { useCalculationTiming } from '../observer/calculationTiming'
import { useSkyReport } from '../observer/useSkyReport'
import { SEARCH_MINUTES } from '../observer/skyReport'
import { showerKey } from '../simulation/showers'
import SkyModelSelect from './SkyModelSelect.vue'
import { useProtection } from '../observer/workProtection'
import ValidatedNumber from './ValidatedNumber.vue'
import FeaturedActions from './FeaturedActions.vue'
import RestoreExperiment from './RestoreExperiment.vue'
import type { FeaturedMeteor } from '../observer/examples'
import { useNavigationSurface } from '../observer/navigationSurfaces'

const shower = useShower()
const shortcut = useShortcutTitle()
const shortcuts = useShortcuts()
const props = defineProps<{
  windowData: EntryWindow
  points: readonly { x: number; y: number; entry: Entry }[]
  selected: Entry | null
  inspection: FlightInspection
  entriesEnabled: boolean
  conditions: Conditions
  optics: Environment
  fast: boolean
  authoredSuspended: boolean
  recent: boolean
  featured: FeaturedMeteor | null
  restoreLabel: string
}>()
const { replaceSky } = useProtection()
const seed = defineModel<number>('seed', { required: true })
const minimumMg = defineModel<number>('minimumMg', { required: true })
function minimumChanged(event: Event) {
  const field = event.target as HTMLSelectElement
  const next = Number(field.value)
  if (next === minimumMg.value) return
  field.value = String(minimumMg.value)
  replaceSky(() => {
    minimumMg.value = next
  })
}
function changeSeed(next: number) {
  replaceSky(() => {
    seed.value = next
  })
}
const emit = defineEmits<{
  select: [entry: Entry, asFlight?: boolean, targetMs?: number]
  sighting: [entry: Entry, targetMs: number]
  pause: []
  dismiss: []
  restore: []
  instant: []
  replay: [meteor: FeaturedMeteor]
  inspectFeatured: [meteor: FeaturedMeteor]
  skip: [delta: number]
}>()
const expanded = defineModel<boolean>('expanded', { required: true })
const panel = useTemplateRef('panel')
const handle = useTemplateRef('handle')
const body = useTemplateRef('body')
function collapse() {
  expanded.value = false
  handle.value?.focus({ preventScroll: true })
}
useNavigationSurface(() => (expanded.value ? panel.value : null), {
  dismiss() {
    if (props.selected) {
      emit('dismiss')
      handle.value?.focus({ preventScroll: true })
    } else collapse()
  },
})
const allSky = defineModel<boolean>('allSky', { required: true })

// The quick action uses the same reference-observer reports as All sky, but
// doesn't start the expensive worker job until the observer asks to search.
const searchStart = ref(0)
const searchFloor = computed(() => props.windowData.earliestUtcMs)
const site = computed(() => props.optics.sky.site)
const searchInput = computed(() =>
  expanded.value &&
  !allSky.value &&
  !props.selected &&
  props.inspection.flightsEnabled &&
  !props.inspection.inspecting
    ? {
        startMs: searchStart.value,
        earliestUtcMs: searchFloor.value,
        showerKey: showerKey(shower.value),
        site: site.value,
        seed: seed.value,
        model: props.inspection.skyModel,
        profile: props.inspection.profile,
        structure: props.inspection.structure,
        minimumMg: minimumMg.value,
        conditions: props.conditions,
      }
    : null,
)
const {
  searching,
  notice,
  minute,
  progress,
  failed,
  empty,
  find,
  cancel,
  cancelByUser,
  phase,
  retry,
} = useSkyReport(
  () => searchInput.value,
  (sighting, ms) => emit('sighting', sighting.flight.entry, ms),
  'on-demand',
)
watch(() => props.inspection.navigationRevision, cancel)
async function findMeteor() {
  if (failed.value) return retry()
  if (searching.value) {
    cancelByUser()
    return
  }
  if (props.fast) {
    emit('pause')
    await nextTick()
  }
  if (!searchInput.value) return
  searchStart.value = props.windowData.startMs
  find('sighting', props.windowData.utcMs, props.windowData.epochUtcMs)
}
const seasonAdvice = computed(
  () => 'Choose a date near the ' + (shower.value.guide.peakLabel ?? 'shower peak') + '.',
)
const lowerMassAvailable = computed(() => minimumMg.value > shower.value.massThresholds[0]!)
// Field of view and ambient light never affect the physical entry count.
const localAdvice = computed(() => {
  if (mixed.value)
    return 'Check All sky for more distant flights or Explore → Authored meteors for other times.'
  if (props.windowData.activity === 0) return seasonAdvice.value
  return lowerMassAvailable.value
    ? 'Try another minute or a lower minimum mass.'
    : 'Try another minute.'
})
const searchAdvice = computed(() => {
  if (mixed.value)
    return 'Check the fixed reference field or choose Watch in Explore → Authored meteors.'
  const { sky } = props.optics
  if (!sky.radiant || props.windowData.activity === 0) return seasonAdvice.value
  if (sky.radiant.altitudeDeg < 0) return 'The radiant is below the horizon. Try a different time.'
  if (props.conditions.sunlight && sky.sun.altitudeDeg > -6)
    return 'The sky is bright. Try a darker time.'
  if (lowerMassAvailable.value) return 'Try a lower minimum mass.'
  return 'Advance the time or adjust the reference field in Sky conditions.'
})

watch(
  () => props.selected?.id,
  async (id) => {
    const previous = document.activeElement
    const fromPicker = body.value?.contains(previous) || previous?.matches('.entry-point')
    await nextTick()
    if (!expanded.value || props.inspection.inspecting || props.selected?.id !== id) return
    if (id && previous?.matches('.pager button:enabled') && previous.isConnected) return
    panel.value?.scrollTo(0, 0)
    body.value?.scrollTo(0, 0)
    if (fromPicker) {
      if (id) body.value?.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true })
      else handle.value?.focus({ preventScroll: true })
    }
  },
)

// A projected marker under a panel must not receive invisible keyboard
// focus. Measure panels only when they resize, not on every sky update.
const covered = shallowRef<DOMRect[]>([])
watch(
  body,
  (element, _, onCleanup) => {
    const map = panel.value?.parentElement
    if (!map || !element) return
    const hud = map.closest('.hud')
    let surfaces: Element[] = []
    const measure = () => {
      covered.value = surfaces
        .filter((el) => el.getClientRects().length)
        .map((el) => el.getBoundingClientRect())
    }
    const observer = new ResizeObserver(measure)
    const dock = new MutationObserver(measure)
    function register() {
      surfaces = Array.from(map!.querySelectorAll('.map-panel,.map-details'))
      if (hud) surfaces.push(...hud.querySelectorAll('.carbon-box, .observation-actions, .hint'))
      const card = hud?.querySelector('.celestial-card')
      dock.disconnect()
      if (card) {
        surfaces.push(card)
        dock.observe(card, { attributes: true, attributeFilter: ['class'] })
      }
      observer.disconnect()
      for (const el of [...surfaces, document.documentElement]) observer.observe(el)
      measure()
    }
    const cards = new MutationObserver((changes) => {
      if (
        changes.some((change) =>
          [...change.addedNodes, ...change.removedNodes].some(
            (el) =>
              el instanceof Element &&
              el.matches('.celestial-card, .hint, .map-panel, .carbon-box, .observation-actions'),
          ),
        )
      )
        register()
    })
    if (hud) cards.observe(hud, { childList: true, subtree: true })
    register()
    onCleanup(() => {
      observer.disconnect()
      dock.disconnect()
      cards.disconnect()
    })
  },
  { flush: 'post' },
)

function underPanel(x: number, y: number) {
  const px = (x * window.innerWidth) / 100,
    py = (y * window.innerHeight) / 100
  return covered.value.some(
    (rect) => px >= rect.left && px <= rect.right && py >= rect.top && py <= rect.bottom,
  )
}

// Leave room for the observation controls and transport on resize.
const visiblePoints = computed(() => {
  const width = window.innerWidth
  const height = window.innerHeight
  const top = width <= 760 ? 110 : Math.min(98, Math.max(60, width * 0.06))
  const bottom = width <= 860 ? 126 : 106
  return props.points.filter(
    ({ x, y }) =>
      (Math.min(x, 100 - x) * width) / 100 >= 10 &&
      (y * height) / 100 >= top &&
      ((100 - y) * height) / 100 >= bottom,
  )
})

function clock(ms: number, precise = false) {
  return new Date(ms).toISOString().slice(11, precise ? 23 : 19)
}

const events = computed(() => props.windowData.timeline)
const authored = computed(() => props.inspection.authored)
const mixed = computed(() => authored.value.events.length > 0)
const generated = computed(() =>
  mixed.value ? events.value.filter((entry) => !entry.draws) : events.value,
)
const label = (e: Entry) => authoredLabel(authored.value, e.id)
const massLabel = computed(() => (mixed.value ? 'Generated min. mass' : 'Min. mass'))
const selectedApplied = computed(() => props.selected && authored.value.find(props.selected.id))
const sourceShower = computed(() => selectedApplied.value?.shower ?? shower.value)
const chart = useTemplateRef('chart')
watch([events, allSky, () => props.inspection.flightsEnabled], () =>
  retainTimelineFocus(body.value, () => chart.value ?? handle.value),
)
const pickedEntry = ref('')
const pickedCandidate = ref('')
const choices = computed(() =>
  events.value.map((entry) => ({
    id: entry.id,
    utcMs: entry.utcMs,
    detail: standalone(entry.massMg, 'mg', 3) + (entry.draws ? ' · ' + label(entry) : ''),
    value: entry,
  })),
)
const service = inject(skyServiceKey)!
const localBest = shallowRef<Entry | null>(null)
const ranking = ref<'working' | 'failed' | 'done' | 'canceled' | 'limited'>('done')
const rankTiming = useCalculationTiming()
const rankPhase = rankTiming.phase
const rankRevision = ref(0)
const rankStalled = computed(() => rankPhase.value === 'stalled')
let cancelRanking: (() => void) | undefined
function stopRanking() {
  cancelRanking?.()
  rankTiming.end()
  ranking.value = 'canceled'
}
function rankAgain() {
  if (ranking.value !== 'canceled') {
    cancelRanking?.()
    if (rankStalled.value) service.restart()
  }
  rankRevision.value++
}

const brightest = computed(() =>
  props.inspection.skyModel === 'empirical'
    ? props.windowData.brightest
    : (localBest.value ?? undefined),
)
watch(
  [
    events,
    () => props.inspection.skyModel,
    () => props.inspection.profile,
    () => props.inspection.structure,
    () =>
      expanded.value &&
      props.inspection.flightsEnabled &&
      !props.inspection.inspecting &&
      !props.fast &&
      !allSky.value,
    rankRevision,
  ],
  ([entries, model, , , active], _, onCleanup) => {
    localBest.value = null
    ranking.value = 'done'
    if (!active || model === 'empirical' || !entries.length) return
    ranking.value = 'working'
    rankTiming.begin()
    const rank = (result: LocalRank) => {
      localBest.value =
        brightestEntry(entries, site.value, shower.value, authored.value, result) ?? null
      ranking.value = 'done'
      rankTiming.end()
    }
    if (!generated.value.length) return rank({ entryId: null })
    cancelRanking = service.request(
      { kind: 'local', entries: generated.value },
      (data) => {
        if (data.kind === 'local') rank(data)
      },
      (issue) => {
        rankTiming.end()
        ranking.value = solverLimit(issue) ? 'limited' : 'failed'
      },
      rankTiming.progress,
      rankTiming.begin,
    )
    onCleanup(() => {
      cancelRanking?.()
      cancelRanking = undefined
      rankTiming.end()
    })
  },
  { immediate: true },
)
const index = computed(() => events.value.findIndex((e) => e.id === props.selected?.id))
const fraction = (ms: number) => (ms - props.windowData.startMs) / MINUTE_MS
const count = computed(() => events.value.length)
const next = computed(() => {
  if (index.value >= 0) return events.value[index.value + 1]
  return events.value.find((entry) => entry.utcMs >= props.windowData.utcMs) ?? events.value[0]
})
function inspect(entry: Entry | undefined, asFlight = props.inspection.flightsEnabled) {
  if (!entry) return
  expanded.value = true
  emit('select', entry, asFlight)
}

function inspectMarker(entry: Entry) {
  allSky.value = false
  inspect(entry, false)
}

function inspectNearest(event: MouseEvent) {
  inspect(nearestTick(event, props.windowData, events.value, (entry) => entry.utcMs))
}
</script>

<template>
  <button
    v-for="{ entry, x, y } in visiblePoints"
    :key="entry.id"
    class="entry-point"
    :inert="underPanel(x, y)"
    :class="{ picked: selected?.id === entry.id, authored: !!entry.draws }"
    :style="{
      left: x + '%',
      top: y + '%',
      '--strength': 1 - (0.65 * (windowData.utcMs - entry.utcMs)) / MARKER_MS,
    }"
    :aria-label="
      'Inspect entry at ' +
      clock(entry.utcMs, true) +
      ' UTC' +
      (entry.draws ? ' · ' + label(entry) : '')
    "
    :title="
      clock(entry.utcMs, true) +
      ' UTC · ' +
      standalone(entry.massMg, 'mg', 2) +
      (entry.draws ? ' · ' + label(entry) : '')
    "
    @click="inspectMarker(entry)"
  >
    <i></i>
  </button>

  <Teleport defer v-if="!inspection.inspecting" to="#activity-launcher">
    <button
      ref="handle"
      class="carbon-icon activity-launch"
      :title="shower.name + ' activity'"
      :aria-label="shower.name + ' activity'"
      aria-controls="entry-details"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <Activity :size="18" aria-hidden="true" />
    </button>
  </Teleport>
  <aside
    v-show="expanded"
    ref="panel"
    class="entries-panel map-panel ui-panel ui-drawer"
    :class="{ folded: !expanded }"
    :aria-label="shower.singular + ' entry inspector'"
  >
    <div class="title-row map-head">
      <strong id="entry-heading" tabindex="-1">{{ shower.name }} activity</strong>
      <PanelClose
        v-if="expanded"
        class="icon"
        :label="'Collapse ' + shower.name + ' panel'"
        title="Collapse panel and keep layers active"
        @click="collapse"
      />
    </div>
    <div
      v-if="!inspection.inspecting"
      v-show="expanded"
      ref="body"
      id="entry-details"
      class="map-details"
    >
      <RestoreExperiment v-if="restoreLabel" :label="restoreLabel" @click="emit('restore')" />
      <template v-if="selected">
        <div class="mode-row">
          <button class="back" @click="emit('dismiss')">
            <ChevronLeft :size="16" /> Activity overview
          </button>
          <button class="switch" @click="inspect(selected, true)">View flight</button>
        </div>
        <p v-if="selectedApplied">
          {{ label(selected) }} ·
          {{ selectedApplied.definition.role === 'replacement' ? 'Replacement' : 'Addition' }} ·
          Applied Thermal trial
          <template v-if="!selectedApplied.solution.light.peak"> · No visible light</template>
        </p>
        <p v-else-if="inspection.skyModel === 'empirical' && !inspection.selectedFlight">
          No empirical emission.
          <template
            v-if="
              !inspection.unsupportedReason('classical') && !inspection.unsupportedReason('thermal')
            "
            >Numerical models are available.</template
          >
          <template
            v-else-if="
              !inspection.unsupportedReason('classical') || !inspection.unsupportedReason('thermal')
            "
            >A numerical comparison is available.</template
          >
        </p>
        <div class="event-title">{{ clock(selected.utcMs, true) }} <small>UTC</small></div>
        <code>{{ selected.id }}</code>
        <dl class="ui-readings">
          <template v-if="sourceShower.populations.length > 1">
            <dt>Population</dt>
            <dd>{{ selected.populationId }}</dd>
          </template>
          <dt>Latitude</dt>
          <dd>{{ selected.latitudeDeg.toFixed(4) }}°</dd>
          <dt>Longitude</dt>
          <dd>{{ selected.longitudeDeg.toFixed(4) }}°</dd>
          <dt>Altitude</dt>
          <dd>{{ (selected.elevationM / 1000).toFixed(2) }} km</dd>
          <dt>Mass</dt>
          <dd>{{ standalone(selected.massMg, 'mg', 3) }}</dd>
          <template v-if="selectedApplied">
            <dt>Bulk density</dt>
            <dd>{{ decimal(selectedApplied.definition.experiment.densityKgM3, 1) }} kg/m³</dd>
          </template>
          <template
            v-else-if="
              inspection.material &&
              inspection.skyModel !== 'empirical' &&
              inspection.flightsEnabled
            "
          >
            <dt>Bulk density</dt>
            <dd>
              {{ decimal(inspection.material.thermal.bulkDensityKgM3, 1) }}
              kg/m³
            </dd>
          </template>
          <dt>{{ selectedApplied ? 'Source geocentric speed' : 'Geocentric speed' }}</dt>
          <dd>{{ selected.geocentricKmS.toFixed(2) }} km/s</dd>
          <dt>
            {{ selectedApplied ? 'Source Earth-centered speed' : 'Earth-centered speed at entry' }}
          </dt>
          <dd>{{ selected.entryKmS.toFixed(2) }} km/s</dd>
          <dt>Air-relative speed</dt>
          <dd>{{ selected.relativeKmS.toFixed(2) }} km/s</dd>
          <dt>Entry angle</dt>
          <dd>{{ selected.entryAngleDeg.toFixed(2) }}°</dd>
          <dt>{{ selectedApplied ? 'Source radiant offset' : 'Radiant offset' }}</dt>
          <dd>{{ selected.offsetDeg.toFixed(3) }}°</dd>
        </dl>
      </template>
      <template v-else>
        <FeaturedActions
          v-if="featured"
          :meteor="featured"
          @replay="emit('replay', $event)"
          @inspect="emit('inspectFeatured', $event)"
        />
        <div class="discovery" v-if="inspection.flightsEnabled">
          <button
            v-if="!allSky"
            class="find ui-primary"
            @click="findMeteor"
            :aria-label="searching ? 'Cancel search' : failed ? 'Retry search' : 'Find a meteor'"
            :aria-description="
              failed
                ? 'Retry the interrupted minute without starting over.'
                : !searching
                  ? 'Search ahead for a detection in the fixed reference field.'
                  : undefined
            "
          >
            <Search :size="15" />{{
              searching ? 'Cancel search' : failed ? 'Retry search' : 'Find a meteor'
            }}
          </button>
          <button
            class="last ui-button"
            :disabled="!recent"
            aria-label="Inspect last meteor"
            aria-description="Most recent qualifying meteor in your view. A faint meteor can follow a brighter one."
            :title="shortcut('Inspect the most recent meteor in your view', 'I')"
            @click="emit('instant')"
          >
            <History :size="15" />Last meteor<kbd v-if="shortcuts">I</kbd>
          </button>
        </div>
        <p v-if="mixed && inspection.flightsEnabled && authoredSuspended" class="search-message">
          Authored flights are hidden during fast playback. Pause or slow to 1× to watch them.
        </p>
        <p v-if="mixed && !windowData.activity" class="search-message">
          The {{ shower.name }} are out of season. This sky contains authored meteors.
        </p>
        <template v-if="!allSky && inspection.flightsEnabled">
          <div v-if="searching" class="search-message">
            <span v-if="phase !== 'pending'" role="status">{{
              phase === 'stalled'
                ? 'No progress for 30 seconds.'
                : phase === 'slow'
                  ? 'The search is taking longer than usual.'
                  : 'Checking for a sighting…'
            }}</span>
            <span v-if="phase !== 'pending'" aria-live="off">
              {{ minute ? ' Minute ' + minute + ' of ' + SEARCH_MINUTES : '' }}
              {{ progress ? ' · ' + progress + '%' : '' }}
            </span>
            <button v-if="phase === 'stalled'" class="ui-button" @click="retry">
              Restart search
            </button>
          </div>
          <p v-else-if="notice" role="status" class="search-message">
            {{ notice }} {{ empty ? searchAdvice : '' }}
          </p>
          <p v-else class="search-message">
            {{
              recent
                ? 'Find searches the reference field. Last uses your camera view.'
                : 'No recent meteor in view. Find searches the reference field.'
            }}
          </p>
        </template>
        <SkyModelSelect
          v-if="inspection.flightsEnabled"
          live
          v-model="inspection.skyModel"
          v-model:profile="inspection.profile"
          v-model:structure="inspection.structure"
        />
        <div
          v-if="inspection.flightsEnabled"
          class="tabs ui-segments"
          role="group"
          aria-label="Timeline region"
        >
          <button :aria-pressed="!allSky" @click="allSky = false">Local entries</button>
          <button :aria-pressed="allSky" @click="allSky = true">All sky</button>
        </div>

        <p v-if="entriesEnabled">
          Markers show crossings at {{ ENTRY_KM }} km for {{ MARKER_MS / 1000 }} s.
        </p>
        <div class="fields">
          <label
            >{{ massLabel }}
            <select
              class="ui-field"
              :value="minimumMg"
              @change="minimumChanged"
              :aria-label="massLabel"
              :aria-description="
                mixed
                  ? 'Minimum entry mass in milligrams for generated meteors. Authored entries ignore this cut.'
                  : 'Minimum entry mass in milligrams.'
              "
            >
              <option v-for="mg in shower.massThresholds" :key="mg" :value="mg">{{ mg }} mg</option>
            </select>
          </label>
          <ValidatedNumber
            draft-scope="observation"
            draft-editor="activity"
            draft-field="seed"
            name="Simulation seed"
            integer
            :min="0"
            :max="4294967295"
            :value="seed"
            @commit="changeSeed"
          />
        </div>
      </template>
      <SkyTimeline
        v-if="expanded && allSky && inspection.flightsEnabled"
        v-model:picked="pickedCandidate"
        :authored="authored"
        :revision="inspection.navigationRevision"
        :site="optics.sky.site"
        :conditions="conditions"
        :selected="inspection.selectedFlight"
        :model="inspection.skyModel"
        :profile="inspection.profile"
        :structure="inspection.structure"
        :minimum-mg="minimumMg"
        :seed="seed"
        :window-data="windowData"
        :fast="fast"
        @inspect="(s, t) => emit('select', s.flight.entry, true, t)"
        @skip="(delta) => emit('skip', delta)"
      />
      <template v-else-if="expanded">
        <div class="timeline">
          <p v-if="!selected" id="entry-legend" class="legend">
            Ticks mark atmospheric entries at {{ ENTRY_KM }} km altitude. Taller ticks mean greater
            mass.<template v-if="mixed"> Squares mark authored entries.</template>
          </p>
          <div class="timeline-title">
            <span
              >{{ count }} {{ count === 1 ? 'entry' : 'entries' }} · {{ REGION_KM }} km radius</span
            >
            <button
              class="icon ui-icon"
              aria-label="Previous minute"
              :disabled="windowData.startMs <= windowData.earliestUtcMs"
              @click="emit('skip', -60)"
            >
              <ChevronLeft :size="16" />
            </button>
            <button class="icon ui-icon" aria-label="Next minute" @click="emit('skip', 60)">
              <ChevronRight :size="16" />
            </button>
          </div>
          <div v-if="mixed" class="population">
            {{ generated.length }} generated · {{ count - generated.length }} authored
          </div>
          <button
            ref="chart"
            class="chart minute-plot"
            aria-label="Inspect nearest timeline entry"
            :aria-describedby="selected ? undefined : 'entry-legend'"
            title="Select an entry to inspect. Taller ticks indicate greater mass."
            :aria-disabled="!count"
            :tabindex="count ? undefined : -1"
            @click="inspectNearest"
            @keydown.home.prevent="inspect(events[0])"
            @keydown.end.prevent="inspect(events[count - 1])"
          >
            <i
              v-for="entry in events"
              :key="entry.id"
              :class="{ past: entry.utcMs <= windowData.utcMs, authored: !!entry.draws }"
              :style="{
                left: 100 * fraction(entry.utcMs) + '%',
                height:
                  Math.max(
                    16,
                    Math.min(100, 24 + Math.log10(entry.massMg / shower.massThresholds[0]!) * 24),
                  ) + '%',
              }"
            ></i>
            <span :style="{ left: 100 * fraction(windowData.utcMs) + '%' }"></span>
          </button>
          <div class="times">
            <span>{{ clock(windowData.startMs) }}</span> UTC
            <span>{{ clock(windowData.startMs + MINUTE_MS) }}</span>
          </div>
        </div>
        <div v-if="selected" class="pager">
          <button
            class="icon ui-icon"
            aria-label="Previous entry"
            :disabled="index <= 0"
            @click="inspect(events[index - 1])"
          >
            <ChevronLeft :size="17" />
          </button>
          <button @click="inspect(selected, false)"><Crosshair :size="15" /> Recenter</button>
          <button
            class="icon ui-icon"
            aria-label="Next entry"
            :disabled="!next"
            @click="inspect(next)"
          >
            <ChevronRight :size="17" />
          </button>
        </div>
        <div v-else-if="count" class="choices">
          <button class="ui-button inspect" @click="inspect(next)">
            <Crosshair :size="16" />{{
              inspection.flightsEnabled ? 'Inspect flight' : 'Inspect entry'
            }}
          </button>
          <button
            v-if="
              inspection.flightsEnabled &&
              (brightest || (ranking !== 'done' && ranking !== 'limited')) &&
              (!fast || inspection.skyModel === 'empirical')
            "
            :disabled="ranking === 'working' && !rankStalled"
            class="ui-button inspect best"
            :aria-busy="ranking === 'working'"
            :title="brightest ? 'Geometric brightness at emission peak' : undefined"
            :aria-description="
              brightest
                ? 'Compare local entries by brightness at emission peak, before atmospheric extinction.'
                : undefined
            "
            @click="brightest ? inspect(brightest) : rankAgain()"
          >
            {{
              rankStalled
                ? 'Restart ranking'
                : ranking === 'working' && rankPhase !== 'pending'
                  ? 'Ranking…'
                  : ranking === 'failed'
                    ? 'Retry ranking'
                    : ranking === 'canceled'
                      ? 'Rank entries'
                      : 'Brightest geometric peak'
            }}
          </button>
        </div>
        <p v-else class="empty">
          {{
            windowData.activity === 0 && !mixed
              ? 'Outside the ' + shower.singular + ' season'
              : 'No local entries this minute'
          }}
        </p>
        <p v-if="!count" class="search-message">{{ localAdvice }}</p>
        <p v-if="ranking === 'limited'" class="search-message" role="status">
          A flight reached its calculation limit. Inspect individual crossings or change the sky
          model.
        </p>
        <p v-else-if="ranking === 'failed'" class="search-message" role="status">
          Could not rank local entries. You can still inspect individual crossings.
        </p>
        <p v-else-if="rankStalled || rankPhase === 'slow'" class="search-message">
          <span role="status">{{
            rankStalled
              ? 'No ranking progress for 30 seconds.'
              : 'Ranking is taking longer than usual.'
          }}</span>
          <button class="ui-button" @click="stopRanking">Cancel ranking</button>
        </p>
        <TimelinePicker v-model="pickedEntry" kind="entry" :choices="choices" @inspect="inspect" />
        <details v-if="!selected" class="activity">
          <summary>{{ mixed ? 'Generated shower activity' : 'Activity details' }}</summary>
          <dl class="ui-readings">
            <dt>Activity vs. peak</dt>
            <dd>{{ activityLabel(windowData.activity) }}</dd>
            <dt>Flux / km² / hour</dt>
            <dd>{{ significant(windowData.flux) }}</dd>
            <dt>Mean geocentric speed</dt>
            <dd>{{ windowData.speed === null ? '—' : windowData.speed.toFixed(2) + ' km/s' }}</dd>
          </dl>
          <p>
            Activity covers the whole stream. Flux and mean speed use the selected minimum mass.
            <template v-if="mixed"
              >The sky model, seed and mass threshold affect generated meteors only. Authored events
              leave these shower measurements unchanged.</template
            >
            <template v-else>{{ simulationSeedHint }}</template>
          </p>
          <p>
            Entries are grouped by crossing time within {{ REGION_KM }} km of the point directly
            above this site.
            <template v-if="inspection.flightsEnabled">
              Brightest geometric peak compares these flights at their emission peaks, before
              atmospheric extinction.</template
            >
          </p>
        </details>
      </template>
      <div class="source">
        <template v-if="mixed">{{ sourceShower.name }} · </template>
        <template v-if="sourceShower.source.url">
          Adapted from
          <a :href="sourceShower.source.url" target="_blank" rel="noopener noreferrer">{{
            sourceShower.source.label
          }}</a>
        </template>
        <template v-else>{{ sourceShower.source.label }}</template>
        <template v-if="sourceShower.source.license">
          ·
          <a :href="sourceShower.source.license.url" target="_blank" rel="noopener noreferrer">{{
            sourceShower.source.license.label
          }}</a>
        </template>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.activity-launch {
  color: var(--carbon-soft);
  padding: 0;
}
.activity-launch[aria-expanded='true'] {
  color: var(--carbon-text);
  background: var(--carbon-selected);
}
.entries-panel .title-row {
  gap: 8px;
  min-height: var(--carbon-row);
  padding-block: 4px;
}
.entries-panel .title-row strong {
  font-weight: 550;
  color: var(--carbon-text);
}
@media (min-width: 761px) and (min-height: 601px) {
  .hud.carbon .entries-panel {
    top: calc(max(var(--carbon-gap), var(--visible-top)) + 62px);
    max-height: calc(var(--available-height) - var(--carbon-gap) - 160px);
    right: max(var(--carbon-gap), env(safe-area-inset-right));
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .hud.carbon .entries-panel {
    right: max(var(--carbon-gap), env(safe-area-inset-right));
    width: min(
      366px,
      100vw - 2 * var(--carbon-gap) - env(safe-area-inset-left) - env(safe-area-inset-right)
    );
    top: auto;
    bottom: calc(var(--visible-bottom) + 78px);
    max-height: min(56dvh, calc(var(--available-height) - 154px));
    padding: 0 var(--panel-pad);
    overflow: auto;
  }
  .hud.carbon .entries-panel .title-row.map-head {
    position: sticky;
    max-width: none;
    margin-inline: calc(-1 * var(--panel-pad));
    width: calc(100% + 2 * var(--panel-pad));
    padding-inline: var(--panel-pad) 4px;
    min-height: 44px;
    padding-block: 0;
  }
  .hud.carbon .entries-panel .map-details {
    position: static;
    border: none;
    box-shadow: none;
    max-height: none;
    width: 100%;
    padding: 0;
    overflow: visible;
  }
}
@media (min-width: 560px) and (max-height: 600px) and (orientation: landscape),
  (orientation: landscape) and (min-width: 560px) and (max-width: 760px) {
  .hud.carbon .entries-panel {
    left: max(var(--carbon-gap), env(safe-area-inset-left));
    right: auto;
    top: max(var(--carbon-gap), var(--visible-top));
    bottom: auto;
    width: min(
      344px,
      100vw - max(var(--carbon-gap), env(safe-area-inset-left)) -
        max(var(--carbon-gap), env(safe-area-inset-right)) - 272px
    );
    max-height: calc(var(--available-height) - 2 * var(--carbon-gap));
  }
}
@media (max-width: 559px) and (max-height: 420px) {
  .hud.carbon .entries-panel {
    bottom: calc(var(--visible-bottom) + 58px);
    max-height: calc(var(--available-height) - 118px);
  }
}

.discovery {
  display: flex;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}
.discovery button {
  flex: 1;
  gap: var(--space-1);
  padding: var(--space-1);
  min-height: var(--target);
}
.discovery .find {
  color: var(--action-ink);
}
.last {
  color: var(--mint);
}
.search-message {
  margin-bottom: var(--space-2);
}
.legend {
  margin-top: var(--space-1);
}
.activity summary {
  padding-top: var(--space-2);
  cursor: pointer;
  color: var(--secondary);
  font-size: var(--size-note);
}
.activity summary:hover,
.activity[open] summary {
  color: var(--mint);
}
@media (max-width: 360px) {
  .last kbd {
    display: none;
  }
}
.last kbd {
  border: 1px solid #ffffff40;
  padding: 1px 5px;
  border-radius: 4px;
}

.entry-point {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: #80ebdf;
  opacity: var(--strength);
  filter: drop-shadow(0 0 5px #42f3dd6b);
}
.entry-point i {
  display: grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border: 1px solid;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--sky-backing);
  background: var(--sky-backing);
}
.entry-point.authored i {
  border-radius: 3px;
}
.population {
  color: var(--secondary);
  font-size: var(--size-note);
  margin-top: var(--space-1);
}
.entry-point i::before {
  content: '';
  width: 5px;
  height: 5px;
  background: currentColor;
  border-radius: 50%;
}
.entry-point:hover,
.entry-point:focus-visible,
.entry-point.picked {
  color: #bbfff6;
  opacity: 1;
  background: #4bf7e228;
}
.entry-point.picked i {
  width: 21px;
  height: 21px;
}
@media (forced-colors: active) {
  .entry-point {
    opacity: 1;
    filter: none;
  }
  .entry-point i {
    forced-color-adjust: none;
    --sky-backing: ButtonFace;
    color: ButtonText;
  }
}
.entries-panel {
  position: absolute;
  right: max(var(--edge), env(safe-area-inset-right));
  top: calc(var(--top) + var(--icon-size) + 22px);
  width: min(330px, 100vw - 2 * var(--edge));
  scroll-padding-block: 48px var(--space-2);
  max-height: calc(100% - var(--top) - var(--icon-size) - 144px);
  overflow: auto;
  pointer-events: auto;
  padding: 0 var(--panel-pad);
  font-size: var(--size-body);
  color: var(--secondary);
}

.choices {
  display: flex;
  gap: 6px;
}
.tabs {
  margin-bottom: var(--space-3);
}
.choices .best {
  max-width: 53%;
  padding: var(--space-1);
  text-wrap: balance;
  color: var(--action-hover);
  background: #ffa34914;
}
.mode-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.switch {
  color: var(--action-hover);
  background: #ffa34914;
  padding: 6px 10px;
}
.title-row,
.timeline-title,
.fields,
.times,
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
button {
  display: flex;
  gap: 7px;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-control);
}
button:not(.find):hover:not(:disabled),
a:hover {
  color: var(--text);
}
.expand {
  min-width: 0;
  color: var(--mint);
  font-size: var(--size-title);
  font-weight: 550;
  width: 100%;
  height: 45px;
  gap: 10px;
  justify-content: start;
}
.expand span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
@media (max-width: 760px), (max-height: 600px) {
  .activity-label {
    display: none;
  }
}
@media (max-width: 480px) {
  .title-row {
    max-width: calc(100vw - 156px - 2 * var(--edge));
  }
}
.expand[aria-expanded='true'] svg:last-child {
  transform: rotate(180deg);
}
.icon {
  width: var(--control-height);
  height: var(--control-height);
  flex-shrink: 0;
}
.icon:hover:not(:disabled) {
  background: #ffffff12;
}
p {
  font-size: var(--size-note);
  line-height: 1.4;
}
dl {
  margin: var(--space-3) 0;
  padding-top: var(--space-3);
  gap: var(--space-2);
  border-top: 1px solid var(--line);
}
dd,
code,
.times,
.event-title {
  font: var(--size-note) var(--font-mono);
  color: var(--text);
}
code {
  font-size: var(--size-axis);
  color: #c7c9d1;
  user-select: all;
  overflow-wrap: anywhere;
}
.event-title {
  font-size: var(--size-title);
  margin: 7px 0;
}
.back {
  color: var(--mint);
  min-height: 28px;
}
.fields {
  gap: var(--space-3);
  align-items: start;
}
label {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 6px;
}
.timeline {
  border-top: 1px solid var(--line);
  margin-top: var(--space-3);
  padding-top: var(--space-2);
}
.timeline-title span {
  margin-right: auto;
  color: var(--text);
}
.chart {
  position: relative;
  width: 100%;
  height: 43px;
  margin-block: var(--space-2);
  border-radius: 0;
  border-block: 1px solid #ffffff1c;
  background: repeating-linear-gradient(90deg, #ffffff0c 0 1px, transparent 1px calc(100% / 12));
}
.chart[aria-disabled='true'] {
  cursor: default;
  opacity: 0.52;
}
.chart i,
.chart span {
  position: absolute;
  bottom: 0;
  width: 2px;
  border-radius: 1px;
  background: var(--tick-ink, #85e5da99);
}
.chart i.past {
  background: var(--tick-ink, var(--mint));
  width: 3px;
}
.chart span {
  background: var(--tick-ink, var(--accent));
  height: 105%;
}
.chart span::before {
  content: '';
  position: absolute;
  top: -1px;
  left: -2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tick-ink, var(--accent));
}
.times {
  font-size: var(--size-axis);
  color: var(--muted);
}
.inspect,
.pager,
.empty {
  border-radius: 10px;
  width: 100%;
  margin-top: var(--space-2);
  background: var(--selected);
  color: var(--mint);
  min-height: var(--target);
}
.pager {
  padding-inline: 7px;
}
.inspect:hover:not(:disabled) {
  background: #68ddcb26;
}
.empty {
  display: grid;
  place-items: center;
  text-align: center;
}
.source {
  font-size: var(--size-axis);
  padding: 12px 0 14px;
  text-align: center;
  color: var(--muted);
}
.source a {
  text-wrap: balance;
  color: inherit;
  text-underline-offset: 2px;
}

/* Keep the local plot and inspection actions together on a laptop screen. */
@media (max-height: 870px) {
  .tabs,
  .entries-panel :deep(.sky-model) {
    margin-bottom: var(--space-2);
  }
  .discovery {
    margin-bottom: var(--space-1);
  }
  .search-message {
    margin-bottom: var(--space-1);
  }
  dl {
    margin-block: var(--space-2);
    padding-top: var(--space-2);
    row-gap: var(--space-1);
  }
  .timeline {
    margin-top: var(--space-2);
    padding-top: 0;
  }
  .chart {
    margin-block: var(--space-1);
  }
  .source {
    padding-block: var(--space-2);
  }
}
@media (min-width: 861px) and (max-height: 870px) {
  .entries-panel {
    max-height: calc(100% - var(--top) - var(--icon-size) - 128px);
  }
}
@media (min-width: 861px) and (max-height: 760px) {
  .entries-panel {
    --control-height: 34px;
    --size-body: 13px;
    --panel-pad: 12px;
  }
  .expand {
    height: 40px;
  }
  .source {
    padding-block: var(--space-1);
  }
  .tabs,
  .entries-panel :deep(.sky-model) {
    margin-bottom: var(--space-1);
  }
  .timeline {
    margin-top: var(--space-1);
  }
  .discovery button {
    min-height: var(--control-height);
  }
  .chart {
    height: 36px;
  }
  .choices .inspect {
    min-height: 40px;
    padding-block: 2px;
  }
  .timeline-title .icon {
    width: 32px;
    height: 32px;
    min-height: 32px;
  }
}
@media (min-width: 761px) and (max-width: 860px) and (min-height: 501px) {
  .entries-panel {
    width: 304px;
    max-height: calc(100% - var(--top) - var(--icon-size) - 164px);
  }
}

@media (pointer: coarse) {
  .entry-point {
    width: var(--target);
    height: var(--target);
  }
  .entries-panel
    :is(.expand, .chart, .inspect, .back, .switch, .activity summary, .pager button, .icon) {
    min-height: var(--target);
  }
  .entries-panel .icon {
    min-width: var(--target);
  }
}
</style>
