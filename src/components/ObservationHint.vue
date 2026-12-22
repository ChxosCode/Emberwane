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
    class="hint carbon-box"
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
  bottom: calc(max(var(--carbon-gap), var(--visible-bottom)) + 65px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: var(--space-1);
  max-width: calc(100vw - 24px);
  width: max-content;
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
  background: var(--carbon-deep);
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
  padding-block: 2px;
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

.hint :deep(.ui-icon) {
  background: transparent;
  border: 0;
  width: var(--carbon-row);
  height: var(--carbon-row);
  flex: none;
}
.hint :deep(.featured button) {
  background: var(--carbon-field);
  color: var(--carbon-text);
  border: 0;
  border-radius: var(--carbon-control);
}
.hint :deep(.featured .replay) {
  background: var(--carbon-main);
  color: var(--carbon-ink);
}
.hint :deep(.ui-icon:hover),
.hint :deep(.featured .inspect:hover) {
  background: var(--carbon-hover);
}
@media (max-width: 559px), (max-width: 760px) and (orientation: portrait) {
  .hint {
    --control-height: var(--target);
    bottom: calc(max(var(--carbon-gap), var(--visible-bottom)) + 128px);
    padding: 3px 3px 3px 10px;
    font-size: 13px;
  }
}
/* Keep the Moon and the tracked meteor visible when the user lingers on
   the prompt. Their separation is smallest on short landscape screens. */
@media (max-height: 630px) {
  .hint.moonlit {
    top: calc(max(var(--visible-top), var(--carbon-gap)) + 120px);
    bottom: auto;
  }
}
@media (min-width: 560px) and (max-height: 475px) {
  .hint.moonlit {
    top: calc(max(var(--visible-top), 6px) + 56px);
    padding-block: 1px;
    font-size: 13px;
  }
}
@media (max-width: 559px) and (max-height: 339px) {
  .hint,
  .hint.moonlit {
    --hint-bottom: calc(max(4px, var(--visible-bottom)) + var(--target) + 10px);
    max-height: calc(var(--available-height) - 3 * var(--target) - 30px);
    top: auto;
    bottom: var(--hint-bottom);
    padding-block: 0;
    overflow: auto;
    align-items: safe center;
    font-size: var(--size-note);
  }
  /* At extreme browser zoom the title already identifies the sky.
     Keep the full introduction in the live region without duplicating it. */
  .intro,
  .hint > span {
    padding-block: 0;
  }
  .intro div {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
</style>
