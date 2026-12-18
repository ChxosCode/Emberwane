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
import { useGrip } from '../observer/useGrip'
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
const { cue, events } = useGrip<SheetSize | 'reopen'>(
  () => props.rail,
  (delta) => {
    const collapsed = props.size === 'collapsed'
    if (delta === 'tap') return collapsed ? 'reopen' : 'collapsed'
    if (props.rail) {
      if (delta < 0) return collapsed ? null : 'collapsed'
      return collapsed ? 'reopen' : null
    }
    const next = draggedSize(props.size, delta)
    return next === props.size ? null : next
  },
  (size) => emit('resize', size),
)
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
      :data-grip-direction="cue"
      v-on="events"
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
