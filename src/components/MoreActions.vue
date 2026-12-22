<script setup lang="ts">
import { ref } from 'vue'
import PanelClose from './PanelClose.vue'
import { availableFocusTarget } from '../observer/usePanelFocus'

const dialog = ref<HTMLDialogElement | null>(null)
let resume: HTMLElement | null = null

function close() {
  dialog.value?.close()
}

// Close before dispatching an action so native dialog focus returns to More
// before an action opens another dialog, starts a study or hides the interface.
function activate(event: MouseEvent) {
  const button = event.target instanceof Element && event.target.closest('button')
  if (
    button &&
    !button.matches(':disabled') &&
    (button.closest('.jumps') ||
      !button.matches('[aria-pressed], [aria-expanded], #more-camera .ui-icon'))
  )
    close()
}

function show() {
  const menu = dialog.value
  if (!menu) return
  const target = resume
  resume = null
  menu.showModal()
  menu.scrollTo(0, 0)
  if (target && menu.contains(target) && availableFocusTarget(target)) {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center' })
  }
}

function focusOnOpen(target: HTMLElement, launcher: HTMLButtonElement | null): boolean {
  const menu = dialog.value
  if (!launcher || !menu || menu.open || !menu.contains(target) || target.matches(':disabled'))
    return false
  launcher.focus({ preventScroll: true })
  if (document.activeElement !== launcher) return false
  resume = target
  launcher.addEventListener('blur', () => (resume = null), { once: true })
  return true
}

// Teleport keeps the actual button or select, but moving it drops DOM focus.
// Only hand off if it crossed the menu boundary and nobody else took focus.
function beforeReflow(focused: Element | null) {
  const menu = dialog.value
  const source = resume ?? focused
  if (!menu || !(source instanceof HTMLElement) || source === document.body) return
  const inside = menu.contains(source)
  const exit = source.dataset.exit
  return (launcher: HTMLButtonElement | null) => {
    const active = document.activeElement
    if (active !== document.body && active !== focused && active !== launcher) return
    if (document.querySelector('dialog[open]') && !menu.open) return
    // Inline exits are remounted. A grouped desktop exit belongs to a
    // separate dialog, so focus its launcher without opening a second menu.
    const target = exit
      ? (document.querySelector<HTMLElement>(`[data-exit="${exit}"]`) ?? source)
      : source
    if (!inside) {
      focusOnOpen(target, launcher)
    } else if (!menu.contains(target)) {
      const destination = target.closest('#workspace-exits')
        ? document.querySelector<HTMLButtonElement>('[aria-controls="workspace-exits"]')
        : target
      if (destination && availableFocusTarget(destination)) {
        close()
        destination.focus({ preventScroll: true })
      } else if (menu.open) {
        menu.querySelector('button')?.focus()
      }
    }
  }
}
defineExpose({ show, close, beforeReflow, focusOnOpen })
</script>
<template>
  <dialog ref="dialog" aria-labelledby="more-title" @click.self="close" @click.capture="activate">
    <div class="heading">
      <h2 id="more-title">More actions</h2>
      <PanelClose label="Close more actions" @click="close" />
    </div>
    <div class="actions ui-controls">
      <div id="more-exits"></div>
      <div id="more-playback" class="ui-controls"></div>
      <div id="more-camera" class="ui-controls"></div>
      <div id="more-display"></div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(380px, 94vw);
  padding-inline: var(--space-4);
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding-top: 64px;
  pointer-events: auto;
}
.heading {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) 0;
  background: var(--panel);
}
h2 {
  margin-bottom: 0;
}
.heading button,
.actions :deep(button),
.actions :deep(select) {
  min-height: var(--target);
}
.heading button {
  width: var(--target);
}
.actions {
  display: grid;
  gap: var(--space-3);
  padding-bottom: var(--space-4);
}
#more-playback:not(:has(button, select, input)),
#more-camera:not(:has(button, select, input)),
#more-exits:not(:has(button)) {
  display: none;
}
.actions > div {
  display: grid;
  gap: var(--space-1);
}
#more-display :deep(button) {
  gap: var(--space-3);
  padding-inline: var(--space-3);
  justify-content: flex-start;
}
#more-display :deep(svg) {
  width: 18px;
  height: 18px;
  color: var(--mint);
}
@media (orientation: landscape) and (max-height: 480px) and (min-width: 520px) {
  dialog.carbon-surface {
    width: min(520px, 94vw);
    border-radius: var(--carbon-radius);
  }
  .carbon-surface #more-display {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
  }
  .carbon-surface #more-display :deep(button) {
    overflow-wrap: anywhere;
    gap: var(--space-2);
    padding: 4px 8px;
  }
}
</style>
