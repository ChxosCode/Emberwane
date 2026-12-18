<script setup lang="ts">
import { computed, ref } from 'vue'
import { examples, type FeaturedMeteor } from '../observer/examples'
import type { OpeningHint } from '../observer/openingHints'
import PanelClose from './PanelClose.vue'
import FeaturedActions from './FeaturedActions.vue'

const props = defineProps<{ meteor: FeaturedMeteor | null; phase: OpeningHint | null }>()
defineEmits<{
  dismiss: []
  replay: [meteor: FeaturedMeteor]
  inspect: [meteor: FeaturedMeteor]
}>()

const direction = {
  watch: 'Watch near the center.',
  watchPerseids: 'Look high in the south.',
  moonlit: 'Look below the Moon.',
}
const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const guide = computed(() => props.meteor && examples[props.meteor.id])

// Keep the buttons in place until a visitor finishes interacting. Pointer
// entry on a touch screen doesn't imply hover after the tap ends.
const hovering = ref(false)
const focused = ref(false)
const pressing = ref(false)
const visible = computed<OpeningHint | null>((previous) =>
  previous && (hovering.value || focused.value || pressing.value) ? previous : props.phase,
)
function release() {
  // A touch's synthetic click follows pointerup and pointerleave.
  requestAnimationFrame(() => (pressing.value = false))
}
</script>

<template>
  <div
    v-if="visible"
    class="hint glass"
    :class="{ moonlit: meteor?.id === 'moonlit' }"
    @pointerover="
      hovering = $event.pointerType === 'mouse' && !!($event.target as Element).closest('button')
    "
    @pointerleave="hovering = false"
    @pointerdown="pressing = $event.pointerType !== 'mouse'"
    @pointerup="release"
    @pointercancel="pressing = false"
    @focusin="focused = true"
    @focusout="
      focused = ($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node | null)
    "
  >
    <div v-if="visible === 'introduction' && guide && meteor" role="status" class="intro">
      <div>
        <strong>{{ guide.shower.name }}</strong> · Chicago ·
        {{ date.format(guide.observation.epochUtcMs) }}
      </div>
      Simulated sky · {{ direction[meteor.id] }}
    </div>
    <FeaturedActions
      v-else-if="visible === 'actions' && meteor"
      floating
      :meteor="meteor"
      @replay="$emit('replay', $event)"
      @inspect="$emit('inspect', $event)"
    />
    <span v-else role="status">Drag to look around · Scroll or pinch to zoom</span>
    <PanelClose label="Dismiss navigation hint" @click="$emit('dismiss')" />
  </div>
</template>

<style scoped>
.hint {
  position: absolute;
  bottom: max(120px, calc(12vh + 40px), calc(94px + env(safe-area-inset-bottom)));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: var(--space-1);
  max-width: calc(100vw - 24px);
  width: max-content;
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
  border-radius: var(--radius-dialog);
  font-size: var(--size-body);
  line-height: 1.4;
  pointer-events: auto;
  transition: opacity var(--state-time);
}
@starting-style {
  .hint {
    opacity: 0;
  }
}
.intro {
  padding-block: var(--space-1);
}
.intro div {
  color: var(--secondary);
  font-size: var(--size-note);
}
.intro strong {
  font-weight: 550;
  color: var(--action-hover);
}
:global(main:has(dialog[open]) .hint) {
  display: none;
}
@media (max-width: 860px) {
  .hint {
    bottom: max(144px, calc(126px + env(safe-area-inset-bottom)));
  }
}
@media (max-width: 760px), (max-height: 600px), (pointer: coarse) {
  .hint {
    --control-height: var(--target);
    padding-left: var(--space-3);
  }
}
@media (min-width: 560px) and (max-height: 600px) {
  .hint {
    bottom: max(80px, calc(68px + env(safe-area-inset-bottom)));
  }
}
/* A focused or hovered cue can outlast the lead-in. The Moonlit head
   crosses the lower part of the screen, around 63% of the viewport. */
@media (max-height: 630px) {
  .hint.moonlit {
    top: calc(116px + env(safe-area-inset-top));
    bottom: auto;
  }
}
/* Leave the Moon itself visible between the cue and the meteor. Fit
   between the date and shower handles on a short, wide display. */
@media (min-width: 560px) and (max-height: 475px) {
  .hint.moonlit {
    top: calc(56px + env(safe-area-inset-top));
    left: calc(50% - var(--space-3));
    max-width: calc(100vw - 306px);
    padding-left: var(--space-2);
    font-size: var(--size-note);
  }
}
@media (max-width: 559px) and (max-height: 339px) {
  .hint,
  .hint.moonlit {
    --hint-bottom: calc(var(--short-panel-bottom) + var(--target) + var(--space-2));
    top: auto;
    bottom: var(--hint-bottom);
    max-height: calc(100dvh - var(--short-panel-top) - var(--hint-bottom));
    overflow: auto;
    align-items: safe center;
    font-size: var(--size-note);
    padding-block: 0;
  }
  .intro {
    padding-block: 0;
  }
}
@media (max-width: 559px) and (max-height: 249px) {
  .hint,
  .hint.moonlit {
    --hint-bottom: var(--short-panel-bottom);
  }
}
</style>
