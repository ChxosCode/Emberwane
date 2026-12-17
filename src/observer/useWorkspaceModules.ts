import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { FlightInspection } from './useFlightInspection'
import { useCalculationTiming } from './calculationTiming'

// Resolve only the selected destination. Successful modules can be reused on
// return, but a stale rejection must never open an error over another study.
const loaders = {
  Flight: () => import('../components/FlightInspector.vue'),
  Train: () => import('../components/TrainInspector.vue'),
  Recovery: () => import('../components/RecoveryInspector.vue'),
}
type Workspace = keyof typeof loaders
type Inspector<T extends Workspace> = Awaited<ReturnType<(typeof loaders)[T]>>['default']

export function useWorkspaceModules(ui: FlightInspection, hold: (held: boolean) => void) {
  const FlightInspector = shallowRef<Inspector<'Flight'>>()
  const TrainInspector = shallowRef<Inspector<'Train'>>()
  const RecoveryInspector = shallowRef<Inspector<'Recovery'>>()
  const timing = useCalculationTiming()
  const pending = ref<Workspace | null>(null)
  const failed = ref(false)
  let token = 0

  async function request<T extends Workspace>(name: T, install: (component: Inspector<T>) => void) {
    const owner = token
    pending.value = name
    hold(true)
    timing.begin()
    try {
      const result = await loaders[name]()
      if (owner !== token) return
      install(result.default as Inspector<T>)
      pending.value = null
      hold(false)
    } catch {
      if (owner === token) failed.value = true
    } finally {
      if (owner === token) timing.end()
    }
  }

  function load() {
    token++
    failed.value = false
    if (ui.inspecting) {
      if (ui.recoveryMode) {
        if (!RecoveryInspector.value)
          return request('Recovery', (c) => (RecoveryInspector.value = c))
      } else if (ui.trainMode) {
        if (!TrainInspector.value) return request('Train', (c) => (TrainInspector.value = c))
      } else if (!FlightInspector.value)
        return request('Flight', (c) => (FlightInspector.value = c))
    }
    timing.end()
    pending.value = null
    hold(false)
  }

  watch(() => [ui.inspecting, ui.trainMode, ui.recoveryMode], load)
  onBeforeUnmount(() => {
    token++
  })
  return {
    FlightInspector,
    TrainInspector,
    RecoveryInspector,
    pending,
    failed,
    phase: timing.phase,
    retry: load,
  }
}
