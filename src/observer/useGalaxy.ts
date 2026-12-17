import { inject, onScopeDispose, provide, ref, type InjectionKey, type Ref } from 'vue'
import { loadGalaxy, type GalaxyData } from '../renderer/galaxy'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import type { Flight } from '../simulation/flights/model'

export type GalaxyStatus = 'loading' | 'ready' | 'fallback'

interface GalaxyControl {
  readonly status: Ref<GalaxyStatus>
  retry(): void
}

interface GalaxyRenderer {
  readonly galaxyReady: boolean
  setGalaxy(data: GalaxyData): boolean
  setGalaxyBlend(fraction: number): void
}

const key: InjectionKey<GalaxyControl> = Symbol('galaxy')
const blendMs = 600
const marginMs = 250

/** Leave room to finish a real-time fade before entry, then wait through the luminous wake. */
export function protectsCrossing(
  flight: Flight,
  utcMs: number,
  rate: number,
  remainingMs = blendMs,
) {
  return (
    utcMs >= flight.entry.utcMs - (remainingMs + marginMs) * rate &&
    utcMs <= flight.endMs + LIGHT_HISTORY_MS + marginMs
  )
}

// The observer retains CPU planes. Only the active renderer may own GPU textures.
// No promise captures a renderer or changes camera, playback or layer preferences.
export function createGalaxyLayer(invalidate: () => void, load = loadGalaxy) {
  const status = ref<GalaxyStatus>('loading')
  let pending: AbortController | undefined
  let retrying = false
  let data: GalaxyData | null = null
  let elapsed = 0
  let previous: number | undefined

  async function download() {
    const request = new AbortController()
    pending = request
    const refresh = retrying
    retrying = false
    let result: GalaxyData | null
    try {
      result = await load(request.signal, refresh)
    } catch {
      result = null
    }
    if (pending !== request) return
    pending = undefined
    data = result
    if (data) invalidate()
    else status.value = 'fallback'
  }

  function cancel() {
    pending?.abort()
    pending = undefined
    previous = undefined
  }

  function prepare(
    renderer: GalaxyRenderer,
    now: number,
    enabled: boolean,
    protectedFlight: boolean,
    reduced: boolean,
  ) {
    if (!enabled) {
      cancel()
      return false
    }
    if (!data || status.value === 'fallback') return false
    if (protectedFlight && elapsed < blendMs) {
      previous = undefined
      return false
    }
    if (!renderer.galaxyReady) {
      if (!renderer.setGalaxy(data)) {
        status.value = 'fallback'
        return false
      }
    } else if (elapsed === blendMs) return false

    elapsed = reduced ? blendMs : Math.min(blendMs, elapsed + (now - (previous ?? now)))
    previous = now
    renderer.setGalaxyBlend(elapsed / blendMs)
    return true
  }

  // Called only after a successful draw. Continue scheduling the transition
  // even when paused, then return to ordinary on-demand rendering.
  function presented(enabled: boolean, updated: boolean) {
    if (enabled && !data && !pending && status.value === 'loading') void download()
    if (!updated) return false
    if (elapsed < blendMs) return true
    status.value = 'ready'
    return false
  }

  return {
    status,
    get remainingMs() {
      return blendMs - elapsed
    },
    prepare,
    presented,
    retry() {
      if (status.value !== 'fallback') return
      retrying = true
      status.value = 'loading'
      invalidate()
    },
    interrupt(graphicsLost: boolean) {
      previous = undefined
      if (graphicsLost && data) status.value = 'loading'
    },
    dispose() {
      cancel()
      data = null
    },
  }
}

export function provideGalaxy(invalidate: () => void) {
  const layer = createGalaxyLayer(invalidate)
  provide(key, layer)
  onScopeDispose(layer.dispose)
  return layer
}

export function useGalaxy() {
  return inject(key)!
}
