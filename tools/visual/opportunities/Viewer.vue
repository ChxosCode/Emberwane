<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
} from 'vue'
import { Search, Shuffle } from '@lucide/vue'
import { civil, inRange, resolveWall } from '../../../src/exploration/civil'
import { landscapes, type LandscapeId } from '../../../src/landscapes/registry'
import { brightnessPresets } from '../../../src/observer/conditionPresets'
import { createTerrainLoader } from '../../../src/observer/horizon'
import {
  createDiscovery,
  observingSites,
  surprise,
  type DiscoveryResult,
  type Family,
  type Horizon,
  type Opportunity,
} from '../../../src/opportunities'
import {
  defaultClouds,
  resolveClouds,
  type CloudPreset,
} from '../../../src/simulation/clouds/config'
import {
  defaultConditions,
  observingConditions,
} from '../../../src/simulation/visibility/environment'
import Preview from './Preview.vue'
import { interval, openingLabel, stamp, type LocalSky } from './review'
import './viewer.css'

const periods: Record<Horizon, string> = {
  night: 'Selected night',
  recent: 'Recent 7 nights',
  upcoming: 'Upcoming 30 nights',
  year: 'Next 12 months',
  world: 'Around the world',
  highlights: 'Highlights',
}
const subjects: Record<Family, string> = {
  'lunar-eclipse': 'Lunar eclipses',
  'moon-planet': 'Moon and planets',
  planets: 'Planets',
  dark: 'Dark sky',
  'milky-way': 'Milky Way',
  meteors: 'Meteors',
  comets: 'Comets',
  twilight: 'Twilight',
  moonlight: 'Moonlight',
  geography: 'Geography',
  stars: 'Stars',
}
const demo = {
  site: observingSites.findIndex(({ place }) => place.name === 'Chicago'),
  date: '2026-05-18',
  time: '21:00',
  occurrence: 0,
  horizon: 'night' as Horizon,
  family: '' as Family | '',
  landscape: 'open-sky' as LandscapeId,
  skyMag: defaultConditions.skyMag,
  clouds: '' as CloudPreset | '',
}
const draft = reactive({ ...demo })
const submitted = ref('')
const settingsKey = computed(() => JSON.stringify(draft))
const location = computed(() => observingSites[draft.site]!)
const wall = computed(() => resolveWall(draft.date, draft.time, location.value.place.zone))
const utc = computed(() => {
  const time = wall.value
  if (time.kind === 'valid') return time.instants[draft.occurrence] ?? time.instants[0]
})
const narrow = ref(innerWidth < 700)
const viewport = computed(() =>
  narrow.value ? { width: 390, height: 844 } : { width: 1440, height: 900 },
)
const engine = createDiscovery()
const terrain = createTerrainLoader()
const review = shallowRef<{ result: DiscoveryResult; sky: LocalSky; site: string }>()
const selected = shallowRef<Opportunity>()
const recent = ref<string[]>([])
const another = computed(() => {
  const items = review.value?.result.items ?? []
  // A fixed seed makes a review sequence repeatable across devices.
  const history = selected.value ? [...recent.value, selected.value.id] : recent.value
  const next = surprise(items, { seed: 20260518, recent: history })
  return next?.id === selected.value?.id ? null : next
})
const preview = useTemplateRef('preview')
const pending = shallowRef<AbortController>()
const error = ref('')

async function search() {
  if (utc.value === undefined || !inRange(utc.value)) return
  pending.value?.abort()
  const request = new AbortController()
  pending.value = request
  error.value = ''
  const { site, place } = location.value
  const utcMs = utc.value
  const key = settingsKey.value
  const { family, horizon, landscape: landscapeId, skyMag, clouds } = draft
  try {
    const sky: LocalSky = {
      epochUtcMs: utcMs,
      conditions: { ...defaultConditions, skyMag },
      ...(clouds && { clouds: { ...defaultClouds(clouds), enabled: true } }),
    }
    const weather = resolveClouds(sky.clouds, utcMs, site.elevationM)
    const mask = horizon === 'world' ? null : await terrain.load(landscapeId, request.signal)
    request.signal.throwIfAborted()
    const result = await engine.search(
      {
        site,
        place,
        utcMs,
        horizon,
        landscapeId,
        terrain: mask,
        viewport: viewport.value,
        conditions: observingConditions(
          { conditions: sky.conditions, atmosphere: 2 },
          null,
          weather,
        ),
        ...(family && { family }),
      },
      request.signal,
    )
    request.signal.throwIfAborted()
    review.value = { result, sky, site: place.name }
    submitted.value = key
    selected.value = result.items[0]
  } catch (cause) {
    if (!request.signal.aborted)
      error.value = cause instanceof Error ? cause.message : 'Search failed. Try another night.'
  } finally {
    if (pending.value === request) pending.value = undefined
  }
}
function preset() {
  Object.assign(draft, demo)
  void search()
}
function visit(item: Opportunity) {
  engine.recordVisit(item)
  recent.value = [...recent.value.filter((id) => id !== item.id).slice(-15), item.id]
}
function choose(item: Opportunity) {
  selected.value = item
  visit(item)
  if (matchMedia('(max-width: 800px)').matches) preview.value?.scrollIntoView()
}
onMounted(search)
onBeforeUnmount(() => {
  pending.value?.abort()
  terrain.discard()
  engine.dispose()
})
</script>

<template>
  <main class="carbon-surface">
    <form @submit.prevent="search">
      <div class="line">
        <h1>Observing opportunities</h1>
        <button type="button" class="carbon-button" @click="preset">Chicago demo</button>
      </div>
      <fieldset :disabled="!!pending">
        <label
          >Site
          <select v-model="draft.site">
            <option v-for="(entry, index) in observingSites" :key="index" :value="index">
              {{ entry.place.name }}
            </option>
          </select>
        </label>
        <label
          >Horizon
          <select v-model="draft.horizon">
            <option v-for="(label, id) in periods" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
        <label
          >Local date<input
            v-model="draft.date"
            type="date"
            required
            min="1900-01-01"
            max="2100-12-31"
        /></label>
        <label>Local time<input v-model="draft.time" type="time" required /></label>
        <label class="full" v-if="wall.kind === 'valid' && wall.instants.length > 1">
          Repeated hour
          <select v-model="draft.occurrence">
            <option v-for="(at, index) in wall.instants" :key="at" :value="index">
              {{ civil(at, location.place.zone).offset }}
            </option>
          </select>
        </label>
        <p class="full caution" v-if="wall.kind === 'gap'" role="alert">
          That clock time is skipped in {{ location.place.zone }}.
        </p>
        <p class="full caution" v-else-if="utc === undefined || !inRange(utc)" role="alert">
          Choose a valid time in 1900–2100 UTC.
        </p>
        <p class="full" v-else>
          {{ location.place.zone }} · {{ civil(utc, location.place.zone).offset }}
        </p>
        <label
          >Family
          <select v-model="draft.family">
            <option value="">All</option>
            <option v-for="(label, id) in subjects" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
        <label
          >Landscape
          <select v-model="draft.landscape" :disabled="draft.horizon === 'world'">
            <option v-for="l in landscapes" :key="l.id" :value="l.id">{{ l.name }}</option>
          </select>
        </label>
        <label
          >Sky brightness
          <select v-model="draft.skyMag" :disabled="draft.horizon === 'world'">
            <option v-for="p in brightnessPresets" :key="p.name" :value="p.skyMag">
              {{ p.name }}
            </option>
          </select>
        </label>
        <label
          >Clouds
          <select v-model="draft.clouds" :disabled="draft.horizon === 'world'">
            <option value="">Off</option>
            <option value="scattered">Scattered</option>
            <option value="heavy">Heavy</option>
          </select>
        </label>
      </fieldset>
      <p v-if="draft.horizon === 'world'">
        Seasonal views use the selected year and natural light in Open Sky. The historical comets
        keep their own dates.
      </p>
      <p v-else-if="draft.horizon === 'highlights'">
        Selected historical and future encounters at this site. Local conditions apply.
      </p>
      <button v-if="pending" type="button" class="carbon-button" @click="pending.abort()">
        Cancel search
      </button>
      <button v-else class="carbon-primary" :disabled="utc === undefined || !inRange(utc)">
        <Search />Search
      </button>
      <p v-if="error" class="caution" role="alert">{{ error }}</p>
      <p v-if="review && !pending && submitted !== settingsKey" role="status">
        Showing the previous search. Search again to apply these settings.
      </p>
    </form>
    <section class="results" aria-label="Ranked opportunities">
      <p v-if="pending" role="status">Searching…</p>
      <template v-else-if="review">
        <div class="line">
          <p role="status">
            {{ review.result.items.length }}
            {{ review.result.items.length === 1 ? 'result' : 'results' }} ·
            {{ periods[review.result.horizon] }}
            <small v-if="review.result.horizon !== 'world'">{{ review.site }}</small>
          </p>
          <button v-if="another" class="carbon-button" @click="choose(another)">
            <Shuffle />Sample another
          </button>
        </div>
        <p v-if="!review.result.items.length">Try a different family, date or horizon.</p>
        <button
          v-for="(item, index) in review.result.items"
          :key="item.id"
          :aria-pressed="selected === item"
          @click="choose(item)"
        >
          <span>{{ index + 1 }}</span>
          <span>
            <strong>{{ item.title }}</strong>
            <small>{{
              item.endUtcMs > item.startUtcMs
                ? interval(item.startUtcMs, item.endUtcMs, item.place.zone)
                : stamp(item.utcMs, item.place.zone)
            }}</small>
            <small
              >{{ item.place.name }} · {{ item.kind }}
              <span v-if="item.original"> · Clearer at {{ openingLabel(item) }}</span>
              <span class="caution" v-else-if="item.visibility !== 'clear'">
                · {{ item.visibility }}
                {{ item.playback ? 'during replay' : 'at ' + openingLabel(item) }}</span
              >
            </small>
            <small>{{ item.cue }}</small>
          </span>
        </button>
      </template>
    </section>
    <section ref="preview" class="preview" aria-label="Sky preview">
      <p v-if="pending && selected" role="status">
        Previous opening · Searching for new opportunities…
      </p>
      <Preview
        v-if="selected && review"
        :suggestion="selected"
        :local="review.sky"
        :viewport="viewport"
        @visit="visit"
        v-model:narrow="narrow"
      />
      <p v-else-if="pending">Finding an opening…</p>
      <p v-else-if="review">No matching sky in this search.</p>
    </section>
  </main>
</template>
