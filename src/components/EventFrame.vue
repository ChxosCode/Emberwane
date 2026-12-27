<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { Sparkles, EyeOff } from '@lucide/vue'
import { eventFramesKey } from '../observer/eventFrames'
import type { VisualEvent } from '../observer/carbonWorkspace'
import { meteorActionsKey } from '../observer/meteorActions'

const { item } = defineProps<{ item: VisualEvent }>()
const frames = inject(eventFramesKey)!
const actions = inject(meteorActionsKey)!
const tile = useTemplateRef('tile')
const visible = ref(false)
const image = ref('')
const unavailable = ref(false)
const observer = new IntersectionObserver(([entry]) => {
  visible.value = entry?.isIntersecting ?? false
})
onMounted(() => {
  if (tile.value) observer.observe(tile.value)
})
onBeforeUnmount(() => observer.disconnect())
watch(
  () => [visible.value, item.source, item.reason, item.peakMs, item.entryMs],
  (_, __, clean) => {
    image.value = ''
    unavailable.value = !!item.reason
    const source = item.source
    if (!source || !visible.value || unavailable.value || source.entry.utcMs !== item.entryMs)
      return
    const peakMs = item.peakMs ?? actions.visible(source.solution).receivedMs
    if (peakMs === undefined || !Number.isFinite(peakMs)) {
      unavailable.value = true
      return
    }
    clean(frames({ source, peakMs, done: (url) => (image.value = url) }))
  },
)
</script>
<template>
  <span ref="tile" class="event-frame" aria-hidden="true">
    <img v-if="image" :src="image" alt="" draggable="false" />
    <component v-else :is="unavailable ? EyeOff : Sparkles" :size="16" />
  </span>
</template>
<style scoped>
.event-frame {
  display: grid;
  place-items: center;
  width: min(46%, 98px);
  height: 55px;
  flex: none;
  overflow: hidden;
  position: relative;
  border-radius: 2px;
  background: #0a0d12;
  color: var(--carbon-soft);
}
.event-frame img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
@container (max-width:550px) {
  .event-frame {
    width: 100%;
    height: 30px;
  }
}
@container (max-width:278px) {
  .event-frame {
    height: 24px;
  }
}
</style>
