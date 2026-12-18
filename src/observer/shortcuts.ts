import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'

const preference: InjectionKey<Ref<boolean>> = Symbol('singleKeyShortcuts')

export function provideShortcuts() {
  const enabled = ref(true)
  provide(preference, enabled)
  return enabled
}

export function useShortcuts() {
  return inject(preference)!
}

export function shortcutTitle(label: string, key: string | undefined, enabled: boolean) {
  return enabled && key ? label + ' (' + key + ')' : label
}

export function useShortcutTitle() {
  const enabled = useShortcuts()
  return (label: string, key: string | undefined) => shortcutTitle(label, key, enabled.value)
}

// Option-J/L on macOS produces a character that differs from the physical key.
// Other modified keys belong to the browser or the operating system.
export function shortcutKey(
  event: Pick<
    KeyboardEvent,
    'defaultPrevented' | 'isComposing' | 'metaKey' | 'ctrlKey' | 'altKey' | 'code' | 'key'
  >,
  enabled: boolean,
  inspecting: boolean,
): string | null {
  if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey) return null
  const key =
    event.altKey && ['KeyJ', 'KeyL'].includes(event.code)
      ? event.code.slice(3).toLowerCase()
      : event.key.toLowerCase()
  if (event.altKey && (!inspecting || !['j', 'l'].includes(key))) return null
  if (!enabled && key.length === 1 && key !== ' ') return null
  return key
}

export function nativeKey(target: EventTarget | null, key: string) {
  if (!(target instanceof Element)) return false
  if (
    target.closest('select, textarea') ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
    return true
  if (target instanceof HTMLInputElement && target.type !== 'checkbox') {
    // Validated numbers consume Escape themselves while a draft is active.
    // A clean field and a slider can dismiss their enclosing surface.
    if (key === 'escape' && (target.type === 'range' || target.closest('.number-field')))
      return false
    return true
  }
  return key === ' ' && !!target.closest('button, summary, a[href], input, [role="button"]')
}

export const modelKeys = ['empirical', 'classical', 'thermal', 'experiment'] as const

export function repeatableShortcut(key: string) {
  return ['j', 'l', '-', '+', '=', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)
}
