<script setup lang="ts">
import { research } from '../exploration/research'
import { useGuide } from '../opportunities/guide'
import { useSuggestions } from '../opportunities/suggestions'
import { day, clock } from './discovery/presentation'
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  Diamond,
  LocateFixed,
  MapPin,
  Scan,
  Search,
  SlidersHorizontal,
  X,
} from '@lucide/vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useCelestial, type SkyChoice } from '../observer/useCelestial'
import type { AuthoredSky } from '../observer/authoredSky'
import { auroraPresets } from '../simulation/aurora/config'
import { useAurora } from '../observer/useAurora'
import { searchPlaces, type Destination as Place } from '../exploration/places'
import type { ExampleId } from '../observer/examples'
import {
  findInObservation,
  mergeResults,
  type Destination,
  type SearchResult,
} from './carbon/skySearch'

const props = defineProps<{
  sky: AuthoredSky
  active: boolean
  season: string | null
  clouds: string
  backLabel: string
  featured: boolean
  opening: boolean
  cloudEditing: boolean
}>()
const emit = defineEmits<{
  back: []
  place: [target: Place]
  close: []
  aimAurora: []
  object: [target: SkyChoice, aim: boolean]
  meteor: [id: string]
  control: [destination: Destination]
  visit: [example: ExampleId]
  setup: [showerId: string]
}>()
const nav = useCelestial()
const guide = useGuide()
const opportunities = useSuggestions(() => (!research && nav.findOpen && nav.query.trim()) || null)
const visits = computed(() =>
  opportunities.matches.value.map((suggestion): SearchResult => {
    const { item } = suggestion
    return {
      kind: 'opportunity',
      key: 'opportunity:' + item.id,
      group: 'Observing opportunities',
      name: item.eclipse
        ? 'Preview ' + item.title + ' · ' + item.place.name + ' · ' + day(item, true)
        : 'Visit ' + item.title + ' · ' + item.place.name,
      subtitle:
        day(item, true) +
        ' · ' +
        clock(item) +
        (item.visibility === 'clear' ? '' : ' · ' + item.visibility),
      suggestion,
    }
  }),
)
const places = ref<SearchResult[]>([])
const placesState = ref<'ready' | 'pending' | 'failed'>('ready')
watch(
  () => (nav.findOpen ? nav.query.trim() : ''),
  (text, _, cleanup) => {
    places.value = []
    placesState.value = 'ready'
    if (text.length < 2) return
    placesState.value = 'pending'
    let current = true
    const timer = window.setTimeout(async () => {
      try {
        const list = await searchPlaces(text, 5)
        if (!current) return
        places.value = list.map((place) => ({
          kind: 'place',
          key: 'place:' + place.site.latitudeDeg + ',' + place.site.longitudeDeg + place.place.name,
          group: 'Places',
          name: place.place.name,
          subtitle: place.region + ' · Preview location',
          place,
        }))
        placesState.value = 'ready'
      } catch {
        if (current) placesState.value = 'failed'
      }
    }, 140)
    cleanup(() => {
      current = false
      clearTimeout(timer)
    })
  },
)
const aurora = useAurora()
const query = useTemplateRef('query')
const resultsBox = useTemplateRef('matches')
const activeKey = ref('')
const preview = ref<ExampleId | null>(null)
const actions = computed(() =>
  nav.findOpen
    ? findInObservation(
        nav.query,
        props.season ?? 'No active shower in this observation',
        aurora.config.enabled ? auroraPresets[aurora.config.preset] : 'Off',
        props.sky.events,
        props.active,
        props.clouds,
        {
          guided: !research,
          featured: props.featured,
          opening: props.opening,
          cloudEditing: props.cloudEditing,
        },
      )
    : [],
)
const results = computed(() =>
  nav.findOpen
    ? [...mergeResults(nav.query, nav.results, actions.value), ...visits.value, ...places.value]
    : [],
)
const current = computed(() =>
  Math.max(
    0,
    results.value.findIndex((item) => item.key === activeKey.value),
  ),
)
let returnKey = '',
  returnScroll = 0

function position(item: SkyChoice) {
  if (item.status !== 'Above horizon' || item.azimuthDeg === null || item.altitudeDeg === null)
    return item.status
  return (Math.round(item.azimuthDeg) % 360) + '° az · ' + Math.round(item.altitudeDeg) + '° up'
}
function objectAction(item: SkyChoice) {
  if (item.canFrame) return 'Frame ' + item.name + (item.comet ? ' tail' : '')
  return 'Center ' + item.name
}
function focusRow(index: number, keep = false) {
  const row = resultsBox.value?.querySelectorAll<HTMLButtonElement>('[data-option]')[index]
  if (!row) return
  row.focus({ preventScroll: true })
  if (!keep) row.scrollIntoView({ block: 'nearest' })
}
function reset() {
  nav.query = ''
  preview.value = null
  activeKey.value = returnKey = ''
  returnScroll = 0
}
watch(
  () => nav.findOpen,
  async (open) => {
    if (!open) return
    await nextTick()
    if (!nav.findOpen || !resultsBox.value || document.querySelector('dialog[open]')) return
    const index = results.value.findIndex((item) => item.key === returnKey)
    resultsBox.value.scrollTop = returnScroll
    if (index >= 0) focusRow(index, true)
    else if (!window.matchMedia('(pointer: coarse)').matches)
      query.value?.focus({ preventScroll: true })
    else resultsBox.value.focus({ preventScroll: true })
  },
)
watch(
  () => nav.query,
  () => {
    activeKey.value = returnKey = ''
    preview.value = null
    returnScroll = 0
    if (resultsBox.value) resultsBox.value.scrollTop = 0
  },
)
function choose(item: SearchResult, aim = false) {
  returnKey = activeKey.value = item.key
  returnScroll = resultsBox.value?.scrollTop ?? 0
  // Enter from the query and pointer activation in WebKit both need a
  // stable launcher for native dialogs and for Back to results.
  focusRow(current.value, true)
  if (item.kind === 'visit') {
    preview.value = preview.value === item.example ? null : item.example
    if (preview.value)
      void nextTick(() =>
        resultsBox.value
          ?.querySelector<HTMLButtonElement>('.visit')
          ?.scrollIntoView({ block: 'nearest' }),
      )
    return
  }
  preview.value = null
  if (item.kind === 'opportunity') {
    const { set, item: opening } = item.suggestion
    if (opening.eclipse) {
      emit('close')
      void nextTick(() => guide.reveal(set, opening))
    } else if (guide.current?.id === opening.id && guide.current.utcMs === opening.utcMs)
      emit('close')
    else guide.visitFound(set, opening)
  } else if (item.kind === 'place') emit('place', item.place)
  else if (item.kind === 'setup') emit('setup', item.showerId)
  else if (item.kind === 'object') emit('object', item.target, aim)
  else if (item.kind === 'control') emit('control', item.destination)
  else emit('meteor', item.id)
}
function dismiss() {
  if (preview.value) {
    preview.value = null
    focusRow(current.value)
    return
  }
  reset()
  emit('back')
}
function browse(event: KeyboardEvent) {
  if (event.isComposing || event.defaultPrevented) return
  const typing = event.target === query.value
  if (event.key === 'Escape') {
    event.preventDefault()
    dismiss()
    return
  }
  if (typing && event.key === 'Enter') {
    event.preventDefault()
    const first = results.value[0]
    if (first) choose(first)
    return
  }
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  event.preventDefault()
  const step = event.key === 'ArrowDown' ? 1 : -1
  const index =
    typing || event.target === resultsBox.value
      ? step === 1
        ? 0
        : results.value.length - 1
      : current.value + step
  if (index < 0 || index >= results.value.length) query.value?.focus()
  else focusRow(index)
}
function clear() {
  reset()
  query.value?.focus()
}
function close() {
  reset()
  emit('close')
}
</script>

<template>
  <section class="carbon-find" role="search" aria-label="Find in sky" @keydown.stop="browse">
    <div class="find-top">
      <button
        class="carbon-icon"
        type="button"
        :aria-label="preview ? 'Back to results' : backLabel"
        :title="preview ? 'Back to results' : backLabel"
        @click="dismiss"
      >
        <ArrowLeft aria-hidden="true" />
      </button>
      <div class="search ui-focus">
        <Search :size="17" aria-hidden="true" />
        <input
          ref="query"
          type="search"
          aria-label="Search sky"
          v-model="nav.query"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder="Objects, places and controls"
          :aria-describedby="nav.results.length ? 'finder-hint' : undefined"
          aria-controls="sky-results"
        />
        <button
          v-if="nav.query"
          class="carbon-icon"
          type="button"
          aria-label="Clear search"
          @click="clear"
        >
          <X :size="15" aria-hidden="true" />
        </button>
      </div>
      <button class="carbon-icon" type="button" aria-label="Close Find in sky" @click="close">
        <X aria-hidden="true" />
      </button>
    </div>
    <div v-if="nav.results.length" id="finder-hint">
      Select for details <span><LocateFixed :size="14" aria-hidden="true" /> Center</span>
      <span><Scan :size="14" aria-hidden="true" /> Frame</span>
    </div>
    <div ref="matches" id="sky-results" aria-label="Sky results" role="region" tabindex="-1">
      <button
        v-if="placesState === 'failed'"
        class="carbon-button"
        type="button"
        @click="emit('control', 'location')"
      >
        Place index unavailable · Enter coordinates
      </button>
      <p v-if="!results.length" role="status" class="empty">
        {{
          placesState === 'pending' || opportunities.pending.value
            ? 'Searching…'
            : opportunities.failed.value
              ? 'Sky suggestions unavailable. Try Explore again.'
              : 'No matches. Try a star, HIP number, comet, place, control or example.'
        }}
      </p>
      <template v-else>
        <div v-if="!nav.query.trim()" class="region">Looking toward {{ nav.centerRegion }}</div>
        <div v-else class="ui-sr-only" role="status">
          {{ results.length }} {{ results.length === 1 ? 'match' : 'matches' }}
        </div>
        <template v-for="(result, i) in results" :key="result.key">
          <h3 v-if="result.group !== results[i - 1]?.group">{{ result.group }}</h3>
          <div class="result" @focusin="activeKey = result.key">
            <button
              type="button"
              data-option
              class="select-object"
              :aria-label="result.name"
              :aria-describedby="'sky-result-' + i"
              :aria-expanded="result.kind === 'visit' ? preview === result.example : undefined"
              :tabindex="current === i ? 0 : -1"
              @click="choose(result)"
            >
              <SlidersHorizontal
                v-if="result.kind === 'control' || result.kind === 'setup'"
                :size="17"
                aria-hidden="true"
              />
              <MapPin v-if="result.kind === 'place'" :size="16" aria-hidden="true" />
              <Diamond v-if="result.kind === 'meteor'" :size="16" aria-hidden="true" />
              <Compass
                v-if="result.kind === 'visit' || result.kind === 'opportunity'"
                :size="17"
                aria-hidden="true"
              />
              <span class="name"
                >{{ result.name }}
                <small class="subtitle" :id="'sky-result-' + i">
                  <span v-if="result.kind === 'visit'">{{ result.hint ?? 'Temporary visit' }}</span>
                  <span v-else>{{ result.subtitle }}</span>
                  <span v-if="result.kind === 'object'" class="status">{{
                    position(result.target)
                  }}</span>
                </small>
              </span>
              <ChevronRight :size="15" aria-hidden="true" />
            </button>
            <button
              v-if="
                result.kind === 'control' &&
                result.destination === 'aurora' &&
                aurora.config.enabled &&
                aurora.target
              "
              type="button"
              aria-label="Find aurora"
              title="Aim camera at the aurora"
              class="carbon-icon aim"
              :tabindex="current === i ? 0 : -1"
              @click="emit('aimAurora')"
            >
              <LocateFixed aria-hidden="true" />
            </button>
            <button
              v-if="result.kind === 'object' && (result.target.canFrame || result.target.canCenter)"
              class="carbon-icon aim"
              type="button"
              :aria-label="objectAction(result.target)"
              :title="objectAction(result.target)"
              :tabindex="current === i ? 0 : -1"
              @click="choose(result, true)"
            >
              <Scan v-if="result.target.canFrame" aria-hidden="true" /><LocateFixed
                v-else
                aria-hidden="true"
              />
            </button>
          </div>
          <div v-if="result.kind === 'visit' && preview === result.example" class="offer">
            <p>{{ result.subtitle }}</p>
            <button
              type="button"
              class="visit carbon-primary"
              @click="emit('visit', result.example)"
            >
              Visit example
            </button>
          </div>
        </template>
      </template>
    </div>
  </section>
</template>
<style scoped>
.carbon-find {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
  width: 100%;
  color: var(--carbon-text);
  max-height: 100%;
}
.find-top,
.search,
.result,
.select-object,
.subtitle,
#finder-hint {
  display: flex;
  align-items: center;
}
.find-top {
  border-bottom: 1px solid var(--carbon-line);
  padding: 7px;
  gap: 4px;
  flex: none;
}
.search {
  min-width: 0;
  flex: 1;
  background: var(--carbon-field);
  border: 1px solid var(--carbon-edge);
  border-radius: var(--carbon-control);
  padding: 0 0 0 9px;
  gap: 7px;
}
.search input {
  font: inherit;
  color: inherit;
  min-width: 0;
  width: 100%;
  min-height: var(--carbon-row);
  padding: 0;
  background: none;
  border: 0;
  outline: none;
  box-shadow: none;
}
.search input::-webkit-search-cancel-button {
  display: none;
}
.search input::placeholder {
  color: inherit;
  opacity: 0.8;
}
#finder-hint {
  flex-wrap: wrap;
  color: var(--carbon-soft);
  font-size: 13px;
  padding: 8px 16px;
  gap: 6px 14px;
}
#finder-hint svg {
  vertical-align: -2px;
}
#sky-results {
  overflow: auto;
  min-height: 0;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  scroll-padding-block: 7px;
  padding: 0 8px 8px;
  flex: auto;
}
h3,
.region {
  font-size: 13px;
  font-weight: 550;
  margin: 0;
  padding: 9px 9px 6px;
  color: var(--carbon-soft);
}
h3 {
  border-top: 1px solid var(--carbon-line);
  margin-top: 6px;
}
.region {
  font-weight: 400;
  padding-block: 3px;
}
.select-object {
  justify-content: space-between;
  flex: 1;
  min-height: var(--carbon-row);
  padding: 7px 9px;
  gap: 10px;
  border-radius: var(--carbon-control);
  text-align: left;
  overflow-wrap: anywhere;
  line-height: 1.4;
}
.select-object:hover,
.aim:hover {
  background: var(--carbon-hover);
}
.name {
  flex: 1;
  font-size: 14px;
  font-weight: 520;
}
.subtitle {
  justify-content: space-between;
  font-size: 13px;
  color: var(--carbon-soft);
  font-weight: 400;
  gap: 0 6px;
  flex-wrap: wrap;
}
.status {
  font-variant-numeric: tabular-nums;
}
.select-object:focus-visible .subtitle {
  color: inherit;
}
.aim {
  background: var(--carbon-field);
  margin-inline: 3px;
}
.offer,
.empty {
  margin: 7px;
  padding: 12px;
  background: var(--carbon-field);
  border-radius: var(--carbon-control);
}
.offer button {
  margin-top: 8px;
}
@media (pointer: coarse) {
  .search input {
    font-size: 16px;
  }
}
[data-short-keyboard] .find-top {
  padding-block: 2px;
}
[data-short-keyboard] #finder-hint {
  display: none;
}
[data-short-keyboard] h3 {
  padding-block: 2px;
  margin-top: 0;
}
@media (max-height: 480px) {
  #finder-hint {
    display: none;
  }
}
</style>
