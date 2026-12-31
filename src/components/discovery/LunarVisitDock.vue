<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import { useGuide } from '../../opportunities/guide'
import { observationContext } from '../../observer/savedObservationContext'
import { terrainBlocks } from '../../observer/terrain'
import type { Opportunity } from '../../opportunities/types'
import EclipseClock from '../eclipse/EclipseClock.vue'

defineProps<{ item: Opportunity }>()
const emit = defineEmits<{ details: [] }>()
const app = inject(observationContext)!
const { lunarVisit: visit, playing, rate, terrain, optics } = app
const g = useGuide()
const shell = useTemplateRef('shell')
const clock = useTemplateRef('clock')
const warning = computed(() => {
  const env = optics.value
  if (!env || env.moon.altitudeDeg < 0) return ''
  if (terrain.value && terrainBlocks(terrain.value, env.moon))
    return 'The landscape blocks the Moon.'
  if (env.clouds && env.clouds.moon <= 1e-8) return 'Clouds hide the Moon.'
  if (env.clouds && env.clouds.moon < 0.95) return 'Clouds partly obscure the Moon.'
  return ''
})
function measure() {
  const box = shell.value?.getBoundingClientRect()
  if (!box || box.height <= 0 || box.width <= 0) return
  const short = innerHeight <= 600 && innerWidth >= 560
  visit.setViewport(innerWidth, innerHeight, {
    top: innerWidth <= 760 || innerHeight <= 600 ? (short ? 60 : 114) : 64,
    bottom: innerHeight - box.top + 8,
    left: short ? 74 : innerWidth > 760 ? 86 : 10,
    right: 10,
  })
}
const size = new ResizeObserver(measure)
onMounted(() => {
  if (shell.value) size.observe(shell.value)
  window.addEventListener('resize', measure)
  measure()
})
onBeforeUnmount(() => {
  size.disconnect()
  window.removeEventListener('resize', measure)
  visit.setViewport(innerWidth, innerHeight)
})
function browse(fold: boolean) {
  g.folded = fold
  g.expanded = !fold
  void nextTick(() =>
    document
      .querySelector<HTMLButtonElement>(fold ? '.visit-dock.folded' : '.visit-dock .browse')
      ?.focus({ preventScroll: true }),
  )
}
defineExpose({ focusRate: () => clock.value?.focusRate() })
</script>
<template>
  <div class="lunar-dock" ref="shell">
    <EclipseClock
      ref="clock"
      :item
      :utc-ms="g.utcNow"
      :playing
      :speed="rate"
      :watching="visit.guided"
      :replay="g.finished"
      :close-up="visit.close"
      :following="visit.following"
      :disabled-reason="g.disabledReason"
      :blocked-reason="warning"
      :show-browse="g.chain.length > 1 && !g.surprised"
      @seek="visit.seek"
      @play="playing = !playing"
      @speed="visit.manualRate"
      @watch="visit.watch"
      @framing="visit.zoom()"
      @follow="visit.follow()"
      @details="emit('details')"
      @enable="g.enableSubject(item)"
      @browse="browse(false)"
      @fold="browse(true)"
    />
  </div>
</template>
<style scoped>
.lunar-dock {
  grid-row: 1;
  grid-column: 2;
  display: flex;
  justify-content: center;
  align-self: end;
  width: 100%;
  min-width: 0;
  pointer-events: none;
  --eclipse-height: min(calc(var(--available-height) - 146px), 49dvh);
}
@media (orientation: portrait) and (max-width: 760px), (max-width: 559px) {
  .lunar-dock {
    --eclipse-height: min(calc(var(--available-height) - 244px), 55dvh);
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-height: 600px) {
  .lunar-dock {
    --eclipse-height: min(calc(var(--available-height) - 98px), 55dvh);
    justify-content: flex-end;
    padding-left: var(--lunar-inset, 76px);
  }
}
</style>
