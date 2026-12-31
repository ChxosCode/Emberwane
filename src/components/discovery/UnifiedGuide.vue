<script setup lang="ts">
import {
  defineAsyncComponent,
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Clock3,
  Compass,
  Earth,
  GalleryHorizontalEnd,
  MapPin,
  Moon,
  MoonStar,
  Orbit,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Sunrise,
  Sunset,
  X,
} from '@lucide/vue'
import { civil, displayDate } from '../../exploration/civil'
import { observingNight } from '../../opportunities/calendar'
import { useGuide } from '../../opportunities/guide'
import type { Family, Horizon, Opportunity } from '../../opportunities/types'
import { clock, day, photo, shortTitle, worldStack } from './presentation'
import GuideGallery from './GuideGallery.vue'
import GuideOpening from './GuideOpening.vue'

const emit = defineEmits<{ examples: [] }>()
const g = useGuide()
const LunarGuide = defineAsyncComponent(() => import('./LunarGuide.vue'))
const lunarPanel = useTemplateRef<{ back: () => boolean }>('lunarPanel')
const lunarButton = useTemplateRef('lunarButton')
const local = computed(() => g.horizon === 'night')
const world = computed(() => g.horizon === 'world')
const photos = computed(() => g.mode === 'photos')
const feature = computed(() => g.info ?? (local.value ? g.pick : null))
const others = computed(() =>
  g.items
    .filter((item) => item.id !== g.pick?.id)
    .map(g.openingFor)
    .sort((a, b) => a.utcMs - b.utcMs),
)
const body = useTemplateRef('body')
const heading = useTemplateRef('heading')
const scope = useTemplateRef('scope')
const toggle = useTemplateRef('toggle')
const shuffle = ref(false)
const periods: Record<Horizon, string> = {
  night: 'This night',
  year: 'Year ahead',
  world: 'Worldwide',
  recent: 'Recent 7 nights',
  upcoming: 'Upcoming 30 nights',
  highlights: 'Highlights',
}
const primary = ['night', 'year', 'world'] as const
const secondary = ['recent', 'upcoming', 'highlights'] as const
const symbols: Record<Family, typeof Moon> = {
  'lunar-eclipse': MoonStar,
  'moon-planet': MoonStar,
  planets: Orbit,
  dark: Moon,
  'milky-way': Sparkles,
  meteors: Sparkles,
  comets: Orbit,
  twilight: Sunrise,
  moonlight: Moon,
  geography: Earth,
  stars: Star,
}
const night = computed(() => observingNight(g.utcMs, g.place.zone))
const nightLabel = computed(() => {
  const { zone } = g.place
  const span = night.value
  const start = civil(span.startUtcMs, zone),
    end = civil(span.endUtcMs - 1, zone)
  const labels = displayDate(start.date).split(' ')
  const first =
    start.date.slice(0, 7) === end.date.slice(0, 7) ? labels[0] : displayDate(start.date)
  const dates = (start.date === end.date ? '' : first + '–') + displayDate(end.date)
  return (
    dates +
    ' · ' +
    (start.offsetMs === end.offsetMs ? start.short : start.short + ' / ' + end.short)
  )
})
function newDay(index: number, item: Opportunity) {
  const previous = others.value[index - 1]
  return previous
    ? day(previous) !== day(item)
    : civil(item.utcMs, item.place.zone).date !== night.value.date
}
function active(item: Opportunity) {
  return g.current?.id === item.id && g.current.utcMs === item.utcMs
}
function preview(item: Opportunity) {
  if (item.eclipse) return g.eclipses(item)
  g.preview(g.items.find((x) => x.id === item.id) ?? item)
  void nextTick(() => {
    if (body.value) body.value.scrollTop = 0
    body.value?.querySelector<HTMLButtonElement>('.open-stop')?.focus({ preventScroll: true })
  })
}
function group(horizon: Horizon) {
  if (horizon === g.horizon) return
  g.group(horizon)
  void nextTick(() => heading.value?.focus({ preventScroll: true }))
}
function about(item: Opportunity) {
  if (item.eclipse) return g.eclipses(item)
  g.details(g.items.find((x) => x.id === item.id) ?? item)
  void nextTick(() => {
    if (body.value) body.value.scrollTop = 0
    heading.value?.focus({ preventScroll: true })
  })
}
function back() {
  if (g.lunar) {
    if (!lunarPanel.value?.back()) {
      const examples = g.lunar.example
      g.backFromEclipses()
      if (examples) {
        emit('examples')
        return true
      }
      void nextTick(() => (lunarButton.value ?? heading.value)?.focus({ preventScroll: true }))
    }
    return true
  }
  if (shuffle.value) {
    shuffle.value = false
    toggle.value?.focus()
    return true
  }
  const id = g.info?.id
  if (!id) return false
  g.details(null)
  void nextTick(() => {
    const trigger = Array.from(
      body.value?.querySelectorAll<HTMLButtonElement>('[data-about]') ?? [],
    ).find((button) => button.dataset.about === id)
    ;(trigger ?? heading.value)?.focus({ preventScroll: true })
  })
  return true
}
defineExpose({ back })
function surprise() {
  shuffle.value = false
  g.surprise()
}
function limit(localOnly: boolean) {
  g.localOnly = localOnly
  back()
}
watch(shuffle, (open, _, cleanup) => {
  if (!open) return
  const dismiss = (e: Event) => {
    if (e.target instanceof Node && !scope.value?.contains(e.target)) shuffle.value = false
  }
  document.addEventListener('pointerdown', dismiss, true)
  document.addEventListener('focusin', dismiss, true)
  cleanup(() => {
    document.removeEventListener('pointerdown', dismiss, true)
    document.removeEventListener('focusin', dismiss, true)
  })
})
// Remember the list separately from its details and loading states. Record
// before Vue changes the content height and restore after the new list mounts.
const page = computed(() =>
  g.lunar || g.info || g.busy || g.surprising || g.error ? '' : g.horizon + '/' + g.mode,
)
function remember(key: string) {
  if (key && body.value) g.saveScroll(key, body.value.scrollTop)
}
function restore() {
  if (body.value) body.value.scrollTop = page.value ? g.scroll(page.value) : 0
}
watch(page, (_, prev) => remember(prev))
watch(page, restore, { flush: 'post' })
onBeforeUnmount(() => remember(page.value))
onMounted(restore)
</script>

<template>
  <LunarGuide v-if="g.lunar" ref="lunarPanel" @back="back" />
  <div v-else class="unified-guide cw-fill" :class="{ wide: !local && photos && !g.info }">
    <div class="cw-head">
      <button
        v-if="g.info || !local"
        type="button"
        class="carbon-icon"
        :aria-label="g.info ? 'Back to guide' : 'Back to this night'"
        @click="back() || group('night')"
      >
        <ArrowLeft aria-hidden="true" />
      </button>
      <Compass v-else aria-hidden="true" :size="16" />
      <h2 ref="heading" tabindex="-1">
        {{ g.info ? 'About this view' : local ? 'Explore' : 'Browse skies' }}
      </h2>
      <div v-if="!g.info" ref="scope" class="scope">
        <button
          type="button"
          class="carbon-button surprise"
          :disabled="g.surprising"
          :aria-description="g.localOnly ? g.place.name + ' only' : 'Anywhere'"
          @click="surprise"
        >
          <Shuffle aria-hidden="true" /> Surprise me
        </button>
        <button
          ref="toggle"
          type="button"
          class="carbon-button caret"
          aria-label="Surprise locations"
          :aria-expanded="shuffle"
          @click="shuffle = !shuffle"
        >
          <ChevronDown aria-hidden="true" />
        </button>
        <div v-if="shuffle" class="locations" role="group" aria-label="Surprise me">
          <button
            type="button"
            class="carbon-button"
            :aria-pressed="!g.localOnly"
            @click="limit(false)"
          >
            <Earth aria-hidden="true" /> Anywhere <Check v-if="!g.localOnly" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="carbon-button"
            :aria-pressed="g.localOnly"
            @click="limit(true)"
          >
            <MapPin aria-hidden="true" /> {{ g.place.name }} only
            <Check v-if="g.localOnly" aria-hidden="true" />
          </button>
        </div>
      </div>
      <button
        type="button"
        class="carbon-icon"
        autofocus
        aria-label="Close Explore"
        @click="g.close()"
      >
        <X aria-hidden="true" />
      </button>
    </div>
    <div v-if="!local && !g.info" class="horizons" role="group" aria-label="Browse skies">
      <button
        v-for="key in primary"
        :key="key"
        type="button"
        class="carbon-button"
        :aria-pressed="g.horizon === key"
        @click="group(key)"
      >
        {{ periods[key] }}
      </button>
    </div>
    <div class="cw-body" ref="body" :aria-busy="g.busy || g.surprising">
      <div v-if="g.current && !g.info" class="visit">
        <span>{{ g.current.title }} · {{ day(g.current, true) }}</span>
        <button type="button" class="carbon-button" @click="g.leave()">
          <RotateCcw aria-hidden="true" />Leave visit
        </button>
      </div>
      <p v-if="g.busy || g.surprising" role="status">
        {{ g.surprising ? 'Finding a surprise…' : 'Finding observing opportunities…' }}
      </p>
      <div v-else-if="g.error" class="issue">
        <p role="alert">{{ g.error }}</p>
        <button type="button" class="carbon-button" @click="g.retry()">
          <RotateCcw aria-hidden="true" />Retry
        </button>
      </div>
      <template v-else>
        <div v-if="local && !g.info" class="place">
          <strong><MapPin aria-hidden="true" :size="16" />{{ g.place.name }}</strong>
          <span>{{ nightLabel }}</span>
        </div>
        <GuideOpening v-if="feature" :item="feature" :details="!!g.info" @about="about" />
        <template v-if="!g.info">
          <div v-if="!g.items.length">
            <p role="status">
              No suitable view found
              {{ world ? 'at these destinations' : 'for ' + g.place.name + ' in this period' }}.
            </p>
            <button class="carbon-button" type="button" @click="group(world ? 'year' : 'world')">
              {{ world ? 'Try the year ahead' : 'Browse worldwide' }}
              <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
          <template v-else-if="!local || others.length">
            <div class="compare" :class="{ separated: local }">
              <strong v-if="local">Other moments</strong>
              <strong v-else-if="world"
                ><Earth :size="16" aria-hidden="true" />{{ g.items.length }}
                {{ g.items.length === 1 ? 'visit' : 'visits' }}</strong
              >
              <strong v-else><MapPin :size="16" aria-hidden="true" />{{ g.place.name }}</strong>
              <div role="group" aria-label="Compare opportunities" class="modes">
                <button
                  class="carbon-button"
                  type="button"
                  :aria-pressed="!photos"
                  @click="g.mode = 'time'"
                >
                  <Clock3 aria-hidden="true" />{{ local ? 'Times' : 'Dates' }}
                </button>
                <button
                  class="carbon-button"
                  type="button"
                  :aria-pressed="photos"
                  @click="g.mode = 'photos'"
                >
                  <GalleryHorizontalEnd aria-hidden="true" />Photos
                </button>
              </div>
            </div>
            <GuideGallery v-if="!local" @about="about" />
            <p v-else class="preview-key">
              {{ photos ? 'Choose a photo to preview' : 'Choose a title to preview' }}
              <span v-if="!photos"
                ><ArrowUpRight :size="15" aria-hidden="true" />Visit directly</span
              >
            </p>
            <div v-if="local && photos" class="other-photos" :class="{ four: others.length === 4 }">
              <button
                v-for="item in others"
                :key="item.id"
                type="button"
                class="carbon-button"
                :aria-label="'Preview ' + item.title + ' · ' + day(item) + ' · ' + clock(item)"
                :aria-description="item.warnings.join(' ') || undefined"
                @click="preview(item)"
              >
                <img :src="photo(item)" alt="" loading="lazy" />
                <strong>{{ shortTitle(item) }}</strong>
                <small
                  >{{ clock(item) }} <span>{{ day(item) }}</span></small
                >
                <small v-if="item.visibility !== 'clear'" class="warning">{{
                  item.visibility
                }}</small>
              </button>
            </div>
            <template v-else-if="local">
              <template v-for="(item, i) in others" :key="item.id">
                <div v-if="newDay(i, item)" class="midnight">
                  {{ day(item) }}
                </div>
                <div class="moment">
                  <button
                    class="carbon-button pick"
                    type="button"
                    :aria-label="'Preview ' + item.title + ' · ' + day(item) + ' · ' + clock(item)"
                    :aria-description="item.warnings.join(' ') || undefined"
                    :title="'Preview ' + item.title"
                    @click="preview(item)"
                  >
                    <time>{{ clock(item) }}</time>
                    <component
                      :is="item.key === 'dusk' ? Sunset : symbols[item.family]"
                      aria-hidden="true"
                    />
                    <span
                      >{{ item.title
                      }}<small v-if="item.visibility !== 'clear'" class="warning">
                        · {{ item.visibility }}</small
                      ></span
                    >
                  </button>
                  <button
                    class="carbon-icon"
                    type="button"
                    :aria-label="
                      (active(item) ? 'Resume ' : item.eclipse ? 'Preview ' : 'Visit ') + item.title
                    "
                    :aria-description="[day(item), clock(item), ...item.warnings].join(' · ')"
                    :title="(active(item) ? 'Resume ' : 'Visit ') + item.title"
                    @click="
                      active(item) ? g.close() : item.eclipse ? g.eclipses(item) : g.visit(item)
                    "
                  >
                    <component :is="active(item) ? ArrowLeft : ArrowUpRight" aria-hidden="true" />
                  </button>
                </div>
              </template>
            </template>
          </template>
        </template>
      </template>
    </div>
    <div v-if="!g.info" class="doors" role="group" aria-label="Look further">
      <template v-if="local">
        <button
          ref="lunarButton"
          type="button"
          aria-label="Lunar eclipses"
          class="carbon-button eclipses"
          @click="g.eclipses()"
        >
          <MoonStar :size="15" aria-hidden="true" />Eclipses
        </button>
        <button type="button" class="carbon-button" @click="group('year')">
          <CalendarDays aria-hidden="true" />Year ahead
        </button>
        <button
          type="button"
          class="carbon-button examples"
          aria-label="Guided examples"
          @click="emit('examples')"
        >
          <Clapperboard aria-hidden="true" />Examples
        </button>
        <button type="button" class="carbon-button" @click="group('world')">
          <span class="stack"><img v-for="src in worldStack" :key="src" :src="src" alt="" /></span
          >Worldwide <ChevronRight aria-hidden="true" />
        </button>
      </template>
      <template v-else>
        <button
          v-for="key in secondary"
          :key="key"
          type="button"
          class="carbon-button"
          :aria-pressed="g.horizon === key"
          @click="group(key)"
        >
          {{ periods[key] }}
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped src="./unified-guide.css"></style>
