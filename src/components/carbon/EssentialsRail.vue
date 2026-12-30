<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { ChevronsDown, ChevronsUp, Compass, Library, Orbit, Search, Settings2 } from '@lucide/vue'
import { useShortcutTitle } from '../../observer/shortcuts'

const links = [
  ['sky', Orbit, 'Sky'],
  ['explore', Compass, 'Explore'],
  ['find', Search, 'Find'],
  ['library', Library, 'Library'],
  ['settings', Settings2, 'Settings'],
] as const
export type PrimaryDestination = (typeof links)[number][0]
const props = defineProps<{
  active: PrimaryDestination | null
  dialog?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ choose: [destination: PrimaryDestination] }>()
const shortcut = useShortcutTitle()
const rail = useTemplateRef<HTMLElement>('rail')
const more = useTemplateRef<HTMLButtonElement[]>('more')
const expanded = ref(props.active === 'library')
watch(
  () => props.active,
  (active) => (expanded.value = active === 'library'),
)
watch(expanded, (visible, _, cleanup) => {
  if (!visible) return
  function release(event: Event) {
    if (event.target instanceof Node && !rail.value?.contains(event.target)) expanded.value = false
  }
  document.addEventListener('pointerdown', release, true)
  document.addEventListener('focusin', release, true)
  cleanup(() => {
    document.removeEventListener('pointerdown', release, true)
    document.removeEventListener('focusin', release, true)
  })
})
function close() {
  if (!expanded.value) return
  expanded.value = false
  void nextTick(() => more.value?.[0]?.focus({ preventScroll: true }))
}
function choose(event: MouseEvent, id: PrimaryDestination) {
  const opener = event.currentTarget as HTMLElement
  // Keep an actual return target even in browsers that don't focus a
  // clicked launcher. A collapsed secondary destination returns to More.
  if (id === 'settings' || id === 'library') close()
  else expanded.value = false
  ;(id === 'settings' || id === 'library' ? more.value?.[0] : opener)?.focus({
    preventScroll: true,
  })
  emit('choose', id)
}
</script>
<template>
  <nav
    ref="rail"
    class="essentials carbon-box"
    aria-label="Observation controls"
    :class="{ extended: expanded }"
    @keydown.esc="expanded && ($event.preventDefault(), close())"
  >
    <template v-for="([id, icon, title], index) in links" :key="id">
      <button
        v-if="index === 3"
        ref="more"
        type="button"
        :aria-expanded="expanded"
        :disabled="disabled"
        class="carbon-button more-primary"
        @click="expanded = !expanded"
      >
        <component :is="expanded ? ChevronsUp : ChevronsDown" aria-hidden="true" />
        {{ expanded ? 'Less' : 'More' }}
      </button>
      <button
        v-show="index < 3 || expanded"
        type="button"
        :id="!dialog && id === 'sky' ? 'carbon-sky-toggle' : undefined"
        :aria-label="title"
        :aria-description="
          id === 'settings' ? 'Observation settings and advanced options' : undefined
        "
        :aria-expanded="!dialog && (id === 'sky' || id === 'find') ? active === id : undefined"
        :aria-current="dialog && active === id ? 'page' : undefined"
        :aria-haspopup="id === 'explore' || index >= 3 ? 'dialog' : undefined"
        :disabled="disabled"
        :title="
          id === 'find'
            ? shortcut('Find objects, places and controls', 'N')
            : id === 'settings'
              ? shortcut('Observation settings', 'M')
              : title
        "
        class="carbon-button"
        @click="choose($event, id)"
      >
        <component :is="icon" aria-hidden="true" />{{ title }}
      </button>
    </template>
  </nav>
</template>
<style scoped>
.essentials {
  position: fixed;
  top: calc(max(var(--carbon-gap), var(--visible-top)) + 58px);
  left: max(var(--carbon-gap), env(safe-area-inset-left));
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  width: 72px;
  max-height: calc(
    100dvh - 2 * var(--carbon-gap) - 128px - var(--visible-top) - var(--visible-bottom)
  );
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  background: var(--carbon-deep);
}
.essentials .carbon-button {
  flex-direction: column;
  flex: none;
  gap: 4px;
  font-size: 12px;
  font-weight: 510;
  min-height: max(52px, var(--carbon-row));
  padding: 4px 0;
  letter-spacing: -0.12px;
}
.essentials .carbon-button:is([aria-expanded='true'], [aria-current='page']) {
  color: var(--carbon-ink);
  background: var(--carbon-main);
}
.essentials .more-primary {
  color: var(--carbon-soft);
}
@media (orientation: portrait) and (max-width: 760px), (max-width: 559px) {
  .essentials {
    top: auto;
    bottom: max(var(--carbon-gap), var(--visible-bottom));
    right: max(var(--carbon-gap), env(safe-area-inset-right));
    margin-inline: auto;
    width: min(364px, 100% - 2 * var(--carbon-gap));
    max-height: none;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .essentials .carbon-button {
    min-height: 44px;
    gap: 2px;
  }
  .essentials.extended {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .essentials.extended .carbon-button {
    font-size: clamp(11px, 3vw, 12px);
  }
}
@media (max-width: 362px) {
  .essentials.extended {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-height: 600px),
  (orientation: landscape) and (min-width: 560px) and (max-width: 760px) {
  .essentials {
    width: 60px;
    padding: 3px;
    max-height: calc(100dvh - 128px - var(--visible-top) - var(--visible-bottom));
  }
  .essentials .carbon-button {
    font-size: 11px;
    gap: 2px;
    min-height: 44px;
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-height: 443px) {
  .essentials.extended {
    width: 118px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (forced-colors: active) {
  .essentials .carbon-button:is([aria-expanded='true'], [aria-current='page']) {
    text-decoration: underline;
  }
}
</style>
