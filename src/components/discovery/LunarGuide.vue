<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Earth,
  Eye,
  EyeOff,
  Info,
  MapPin,
  MoonStar,
  Play,
  RotateCcw,
  Search,
  X,
} from '@lucide/vue'
import { civil, displayDate } from '../../exploration/civil'
import { createDiscovery } from '../../opportunities/client'
import { useGuide, type Collection } from '../../opportunities/guide'
import { atEclipseTime } from '../../opportunities/eclipseOpening'
import type { EclipseQuery, Opportunity } from '../../opportunities/types'
import { observationContext } from '../../observer/savedObservationContext'
import { useEclipsePreview } from '../../observer/eclipsePreview'
import { watchDurationMs } from '../../observer/lunarVisit'
import {
  instantLabel,
  stageList,
  localDuration,
  aboveHorizon,
  photoMoments,
} from '../eclipse/timing'
import EclipsePreview from '../eclipse/EclipsePreview.vue'
import LunarTile from '../eclipse/LunarTile.vue'
import { eclipseCard } from './eclipseCards'

const emit = defineEmits<{ back: [] }>()
const g = useGuide()
const entry = g.lunar!
const app = inject(observationContext)!
const source = entry.set?.source ?? g.context()!
const client = createDiscovery()
const tabs = [
  ['local', 'From here'],
  ['featured', 'Highlights'],
  ['year', 'By year'],
] as const
const panel = useTemplateRef('panel')
const header = useTemplateRef('header')
const body = useTemplateRef('body')
const field = useTemplateRef('field')
const mode = ref<EclipseQuery['mode']>('local')
const year = ref(new Date(source.request.utcMs).getUTCFullYear())
const search = ref('')
const busy = ref(false)
const error = ref('')
const list = shallowRef<Collection>()
const selected = shallowRef<Opportunity>()
const cursor = ref(0)
// A hidden stage parks the close-up, including during same-instant trips.
const requestedClose = ref(false)
const closeUp = computed(() => {
  const item = selected.value
  return (
    requestedClose.value && !!item?.eclipse && aboveHorizon(item.eclipse, item.site, cursor.value)
  )
})
const details = ref(false)
const initial = entry.item
const held = shallowRef<{ set: Collection; item: Opportunity; at: number; zoom: boolean }>()
const scene = useEclipsePreview(app, source, selected, cursor, closeUp, panel)
const { ready, error: previewError } = scene
const current = computed(() => {
  const item = selected.value
  if (!item) return
  if (cursor.value === item.utcMs) return item
  if (cursor.value === item.original?.utcMs) return item.original
  return atEclipseTime(item, cursor.value, undefined, source.request)
})
const missing = computed(() => !!current.value && g.missingFor(current.value).includes('moonlight'))
const warning = computed(
  () => current.value?.warnings.filter((w) => !w.includes('Moonlight is off')).join(' ') ?? '',
)
const choices = computed(() => list.value?.items.filter((i) => i.eclipse) ?? [])
const position = computed(() => choices.value.findIndex((i) => i.id === selected.value?.id))
const locationMode = computed(() => mode.value === 'locations' && held.value)
const results = computed(() => {
  const compare = locationMode.value
  return choices.value.map((item) => ({
    item,
    card: eclipseCard(item, compare ? compare.at : undefined),
  }))
})
const title = computed(() =>
  details.value
    ? 'About this eclipse'
    : selected.value
      ? 'Explore'
      : locationMode.value
        ? 'Other locations'
        : 'Lunar eclipses',
)
const livePreview = computed(() => (selected.value && !details.value ? selected.value : undefined))
const bestTime = computed(() => selected.value?.eclipse?.bestUtcMs)
const needsTimeChoice = computed(() => {
  const e = selected.value?.eclipse
  const best = bestTime.value
  if (!e || best === undefined) return false
  return selected.value?.original || !photoMoments(e, best).some((moment) => moment.utc === best)
})
const at = computed(() => current.value && civil(cursor.value, current.value.place.zone))
let pending: AbortController | undefined
let lastRequest: EclipseQuery = { mode: 'local' }
let beforeLocations: EclipseQuery | undefined
let restoreScroll = 0

function announce() {
  void nextTick(() => {
    if (body.value) body.value.scrollTop = 0
    header.value?.focus({ preventScroll: true })
  })
}
function seek(t: number) {
  cursor.value = Math.floor(t / 1000) * 1000
}
function select(item: Opportunity, t = item.utcMs, zoom = requestedClose.value) {
  if (!selected.value) restoreScroll = body.value?.scrollTop ?? 0
  selected.value = item
  requestedClose.value = zoom
  details.value = false
  seek(t)
  announce()
}
function step(delta: number) {
  const options = choices.value
  if (options.length) select(options[(position.value + delta + options.length) % options.length]!)
}
function visit(watch = false, enable = false) {
  const item = current.value
  const view = scene.framing.value
  if (!item || !list.value || !view) return
  // A blocked peak can still have an excellent visible start. The replay
  // runs for the calculated window, not just the remaining preview time.
  const destination = { ...item, view }
  g.visitFound(list.value, destination, watch, false, enable)
}
function cancel() {
  pending?.abort()
  pending = undefined
  busy.value = false
}
function request(query: EclipseQuery, example = false) {
  if (!locationMode.value && query.mode === 'locations') beforeLocations = lastRequest
  cancel()
  if (query.mode !== 'locations') held.value = undefined
  selected.value = undefined
  details.value = false
  list.value = undefined
  mode.value = query.mode
  lastRequest = query
  busy.value = true
  error.value = ''
  const controller = (pending = new AbortController())
  const horizon = query.mode === 'featured' || query.mode === 'locations' ? 'world' : 'highlights'
  void client
    .search(
      {
        ...source.request,
        ...(query.mode === 'locations' && held.value
          ? { site: held.value.item.site, place: held.value.item.place }
          : {}),
        horizon,
        eclipse: query,
        viewport: { width: innerWidth, height: innerHeight },
      },
      controller.signal,
    )
    .then((result) => {
      if (controller !== pending) return
      list.value = { source, horizon, items: [...result.items] }
      if (example && result.items[0])
        select(result.items.find((i) => i.key === '2025-03-14') ?? result.items[0])
    })
    .catch((cause) => {
      if (controller === pending)
        error.value = cause instanceof Error ? cause.message : 'Unable to find eclipses. Try again.'
    })
    .finally(() => {
      if (controller === pending) {
        pending = undefined
        busy.value = false
      }
    })
  if (query.mode === 'search') void nextTick(() => field.value?.focus())
  else announce()
}
function browse(which: 'local' | 'featured' | 'year' | 'search') {
  if (which === 'year') request({ mode: 'year', year: year.value })
  else if (which === 'search')
    request({ mode: 'search', query: search.value.trim() || 'lunar eclipse' })
  else request({ mode: which })
}
function changeYear(delta: number) {
  const next = year.value + delta
  if (next >= 1900 && next <= 2100) {
    year.value = next
    browse('year')
  }
}
function locations() {
  if (!selected.value?.eclipse || !list.value) return
  held.value = {
    item: selected.value,
    set: list.value,
    at: cursor.value,
    zoom: requestedClose.value,
  }
  request({ mode: 'locations', eventId: selected.value.eclipse.event.id })
}
function allEclipses() {
  if (!current.value?.eclipse) return
  year.value = new Date(current.value.eclipse.event.peak).getUTCFullYear()
  browse('year')
}
function showCollection() {
  details.value = false
  if (!back()) browse('featured')
}
function showDetails(open: boolean) {
  details.value = open
  announce()
}
function stage(utc: number) {
  seek(utc)
  showDetails(false)
}
function back() {
  if (details.value) {
    details.value = false
    announce()
    return true
  }
  if (selected.value) {
    const id = selected.value.id
    selected.value = undefined
    if (initial && list.value === entry.set) return false
    void nextTick(() => {
      if (body.value) body.value.scrollTop = restoreScroll
      const trigger = Array.from(
        body.value?.querySelectorAll<HTMLButtonElement>('[data-eclipse]') ?? [],
      ).find((b) => b.dataset.eclipse === id)
      ;(trigger ?? header.value)?.focus({ preventScroll: true })
    })
    return true
  }
  if (held.value) {
    const saved = held.value
    cancel()
    list.value = saved.set
    lastRequest = beforeLocations ?? { mode: 'local' }
    mode.value = lastRequest.mode
    held.value = undefined
    error.value = ''
    select(saved.item, saved.at, saved.zoom)
    return true
  }
  return false
}
defineExpose({ back })
watch(
  [selected, ready, previewError],
  ([item, available, failed]) => {
    g.previewPlace = item
      ? failed
        ? 'Unavailable'
        : available
          ? item.place.name
          : 'Preparing sky…'
      : ''
  },
  { immediate: true },
)
onMounted(() => {
  g.borrowPreview(scene.release)
  if (entry.item && entry.set) {
    list.value = entry.set
    const active = g.current?.id === entry.item.id
    const time =
      active &&
      entry.item.eclipse &&
      g.utcNow >= entry.item.eclipse.event.p1 &&
      g.utcNow <= entry.item.eclipse.event.p4
        ? g.utcNow
        : entry.item.utcMs
    select(entry.item, time, active && app.lunarVisit.close)
  } else request({ mode: entry.example ? 'featured' : 'local' }, entry.example)
})
onScopeDispose(() => {
  cancel()
  client.dispose()
  g.borrowPreview()
  g.previewPlace = ''
})
</script>
<template>
  <div class="cw-fill eclipse-guide" ref="panel" :class="{ viewing: livePreview }">
    <div class="cw-head">
      <button type="button" class="carbon-icon" aria-label="Back to guide" @click="emit('back')">
        <ArrowLeft />
      </button>
      <h2 tabindex="-1" ref="header">{{ title }}</h2>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Find an eclipse"
        @click="browse('search')"
      >
        <Search />
      </button>
      <button type="button" class="carbon-icon" aria-label="Close Explore" @click="g.close">
        <X />
      </button>
    </div>
    <div class="cw-body" ref="body">
      <template v-if="selected && current?.eclipse && at">
        <div class="event-heading">
          <button
            v-if="choices.length > 1"
            type="button"
            class="carbon-icon"
            aria-label="Previous eclipse"
            @click="step(-1)"
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            class="carbon-button chooser"
            aria-label="Browse eclipse collection"
            @click="showCollection"
          >
            <strong>{{ selected.title }}</strong>
            <span>{{ selected.place.name }} · {{ displayDate(at.date) }} <ChevronDown /></span>
          </button>
          <button
            v-if="choices.length > 1"
            type="button"
            class="carbon-icon"
            aria-label="Next eclipse"
            @click="step(1)"
          >
            <ChevronRight />
          </button>
        </div>
        <template v-if="details">
          <p>{{ current.cue }}</p>
          <p>
            {{ current.origin === 'local' ? 'Your observing conditions' : 'Natural settings' }} ·
            {{
              current.landscapeId === 'open-prairie'
                ? 'Open Prairie'
                : current.landscapeId === 'open-sky'
                  ? 'Open Sky'
                  : 'Mountain Valley'
            }}
          </p>
          <p v-if="current.eclipse.event.u2">{{ localDuration(current.eclipse) }}</p>
          <p>
            Stage times use the local clock. The horizon marks the Moon’s center. Weather and
            terrain may obscure it earlier.
          </p>
          <button
            v-for="point in stageList(current.eclipse)"
            type="button"
            class="carbon-button contact"
            :key="point.utc"
            @click="stage(point.utc)"
          >
            <span
              >{{ point.name
              }}<small v-if="!aboveHorizon(current.eclipse, current.site, point.utc)"
                >Below horizon</small
              ></span
            >
            <time>{{ instantLabel(point.utc, current.place.zone) }}</time>
          </button>
          <button type="button" class="carbon-button subtle" @click="locations">
            <Earth /> Other locations
          </button>
        </template>
        <template v-else>
          <div v-if="previewError" class="notice" role="alert">
            {{ previewError
            }}<button type="button" class="carbon-button" @click="scene.retry">
              <RotateCcw />Retry preview
            </button>
          </div>
          <p v-else-if="!ready" role="status">Preparing preview…</p>
          <EclipsePreview
            :item="selected"
            :utc-ms="cursor"
            :close-up="closeUp"
            :disabled-reason="missing ? 'Moonlight is off' : ''"
            :blocked-reason="warning"
            @seek="seek"
            @framing="requestedClose = $event"
          />
          <div class="choice-times" v-if="bestTime !== undefined && needsTimeChoice">
            <button
              type="button"
              class="carbon-button"
              :aria-pressed="cursor === bestTime"
              @click="seek(bestTime!)"
            >
              {{ selected.original ? 'Clearer' : 'Best here' }} ·
              {{ instantLabel(bestTime, selected.place.zone) }}
            </button>
            <button
              v-if="selected.original"
              type="button"
              class="carbon-button"
              :aria-pressed="cursor === selected.original.utcMs"
              @click="seek(selected.original.utcMs)"
            >
              Original · {{ instantLabel(selected.original.utcMs, selected.place.zone) }}
            </button>
          </div>
          <p v-if="current.eclipse.legacy" class="notice">
            This temporary visit uses eclipse lighting. Your original observation keeps its earlier
            lighting.
          </p>
          <div v-if="missing" class="notice">
            <p>Moonlight is off. Enable it for this visit, then choose Watch.</p>
            <button type="button" class="carbon-primary" @click="visit(false, true)">
              Visit with moonlight
            </button>
          </div>
          <div v-else class="primary-actions">
            <button type="button" class="carbon-primary" @click="visit()">
              <ArrowUpRight />{{ cursor === selected.utcMs ? 'Visit' : 'Visit this time' }}
            </button>
            <button
              v-if="current.playback"
              type="button"
              class="carbon-button"
              aria-label="Watch eclipse"
              @click="visit(true)"
            >
              <Play /> Watch eclipse
              <small>{{ Math.round(watchDurationMs(current) / 1000) }} s</small>
            </button>
          </div>
          <p v-if="!current.playback">
            This eclipse is below the horizon here. Try another location.
          </p>
        </template>
      </template>
      <template v-else>
        <div v-if="!locationMode" class="tabs" role="group" aria-label="Eclipse collection">
          <button
            v-for="[id, label] of tabs"
            type="button"
            :key="id"
            class="carbon-button"
            :aria-pressed="mode === id"
            @click="browse(id)"
          >
            {{ label }}
          </button>
        </div>
        <form v-if="mode === 'search'" @submit.prevent="browse('search')">
          <input
            type="search"
            ref="field"
            v-model="search"
            placeholder="Year, date or eclipse type"
            aria-label="Search lunar eclipses"
            maxlength="120"
          />
          <button type="submit" class="carbon-button">Search</button>
        </form>
        <div class="years" v-if="mode === 'year'">
          <button
            type="button"
            class="carbon-icon"
            :disabled="year <= 1900"
            aria-label="Previous year"
            @click="changeYear(-1)"
          >
            <ChevronLeft />
          </button>
          <select aria-label="Eclipse year" v-model.number="year" @change="browse('year')">
            <option v-for="n in 201" :value="1899 + n" :key="n">{{ 1899 + n }}</option>
          </select>
          <button
            type="button"
            class="carbon-icon"
            :disabled="year >= 2100"
            aria-label="Next year"
            @click="changeYear(1)"
          >
            <ChevronRight />
          </button>
        </div>
        <p v-if="locationMode">
          {{ locationMode.item.place.name }} ·
          {{ instantLabel(locationMode.at, locationMode.item.place.zone) }} <br />Choose the best
          local view or compare the same instant.
        </p>
        <p v-else-if="mode === 'local'">
          <MapPin />{{ source.request.place.name }} · From
          {{ displayDate(civil(source.request.utcMs, source.request.place.zone).date) }}.
          Recommendations cover the next five years.
        </p>
        <p v-else-if="mode === 'year'">
          Year of greatest eclipse in UTC. Times below use your local observing site.
        </p>
        <p v-else-if="mode === 'featured'">Five guided eclipses under natural conditions.</p>
        <p v-if="busy" role="status">Finding lunar eclipses…</p>
        <div v-else-if="error" role="alert">
          {{ error }}
          <button class="carbon-button" type="button" @click="request(lastRequest, entry.example)">
            Retry
          </button>
        </div>
        <template v-else>
          <p v-if="!choices.length" role="status">
            No matches here. Try Highlights or choose another year.
          </p>
          <div class="result" v-for="{ item, card } in results" :key="item.id">
            <button
              class="carbon-button result-choice"
              type="button"
              :data-eclipse="item.id"
              @click="select(item)"
              :aria-label="card.label"
              :aria-description="
                [card.badge, card.subtitle, card.description, card.warning]
                  .filter(Boolean)
                  .join(' · ')
              "
            >
              <span class="illustration" aria-hidden="true">
                <EyeOff v-if="card.blocked" />
                <LunarTile v-else :site="item.site" :utc-ms="item.utcMs" />
              </span>
              <span>
                <small class="badge" v-if="card.badge">{{ card.badge }}</small>
                <strong>{{ card.heading }}</strong>
                <small>{{ card.subtitle }}</small>
                <small v-if="card.description">{{ card.description }}</small>
                <small v-if="card.warning" class="warning">{{ card.warning }}</small>
              </span>
              <Eye v-if="!card.blocked" aria-hidden="true" />
            </button>
            <button
              v-if="locationMode && card.otherTime"
              class="carbon-button same"
              type="button"
              :aria-label="'Same instant in ' + item.place.name + ' · ' + card.otherTime"
              @click="select(item, locationMode.at)"
            >
              Same instant · {{ card.otherTime }}
            </button>
          </div>
          <button
            v-if="mode === 'local'"
            class="carbon-button subtle"
            type="button"
            @click="browse('featured')"
          >
            <MoonStar /> Browse highlights
          </button>
        </template>
      </template>
    </div>
    <div class="cw-foot" v-if="current?.eclipse && !details">
      <button type="button" class="carbon-button" @click="allEclipses">
        <BookOpen />All eclipses
      </button>
      <button type="button" class="carbon-button" @click="locations">
        <Earth /> Other locations
      </button>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Viewing details"
        @click="showDetails(true)"
      >
        <Info />
      </button>
    </div>
  </div>
</template>
<style scoped src="./lunar-guide.css"></style>
