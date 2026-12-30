import { onBeforeUnmount, shallowRef, watch } from 'vue'
import type { FlightInspection } from './useFlightInspection'
import { useCalculationTiming } from './calculationTiming'

// Resolve only the selected destination. Successful modules can be reused on
// return, but a stale rejection must never open an error over another study.
const loaders = {
  Replay: () => import('../components/MeteorReplay.vue'),
  Flight: () => import('../components/FlightInspector.vue'),
  Train: () => import('../components/TrainInspector.vue'),
  Recovery: () => import('../components/RecoveryInspector.vue'),
}
type Workspace = keyof typeof loaders
type Inspector<T extends Workspace> = Awaited<ReturnType<(typeof loaders)[T]>>['default']

export interface WorkspaceRequest {
  readonly name: Workspace
  readonly from: 'guided' | 'observation' | 'flight'
  readonly failures: number
  readonly failed: boolean
}

export function useWorkspaceModules(
  ui: FlightInspection,
  hold: (held: boolean, from?: WorkspaceRequest['from']) => void,
  launchingExample: () => boolean,
) {
  const MeteorReplay = shallowRef<Inspector<'Replay'>>()
  const FlightInspector = shallowRef<Inspector<'Flight'>>()
  const TrainInspector = shallowRef<Inspector<'Train'>>()
  const RecoveryInspector = shallowRef<Inspector<'Recovery'>>()
  const timing = useCalculationTiming()
  const pending = shallowRef<WorkspaceRequest | null>(null)

  async function request<T extends Workspace>(
    name: T,
    install: (component: Inspector<T>) => void,
    retry?: WorkspaceRequest,
  ) {
    // An example's physical calculations can finish while its module is still
    // loading. Remember the original destination across every retry.
    const owner: WorkspaceRequest = {
      name,
      from:
        retry?.from ??
        (launchingExample()
          ? 'guided'
          : name === 'Flight' || name === 'Replay'
            ? 'observation'
            : 'flight'),
      failures: retry?.failures ?? 0,
      failed: false,
    }
    pending.value = owner
    hold(true, owner.from)
    timing.begin()
    try {
      const result = await loaders[name]()
      if (pending.value !== owner) return
      if (!result.default) throw new Error('Missing workspace component')
      timing.end()
      install(result.default as Inspector<T>)
      pending.value = null
      hold(false)
    } catch {
      if (pending.value !== owner) return
      timing.end()
      pending.value = { ...owner, failed: true, failures: owner.failures + 1 }
    }
  }

  function load(retry?: WorkspaceRequest) {
    if (ui.inspecting) {
      if (ui.recoveryMode) {
        if (!RecoveryInspector.value)
          return request('Recovery', (c) => (RecoveryInspector.value = c), retry)
      } else if (ui.trainMode) {
        if (!TrainInspector.value) return request('Train', (c) => (TrainInspector.value = c), retry)
      } else if (ui.replayOnly) {
        if (!MeteorReplay.value) return request('Replay', (c) => (MeteorReplay.value = c), retry)
      } else if (!FlightInspector.value)
        return request('Flight', (c) => (FlightInspector.value = c), retry)
    }
    timing.end()
    pending.value = null
    hold(false)
  }

  watch(
    () => [ui.inspecting, ui.trainMode, ui.recoveryMode, ui.replayOnly],
    () => load(),
  )
  onBeforeUnmount(() => {
    pending.value = null
  })
  return {
    MeteorReplay,
    FlightInspector,
    TrainInspector,
    RecoveryInspector,
    pending,
    phase: timing.phase,
    // Resolve the actual inspector before its destination can replace a live visit.
    // Warming an import cannot mount anything or take ownership of playback.
    async preload(kind: 'observation' | 'flight' | 'train' | 'recovery', guided = false) {
      if (kind === 'observation') return
      if (guided && kind === 'flight') {
        MeteorReplay.value ??= (await loaders.Replay()).default
        return
      }
      FlightInspector.value ??= (await loaders.Flight()).default
      if (kind === 'train') TrainInspector.value ??= (await loaders.Train()).default
      if (kind === 'recovery') RecoveryInspector.value ??= (await loaders.Recovery()).default
    },
    retry() {
      if (pending.value) void load(pending.value)
    },
  }
}
