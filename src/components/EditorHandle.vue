<script setup lang="ts">
import {
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
} from '@lucide/vue'
import { draggedSize, type SheetSize } from '../observer/useInspectorLayout'
import PanelClose from './PanelClose.vue'
const props = defineProps<{
  title: string
  closeLabel: string
  size: SheetSize
  rail: boolean
  desktop?: boolean
  gripTitle?: string
}>()
const emit = defineEmits<{ resize: [size: SheetSize | 'reopen']; close: [] }>()
let start: number | null = null
let dragged = false
function down(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  dragged = false
  start = props.rail ? event.clientX : event.clientY
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function up(event: PointerEvent) {
  if (!event.isPrimary || start === null) return
  const delta = (props.rail ? event.clientX : event.clientY) - start
  start = null
  if (Math.abs(delta) < 24) return
  dragged = true
  emit('resize', props.rail ? (delta < 0 ? 'collapsed' : 'reopen') : draggedSize(props.size, delta))
}
function toggle(e: MouseEvent) {
  if (!dragged || !e.detail) emit('resize', props.size === 'collapsed' ? 'reopen' : 'collapsed')
}
</script>
<template>
  <div :class="{ 'editor-handle': !desktop }">
    <slot v-if="desktop" name="heading" />
    <button
      v-else
      data-resize-editor
      class="handle-grip"
      :aria-label="(size === 'collapsed' ? 'Reopen ' : 'Collapse ') + title"
      :aria-description="size === 'collapsed' && gripTitle !== title ? gripTitle : undefined"
      :aria-expanded="size !== 'collapsed'"
      @pointerdown="down"
      @pointercancel="start = null"
      @pointerup="up"
      @click="toggle"
    >
      <component
        :is="
          rail
            ? size === 'collapsed'
              ? PanelLeftOpen
              : PanelLeftClose
            : size === 'collapsed'
              ? ChevronUp
              : ChevronDown
        "
      />
      <span>{{ gripTitle ?? title }}</span>
    </button>
    <!-- Sibling controls retain focus across breakpoints and never start a drag. -->
    <slot v-if="desktop || size !== 'collapsed'" name="context" />
    <button
      v-if="!desktop && !rail && size !== 'collapsed'"
      data-resize-editor
      class="ui-icon"
      :aria-label="size === 'expanded' ? 'Use half-height editor' : 'Expand editor'"
      @click="emit('resize', size === 'expanded' ? 'intermediate' : 'expanded')"
    >
      <Minimize2 v-if="size === 'expanded'" /><Maximize2 v-else />
    </button>
    <PanelClose :label="closeLabel" @click="emit('close')" />
  </div>
</template>
