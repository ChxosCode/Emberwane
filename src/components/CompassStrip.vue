<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { wrap } from '../observer/view'

const props = defineProps<{ azimuth: number }>()
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const strip = useTemplateRef('strip')
const width = ref(0)
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = entry.contentRect.width
  })
  if (strip.value) observer.observe(strip.value)
})
onBeforeUnmount(() => observer?.disconnect())

const ticks = computed(() => {
  const center = props.azimuth / 5
  return Array.from({ length: 31 }, (_, index) => {
    const step = Math.round(center) + index - 15
    const distance = step - center
    const x = width.value / 2 + distance * 9
    return {
      x,
      step,
      distance,
      // Reserve space on both sides of each cardinal and ordinal label.
      label: x >= 13 && x <= width.value - 13 ? directions[wrap(step * 5) / 45] : undefined,
      major: step % 3 === 0,
      visible: ![5, 10, 35, 40].includes(wrap(step * 5) % 45),
    }
  })
})
</script>

<template>
  <div ref="strip" class="compass" aria-hidden="true">
    <span
      v-for="tick in ticks"
      :key="tick.step"
      :style="{ left: tick.x + 'px' }"
      :class="{ aligned: Math.abs(tick.distance) <= 0.5 }"
    >
      <b v-if="tick.label">{{ tick.label }}</b>
      <i v-else-if="tick.visible" :class="{ major: tick.major }"></i>
    </span>
  </div>
</template>

<style scoped>
.compass {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 32px;
  overflow: hidden;
  color: var(--carbon-text);
}
.compass::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  border: 4px solid transparent;
  border-top: 5px solid currentColor;
}
.compass span {
  display: block;
  position: absolute;
  top: 54%;
  transform: translate(-50%, -50%);
  font-size: 12px;
  letter-spacing: 0;
}
b {
  font-weight: 500;
}
.aligned b {
  font-weight: 650;
}
i {
  display: block;
  height: 6px;
  width: 1px;
  background: var(--carbon-soft);
  opacity: 0.76;
}
i.major {
  height: 11px;
}
@media (forced-colors: active) {
  .compass::before,
  .compass i {
    forced-color-adjust: none;
    color: CanvasText;
    --carbon-soft: CanvasText;
  }
}
</style>
