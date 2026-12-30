<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { Check, MapPin, Search } from '@lucide/vue'
import { civil, displayDate, inRange, resolveWall, type WallResolution } from '../exploration/civil'
import {
  destinations,
  matchesCurated,
  searchPlaces,
  type Destination,
  type Travel,
} from '../exploration/places'
import TravelChoice from './TravelChoice.vue'

const props = defineProps<
  Travel & {
    initial?: Destination | undefined
    query?: string | undefined
    error?: string | undefined
    busy?: boolean | undefined
  }
>()
const emit = defineEmits<{ preview: [target: Travel]; keep: [target: Travel]; cancel: [] }>()
const dialog = useTemplateRef('dialog')
const results = useTemplateRef('results')
const touch = window.matchMedia('(pointer: coarse)').matches
const highlighted = ref(0)
const { site, place, utcMs } = props
const origin = civil(utcMs, place.zone)
const fraction = utcMs - Math.floor(utcMs / 1000) * 1000
const sameLocal = ref(false)
const selected = shallowRef<Destination>(props.initial ?? { site, place, region: '' })
const coordinates = reactive({ ...selected.value.site })
const zone = ref(selected.value.place.zone)
const zoneList = computed(() =>
  Array.from(new Set(['UTC', zone.value, ...Intl.supportedValuesOf('timeZone')])).sort(),
)
const fields = [
  { field: 'latitudeDeg', label: 'Latitude (°)', min: -90, max: 90 },
  { field: 'longitudeDeg', label: 'Longitude (°)', min: -180, max: 180 },
  { field: 'elevationM', label: 'Elevation (m)', min: -500, max: 10000 },
] as const
const invalid = computed(() =>
  fields.find(({ field, min, max }) => {
    const value = coordinates[field]
    return !Number.isFinite(value) || value < min || value > max
  }),
)
const manual = computed(
  () =>
    coordinates.latitudeDeg !== selected.value.site.latitudeDeg ||
    coordinates.longitudeDeg !== selected.value.site.longitudeDeg,
)
const name = computed(() => (manual.value ? 'Custom site' : selected.value.place.name))
const choice = ref<number | null>(null)
const resolution = computed<WallResolution>(() =>
  sameLocal.value && zone.value !== place.zone
    ? resolveWall(origin.date, origin.clock, zone.value)
    : { kind: 'valid', instants: [Math.floor(utcMs / 1000) * 1000] },
)
const target = computed(() => {
  if (invalid.value) return null
  const result = resolution.value
  if (result.kind === 'valid' && result.instants.length === 1) return result.instants[0]! + fraction
  if (choice.value === null) return null
  if (result.kind === 'gap') return choice.value
  return result.kind === 'valid' && result.instants.includes(choice.value)
    ? choice.value + fraction
    : null
})
const travel = computed<Travel | null>(() =>
  target.value !== null && inRange(target.value)
    ? {
        site: { ...coordinates },
        place: { name: name.value, zone: zone.value },
        utcMs: target.value,
      }
    : null,
)
const destinationTime = computed(() =>
  travel.value ? civil(travel.value.utcMs, zone.value) : null,
)
const query = ref(props.query ?? '')
const hits = shallowRef<Destination[]>(destinations)
const pending = ref(false)
const failed = ref(false)
const attempt = ref(0)

watch(
  [query, attempt],
  ([value], _, onCleanup) => {
    const text = value.trim()
    failed.value = false
    hits.value = text ? matchesCurated(text) : destinations
    pending.value = !!text
    if (!text) return
    let current = true
    const timer = setTimeout(async () => {
      try {
        const rows = await searchPlaces(text, 24)
        if (current) hits.value = rows
      } catch {
        if (current) failed.value = true
      } finally {
        if (current) pending.value = false
      }
    }, 125)
    onCleanup(() => {
      current = false
      clearTimeout(timer)
    })
  },
  { immediate: true },
)
watch(hits, () => {
  highlighted.value = 0
  if (results.value) results.value.scrollTop = 0
})

function focusResult(index: number) {
  results.value?.querySelectorAll<HTMLButtonElement>('.city')[index]?.focus()
}
function choose(item: Destination) {
  selected.value = item
  Object.assign(coordinates, item.site)
  zone.value = item.place.zone
}
function chooseQuery() {
  if (hits.value[0]) choose(hits.value[0])
}
function display(time: ReturnType<typeof civil>) {
  return displayDate(time.date) + ' · ' + time.clock + ' ' + time.short
}
function selectedSite(item: Destination) {
  return (
    !manual.value &&
    item.site.latitudeDeg === coordinates.latitudeDeg &&
    item.site.longitudeDeg === coordinates.longitudeDeg
  )
}
function revealFields(event: Event) {
  const details = event.target as HTMLDetailsElement
  if (details.open) void nextTick(() => details.scrollIntoView({ block: 'nearest' }))
}

watch(
  [zone, sameLocal],
  () => {
    choice.value = null
  },
  { flush: 'sync' },
)
watch(travel, (value) => {
  if (value) emit('preview', value)
})
onMounted(() => {
  dialog.value?.showModal()
  if (props.initial && travel.value) emit('preview', travel.value)
})
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog"
    class="travel location carbon-surface"
    aria-labelledby="location-title"
    @cancel.prevent="emit('cancel')"
    @click.self="emit('cancel')"
  >
    <div class="body">
      <div class="row top">
        <MapPin :size="17" aria-hidden="true" />
        <h2 id="location-title" tabindex="-1" :autofocus="touch">Location</h2>
        <small>Preview</small>
      </div>
      <div>
        <label class="row search">
          <Search :size="17" aria-hidden="true" />
          <input
            v-model="query"
            type="search"
            aria-label="Search places"
            placeholder="Search places"
            autocomplete="off"
            maxlength="120"
            @keydown.enter.prevent="chooseQuery"
            @keydown.down.prevent="focusResult(0)"
          />
        </label>
        <div
          ref="results"
          class="cities"
          role="group"
          :aria-label="query.trim() ? 'Matching places' : 'Suggested places'"
        >
          <button
            v-for="(item, index) in hits"
            :key="item.place.name + item.site.latitudeDeg + ',' + item.site.longitudeDeg"
            class="city"
            :aria-pressed="selectedSite(item)"
            :tabindex="highlighted === index ? 0 : -1"
            @keydown.down.prevent="focusResult(index + 1)"
            @keydown.up.prevent="focusResult(index - 1)"
            @focus="highlighted = index"
            @click="choose(item)"
          >
            <span
              >{{ item.place.name }}<small>{{ item.region }}</small></span
            >
            <small>{{
              sameLocal ? origin.clock.slice(0, 5) : civil(utcMs, item.place.zone).clock.slice(0, 5)
            }}</small>
            <Check v-if="selectedSite(item)" aria-hidden="true" :size="16" />
          </button>
          <small role="status" v-if="pending">Loading places…</small>
          <div v-else-if="failed" class="row" role="alert">
            <small>City search unavailable. Suggested places and coordinates still work.</small>
            <button class="carbon-button action" @click="attempt++">Retry</button>
          </div>
          <small role="status" v-else-if="!hits.length"
            >No matching city. Try another spelling or enter coordinates.</small
          >
        </div>
      </div>
      <div class="group">
        <h3>When I move</h3>
        <div class="segments" role="group" aria-label="When I move">
          <button :aria-pressed="!sameLocal" @click="sameLocal = false">Same moment</button>
          <button :aria-pressed="sameLocal" @click="sameLocal = true">Same local time</button>
        </div>
        <div class="trip">
          <span>{{ place.name }}</span><span>{{ display(origin) }}</span>
          <strong>{{ name }}</strong><strong>{{
            destinationTime ? display(destinationTime) : 'Time unavailable'
          }}</strong>
        </div>
        <small>{{
          sameLocal
            ? 'Keep the local clock and adjust the UTC instant.'
            : 'Keep the UTC instant and adjust the local clock.'
        }}</small>
        <TravelChoice
          :resolution="resolution"
          :zone="zone"
          :choice="choice"
          @select="choice = $event"
        />
        <p v-if="selected.unknownZone && zone === 'UTC'" class="error">
          Local zone unavailable. Using UTC.
        </p>
      </div>
      <details class="group" @toggle="revealFields">
        <summary>
          Coordinates &amp; elevation <small>{{ destinationTime?.offset ?? zone }}</small>
        </summary>
        <div class="coordinates">
          <label v-for="item in fields" :key="item.field">
            {{ item.label }}
            <input
              v-model.number="coordinates[item.field]"
              type="number"
              :min="item.min"
              :max="item.max"
              step="any"
              required
              :aria-invalid="invalid?.field === item.field"
              aria-describedby="location-error"
            />
          </label>
        </div>
        <label class="row zone"
          >Time zone
          <select v-model="zone">
            <option v-for="id in zoneList" :key="id" :value="id">
              {{ id.replaceAll('_', ' ') }}
            </option>
          </select>
        </label>
        <small
          >Manual coordinates keep the selected time zone. Choose UTC if unsure. City elevations are
          approximate.</small
        >
      </details>
      <div id="location-error" role="alert" class="error">
        <span v-if="invalid"
          >{{ invalid.label }} must be between {{ invalid.min }} and {{ invalid.max }}.</span
        >
        <span v-else-if="target !== null && !inRange(target)"
          >Choose a time within 1900–2100 UTC.</span
        >
        <span v-else-if="error">{{ error }}</span>
      </div>
      <div class="commit">
        <small
          >Places by
          <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer"
            >GeoNames</a
          ></small
        >
        <div class="row">
          <button class="carbon-button action" @click="emit('cancel')">Cancel</button>
          <button
            class="carbon-primary"
            :disabled="!travel || busy"
            @click="travel && emit('keep', travel)"
          >
            <Check aria-hidden="true" /> {{ busy ? 'Preparing…' : 'Keep location' }}
          </button>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped src="../exploration/travel.css"></style>
<style scoped>
.location {
  margin: min(20px, 3dvh) auto auto max(102px, env(safe-area-inset-left));
  width: 376px;
  max-height: calc(var(--available-height) - min(40px, 6dvh));
}
.location .body {
  grid-template-columns: minmax(0, 1fr);
}
.top small {
  margin-left: auto;
}
.location .search {
  position: relative;
  display: block;
}
.search svg {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}
.location .search input {
  padding-left: 34px;
  width: 100%;
}
.search input::placeholder {
  color: var(--carbon-soft);
}
.search:has(input:focus-visible) svg,
.search input:focus-visible::placeholder {
  color: var(--carbon-focus-text);
}
.cities {
  display: flex;
  flex-direction: column;
  overflow: auto;
  height: clamp(110px, 23dvh, 234px);
  margin-top: 6px;
  scrollbar-width: thin;
}
.cities > small {
  padding: 6px;
}
.city {
  display: grid;
  grid-template-columns: 1fr auto 16px;
  justify-items: start;
  gap: 8px;
  text-align: left;
  min-height: 48px;
  flex: none;
  padding: 6px 8px;
  font-size: 14px;
  font-weight: 500;
  border-radius: 3px;
  overflow-wrap: anywhere;
}
.city small {
  display: block;
}
.city > small {
  font-family: var(--carbon-mono);
}
.city:hover {
  background: var(--carbon-hover);
}
.city[aria-pressed='true'] {
  background: var(--carbon-selected);
  --state-mark: none;
}
.city:focus-visible > span small {
  color: inherit;
}
.group {
  border-top: 1px solid var(--carbon-line);
  padding-top: 10px;
}
h3 {
  margin: 0 0 6px;
  font: 500 12px var(--carbon-sans);
  color: var(--carbon-soft);
}
.trip {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 6px;
  margin: 11px 0 4px;
  font-size: 13px;
  overflow-wrap: anywhere;
  color: var(--carbon-soft);
}
.trip strong {
  color: var(--carbon-text);
  font-weight: 500;
}
.trip :nth-child(even) {
  text-align: right;
}
details {
  font-size: 13px;
}
summary {
  cursor: pointer;
  line-height: 28px;
}
summary small {
  float: right;
}
.coordinates {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 7px 0 8px;
}
.coordinates input {
  display: block;
  width: 100%;
  margin-top: 4px;
}
.location .zone select {
  flex: 1;
}
.zone {
  margin-bottom: 6px;
}
a {
  color: inherit;
}
.error:not(:has(> *)) {
  display: none;
}
.location .commit {
  position: sticky;
  bottom: -1px;
  background: var(--carbon-panel);
  padding-bottom: 10px;
  margin-bottom: -10px;
}
.location {
  scroll-padding-bottom: 65px;
}
@media (max-width: 620px) {
  .location {
    width: calc(100vw - 16px);
    margin: auto auto 8px;
    max-height: min(calc(var(--available-height) - 16px), 74dvh);
  }
  .city {
    min-height: 50px;
  }
  .cities {
    height: clamp(102px, 18dvh, 180px);
  }
  .coordinates {
    display: flex;
    flex-direction: column;
  }
  .coordinates label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .coordinates input {
    flex: 1;
  }
}
@media (max-height: 480px) {
  .location {
    width: min(350px, calc(100vw - 16px));
    margin: auto auto 8px 8px;
    max-height: calc(var(--available-height) - 16px);
  }
  .cities {
    height: 102px;
  }
}
:root[data-keyboard] .location {
  margin: auto auto 8px;
  max-height: calc(var(--available-height) - 12px);
}
:root[data-short-keyboard] .location .commit {
  position: static;
}
</style>
