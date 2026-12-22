<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { Diamond } from '@lucide/vue'
import type { AuthoredId } from '../../scenarios/meteors'
import { offsetText } from '../../observer/meteorSchedule'
import { trackGeometry, type CompositionEntry } from './compositionTrack'

const props = defineProps<{
  items: readonly CompositionEntry[]
  selected: string | null
  anchor: string
  origin: number
  cursor: () => number
  visible: boolean
}>()
const emit = defineEmits<{ select: [id: AuthoredId] }>()
const rail = useTemplateRef('rail')
const width = ref(0)
const observer = new ResizeObserver((entries) => {
  width.value = entries[0]?.contentRect.width ?? 0
})
onMounted(() => {
  if (rail.value) observer.observe(rail.value)
})
onBeforeUnmount(() => observer.disconnect())
const geometry = computed(() => trackGeometry(props.items, width.value))
const groupId = ref(-1)
const choices = computed(() => geometry.value.groups[groupId.value]?.entries)
watch(geometry, () => {
  groupId.value = -1
})
const cursor = ref(0)
// Only the visible cursor reads the presented clock. Avoid invalidating the
// entire navigator or recomputing meteor visibility on each playback tick.
watch(
  () => [props.visible, props.origin],
  (_, __, cleanup) => {
    if (!props.visible) return
    function update() {
      cursor.value = Math.round(props.cursor() - props.origin)
    }
    update()
    const timer = window.setInterval(update, 100)
    cleanup(() => window.clearInterval(timer))
  },
  { immediate: true },
)
const position = computed(() => geometry.value.at(cursor.value))
const numberLabel = (value: number) => (value / 1000).toFixed(3).replace(/\.?0+$/, '') + ' s'
function select(id: AuthoredId) {
  groupId.value = -1
  emit('select', id)
}
const picker = useTemplateRef('picker')
function openGroup(index: number) {
  if (groupId.value === index) {
    groupId.value = -1
    return
  }
  groupId.value = index
  void nextTick(() => picker.value?.querySelector('button')?.focus())
}
function dismiss(event: KeyboardEvent) {
  if (!choices.value) return
  event.preventDefault()
  event.stopPropagation()
  rail.value?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus()
  groupId.value = -1
}
</script>

<template>
  <div class="sequence" role="group" aria-label="Meteor entry timeline" @keydown.esc="dismiss">
    <div class="readout">
      <span>Cursor from {{ anchor }}</span>
      <time aria-live="off">{{ offsetText(cursor) }}</time>
    </div>
    <div class="rail" ref="rail">
      <span class="axis"></span>
      <button
        v-for="(group, i) in geometry.groups"
        :key="group.entries[0]!.id"
        type="button"
        class="carbon-icon mark"
        :style="{ left: group.fraction * 100 + '%' }"
        :aria-current="group.entries.some((item) => item.id === selected) || undefined"
        :aria-expanded="group.entries.length > 1 ? groupId === i : undefined"
        :aria-label="
          group.entries.length > 1
            ? group.entries.length + ' meteors near ' + group.entries[0]!.stamp
            : 'Select ' + group.entries[0]!.facts.label
        "
        @click="group.entries.length > 1 ? openGroup(i) : select(group.entries[0]!.id)"
      >
        <Diamond :size="13" aria-hidden="true" /><span v-if="group.entries.length > 1">{{
          group.entries.length
        }}</span>
      </button>
      <i
        v-if="position >= 0 && position <= 1"
        class="cursor"
        :style="{ left: position * 100 + '%' }"
      ></i>
    </div>
    <div class="scale">
      <span>{{ numberLabel(geometry.start) }}</span><span v-if="position < 0">Before range</span
      ><span v-if="position > 1">After range</span><span>{{ numberLabel(geometry.end) }}</span>
    </div>
    <div ref="picker" v-if="choices" class="choices">
      <button
        v-for="item in choices"
        :key="item.id"
        class="carbon-button"
        type="button"
        :aria-current="item.id === selected || undefined"
        :aria-label="'Select ' + item.facts.label"
        @click="select(item.id)"
      >
        <bdi>{{ item.name }}</bdi><small v-if="item.facts.order">{{ item.facts.order }}</small
        ><time>{{ item.stamp }}</time>
      </button>
    </div>
  </div>
</template>

<style scoped>
.sequence {
  padding: 8px 16px 10px;
  border-block: 1px solid var(--carbon-line);
  color: var(--carbon-soft);
  font-size: 13px;
}
.readout,
.scale,
.choices button {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  justify-content: space-between;
  align-items: baseline;
}
time {
  font-family: var(--carbon-mono);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.rail {
  height: 36px;
  margin-inline: 7px;
  position: relative;
}
.axis,
.cursor {
  position: absolute;
  pointer-events: none;
}
.axis {
  left: 0;
  right: 0;
  height: 2px;
  top: calc(50% - 1px);
  background: var(--carbon-edge);
}
.mark {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 36px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 0;
  font-size: 12px;
  color: var(--carbon-text);
}
.mark svg {
  width: 13px;
  height: 13px;
}
.mark svg,
.mark span {
  background: var(--carbon-panel);
}
.mark:is(:hover, :focus-visible) svg,
.mark:is(:hover, :focus-visible) span {
  background: inherit;
}
.mark[aria-current] svg {
  fill: currentColor;
}
.mark[aria-current] {
  font-weight: 650;
}
.mark[aria-current]:not(:hover):not(:focus-visible) {
  background: transparent !important;
}
.cursor {
  top: 50%;
  transform: translate(-50%, -50%);
  width: 1.5px;
  height: 24px;
  background: var(--carbon-text);
}
.cursor::before {
  position: absolute;
  content: '';
  width: 6px;
  height: 6px;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  border-radius: 50%;
  background: var(--carbon-text);
}
@media (forced-colors: active) {
  .axis,
  .cursor,
  .cursor::before {
    forced-color-adjust: none;
    background: CanvasText;
  }
}
.scale {
  font-size: 12px;
  margin-top: -3px;
}
.choices {
  margin-top: 7px;
}
.choices button {
  width: 100%;
  align-items: center;
  text-align: left;
  overflow-wrap: anywhere;
}
.choices button[aria-current] {
  background: var(--carbon-selected);
}
.choices button time {
  margin-left: auto;
}
@media (pointer: coarse), (max-width: 939px), (max-height: 600px) {
  .mark {
    width: 44px;
    height: 44px;
  }
  .rail {
    height: 40px;
    margin-inline: 6px;
  }
  .sequence {
    padding-block: 5px;
  }
}
</style>
