<script setup lang="ts">
import { onMounted, useTemplateRef, watchPostEffect } from 'vue'
import type { ObserverSite } from '../../astronomy/earth'
import { useLunarSurface } from '../../observer/useLunarSurface'
import { lunarTile, textureFor } from './lunarTile'

const props = defineProps<{ site: ObserverSite; utcMs: number }>()
const canvas = useTemplateRef('disk')
const surface = useLunarSurface()
const size = 68
onMounted(() => surface.request())
watchPostEffect(() => {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  const map = textureFor(surface.image())
  const pixels = lunarTile(props.site, props.utcMs, size, map)
  ctx.putImageData(new ImageData(pixels, size, size), 0, 0)
})
</script>
<template>
  <canvas ref="disk" :width="size" :height="size" aria-hidden="true"></canvas>
</template>
<style scoped>
canvas {
  display: block;
  position: static;
  inset: auto;
  width: 100%;
  height: 100%;
  aspect-ratio: 1;
  pointer-events: none;
}
</style>
