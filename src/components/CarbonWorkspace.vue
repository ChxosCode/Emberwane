<script setup lang="ts">
import { research } from '../exploration/research'
import { civil, displayDate } from '../exploration/civil'
import { computed, nextTick, ref, watch, useTemplateRef, onMounted, onBeforeUnmount } from 'vue'
import {
  Compass,
  FolderOpen,
  SlidersHorizontal,
  Clapperboard,
  Layers,
  Pause,
  Scan,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  ChartNoAxesCombined,
} from '@lucide/vue'
import EssentialsRail, { type PrimaryDestination } from './carbon/EssentialsRail.vue'
import { type CarbonPage, useCarbonWorkspace, provideFold } from '../observer/carbonWorkspace'
import { useActionLayout } from '../observer/compactLayout'
import { useShortcuts, nativeKey, shortcutKey } from '../observer/shortcuts'
const props = defineProps<{
  page: CarbonPage
  heldZone?: string | undefined
  previewPlace?: string | undefined
  locked?: boolean
  plain?: boolean
  hidden?: boolean
  timeline?: boolean
  dirty?: 'settings' | 'edit' | 'meteors' | undefined
}>()
const emit = defineEmits<{ leave: []; live: [section: 'sky' | 'find'] }>()
const essentials = computed(() => props.page === 'explore' || props.page === 'library')
function heldTime() {
  const utc = rail.heldUtc()
  if (!props.heldZone) return new Date(utc).toISOString().slice(11, 19) + ' UTC'
  const local = civil(utc, props.heldZone)
  return displayDate(local.date) + ' · ' + local.clock.slice(0, 5) + ' ' + local.short
}
function primary(page: PrimaryDestination) {
  if (props.locked) return
  if (page === 'sky' || page === 'find') {
    rail.protectDrafts(() => {
      emit('leave')
      void nextTick(() => emit('live', page))
    })
  } else if (page === props.page) rail.protectDrafts(() => emit('leave'))
  else navigate(page)
}
const rail = useCarbonWorkspace()
const shortcuts = useShortcuts()
const { compact, rail: side } = useActionLayout()
const folded = provideFold()
function liveSky() {
  rail.protectDrafts(
    () => {
      const previewing = !!props.previewPlace
      emit('leave')
      if (!previewing) rail.showSky()
    },
    { active: props.dirty },
  )
}
const panel = useTemplateRef('panel')
const root = useTemplateRef('root')
const toggle = useTemplateRef('toggle')
const plot = useTemplateRef('plot')
const width = ref(innerWidth)
const plotHeight = ref(0)
const sizeObserver = new ResizeObserver(([entry]) => {
  if (entry) plotHeight.value = Math.ceil(entry.target.getBoundingClientRect().height)
})
watch(
  plot,
  (el) => {
    sizeObserver.disconnect()
    if (el) sizeObserver.observe(el)
  },
  { flush: 'post' },
)
onBeforeUnmount(() => sizeObserver.disconnect())
const available = computed(() => rail.available && !props.plain)
const expanded = computed(() => rail.expanded && !compact.value && width.value >= 1050)
const destinations = useTemplateRef('destinations')
// A browser minimum font size may enlarge glyphs without changing the
// viewport or em breakpoints. Measure the real labels, including after
// a font change. Keep them measurable in the icon-only layout.
watch(
  [destinations, expanded],
  ([nav, wide], _, cleanup) => {
    if (!nav || wide) return
    const labels = [...nav.querySelectorAll('span')]
    const fit = new ResizeObserver(() => {
      nav.classList.toggle(
        'cw-icons',
        labels.some((label) => label.offsetWidth > label.parentElement!.clientWidth),
      )
    })
    // The rail's own height changes when its labels collapse.
    fit.observe(root.value!)
    for (const label of labels) fit.observe(label)
    cleanup(() => {
      fit.disconnect()
      nav.classList.remove('cw-icons')
    })
  },
  { flush: 'post' },
)
const items = [
  ['explore', 'Explore', 'Guided examples', Compass],
  [
    'library',
    'Library',
    research ? 'Saved skies and Resume' : 'Saved observations and Resume',
    FolderOpen,
  ],
  ['settings', 'Observation', 'Shower, place and time', SlidersHorizontal],
  ['scenario', 'Scenario', 'Opening and composition', Clapperboard],
  ['edit', 'Opening', 'Frame the first view', Scan],
  ['meteors', 'Meteors', 'Timing and location', Sparkles],
] as const
const destinationsShown = items.filter(
  ([id]) => research || id === 'explore' || id === 'library' || id === 'settings',
)
function navigate(page: CarbonPage) {
  if (props.locked) return
  if (props.page === page) {
    folded.value = false
    return
  }
  emit('leave')
  rail.navigate(page)
}
function toggleTimeline() {
  if (rail.showTimeline && plot.value?.contains(document.activeElement))
    toggle.value?.focus({ preventScroll: true })
  rail.showTimeline = !rail.showTimeline
}
const timelineVisible = computed(() => research && props.timeline && rail.showTimeline)
function keys(event: KeyboardEvent) {
  if (
    !root.value?.closest('dialog[open]') ||
    props.hidden ||
    props.locked ||
    !root.value.closest('dialog')?.contains(event.target as Node) ||
    event.repeat
  )
    return
  const k = shortcutKey(event, shortcuts.value, true)
  if (!k || nativeKey(event.target, k)) return
  if (k === 'a' && timelineVisible.value) rail.attached = !rail.attached
  else if (k === 't' && research && props.timeline) toggleTimeline()
  else if (k === 'k' && panel.value?.querySelector<HTMLElement>('.cw-fold')?.offsetHeight) {
    folded.value = !folded.value
    panel.value.querySelector<HTMLButtonElement>('.cw-fold')?.focus({ preventScroll: true })
  } else return
  event.preventDefault()
}
watch(
  () => [props.page, props.locked, rail.resetToken],
  () => {
    folded.value = false
  },
)
watch(folded, async (collapsed) => {
  if (collapsed)
    await nextTick(() =>
      panel.value?.querySelector<HTMLButtonElement>('.cw-fold')?.focus({ preventScroll: true }),
    )
})
function resized() {
  width.value = innerWidth
}
onMounted(() => {
  window.addEventListener('resize', resized)
  window.addEventListener('keydown', keys)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', resized)
  window.removeEventListener('keydown', keys)
})
defineExpose({
  unfold() {
    folded.value = false
  },
})
</script>
<template>
  <div
    v-show="!hidden"
    ref="root"
    class="cw-stage"
    :style="plotHeight ? { '--cw-plot-height': plotHeight + 'px' } : undefined"
    :data-page="page"
    :class="{
      'cw-plain': !available,
      'cw-side': side,
      'cw-phone': compact && !side,
      'cw-wide': expanded && !essentials,
      'cw-essentials': essentials && available,
      'cw-folded': folded,
      'cw-attached': timelineVisible && rail.attached,
      'cw-detached': timelineVisible && !rail.attached,
    }"
  >
    <EssentialsRail
      v-if="available && (page === 'explore' || page === 'library')"
      dialog
      :disabled="locked"
      :active="page"
      @choose="primary"
    />
    <nav
      v-else-if="available"
      ref="destinations"
      class="cw-rail"
      aria-label="Workspace destinations"
    >
      <button
        v-if="!compact && width >= 1050"
        type="button"
        class="cw-expand"
        :aria-label="expanded ? 'Collapse navigation' : 'Expand navigation'"
        :aria-expanded="expanded"
        @click="rail.expanded = !rail.expanded"
      >
        <span v-if="expanded">Workspaces</span
        ><component :is="expanded ? PanelLeftClose : PanelLeftOpen" :size="17" aria-hidden="true" />
      </button>
      <button
        v-for="[id, name, description, icon] of destinationsShown"
        type="button"
        :key="id"
        :aria-label="'Go to ' + name"
        :aria-description="rail.drafts[id] ? 'Resume draft' : description"
        :title="rail.drafts[id] ? name + ' · Resume draft' : name"
        :aria-current="id === page ? 'page' : undefined"
        :data-draft="rail.drafts[id] || undefined"
        :disabled="locked"
        @click="navigate(id)"
      >
        <component :is="icon" :size="17" aria-hidden="true" />
        <span
          >{{ name
          }}<small v-if="expanded">{{
            rail.drafts[id] ? 'Resume draft' : description
          }}</small></span
        >
      </button>
    </nav>
    <div class="cw-hud" v-if="available && page !== 'edit' && !locked">
      <span v-if="previewPlace" class="preview-place"
        ><Scan :size="15" aria-hidden="true" />Preview · {{ previewPlace }}</span
      >
      <time
        v-else
        class="ui-number"
        :datetime="new Date(rail.heldUtc()).toISOString()"
        role="timer"
        aria-label="Held observation time"
        ><Pause :size="13" aria-hidden="true" />{{ heldTime() }}</time
      >
      <button
        type="button"
        :title="
          previewPlace ? 'Return to the held observation' : 'Close workspace and show In this sky'
        "
        @click="liveSky"
      >
        <Layers :size="15" aria-hidden="true" />Live sky
      </button>
    </div>
    <div class="cw-stack">
      <div class="cw-panel" ref="panel">
        <slot />
        <button
          type="button"
          v-if="research && timeline"
          class="cw-timeline-toggle carbon-icon"
          ref="toggle"
          :title="rail.showTimeline ? 'Hide event timeline' : 'Show event timeline'"
          aria-label="Event timeline"
          :aria-keyshortcuts="shortcuts ? 'T' : undefined"
          :aria-pressed="rail.showTimeline"
          @click="toggleTimeline"
        >
          <ChartNoAxesCombined :size="16" aria-hidden="true" />
        </button>
      </div>
      <div v-if="timelineVisible" class="cw-plot" ref="plot"><slot name="timeline" /></div>
    </div>
  </div>
</template>

<style scoped>
.preview-place {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 9px;
  font-size: 13px;
  line-height: 1.3;
  background: var(--carbon-deep);
  border-radius: 4px;
  overflow-wrap: anywhere;
}
.cw-phone .preview-place {
  max-width: 62%;
  box-shadow: var(--carbon-shadow);
}
.cw-phone .cw-hud:has(.preview-place) {
  flex-direction: row-reverse;
}

.cw-essentials:not(.cw-phone) {
  --cw-nav: 72px;
}
.cw-essentials:not(.cw-phone) .essentials {
  position: absolute;
  top: var(--cw-top);
  max-height: var(--cw-room);
}
@media (max-height: 443px) {
  .cw-essentials.cw-side:has(.extended) {
    --cw-nav: 118px;
  }
}
.cw-essentials.cw-side {
  --cw-nav: 60px;
}
.cw-essentials.cw-phone .essentials {
  position: absolute;
  bottom: var(--cw-bottom);
}
.cw-phone.cw-essentials .cw-stack {
  bottom: calc(var(--cw-bottom) + 62px);
}
.cw-phone.cw-essentials .cw-hud {
  top: var(--cw-top);
}
@media (max-width: 362px) {
  .cw-phone.cw-essentials:has(.extended) {
    --cw-nav: 108px;
  }
  .cw-phone.cw-essentials:has(.extended) .cw-stack {
    bottom: calc(var(--cw-bottom) + 108px);
  }
}
:global(:root[data-keyboard] .cw-stage .essentials) {
  display: none;
}
</style>
