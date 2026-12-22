import { inject, provide, watch, type InjectionKey } from 'vue'

interface Surface {
  element: HTMLElement
  dismiss: () => void
  overlay?: boolean
  reopen?: (includeExpanded: boolean) => boolean
}

function createSurfaces() {
  // The sky and activity panels may both be open. Registration order
  // records which was opened or used last if focus leaves both.
  const open = new Set<Surface>()
  function register(surface: Surface) {
    const activate = () => {
      open.delete(surface)
      open.add(surface)
    }
    activate()
    surface.element.addEventListener('focusin', activate)
    surface.element.addEventListener('pointerdown', activate)
    return () => {
      open.delete(surface)
      surface.element.removeEventListener('focusin', activate)
      surface.element.removeEventListener('pointerdown', activate)
    }
  }

  function dismiss() {
    const visible = [...open]
      .reverse()
      .filter(({ element }) => element.getClientRects().length && !element.closest('[inert]'))
    const focused = document.activeElement
    // The floating Sky and activity launchers live outside their panels.
    // Escape on either follows the same ownership as focus inside its panel.
    const controls = focused?.getAttribute('aria-controls')
    const controlled = controls ? document.getElementById(controls) : null
    const surface =
      visible.find((s) => s.overlay) ??
      visible.find((s) => s.element.contains(focused) || s.element.contains(controlled)) ??
      visible[0]
    if (!surface) return false
    const details = focused?.closest('details[open]')
    if (details instanceof HTMLDetailsElement && surface.element.contains(details)) {
      details.open = false
      details.querySelector('summary')?.focus({ preventScroll: true })
    } else surface.dismiss()
    return true
  }

  function reopenTool(includeExpanded = false) {
    return [...open].some((s) => s.reopen?.(includeExpanded))
  }
  return { register, dismiss, reopenTool }
}

const key: InjectionKey<ReturnType<typeof createSurfaces>> = Symbol('navigation surfaces')

export function provideNavigationSurfaces() {
  const surfaces = createSurfaces()
  provide(key, surfaces)
  return surfaces
}

export function useNavigationSurfaces() {
  return inject(key)!
}

/** Keep dismissal in the component that owns the active surface. The
 * watcher unregisters on collapse, replacement and unmount. */
export function useNavigationSurface(
  current: () => HTMLElement | null,
  actions: Omit<Surface, 'element'>,
) {
  const surfaces = useNavigationSurfaces()
  watch(
    current,
    (element, _, cleanup) => {
      if (element) cleanup(surfaces.register({ element, ...actions }))
    },
    { flush: 'post', immediate: true },
  )
}
