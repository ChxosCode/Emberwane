import { inject, provide, reactive, type InjectionKey } from 'vue'

export type DiskScale = 'astronomical' | 'enhanced'
const key = 'emberwane.diskScale'

function read(): DiskScale {
  try {
    const choice = window.localStorage.getItem(key)
    if (choice === 'astronomical' || choice === 'enhanced') return choice
  } catch {
    // Private or embedded browsers may deny storage entirely.
  }
  return 'enhanced'
}

// A display choice belongs to the viewer, outside observations and checkpoints.
export function createDiskPreference(repaint: () => void) {
  const state = reactive({ value: read(), localOnly: false })
  function choose(request: string) {
    if (request !== 'astronomical' && request !== 'enhanced') return
    if (state.value === request) return
    state.value = request
    repaint()
    try {
      window.localStorage.setItem(key, request)
      state.localOnly = false
    } catch {
      state.localOnly = true
    }
  }
  return Object.assign(state, { choose })
}

const preference: InjectionKey<ReturnType<typeof createDiskPreference>> = Symbol('diskPreference')

export function provideDiskPreference(repaint: () => void) {
  const controller = createDiskPreference(repaint)
  provide(preference, controller)
  return controller
}

export function useDiskPreference() {
  return inject(preference)!
}
