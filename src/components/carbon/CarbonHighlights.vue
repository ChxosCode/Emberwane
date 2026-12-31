<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useSuggestions } from '../../opportunities/suggestions'
import { useGuide } from '../../opportunities/guide'
import { clock, day, photo } from '../discovery/presentation'
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Compass,
  Eye,
  Info,
  ListVideo,
  MapPin,
  Moon,
  Mountain,
  Orbit,
  Play,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Tags,
  Waves,
} from '@lucide/vue'
import { useAurora } from '../../observer/useAurora'
import { useCelestial } from '../../observer/useCelestial'
import { fieldNote, fieldPosition } from '../../observer/fieldGuide'
import type { FeaturedMeteor } from '../../observer/examples'
import type { SkyPage } from './skyRoutes'
import { magnitude } from '../../observer/measurements'
import showerArt from '../../assets/highlights/shower.jpg?no-inline'
import perseidArt from '../../assets/highlights/example-perseids.jpg?no-inline'
import auroraArt from '../../assets/highlights/aurora.jpg?no-inline'

const props = defineProps<{
  season: string | null
  fixedShower: string | null
  flights: boolean
  count: number
  clouds: string
  visible: boolean
  list: boolean
  featured: FeaturedMeteor | null
}>()
const emit = defineEmits<{
  open: [page: SkyPage, event: MouseEvent]
  replay: [meteor: FeaturedMeteor]
  activity: []
  explore: []
  identify: []
}>()
const nav = useCelestial()
const guide = useGuide()
const aurora = useAurora()
const folded = ref(false)
const focus = computed(() => nav.highlight)
const fieldIcon = computed(() => {
  switch (focus.value?.target.kind) {
    case 'sun':
      return Sun
    case 'moon':
      return Moon
    case 'planet':
      return Orbit
    case 'comet':
      return Sparkles
    default:
      return Star
  }
})
const index = computed(() => nav.subjects.findIndex((s) => s.target.id === focus.value?.target.id))
function toggleNote(id: string) {
  nav.fieldPick = id
  folded.value = !folded.value
}
function cycle(direction: number) {
  const list = nav.subjects
  const item = list[(index.value + direction + list.length) % list.length]
  if (item) nav.fieldPick = item.target.id
}
watch(
  () => (props.visible ? (props.list ? 'list' : 'highlights') : null),
  (page) => nav.setFieldGuide(page, () => emit('identify')),
  { immediate: true },
)
onBeforeUnmount(() => nav.setFieldGuide(null))

// A visit keeps its identity even if the visitor turns away from the subject.
// Show the actual field and controls independently underneath the visit.
const live = computed(() => {
  const item = guide.current
  if (item)
    return {
      title: item.title,
      subtitle: guide.disabledReason || item.place.name + ' · ' + day(item, true),
      image: photo(item),
      action: 'About',
      page: null,
    } as const
  if (props.featured && props.season && props.flights) {
    const august = props.featured.id === 'watchPerseids'
    const subtitle = folded.value
      ? Math.round(props.featured.endMs - props.featured.onsetMs) + ' ms crossing'
      : august
        ? 'A flash over Pegasus'
        : props.featured.id === 'moonlit'
          ? 'A flash below the Moon'
          : 'A flash near Polaris'
    return {
      title: props.season,
      subtitle,
      image: august ? perseidArt : showerArt,
      action: 'Replay',
      page: 'shower',
    } as const
  }
  if (aurora.config.enabled && aurora.target)
    return {
      title: 'Aurora',
      subtitle: aurora.config.placement.kind === 'oval' ? 'Auroral oval' : 'Creative placement',
      image: auroraArt,
      action: 'Adjust',
      page: 'aurora',
    } as const
  if (props.season && props.flights)
    return {
      title: props.season,
      subtitle: 'Shower in season',
      image: props.season === 'Perseids' ? perseidArt : showerArt,
      action: 'Activity',
      page: 'shower',
    } as const
  return null
})

const { matches, pending } = useSuggestions(() =>
  props.visible && !props.list && !guide.current ? '' : null,
)
const suggested = computed(() => matches.value[0])
const cometInView = computed(() => nav.subjects.some((s) => s.target.kind === 'comet'))
const hero = computed(() => {
  if (live.value) return live.value
  // A visible historical comet already has a live identification card.
  // Keep it ahead of a suggestion from a different time of night.
  if (cometInView.value) return null
  const item = suggested.value?.item
  if (!item) return null
  return {
    title: item.title,
    subtitle: day(item) + ' · ' + clock(item) + (item.visibility === 'limited' ? ' · Limited' : ''),
    image: photo(item),
    action: 'Preview',
    page: null,
  } as const
})
const meteorStatus = computed(() => {
  if (guide.current) return ''
  if (props.season) return props.flights ? '' : props.season + ' off'
  return props.fixedShower ? props.fixedShower + ' out of season' : 'Between supported showers'
})
function activate(event: MouseEvent) {
  switch (hero.value?.action) {
    case 'About':
      return guide.about()
    case 'Preview':
      if (suggested.value) guide.reveal(suggested.value.set, suggested.value.item)
      return
    case 'Replay':
      if (props.featured) emit('replay', props.featured)
      return
    case 'Activity':
      return emit('activity')
    case 'Adjust':
      return emit('open', 'aurora', event)
  }
}
const destinations = [
  { id: 'place', label: 'Observation', icon: MapPin },
  { id: 'shower', label: 'Meteors', icon: Orbit },
  { id: 'atmosphere', label: 'Environment', icon: Mountain },
  { id: 'aurora', label: 'Aurora', icon: Waves },
  { id: 'clouds', label: 'Clouds', icon: Cloud },
  { id: 'stars', label: 'Stars & planets', icon: Sparkles },
  { id: 'guides', label: 'Sky guides', icon: Compass },
] as const
</script>

<template>
  <section v-if="visible" aria-label="Highlights" class="guided" :class="{ compact: folded }">
    <template v-if="!list">
      <button
        v-if="hero && !hero.page"
        type="button"
        class="feature discovery carbon-button"
        :aria-label="hero.action + ' ' + hero.title"
        :aria-description="hero.subtitle"
        @click="activate"
      >
        <img :src="hero.image" alt="" decoding="async" />
        <span class="caption"
          ><strong>{{ hero.title }}</strong
          ><small>{{ hero.subtitle }}</small></span
        >
        <span class="carbon-primary">
          <Info v-if="hero.action === 'About'" aria-hidden="true" />
          <Eye v-else aria-hidden="true" />{{ hero.action }}
        </span>
      </button>
      <div v-else-if="hero?.page" class="feature">
        <button type="button" class="subject" @click="hero.page && emit('open', hero.page, $event)">
          <i class="picture" :class="{ streak: hero.action === 'Replay' }" aria-hidden="true"
            ><img :src="hero.image" alt="" decoding="async"
          /></i>
          <span
            ><strong>{{ hero.title }}</strong
            ><small>{{ hero.subtitle }}</small></span
          >
        </button>
        <button type="button" class="carbon-primary" @click="activate">
          <Play v-if="hero.action === 'Replay'" fill="currentColor" aria-hidden="true" />
          <ArrowUpRight v-else aria-hidden="true" />{{ hero.action }}
        </button>
      </div>
      <div v-else-if="pending && !cometInView" class="feature preparing" role="status">
        <Compass aria-hidden="true" /> Exploring this night…
      </div>
      <div v-if="focus" class="suggestion">
        <button
          type="button"
          class="carbon-button note"
          :aria-expanded="!folded"
          aria-controls="star-note"
          @click="toggleNote(focus.target.id)"
        >
          <component :is="fieldIcon" aria-hidden="true" /><span
            ><b>{{ focus.target.name }}</b>
            <small
              >{{ focus.target.constellation }} · {{ fieldPosition(focus.target.position!) }}</small
            ></span
          ><component :is="folded ? ChevronDown : ChevronUp" aria-hidden="true" />
        </button>
        <p id="star-note" v-show="!folded">{{ fieldNote(focus.target) }}</p>
        <div class="row">
          <button
            type="button"
            class="carbon-button identify"
            :aria-label="'Identify ' + focus.target.name"
            @click="nav.identifySubject(focus.target.id)"
          >
            <Info v-if="!folded" aria-hidden="true" />Identify
          </button>
          <template v-if="nav.subjects.length > 1">
            <button
              v-if="!folded"
              type="button"
              class="carbon-icon prev"
              aria-label="Previous subject"
              @click="cycle(-1)"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <small v-if="!folded">{{ index + 1 }} / {{ nav.subjects.length }}</small>
            <button type="button" class="carbon-icon" aria-label="Next subject" @click="cycle(1)">
              <ChevronRight aria-hidden="true" />
            </button>
          </template>
        </div>
      </div>
      <p v-else-if="!hero && !pending" class="empty">
        No clear objects in this view. Look around or choose Find to locate an object.
      </p>
      <button
        v-if="suggested && (live || cometInView) && suggested.item.title !== live?.title"
        class="carbon-button guide-pick"
        type="button"
        @click="guide.reveal(suggested.set, suggested.item)"
      >
        <Compass aria-hidden="true" /><span
          ><b>{{ suggested.item.title }}</b
          ><small
            >{{ day(suggested.item) }} · {{ clock(suggested.item) }} · Explore this night</small
          ></span
        >
        <ChevronRight aria-hidden="true" />
      </button>
      <button
        v-else-if="!hero && !pending"
        type="button"
        class="carbon-button guide-pick"
        @click="emit('explore')"
      >
        <Compass aria-hidden="true" /> Explore other skies
      </button>
      <div class="base">
        <button
          class="carbon-button"
          type="button"
          aria-label="Meteors"
          :aria-description="meteorStatus || undefined"
          @click="emit('open', 'shower', $event)"
        >
          <SlidersHorizontal aria-hidden="true" />
          <span
            >Meteors<small v-if="meteorStatus">{{ meteorStatus }}</small></span
          >
        </button>
        <button class="carbon-button" type="button" @click="emit('open', 'atmosphere', $event)">
          <Mountain aria-hidden="true" />Environment
        </button>
      </div>
    </template>
    <template v-else>
      <div class="options">
        <label
          >In view
          <select v-model="nav.order" aria-label="Order observing list">
            <option value="view">Highlights</option>
            <option value="brightness">Star brightness</option>
            <option value="altitude">Altitude</option>
          </select>
        </label>
        <button
          type="button"
          class="carbon-button"
          :aria-pressed="nav.guides.starNames"
          @click="nav.guides.starNames = !nav.guides.starNames"
        >
          <Tags aria-hidden="true" />Star names
        </button>
      </div>
      <div
        v-for="({ target, brightness }, number) in nav.subjects"
        :key="target.id"
        class="list-item"
      >
        <button
          type="button"
          :aria-pressed="number === index"
          :aria-label="'Highlight ' + target.name"
          :aria-description="'Marker ' + (number + 1) + ' · ' + fieldPosition(target.position!)"
          class="carbon-button object"
          @click="nav.fieldPick = target.id"
        >
          <span>{{ number + 1 }}</span><b>{{ target.name }}</b>
          <small>{{ fieldPosition(target.position!) }}</small>
          <small>{{ brightness === null ? target.group : magnitude(brightness) + ' mag' }}</small>
        </button>
        <div v-if="number === index" class="summary">
          <p>{{ fieldNote(target) }}</p>
          <button
            type="button"
            class="carbon-button identify"
            :aria-label="'Identify ' + target.name"
            @click="nav.identifySubject(target.id)"
          >
            Identify
          </button>
        </div>
      </div>
      <p v-if="!nav.subjects.length" class="empty">
        No clear highlights here. Find a star, planet or historical comet to check its visibility.
      </p>
      <nav class="directory" aria-label="Browse by subject">
        <button
          v-if="flights && season"
          type="button"
          class="carbon-button"
          @click="emit('activity')"
        >
          <Activity aria-hidden="true" />Meteor activity<small>{{ season }}</small
          ><ChevronRight />
        </button>
        <button
          v-for="item in destinations"
          :key="item.id"
          type="button"
          class="carbon-button"
          @click="emit('open', item.id, $event)"
        >
          <component :is="item.icon" aria-hidden="true" />{{ item.label }}
          <small v-if="item.id === 'clouds'">{{ clouds || 'Off' }}</small>
          <small v-if="item.id === 'aurora'">{{ aurora.config.enabled ? 'On' : 'Off' }}</small>
          <ChevronRight aria-hidden="true" />
        </button>
        <button
          v-if="count"
          type="button"
          class="carbon-button"
          @click="emit('open', 'overview', $event)"
        >
          <ListVideo aria-hidden="true" />Saved meteors<small>{{ count }}</small
          ><ChevronRight aria-hidden="true" />
        </button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.guide-pick {
  text-align: left;
  justify-content: flex-start;
  padding: 8px;
  gap: 10px;
  width: 100%;
}
.guide-pick span {
  flex: 1;
}
.guide-pick small {
  display: block;
  color: var(--carbon-soft);
}
.guided {
  padding: 11px 12px 0;
  container-type: inline-size;
}
.guided button:not(.carbon-icon) {
  min-width: 0;
}
.guided small,
.guided p {
  font-size: 13px;
  font-weight: 420;
  line-height: 1.4;
  color: var(--carbon-soft);
}
.feature,
.row,
.base,
.suggestion .note span,
.options,
.options label,
.object,
.summary,
.compact .suggestion {
  display: flex;
  align-items: center;
  gap: 8px;
}
.feature {
  position: relative;
  isolation: isolate;
  min-height: 86px;
  background: #10141c;
  border-radius: 5px;
  overflow: hidden;
  align-items: end;
}
.feature.preparing {
  padding: 11px;
  color: var(--carbon-soft);
  font-size: 13px;
  align-items: center;
}
.feature.preparing svg {
  width: 16px;
}
.feature.discovery {
  width: 100%;
  padding: 0;
  align-items: center;
  text-align: left;
  background: var(--carbon-field);
}
.discovery img {
  object-fit: cover;
  flex: none;
  align-self: stretch;
  width: 25cqi;
}
.discovery .caption {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  padding: 8px 0;
  display: grid;
  gap: 3px;
}
.caption strong {
  font-size: 16px;
  letter-spacing: -0.4px;
}
.feature .subject {
  flex: 1;
  text-align: left;
  padding: 11px 0 11px 11px;
  align-self: stretch;
  display: flex;
  align-items: end;
  color: #fff;
  min-width: 0;
  overflow-wrap: anywhere;
}
.subject .picture,
.subject:before {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 30%;
  z-index: -2;
}
.subject:before {
  content: '';
  z-index: -1;
  background:
    linear-gradient(0deg, #090c13e8, transparent 82%),
    linear-gradient(90deg, #090c1380, transparent);
}
.subject span {
  display: grid;
  gap: 2px;
}
.subject strong {
  font: 600 18px/1.2 var(--carbon-sans);
  letter-spacing: -0.45px;
}
.subject small {
  color: #edf0f5;
}
.feature .carbon-primary {
  margin: 0 10px 10px 0;
  gap: 6px;
  flex-shrink: 0;
}
.feature .carbon-primary svg {
  width: 14px;
}
.feature.discovery .carbon-primary {
  margin: 0 8px 0 0;
}
.suggestion {
  padding: 6px 0 10px;
}
.suggestion .note {
  width: 100%;
  text-align: left;
  gap: 7px;
  padding: 2px 3px;
}
.suggestion .note b {
  font-size: 15px;
  font-weight: 600;
}
.suggestion .note span {
  flex: 1;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 1px 8px;
}
.suggestion .note span small {
  font-size: 12.5px;
}
.suggestion .note svg {
  width: 16px;
}
.suggestion p {
  margin: 2px 3px 9px;
  color: #dbdee3;
  font-size: 14px;
}
.row button,
.identify {
  background: var(--carbon-field);
}
.prev {
  margin-left: auto;
}
.base,
.directory {
  border-top: 1px solid var(--carbon-line);
  margin-inline: -12px;
  padding: 5px 8px;
}
.base button {
  flex: 1;
  padding-inline: 5px;
}
.base small {
  display: block;
  white-space: normal;
  font-size: 12px;
}
.compact .feature {
  min-height: 56px;
  align-items: center;
  background: var(--carbon-field);
}
.compact .subject {
  padding: 0;
  align-items: center;
  gap: 9px;
}
.compact .subject .picture {
  position: static;
  width: 66px;
  height: 56px;
  z-index: 0;
}
.compact .subject:before {
  display: none;
}
.compact .subject strong {
  font-size: 15px;
}
.compact .subject small {
  font-size: 12px;
  color: var(--carbon-soft);
}
.compact .feature .carbon-primary {
  margin: 5px 7px 5px 0;
}
.compact .suggestion {
  padding-bottom: 6px;
}
.compact .suggestion .note {
  flex: 1;
}
.compact .suggestion .note span {
  display: grid;
}
.empty {
  margin: 12px 2px;
}
.options {
  justify-content: space-between;
  margin-bottom: 7px;
  flex-wrap: wrap;
}
.options label {
  font-size: 13px;
}
.options select {
  background: var(--carbon-field);
  border: 0;
  border-radius: var(--carbon-control);
  font: 500 13px var(--carbon-sans);
  min-height: var(--carbon-row);
  padding: 4px;
}
.options button {
  padding-inline: 5px;
  font-size: 13px;
}
.object {
  width: 100%;
  padding: 4px 7px;
  min-height: 40px;
  text-align: left;
}
.object span {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-content: center;
  font-size: 12px;
  font-weight: 600;
  background: var(--carbon-field);
  flex-shrink: 0;
}
.object[aria-pressed='true'] span {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.object b {
  font-weight: 550;
  flex: 1;
  overflow-wrap: anywhere;
}
.object small {
  font-size: 12px;
  white-space: nowrap;
}
.summary {
  margin: 5px 3px 8px 12px;
}
.summary p {
  margin: 0;
  flex: 1;
}
.directory {
  display: grid;
  padding-bottom: 8px;
  margin-top: 8px;
}
.directory .carbon-button {
  justify-content: flex-start;
  min-height: 40px;
}
.directory .carbon-button svg:last-child {
  margin-left: auto;
}
@container (max-width:290px) {
  .discovery .carbon-primary svg,
  .compact .discovery img,
  .compact .note svg:first-child,
  .compact .subject .picture {
    display: none;
  }
  .compact .discovery .caption {
    padding-left: 8px;
  }
  .compact .subject {
    padding-left: 8px;
  }
  .object {
    gap: 4px;
    padding-inline: 4px;
  }
  .object small:last-child {
    display: none;
  }
  .row .identify {
    padding-inline: 6px;
  }
  .row {
    gap: 5px;
  }
  .subject strong {
    font-size: 16px;
  }
  .feature .carbon-primary {
    padding-inline: 7px;
  }
  .feature .subject {
    padding-left: 8px;
  }
  .feature .subject small {
    font-size: 12px;
  }
  .base button {
    font-size: 13px;
    white-space: nowrap;
    padding-inline: 2px;
    gap: 5px;
  }
}
@media (hover: hover) {
  .row button:hover,
  .identify:hover {
    background: var(--carbon-hover);
  }
  .subject:hover {
    background: #ffffff09;
  }
}
@media (forced-colors: active) {
  .discovery img,
  .subject img,
  .subject:before {
    display: none;
  }
}
.picture {
  overflow: hidden;
}
.picture img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  filter: brightness(1.5);
}
.streak:after,
.streak:before {
  content: '';
  position: absolute;
  left: 53%;
  top: 65%;
  pointer-events: none;
  z-index: 1;
}
.streak:after {
  width: 56px;
  height: 1.8px;
  transform-origin: 100% 50%;
  transform: translate(-100%, -50%) rotate(55deg);
  background: linear-gradient(90deg, transparent 0%, #ffc58079 50%, #fff 95%);
  filter: drop-shadow(1px 0 2px #adc3ff);
}
.streak:before {
  width: 22px;
  height: 22px;
  transform: translate(-50%, -50%);
  background: radial-gradient(
    closest-side,
    #fff 0%,
    #fff 10%,
    #bfd8ff84 22%,
    #b7caff22 56%,
    transparent
  );
}
.compact .subject .picture {
  position: relative;
  flex: none;
}
.compact .streak:after {
  width: 32px;
}
.compact .streak:before,
.compact .streak:after {
  left: 61%;
}
@media (forced-colors: active) {
  .subject .picture {
    display: none;
  }
}
@container (max-width:252px) {
  .base button svg {
    display: none;
  }
  .compact .note span small {
    font-size: 12px;
  }
}
</style>
