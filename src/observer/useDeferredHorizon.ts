import { nextTick, onBeforeUnmount, ref } from 'vue'
import type { LandscapeId } from '../landscapes/registry'
import type { Terrain } from './terrain'
import type { createTerrainLoader } from './horizon'
import { useCalculationTiming } from './calculationTiming'

// The direct demo has no scientific terrain. Its first astronomical
// destination owns a single clock hold until the new view takes over.
export function useDeferredHorizon(
  loader: ReturnType<typeof createTerrainLoader>,
  install: (terrain: Terrain) => void,
  hold: (active: boolean) => void,
) {
  const timing = useCalculationTiming()
  const status = ref<'idle' | 'pending' | 'failed'>('idle')
  let request: AbortController | undefined
  let retry: (() => void) | undefined

  function interrupt() {
    if (!request) return
    request.abort()
    request = undefined
    timing.end()
    status.value = 'failed'
  }
  function cancel() {
    interrupt()
    if (!retry) return
    retry = undefined
    loader.discard()
    status.value = 'idle'
    hold(false)
  }
  async function prepare(id: LandscapeId, next: () => void) {
    request?.abort()
    const run = (request = new AbortController())
    if (!retry) hold(true)
    retry = () => void prepare(id, next)
    status.value = 'pending'
    timing.begin()
    let terrain: Terrain
    try {
      terrain = await loader.load(id, run.signal)
    } catch {
      if (run === request) interrupt()
      return
    }
    if (run !== request) return
    timing.end()
    status.value = 'idle'
    // Let the interruption dialog restore focus before opening settings.
    await nextTick()
    if (run !== request) return
    request = retry = undefined
    install(terrain)
    try {
      next()
    } finally {
      hold(false)
    }
  }
  onBeforeUnmount(cancel)
  return { prepare, status, phase: timing.phase, retry: () => retry?.(), cancel, interrupt }
}
