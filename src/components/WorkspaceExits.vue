<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { ArrowLeft, ArrowRightFromLine, ChevronDown, LogOut, Orbit } from '@lucide/vue'
import { exitsFor, type Destinations, type Exit } from '../observer/navigation'
import { useShortcutTitle } from '../observer/shortcuts'
import PanelClose from './PanelClose.vue'

const props = defineProps<{
  actions: Destinations
  inspecting: boolean
  study: boolean
  visiting: boolean
  compact: boolean
}>()
const emit = defineEmits<{ choose: [exit: Exit]; open: [] }>()
const shortcut = useShortcutTitle()
const dialog = useTemplateRef('dialog')
const icons = { leave: LogOut, return: ArrowLeft, continue: ArrowRightFromLine, flight: Orbit }
const layout = computed(() =>
  exitsFor(props.inspecting, props.study, props.visiting, props.compact),
)
const primary = computed(() => layout.value.primary)
const menu = computed(() => layout.value.grouped && !props.compact)

function open() {
  emit('open')
  dialog.value?.showModal()
}
function choose(action: Exit) {
  dialog.value?.close()
  emit('choose', action)
}
watch(menu, () => dialog.value?.close(), { flush: 'sync' })
</script>

<template>
  <div class="exits">
    <button
      v-if="primary"
      :key="primary"
      type="button"
      class="glass primary"
      :data-exit="primary"
      :class="{ visit: visiting }"
      :aria-label="actions[primary].label"
      :aria-description="actions[primary].detail"
      :title="shortcut(actions[primary].detail, primary === 'return' ? 'I' : undefined)"
      @click="choose(primary)"
    >
      <component :is="icons[primary]" :size="16" aria-hidden="true" />
      <span>
        {{ actions[primary].label }}
        <small v-if="study"
          ><span v-if="visiting">Example<span class="return-rule"> · </span></span
          ><span :class="{ 'return-rule': visiting }">{{ actions[primary].hint }}</span></small
        >
      </span>
    </button>
    <button
      v-if="menu"
      type="button"
      class="glass"
      aria-haspopup="dialog"
      aria-controls="workspace-exits"
      @click="open"
    >
      Other exits <ChevronDown :size="14" aria-hidden="true" />
    </button>
    <button
      v-else-if="!layout.grouped && layout.other.length"
      type="button"
      class="glass continue"
      data-exit="continue"
      :aria-label="actions.continue.label"
      :aria-description="actions.continue.detail"
      :title="actions.continue.detail"
      @click="choose('continue')"
    >
      <ArrowRightFromLine :size="16" aria-hidden="true" />
      {{ actions.continue.label }} <small>Opens paused</small>
    </button>
    <dialog
      v-if="layout.grouped"
      id="workspace-exits"
      ref="dialog"
      aria-labelledby="exits-title"
      @click.self="dialog?.close()"
    >
      <h2 id="exits-title">Other exits</h2>
      <PanelClose label="Close other exits" class="close" @click="dialog?.close()" />
      <Teleport to="#more-exits" :disabled="!compact" defer>
        <div class="destinations" role="group" aria-label="Navigation">
          <button
            v-for="action in layout.other"
            :key="action"
            :data-exit="action"
            class="ui-button"
            type="button"
            :aria-label="actions[action].label"
            :aria-description="actions[action].detail"
            @click="choose(action)"
          >
            <component :is="icons[action]" :size="18" aria-hidden="true" />
            <span
              >{{ actions[action].label }}<small>{{ actions[action].detail }}</small></span
            >
          </button>
        </div>
      </Teleport>
    </dialog>
  </div>
</template>

<style scoped>
.exits {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}
.exits:not(:has(> button)) {
  display: none;
}
.exits > button {
  display: flex;
  align-items: center;
  gap: 6px;
  height: var(--icon-size);
  padding: 0 var(--space-3);
  border-radius: 999px;
  font-size: var(--size-body);
  white-space: nowrap;
}
.exits > button:hover {
  border-color: var(--action);
}
.primary {
  font-weight: 550;
}
.primary.visit {
  color: var(--action-hover);
}
.primary span {
  line-height: 1.15;
}
.primary small {
  display: block;
  font-weight: 450;
  font-size: var(--size-axis);
  color: var(--secondary);
}
.continue small {
  font-size: var(--size-note);
  color: var(--secondary);
}
/* Keep both exit labels on crowded desktops. The confirmation of paused
   playback remains in the action's title and accessible description. */
@media (min-width: 1180px) and (max-width: 1499px) {
  .continue small {
    display: none;
  }
}
dialog {
  width: min(390px, 94vw);
  padding: var(--space-5);
  pointer-events: auto;
  text-shadow: none;
}
.destinations {
  display: grid;
  gap: var(--space-1);
}
.destinations button {
  text-align: left;
  justify-content: flex-start;
  min-height: var(--target);
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  font-weight: 550;
}
.destinations svg {
  color: var(--mint);
  flex: none;
}
.destinations button[aria-label='Leave example'] svg {
  color: var(--action-hover);
}
.destinations small {
  display: block;
  color: var(--secondary);
  line-height: 1.35;
  margin-top: var(--space-1);
  font-size: var(--size-note);
  font-weight: 400;
}
@media (min-width: 761px) and (max-width: 1259px), (max-width: 399px) {
  .exits > button {
    font-size: var(--size-note);
    padding-inline: var(--space-2);
  }
  .exits > button svg {
    display: none;
  }
}
@media (max-width: 360px) {
  .exits > button {
    padding-inline: 6px;
  }
}
/* Leave Tools its intrinsic width even with wider word and letter spacing. */
@media (max-width: 379px) {
  .primary span {
    max-width: calc(100vw - 224px);
    white-space: normal;
    text-wrap: balance;
  }
}
</style>
