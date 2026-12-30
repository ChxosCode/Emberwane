<script setup lang="ts">
import { onMounted, onBeforeUnmount, watch, useTemplateRef } from 'vue'
import { Image } from '@lucide/vue'
import type { ScenarioLibraryController } from '../observer/libraryTypes'
import type { LocalScenario } from '../persistence'
const props = defineProps<{
  library: ScenarioLibraryController
  item: Pick<LocalScenario, 'id' | 'revision'>
}>()
const image = useTemplateRef('image')
let visible = false,
  observer: IntersectionObserver | undefined,
  cancel: (() => void) | undefined
function refresh() {
  cancel?.()
  cancel = visible ? props.library.photos.preview(props.item) : undefined
}
watch(() => props.item, refresh)
onMounted(() => {
  observer = new IntersectionObserver(
    ([entry]) => {
      visible = !!entry?.isIntersecting
      refresh()
    },
    { rootMargin: '80px' },
  )
  observer.observe(image.value!)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancel?.()
})
</script>
<template>
  <span class="obs-photo" ref="image" aria-hidden="true">
    <img v-if="library.photos.src(item)" :src="library.photos.src(item)" alt="" decoding="async" />
    <Image v-else :size="18" />
  </span>
</template>
<style scoped>
.obs-photo {
  display: grid;
  place-items: center;
  background: var(--carbon-deep);
  color: var(--carbon-soft);
  overflow: hidden;
}
.obs-photo img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  min-height: 0;
  min-width: 0;
}
</style>
