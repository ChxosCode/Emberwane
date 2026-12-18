<script setup lang="ts">
import { computed } from 'vue'
import { wrap } from '../observer/view'

const props = defineProps<{ azimuth: number }>()
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const ticks = computed(() => {
  const center = props.azimuth / 5
  return Array.from({ length: 31 }, (_, index) => {
    const step = Math.round(center) + index - 15
    const distance = step - center
    return {
      step,
      distance,
      // Fade only surplus ticks. Never blend a bearing label into the sky.
      label: Math.abs(distance) <= 11 ? directions[wrap(step * 5) / 45] : undefined,
      major: step % 3 === 0,
      visible: ![5, 40].includes(wrap(step * 5) % 45),
    }
  })
})
</script>

<template>
  <div class="compass" aria-hidden="true">
    <span
      v-for="tick in ticks"
      :key="tick.step"
      :style="{ left: 50 + tick.distance * 3.4 + '%' }"
      :class="{ aligned: Math.abs(tick.distance) <= 0.5 }"
    >
      <b v-if="tick.label">{{ tick.label }}</b>
      <i v-else-if="tick.visible" :class="{ major: tick.major }"></i>
    </span>
  </div>
</template>

<style scoped>
.compass {
  position: absolute;
  left: 50%;
  top: var(--top);
  transform: translateX(-50%);
  width: clamp(300px, 34vw, 530px);
  height: var(--icon-size);
  background: var(--sky-backing);
  mask-image: linear-gradient(90deg, transparent, #000 7% 93%, transparent);
}
.compass::before {
  content: '';
  position: absolute;
  top: 3%;
  left: 50%;
  transform: translateX(-50%);
  border: 5px solid transparent;
  border-top: 7px solid var(--accent);
}
span {
  position: absolute;
  top: 52%;
  transform: translate(-50%, -50%);
  font-size: clamp(13px, 1.15vw, 18px);
}
b {
  font-weight: 500;
  text-shadow: 0 1px 6px #000;
}
i {
  display: block;
  height: 8px;
  width: 1px;
  background: currentColor;
  opacity: 0.8;
}
i.major {
  height: 12px;
}
.aligned {
  color: var(--accent);
  font-size: clamp(16px, 1.35vw, 20px);
}
@media (max-width: 760px) {
  .compass {
    top: calc(var(--top) + var(--icon-size) + 10px);
    width: min(320px, 78vw);
  }
}
@media (forced-colors: active) {
  .compass {
    background: Canvas;
    mask-image: none;
    overflow: hidden;
  }
  .compass::before,
  .compass i {
    forced-color-adjust: none;
    color: CanvasText;
    --accent: CanvasText;
  }
}
</style>
