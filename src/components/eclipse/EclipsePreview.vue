<script setup lang="ts">
import { computed } from 'vue'
import { Minus, Plus, Moon } from '@lucide/vue'
import { civil } from '../../exploration/civil'
import { eclipseCue } from '../../observer/lunarReadings'
import type { Opportunity } from '../../opportunities/types'
import { aboveHorizon, instantLabel, wholeSecond } from './timing'
import EclipseScale from './EclipseScale.vue'
import EclipsePhotos from './EclipsePhotos.vue'
import DiskScale from '../DiskScale.vue'
import LunarTile from './LunarTile.vue'

const props = defineProps<{
  item: Opportunity
  utcMs: number
  closeUp: boolean
  disabledReason?: string
  blockedReason?: string
}>()
defineEmits<{ seek: [utcMs: number]; framing: [closeUp: boolean] }>()
const eclipse = computed(() => props.item.eclipse!)
const at = computed(() => wholeSecond(props.utcMs))
const local = computed(() => civil(at.value, props.item.place.zone))
const status = computed(() => eclipseCue(eclipse.value.event, at.value, eclipse.value))
const above = computed(() => aboveHorizon(eclipse.value, props.item.site, at.value))
const action = computed(() => (props.closeUp ? 'Restore wide preview' : 'Moon close-up'))
</script>
<template>
  <section v-if="item.eclipse" aria-label="Eclipse preview" class="eclipse-preview">
    <div class="snapshot">
      <button
        type="button"
        class="tile carbon-button"
        :disabled="!closeUp && (!above || !!disabledReason)"
        :aria-label="action"
        :title="disabledReason || (!above ? 'Moon below horizon' : action)"
        @click="$emit('framing', !closeUp)"
      >
        <span aria-hidden="true">
          <LunarTile v-if="above && !disabledReason" :site="item.site" :utc-ms="at" />
          <Moon v-else />
        </span>
        <component
          v-if="closeUp || (above && !disabledReason)"
          :is="closeUp ? Minus : Plus"
          aria-hidden="true"
          class="zoom"
        />
      </button>
      <div class="timeline">
        <div class="instant">
          <strong :title="instantLabel(at, item.place.zone)"
            >{{ local.clock }} {{ local.short }}</strong
          >
          <span>{{ disabledReason || status.cue }}</span>
        </div>
        <EclipseScale :item :utc-ms="at" preview compact @seek="$emit('seek', $event)" />
      </div>
    </div>
    <small v-if="blockedReason && !disabledReason && above" class="caution">{{
      blockedReason
    }}</small>
    <EclipsePhotos :item :utc-ms="at" preview @seek="$emit('seek', $event)" />
    <DiskScale compact :close-up />
  </section>
</template>
<style scoped>
.eclipse-preview {
  padding: 0;
  display: grid;
  gap: 8px;
  container-type: inline-size;
  min-width: 0;
}
.snapshot {
  display: flex;
  gap: 10px;
  align-items: stretch;
}
.tile.carbon-button {
  position: relative;
  padding: 5px;
  width: clamp(57px, 23cqw, 80px);
  min-height: 64px;
  background: #0a0b10;
  border-radius: 5px;
  flex: none;
}
.tile span {
  display: grid;
  place-items: center;
  width: 83%;
  aspect-ratio: 1;
}
.tile .zoom {
  position: absolute;
  width: 16px;
  height: 16px;
  bottom: 2px;
  right: 2px;
  border-radius: 3px;
  padding: 1px;
  background: var(--carbon-field);
  color: var(--carbon-text);
}
.timeline {
  display: flex;
  flex-direction: column;
  justify-content: center;
  flex: 1;
  min-width: 0;
}
.instant {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 7px;
  flex-wrap: wrap;
  font-size: 13px;
}
.instant strong {
  font-weight: 600;
}
.instant span {
  font-size: 12px;
  color: var(--carbon-soft);
}
.caution {
  color: var(--carbon-warning);
}
@container (max-width:306px) {
  .instant {
    flex-direction: column;
    align-items: start;
  }
  .snapshot {
    gap: 6px;
  }
}
</style>
