<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Check, Info } from '@lucide/vue'
import { civil } from '../../exploration/civil'
import { useGuide } from '../../opportunities/guide'
import type { Opportunity } from '../../opportunities/types'
import { clock, day, photo } from './presentation'

const emit = defineEmits<{ about: [item: Opportunity] }>()
const g = useGuide()
const gallery = computed(() => g.mode === 'photos')
const items = computed(() => {
  const openings = g.items.map(g.openingFor)
  return gallery.value ? openings : openings.sort((a, b) => a.utcMs - b.utcMs)
})
function active(item: Opportunity) {
  return g.current?.id === item.id && g.current.utcMs === item.utcMs
}
function dateDetails(item: Opportunity) {
  return (
    item.place.name +
    ' · ' +
    (gallery.value ? day(item, true) : clock(item) + ' ' + civil(item.utcMs, item.place.zone).short)
  )
}
</script>

<template>
  <p class="note">
    <ArrowUpRight :size="15" aria-hidden="true" />
    {{ gallery ? 'Choose a photo to visit' : 'Choose an observation to visit' }}
  </p>
  <div :class="{ gallery, odd: items.length % 2 }">
    <div v-for="item in items" :key="item.id" class="destination">
      <button
        class="carbon-button stop"
        type="button"
        :aria-label="
          (active(item) ? 'Resume ' : item.eclipse ? 'Preview ' : 'Visit ') +
          item.title +
          ' · ' +
          item.place.name +
          ' · ' +
          day(item, true)
        "
        :aria-current="active(item) || undefined"
        :aria-description="
          [clock(item), civil(item.utcMs, item.place.zone).short, ...item.warnings].join(' ')
        "
        @click="active(item) ? g.close() : item.eclipse ? g.eclipses(item) : g.visit(item)"
      >
        <time v-if="!gallery">{{ day(item, true) }}</time>
        <img :src="photo(item)" alt="" loading="lazy" />
        <Check v-if="active(item)" class="check" aria-hidden="true" />
        <ArrowUpRight v-else-if="gallery" class="visit-arrow" aria-hidden="true" />
        <span>
          <strong>{{ item.title }}</strong>
          <small>{{ dateDetails(item) }}</small>
          <small v-if="item.origin === 'historical'" class="historic">Historical visit</small>
          <small v-if="item.visibility !== 'clear'" class="warning"
            >{{ item.visibility }} at {{ clock(item) }}</small
          >
        </span>
      </button>
      <button
        class="carbon-button learn"
        type="button"
        :data-about="item.id"
        :aria-label="'About ' + item.title + ' · ' + item.place.name + ' · ' + day(item, true)"
        title="About this view"
        @click="emit('about', item)"
      >
        <Info aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.destination,
.note {
  display: flex;
  align-items: center;
  position: relative;
}
.stop {
  position: relative;
  text-align: left;
  flex: 1;
  min-width: 0;
  min-height: 64px;
  justify-content: flex-start;
  padding: 5px;
  gap: 8px;
}
.stop time,
.stop small,
.note {
  color: var(--carbon-soft);
  font-size: 12.5px;
}
.stop time {
  flex: 0 0 54px;
}
.stop span {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.stop strong {
  font-weight: 600;
  line-height: 1.23;
}
.stop .warning {
  color: var(--carbon-warning);
}
.stop img {
  width: 70px;
  height: 53px;
  object-fit: cover;
  border-radius: 4px;
}
.learn {
  width: max(38px, var(--carbon-row));
  min-height: max(38px, var(--carbon-row));
  padding: 0;
}
.learn svg {
  width: 16px;
  height: 16px;
}
.note {
  margin: 0 0 9px;
  gap: 6px;
}
.gallery {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}
.gallery.odd .destination:first-child {
  grid-column: 1/-1;
}
.gallery .destination {
  isolation: isolate;
  border-radius: 4px;
  overflow: hidden;
  background: var(--carbon-deep);
}
.gallery .stop {
  min-height: clamp(135px, 23dvh, 204px);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-end;
  padding: 0;
  height: 100%;
  font-size: 15px;
}
.gallery .stop img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.gallery .stop span {
  position: relative;
  margin-top: 43px;
  padding: 32px 10px 11px;
  background: linear-gradient(transparent, #05080ee0 32px, #05080eee);
  color: white;
}
.gallery .stop small {
  color: #f5f5f5;
}
.gallery .stop .warning {
  color: var(--carbon-warning);
}
.gallery .stop:focus-visible img {
  opacity: 0.38;
}
.gallery .stop:focus-visible span {
  background: var(--carbon-focus);
}
.gallery .learn {
  position: absolute;
  top: 6px;
  right: 6px;
  background: #101318c4;
  color: white;
}
.visit-arrow,
.check {
  position: absolute;
  left: 5px;
  top: 5px;
}
.visit-arrow {
  padding: 3px;
  width: 22px;
  height: 22px;
  background: #101318bd;
  color: white;
  border-radius: 3px;
}
.stop .historic {
  font-weight: 600;
}
.check {
  background: var(--carbon-main);
  color: var(--carbon-ink);
  padding: 2px;
  border-radius: 50%;
}
@media (hover: hover) {
  .gallery .learn:hover {
    background: var(--carbon-hover);
  }
  .gallery .stop:hover img {
    filter: brightness(1.14);
  }
}
@container guide (width < 400px) {
  .gallery {
    gap: 8px;
  }
  .gallery .stop {
    min-height: clamp(135px, 20dvh, 179px);
    font-size: 14px;
  }
}
@container guide (width < 340px) {
  .stop img {
    width: 45px;
    height: 38px;
  }
  .stop {
    padding: 3px;
    font-size: 13px;
  }
  .stop time {
    flex-basis: 46px;
  }
  .gallery .stop span {
    padding-inline: 7px;
  }
}
@container guide (width < 285px) {
  .gallery {
    grid-template-columns: 1fr;
  }
  .stop time + img {
    display: none;
  }
}
@media (forced-colors: active) {
  .gallery .stop span {
    background: Canvas;
  }
}
</style>
