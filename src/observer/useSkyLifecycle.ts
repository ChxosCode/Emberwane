import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import { loadGalaxy } from '../renderer/galaxy'
import { provideGalaxy } from './useGalaxy'
import { createRenderer } from '../renderer/renderer'
import {
  GraphicsError,
  discardInvalidLandscape,
  releaseLandscape,
  type GraphicsIssue,
  type SkyAssets,
  type InstalledLandscape,
} from '../renderer/skyAssets'
import { useCalculationTiming } from './calculationTiming'
import type { Playback } from './playback'

type Renderer = Awaited<ReturnType<typeof createRenderer>>
export type GraphicsStatus =
  | { stage: 'assets' | 'renderer' | 'drawing' | 'ready' | 'lost' }
  | { stage: 'failure'; issue: GraphicsIssue }

interface SkyCallbacks {
  readonly landscapeReady: (assets: InstalledLandscape) => void
  readonly firstFrame: (renderer: Renderer) => void
  readonly draw: (renderer: Renderer) => number
  readonly invalidate: () => void
  readonly suspend: (graphics: boolean) => void
}

// Vue owns the canvas. Failed recovery can replace that element alone while
// leaving editors, observers, the saved experiment and both workers mounted.
export function useSkyLifecycle(
  canvas: Ref<HTMLCanvasElement | null>,
  clock: Playback,
  ui: SkyCallbacks,
) {
  const canvasKey = ref(0)
  const graphics = shallowRef<GraphicsStatus>({ stage: 'assets' })
  const ready = ref(false)
  const timing = useCalculationTiming()
  let attempt: AbortController | undefined
  let restoration: AbortController | undefined
  let renderer: Renderer | undefined
  let assets: SkyAssets | undefined
  let hidden = false
  let disposed = false
  let frame = 0
  let surface: HTMLCanvasElement | undefined

  let retryingGalaxy = false
  const galaxyStatus = provideGalaxy(async () => {
    const run = attempt
    if (!run || !renderer || !ready.value || galaxyStatus.value !== 'fallback') return
    retryingGalaxy = true
    galaxyStatus.value = 'loading'
    // An allocation failure retains both CPU planes. Retry those without
    // re-downloading. A network failure needs a fresh request.
    const data = assets?.galaxy ?? (await loadGalaxy(run.signal, 60000).catch(() => null))
    if (run.signal.aborted || !renderer) return
    retryingGalaxy = false
    if (graphics.value.stage === 'lost') {
      assets = { ...renderer.assets, galaxy: data }
      return
    }
    galaxyStatus.value = renderer.setGalaxy(data) ? 'ready' : 'fallback'
    assets = renderer.assets
    ui.invalidate()
  })

  function suspend(graphicsLost: boolean) {
    clock.hold(graphicsLost ? 'graphics' : 'hidden', performance.now())
    cancelAnimationFrame(frame)
    frame = 0
    ui.suspend(graphicsLost)
  }
  function lost(event: Event) {
    event.preventDefault()
    restoration?.abort()
    if (graphics.value.stage === 'lost') return
    // Retire texture handles against the old context. Three will have
    // different GL objects by the time the restored event reaches us.
    renderer?.invalidateGalaxy()
    renderer?.invalidateLunarSurface()
    renderer?.invalidateLandscape()
    suspend(true)
    graphics.value = { stage: 'lost' }
    timing.begin()
  }
  async function restored() {
    if (graphics.value.stage !== 'lost' || disposed || !renderer) return
    const request = (restoration = new AbortController())
    try {
      const fallback = await renderer.restoreLandscape(request.signal)
      if (request.signal.aborted) return
      if (fallback) ui.landscapeReady(fallback)
    } catch (error) {
      if (!request.signal.aborted) fail(error, 'landscape')
      return
    } finally {
      if (restoration === request) restoration = undefined
    }
    if (!retryingGalaxy)
      galaxyStatus.value = renderer.setGalaxy(assets?.galaxy ?? null) ? 'ready' : 'fallback'
    assets = renderer.assets
    // Three has recreated its internals. Invalidate the cached sky, camera,
    // projected markers and render targets before releasing the time hold.
    graphics.value = { stage: 'drawing' }
    timing.progress()
    ui.invalidate()
  }

  function fail(cause: unknown, fallback: GraphicsIssue) {
    suspend(true)
    timing.end()
    if (renderer) detach()
    graphics.value = {
      stage: 'failure',
      issue: cause instanceof GraphicsError ? cause.issue : fallback,
    }
  }
  function draw() {
    frame = 0
    if (!renderer || hidden || disposed || graphics.value.stage === 'lost') return
    const recovering = graphics.value.stage === 'drawing'
    try {
      if (!ready.value) {
        // Preparing the terrain and first astronomical frame must not
        // consume any of the opening observation's lead-in.
        clock.hold('graphics', performance.now())
        ui.firstFrame(renderer)
        clock.seek(0, performance.now())
        ready.value = true
      } else clock.present(ui.draw(renderer))
    } catch (cause) {
      fail(cause, 'draw')
      // A decoded image can have valid dimensions but no usable silhouette.
      // Retry must reacquire it. Later draw faults reuse the committed assets.
      if (!ready.value && cause instanceof GraphicsError && cause.issue === 'landscape' && assets) {
        discardInvalidLandscape(assets.landscape)
        assets = undefined
      }
      return
    }
    if (recovering && graphics.value.stage === 'drawing') {
      timing.end()
      graphics.value = { stage: 'ready' }
      clock.release('graphics', performance.now())
      if (clock.running) schedule()
    }
  }
  function flushFrame() {
    if (!frame) return
    cancelAnimationFrame(frame)
    draw()
  }
  function schedule() {
    if (disposed || hidden || frame || !renderer) return
    if (graphics.value.stage === 'ready' || graphics.value.stage === 'drawing')
      frame = requestAnimationFrame(draw)
  }
  function detach() {
    restoration?.abort()
    surface?.removeEventListener('webglcontextlost', lost)
    surface?.removeEventListener('webglcontextrestored', restored)
    surface = undefined
    renderer?.dispose()
    renderer = undefined
  }
  async function initialize() {
    retryingGalaxy = false
    const replacing = !!attempt
    attempt?.abort()
    const run = new AbortController()
    attempt = run
    graphics.value = { stage: assets ? 'renderer' : 'assets' }
    timing.begin()
    if (replacing) {
      detach()
      canvasKey.value++
      await nextTick()
    }
    if (run.signal.aborted || !canvas.value) return
    const current = canvas.value
    surface = current
    try {
      const built = await createRenderer(
        current,
        run.signal,
        () => {
          graphics.value = { stage: 'renderer' }
          timing.progress()
        },
        assets,
      )
      if (run.signal.aborted) {
        built.dispose()
        if (built.assets && built.assets.landscape.image !== assets?.landscape.image)
          releaseLandscape(built.assets.landscape)
        return
      }
      renderer = built
      // Retain the previous bitmap until the replacement renderer succeeds.
      if (built.assets && built.assets.landscape.image !== assets?.landscape.image) {
        if (assets) releaseLandscape(assets.landscape)
        ui.landscapeReady(built.assets.landscape)
      }
      assets = built.assets
      galaxyStatus.value = built.galaxyReady ? 'ready' : 'fallback'
      current.addEventListener('webglcontextlost', lost)
      current.addEventListener('webglcontextrestored', restored)
      graphics.value = { stage: 'drawing' }
      timing.progress()
      if (ready.value) ui.invalidate()
      else draw()
    } catch (cause) {
      if (run.signal.aborted) return
      run.abort()
      fail(cause, 'renderer')
    }
  }
  function hide() {
    if (hidden) return
    hidden = true
    suspend(false)
  }
  function visibility() {
    if (document.hidden) hide()
    else if (hidden) {
      hidden = false
      clock.release('hidden', performance.now())
      ui.invalidate()
    }
  }
  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', visibility)
      window.addEventListener('pagehide', hide)
      window.addEventListener('pageshow', visibility)
      visibility()
    }
    window.addEventListener('resize', ui.invalidate)
    return initialize()
  })
  onBeforeUnmount(() => {
    disposed = true
    attempt?.abort()
    cancelAnimationFrame(frame)
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', visibility)
    }
    window.removeEventListener('resize', ui.invalidate)
    detach()
    if (assets) releaseLandscape(assets.landscape)
    assets = undefined
  })
  return {
    ready,
    canvasKey,
    maxTextureSize: () => renderer?.maxTextureSize,
    publishLandscape(next: InstalledLandscape) {
      if (!renderer || graphics.value.stage !== 'ready') throw new Error('Graphics unavailable')
      renderer.setLandscape(next)
      assets = renderer.assets
    },
    schedule,
    flushFrame,
    graphics,
    graphicsPhase: timing.phase,
    galaxyStatus,
    retryGraphics: initialize,
  }
}
