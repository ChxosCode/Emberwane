<script setup lang="ts">
import { ChevronRight, Cloud, ListVideo, MapPin, Orbit, Sparkles, Waves } from '@lucide/vue'
import { auroraPresets } from '../../simulation/aurora/config'
import { useAurora } from '../../observer/useAurora'
import type { SkyPage } from './skyRoutes'
import showerArt from '../../assets/highlights/shower.jpg?no-inline'
import auroraArt from '../../assets/highlights/aurora.jpg?no-inline'

const props = defineProps<{
  shower: string | null
  active: boolean
  count: number
  clouds: string
}>()
const emit = defineEmits<{ open: [page: SkyPage, event: MouseEvent] }>()
const aurora = useAurora()
const subjects = [
  { page: 'place', icon: MapPin, title: 'Observation', hint: 'Time, location & landscape' },
  { page: 'shower', icon: Orbit, title: 'Meteors', hint: 'Shower, sightings & authored meteors' },
  { page: 'atmosphere', icon: Waves, title: 'Atmosphere', hint: 'Clouds, aurora & sky conditions' },
  {
    page: 'stars',
    icon: Sparkles,
    title: 'Stars & planets',
    hint: 'Comets, sky display & guides',
  },
] as const
</script>

<template>
  <section class="sky-highlights" aria-label="Highlights">
    <div class="sky-summary">
      <div class="sky-list-title">
        <strong>In this sky</strong>
        <button type="button" class="carbon-button all" @click="emit('open', 'overview', $event)">
          View all <ChevronRight :size="15" aria-hidden="true" />
        </button>
      </div>
      <div class="sky-previews">
        <button type="button" class="sky-preview" @click="emit('open', 'shower', $event)">
          <img v-if="shower" :src="showerArt" loading="lazy" decoding="async" alt="" />
          <b>{{ props.shower ?? 'Quiet sky' }}</b><small>{{
            !shower
              ? 'No supported shower in season'
              : active
                ? 'Meteor shower'
                : 'Meteor flights off'
          }}</small>
        </button>
        <button
          v-if="aurora.config.enabled"
          type="button"
          class="sky-preview"
          aria-label="Aurora"
          :aria-description="auroraPresets[aurora.config.preset]"
          @click="emit('open', 'aurora', $event)"
        >
          <img :src="auroraArt" loading="lazy" decoding="async" alt="" />
          <b>Aurora</b><small>{{ auroraPresets[aurora.config.preset] }}</small>
        </button>
      </div>
      <button
        v-if="count"
        type="button"
        class="carbon-button summary-link"
        @click="emit('open', 'overview', $event)"
      >
        <ListVideo :size="17" aria-hidden="true" />Authored meteors
        <small>{{ count }} {{ count === 1 ? 'entry' : 'entries' }}</small>
        <ChevronRight :size="15" aria-hidden="true" />
      </button>
      <button
        v-if="clouds"
        type="button"
        class="carbon-button summary-link"
        :aria-description="clouds"
        @click="emit('open', 'clouds', $event)"
      >
        <Cloud :size="17" aria-hidden="true" />Clouds
        <small aria-hidden="true">{{ clouds }}</small>
        <ChevronRight :size="15" aria-hidden="true" />
      </button>
    </div>
    <nav class="subject-list" aria-label="Browse by subject">
      <strong>Browse by subject</strong>
      <button
        v-for="{ page, icon, title, hint } in subjects"
        :key="page"
        type="button"
        class="carbon-button subject"
        :aria-label="title"
        :aria-description="hint"
        @click="emit('open', page, $event)"
      >
        <component :is="icon" :size="18" aria-hidden="true" />
        <span
          >{{ title }}<small>{{ hint }}</small></span
        >
        <ChevronRight :size="15" aria-hidden="true" />
      </button>
    </nav>
  </section>
</template>
