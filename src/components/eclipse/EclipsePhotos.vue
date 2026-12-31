<script setup lang="ts">
import { computed } from 'vue'
import { Check, Sunrise, Sunset, Moon } from '@lucide/vue'
import { civil } from '../../exploration/civil'
import type { Opportunity } from '../../opportunities/types'
import { aboveHorizon, instantLabel, photoMoments, wholeSecond } from './timing'
import LunarTile from './LunarTile.vue'

const props = defineProps<{ item: Opportunity; utcMs: number; preview?: boolean }>()
defineEmits<{ seek: [utcMs: number] }>()
const shots = computed(() => {
  const { site, place, eclipse, utcMs } = props.item
  if (!eclipse) return []
  const zone = place.zone
  return photoMoments(eclipse, eclipse.bestUtcMs ?? utcMs).map((m) => {
    const visible = aboveHorizon(eclipse, site, m.utc)
    const local = civil(m.utc, zone)
    const title = m.label + ' · ' + instantLabel(m.utc, zone) + (visible ? '' : ' · Below horizon')
    return { ...m, visible, clock: local.clock.slice(0, 5), title }
  })
})
</script>
<template>
  <div role="group" aria-label="Photographic moments" class="photos">
    <button
      v-for="shot in shots"
      :key="shot.utc"
      type="button"
      class="carbon-button"
      :aria-label="(preview ? 'Preview ' : 'Jump to ') + shot.title"
      :aria-pressed="wholeSecond(utcMs) === shot.utc"
      :aria-description="
        shot.visible ? 'Lunar illustration before local weather and terrain.' : undefined
      "
      :title="shot.title"
      @click="$emit('seek', shot.utc)"
    >
      <span class="picture" aria-hidden="true">
        <Sunset v-if="shot.edge === 'set'" />
        <Sunrise v-else-if="shot.edge === 'rise'" />
        <LunarTile v-else-if="shot.visible" :site="item.site" :utc-ms="shot.utc" />
        <Moon v-else class="below" />
      </span>
      <Check v-if="wholeSecond(utcMs) === shot.utc" class="chosen" aria-hidden="true" />
      <span>{{ shot.label }}</span>
      <small>{{ shot.clock }}</small>
    </button>
  </div>
</template>
<style scoped>
.photos {
  display: flex;
  align-items: stretch;
  gap: 3px;
  padding: 3px;
  background: #0b0d11;
  border-radius: var(--carbon-radius);
  container-type: inline-size;
}
.photos button {
  flex: 1 1 0;
  flex-direction: column;
  min-width: 0;
  gap: 3px;
  color: var(--carbon-text);
  position: relative;
  padding: 5px 0;
  font-size: 12px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.photos .picture {
  width: clamp(28px, 10cqw, 42px);
  aspect-ratio: 1;
  margin-bottom: 2px;
  display: grid;
  place-items: center;
}
.picture svg {
  width: 70%;
  height: 70%;
}
.photos small {
  color: var(--carbon-soft);
  font-size: 11.5px;
}
.photos button[aria-pressed='true'] {
  background: var(--carbon-selected);
}
.photos button[aria-pressed='true'] small {
  color: #ffc59f;
}
.photos .chosen {
  width: 12px;
  height: 12px;
  position: absolute;
  top: 3px;
  right: 3px;
  background: var(--carbon-selected);
  border-radius: 50%;
  stroke-width: 2.6;
}
.photos .below {
  opacity: 0.7;
}
.photos button:focus-visible small,
.photos button:focus-visible .chosen {
  color: inherit;
  background: transparent;
}
@container (max-width:302px) {
  .photos button,
  .photos small {
    font-size: 11px;
  }
}
@media (prefers-contrast: more) {
  .photos small {
    color: inherit;
  }
}
</style>
