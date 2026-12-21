<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { fromOpening, type summarizeEvents } from '../observer/composition'
const { events } = defineProps<{ events: ReturnType<typeof summarizeEvents> }>()
const emit = defineEmits<{ select: [id: string] }>()
const track = useTemplateRef('track')
const width = ref(0)
const selected = ref<number | null>(null)
const observer = new ResizeObserver((entries) => {
  width.value = entries[0]?.contentRect.width ?? 0
})
onMounted(() => {
  if (track.value) observer.observe(track.value)
})
onBeforeUnmount(() => observer.disconnect())
const left = computed(() => Math.min(0, ...events.map((e) => e.offset)))
const right = computed(() => Math.max(0, ...events.map((e) => e.offset)))
const position = (offset: number) => (offset - left.value) / Math.max(1, right.value - left.value)
// Keep markers touchable for simultaneous entries and very dense groups.
const groups = computed(() => {
  const result: { x: number; first: number; items: typeof events }[] = []
  events.forEach((item, index) => {
    const x = position(item.offset)
    const last = result.at(-1)
    if (last && (x - last.x) * width.value < 42) last.items.push(item)
    else result.push({ first: index + 1, x, items: [item] })
  })
  return result
})
watch(groups, () => (selected.value = null))
const members = computed(() => groups.value.find((g) => g.first === selected.value)?.items)
function jump(id: string) {
  selected.value = null
  emit('select', id)
}
</script>
<template>
  <div class="chart" role="group" aria-label="Event sequence">
    <div class="track" ref="track">
      <span class="zero" :style="{ left: position(0) * 100 + '%' }"></span>
      <button
        v-for="group of groups"
        :key="group.first"
        :style="{ left: group.x * 100 + '%' }"
        :aria-label="
          group.items.length === 1
            ? 'Go to ' + group.items[0]!.description
            : group.items.length + ' meteors near ' + fromOpening(group.items[0]!.offset)
        "
        :aria-expanded="group.items.length > 1 ? selected === group.first : undefined"
        @click="
          group.items.length === 1
            ? jump(group.items[0]!.event.entry.id)
            : (selected = group.first === selected ? null : group.first)
        "
      >
        {{ group.items.length === 1 ? group.first : '×' + group.items.length }}
      </button>
    </div>
    <div class="scale">
      <span>{{ fromOpening(left) }}</span><span>{{ fromOpening(right) }}</span>
    </div>
    <button v-for="item of members" :key="item.event.entry.id" @click="jump(item.event.entry.id)">
      {{ item.label }} · {{ fromOpening(item.offset) }}
    </button>
  </div>
</template>
<style scoped>
.chart {
  display: grid;
  gap: var(--space-1);
}
.track {
  position: relative;
  height: 44px;
  margin-inline: 21px;
  background: linear-gradient(transparent 48%, var(--line-strong) 48% 52%, transparent 52%);
}
.zero {
  position: absolute;
  height: 100%;
  width: 2px;
  background: var(--mint);
}
.track button {
  position: absolute;
  width: 40px;
  min-height: 40px;
  top: 50%;
  transform: translate(-50%, -50%);
  border: 1px solid var(--action);
  background: var(--panel);
  color: var(--action);
  border-radius: 50%;
  padding: 0;
}
.track button:is(:focus, :hover) {
  color: var(--text);
  background: var(--control);
}
.scale {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  color: var(--muted);
  font-size: var(--size-note);
  font-variant-numeric: tabular-nums;
}
</style>
