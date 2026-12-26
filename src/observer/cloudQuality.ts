import { inject, provide, reactive, type InjectionKey } from 'vue'
import type { CloudQuality, CloudQualityPreference } from '../renderer/clouds/profiles'

export const cloudQualityLabels = {
  linear: 'Performance',
  balanced: 'Balanced',
  detail: 'Detail',
  high: 'High',
} as const satisfies Record<CloudQuality, string>

const storageKey = 'emberwane.cloudQuality'
type Paint = (apply: () => void, undo: () => void) => void

function supported(value: string | null): value is CloudQuality {
  return value !== null && Object.hasOwn(cloudQualityLabels, value)
}

function readPreference(): CloudQuality {
  try {
    const saved = window.localStorage.getItem(storageKey)
    if (supported(saved)) return saved
  } catch {
    // Blocked or unavailable storage leaves the local selector usable.
  }
  return 'balanced'
}

// The controller is scoped to the viewer. Weather, scenarios and private
// checkpoints never own the graphics preference or the failed request.
export function createCloudQuality(paint: Paint) {
  const state = reactive({
    value: readPreference(),
    unavailable: null as CloudQuality | null,
    localOnly: false,
  })
  function persist() {
    try {
      window.localStorage.setItem(storageKey, state.value)
      state.localOnly = false
    } catch {
      state.localOnly = true
    }
  }
  function recovered(failed: CloudQuality, replacement: CloudQuality) {
    state.value = replacement
    state.unavailable = failed
    persist()
  }
  function choose(request: string) {
    if (!supported(request) || request === state.value) return
    const previous = state.value
    state.unavailable = null
    try {
      paint(
        () => {
          state.value = request
        },
        () => {
          state.value = previous
        },
      )
      if (state.value === request) persist()
    } catch {
      state.value = previous
      state.unavailable = request
    }
  }
  return Object.assign(state, { choose, recovered }) satisfies CloudQualityPreference
}

const key: InjectionKey<ReturnType<typeof createCloudQuality>> = Symbol('cloudQuality')

export function provideCloudQuality(paint: Paint) {
  const controller = createCloudQuality(paint)
  provide(key, controller)
  return controller
}

export function useCloudQuality() {
  return inject(key)!
}
