import { inject, onScopeDispose, provide, ref, shallowRef, type InjectionKey, type Ref } from 'vue'
import { loadLunarSurface } from '../renderer/lunarSurface'
import type { Environment } from '../simulation/visibility/environment'

type State = 'idle' | 'loading' | 'ready' | 'fallback'
interface Control {
  readonly status: Ref<State>
  readonly image: () => HTMLImageElement | undefined
  readonly request: () => void
  retry: () => void
}

const key: InjectionKey<Control> = Symbol('lunarSurface')

/** Keep the decoded map through landscape and graphics changes. Only publish
 * into a live renderer from the draw loop, including a paused redraw. */
export function provideLunarSurface(invalidate: () => void) {
  const status = ref<State>('idle')
  let retrying = false
  const image = shallowRef<HTMLImageElement>()
  let pending: AbortController | undefined
  async function load() {
    const request = new AbortController()
    pending = request
    status.value = 'loading'
    const timer = setTimeout(() => request.abort(), 30000)
    try {
      const loaded = await loadLunarSurface(request.signal, retrying)
      if (pending === request) image.value = loaded
    } catch {
      if (pending === request) status.value = 'fallback'
    } finally {
      clearTimeout(timer)
      if (pending === request) {
        pending = undefined
        if (image.value) invalidate()
      }
    }
  }
  function frame(
    env: Environment | null,
    renderer: {
      readonly lunarMapped: boolean
      setLunarSurface: (image: HTMLImageElement) => boolean
    },
  ) {
    if (
      !env?.conditions.moonlight ||
      env.moon.altitudeDeg < -env.moon.diameterDeg / 2 ||
      pending ||
      status.value === 'fallback'
    )
      return
    if (!image.value) void load()
    else if (!renderer.lunarMapped) {
      if (renderer.setLunarSurface(image.value)) {
        status.value = 'ready'
      } else status.value = 'fallback'
    }
  }
  provide(key, {
    status,
    // An eclipse guide can show the Moon before the observer's current
    // sky has risen. Reuse the same fetch, validation and retry policy.
    image: () => image.value,
    request() {
      if (!pending && !image.value && status.value === 'idle') void load()
    },
    retry() {
      if (status.value !== 'fallback') return
      retrying = !image.value
      status.value = 'idle'
      invalidate()
    },
  })
  onScopeDispose(() => {
    pending?.abort()
    pending = undefined
    image.value = undefined
  })
  return {
    frame,
    interrupt() {
      if (image.value) status.value = 'idle'
    },
  }
}

export function useLunarSurface() {
  return inject(key)!
}
