<script setup lang="ts">
import { computed } from 'vue'
import SubjectNotice from './SubjectNotice.vue'
import { subjectLayers } from '../../opportunities/layers'
import { ArrowLeft, ArrowUpRight, Clock3, Focus, Info, MapPin, Play } from '@lucide/vue'
import { civil, displayDate } from '../../exploration/civil'
import { useGuide } from '../../opportunities/guide'
import type { Family, Opportunity } from '../../opportunities/types'
import { clock, day, direction, photo, watchDuration, watchLabel } from './presentation'

const props = defineProps<{ item: Opportunity; details: boolean }>()
const emit = defineEmits<{ about: [item: Opportunity] }>()
const g = useGuide()
const opening = computed(() => g.openingFor(props.item))
const original = computed({
  get: () => opening.value.utcMs === props.item.original?.utcMs,
  set: (yes: boolean) => g.useOriginal(props.item, yes),
})
const missing = computed(() => g.missingFor(opening.value))
const warnings = computed(() =>
  opening.value.warnings.filter(
    (w) =>
      !missing.value.some((k) => subjectLayers[k].warning === w) &&
      !(missing.value.includes('sunlight') && w.startsWith('Turn on sunlight')),
  ),
)
const active = computed(
  () => g.current?.id === opening.value.id && g.current.utcMs === opening.value.utcMs,
)
const relative = computed(() => {
  if (g.horizon !== 'night' || g.current) return ''
  const minute = Math.floor(opening.value.utcMs / 60000) - Math.floor(g.utcMs / 60000)
  return minute < 0 ? 'Earlier' : minute > 0 ? 'Later' : 'Now'
})
const brief: Record<Family, string> = {
  'lunar-eclipse':
    'Preview the eclipse from this location, then choose a stage or watch the passage.',
  'moon-planet':
    'The Moon moves against the background sky. Compare its position beside the planet as the night progresses.',
  planets:
    'These planets appear close together from this observing site. Their apparent spacing changes from night to night.',
  dark: 'The Moon is below the horizon and the Sun is more than 18° below it. Local lights and clouds can still hide faint stars.',
  'milky-way':
    'The bright band follows the plane of our galaxy. Its center is easier to see in dark skies away from the horizon.',
  meteors:
    'This is a favorable time for the shower. The exact number and timing of visible meteors will vary.',
  comets:
    'The head and tails are a reconstruction of a historical appearance. The tails can stretch far beyond the bright head.',
  twilight:
    'The Sun lights the atmosphere even when it is below the horizon. At high latitudes the glow can linger for hours.',
  moonlight:
    'Moonlight brightens the surrounding sky and can make the faintest stars harder to see.',
  geography:
    'At high latitudes the tilt of Earth’s axis can keep the Sun above or below the horizon for an entire day.',
  stars:
    'These stars form a recognizable pattern from Earth, even though their distances from us differ.',
}
const timing = computed(() => {
  const { startUtcMs, endUtcMs, playback, place } = opening.value
  if (startUtcMs === endUtcMs) return 'Opening · ' + stamp(startUtcMs)
  const a = civil(startUtcMs, place.zone)
  const b = civil(endUtcMs, place.zone)
  const first =
    a.date === b.date && a.offsetMs === b.offsetMs ? a.clock.slice(0, 5) : stamp(startUtcMs)
  return (playback ? 'Replay' : 'Window') + ' · ' + first + ' – ' + stamp(endUtcMs)
})
function stamp(t: number) {
  const at = civil(t, props.item.place.zone)
  const prefix =
    at.date === civil(opening.value.utcMs, props.item.place.zone).date
      ? ''
      : displayDate(at.date) + ' · '
  return prefix + at.clock.slice(0, 5) + ' ' + at.short
}
</script>
<template>
  <div :class="{ details }" class="opening">
    <div class="feature">
      <div class="image"><img :src="photo(opening)" alt="" /></div>
      <div class="choice">
        <div v-if="details" class="location">
          <MapPin :size="15" aria-hidden="true" /> {{ opening.place.name }} ·
          {{ day(opening, true) }}
        </div>
        <small v-if="!details">
          {{ day(opening) }} · {{ clock(opening) }} · {{ direction(opening) }}
          <span v-if="relative"> · {{ relative }}</span>
        </small>
        <h3>{{ opening.title }}</h3>
        <small v-if="details"
          >{{ clock(opening) }} {{ civil(opening.utcMs, opening.place.zone).short }} · Camera
          {{ direction(opening) }} · {{ Math.round(opening.view.altitude) }}° up</small
        >
        <div class="actions">
          <button
            class="carbon-primary open-stop"
            type="button"
            :aria-label="
              (active ? 'Resume ' : item.eclipse ? 'Preview ' : 'Visit ') + opening.title
            "
            :aria-description="
              [day(opening, true), clock(opening), opening.cue, ...opening.warnings].join(' · ')
            "
            @click="active ? g.close() : item.eclipse ? g.eclipses(item) : g.visit(opening)"
          >
            <component :is="active ? ArrowLeft : ArrowUpRight" aria-hidden="true" />
            {{ active ? 'Resume' : item.eclipse ? 'Preview' : 'Visit' }}
          </button>
          <button
            v-if="!details"
            class="carbon-button about"
            type="button"
            :data-about="item.id"
            :aria-label="'About ' + item.title"
            title="About this view"
            @click="emit('about', item)"
          >
            <Info aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
    <div v-if="item.original" class="times" role="group" aria-label="Compare opening times">
      <button
        class="carbon-button"
        :aria-pressed="!original"
        type="button"
        @click="original = false"
      >
        Clearer · {{ stamp(item.utcMs) }}
      </button>
      <button class="carbon-button" :aria-pressed="original" type="button" @click="original = true">
        Original · {{ stamp(item.original.utcMs) }} · {{ item.original.visibility }}
      </button>
    </div>
    <p aria-live="polite">{{ opening.cue }}</p>
    <p v-if="warnings.length" class="warning">{{ warnings.join(' ') }}</p>
    <template v-if="details">
      <p>{{ brief[opening.family] }}</p>
      <div class="meta">
        <span><Clock3 :size="15" aria-hidden="true" /> {{ timing }}</span>
        <span
          ><Focus :size="15" aria-hidden="true" /> {{ Math.round(opening.view.fov) }}° view</span
        >
      </div>
      <p class="reference">
        {{
          opening.origin === 'historical'
            ? 'Historical visit · Open Sky'
            : opening.origin === 'world'
              ? 'Natural conditions · Open Sky'
              : 'Local conditions at the opening'
        }}
        · Representative image
      </p>
    </template>
    <SubjectNotice v-if="missing.length" :item="opening" />
    <div v-else-if="opening.playback && opening.visibility !== 'blocked'" class="transition">
      <button
        class="carbon-button"
        type="button"
        @click="item.eclipse?.legacy ? g.eclipses(item) : g.visit(opening, true)"
      >
        <Play aria-hidden="true" />{{ watchLabel(opening) }} · {{ opening.playback.speed }}×
      </button>
      <small>{{ watchDuration(opening) }}</small>
    </div>
  </div>
</template>

<style scoped>
.feature {
  display: grid;
  grid-template-columns: 44% minmax(0, 1fr);
  gap: 13px;
}
.image {
  position: relative;
  min-height: 112px;
}
img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 4px;
}
.choice {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}
h3 {
  margin: 4px 0 11px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.19;
  letter-spacing: -0.4px;
}
small,
.meta,
.location,
.reference {
  font-size: 12.5px;
  color: var(--carbon-soft);
}
.choice small span {
  white-space: nowrap;
}
.actions,
.meta,
.meta span,
.location,
.transition,
.times {
  display: flex;
  gap: 6px;
  align-items: center;
}
.actions button,
.transition button,
.times button {
  min-height: max(37px, var(--carbon-row));
  font-size: 13px;
  padding: 5px 8px;
  gap: 5px;
}
.actions svg,
.transition svg {
  width: 16px;
  height: 16px;
}
.open-stop,
.transition button,
.times button {
  flex: 1;
}
.about,
.transition button,
.times {
  background: var(--carbon-field);
  border-radius: var(--carbon-control);
}
.actions .about {
  width: max(37px, var(--carbon-row));
}
p {
  margin: 10px 0 0;
  color: var(--carbon-main);
  font-size: 13.5px;
  line-height: 1.38;
}
.warning {
  color: var(--carbon-warning);
}
.transition,
.times {
  margin-top: 9px;
  flex-wrap: wrap;
}
.transition button {
  flex-basis: 150px;
  font-weight: 570;
}
.transition svg {
  fill: currentColor;
}
.times {
  gap: 2px;
  padding: 3px;
}
.times button {
  flex-basis: auto;
  font-size: 12px;
}
.details .feature {
  display: contents;
}
.details .image {
  height: clamp(90px, 20dvh, 185px);
  min-height: 0;
  margin-bottom: 12px;
}
.details h3 {
  font-size: 19px;
  margin-bottom: 4px;
}
.details .actions {
  margin-top: 12px;
}
.meta {
  margin-top: 14px;
  justify-content: space-between;
  flex-wrap: wrap;
}
.meta svg,
.location svg {
  flex: none;
}
@container guide (width<380px) {
  .feature {
    gap: 11px;
    grid-template-columns: 43% minmax(0, 1fr);
  }
  h3 {
    font-size: 16px;
  }
}
@container guide (width<344px) {
  .feature {
    gap: 9px;
    grid-template-columns: 38% minmax(0, 1fr);
  }
  h3 {
    font-size: 15px;
    margin-bottom: 7px;
  }
  .image {
    min-height: 95px;
  }
  .actions button {
    padding: 4px 5px;
    gap: 3px;
  }
}
@container guide (width<285px) {
  .open-stop svg {
    display: none;
  }
}
@media (max-height: 660px) {
  .image {
    min-height: 90px;
  }
  h3 {
    margin-bottom: 6px;
  }
  p {
    margin-top: 7px;
  }
}
</style>
