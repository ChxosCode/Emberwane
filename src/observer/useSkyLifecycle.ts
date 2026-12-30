import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import type { LandscapeId } from '../landscapes/registry'
import { createRenderer } from '../renderer/renderer'
import {
  GraphicsError,
  type LoadTerrain,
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
  readonly openingLandscape?: LandscapeId
  readonly openingTerrain: LoadTerrain | null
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
  let renderer: Renderer | undefined
  let assets: SkyAssets | undefined
  let hidden = false
  let disposed = false
  let frame = 0
  let surface: HTMLCanvasElement | undefined

  function suspend(graphicsLost: boolean) {
    clock.hold(graphicsLost ? 'graphics' : 'hidden', performance.now())
    cancelAnimationFrame(frame)
    frame = 0
    ui.suspend(graphicsLost)
  }
  function lost(event?: Event) {
    event?.preventDefault()
    if (graphics.value.stage === 'lost') return
    // Retire all listeners, geometries, render targets and texture handles
    // before Three can create a second set of bindings on these same objects.
    // The catalog, committed panorama, survey and lunar map live outside GL.
    attempt?.abort()
    suspend(true)
    renderer?.dispose()
    renderer = undefined
    graphics.value = { stage: 'lost' }
    timing.begin()
  }
  function restored() {
    // Reprobe the restored device and re-upload the retained CPU assets on
    // the original canvas. Only an explicit Retry replaces that element.
    if (graphics.value.stage === 'lost' && !disposed) void initialize(false)
  }

  function fail(cause: unknown, fallback: GraphicsIssue) {
    if (cause instanceof GraphicsError && cause.issue === 'lost') {
      lost()
      return
    }
    suspend(true)
    timing.end()
    detach()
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
  // A normal animation callback handles draw failures internally. Activation
  // needs a synchronous acknowledgement before it can release the old sky.
  function stageOpening(next: InstalledLandscape | undefined) {
    const target = renderer
    if (
      !target ||
      hidden ||
      disposed ||
      graphics.value.stage !== 'ready' ||
      !surface?.clientWidth ||
      !surface.clientHeight
    )
      throw new Error('The sky is not available for presentation.')
    const change = next && target.stageLandscape(next)
    function rollback() {
      change?.rollback()
    }
    return {
      rollback,
      present(paint: (target: Renderer) => void, undo?: () => void) {
        try {
          paint(target)
          target.verifyOpeningFrame()
          if (renderer !== target || graphics.value.stage !== 'ready')
            throw new GraphicsError('lost')
          change?.commit()
          assets = target.assets
        } catch (error) {
          rollback()
          undo?.()
          // The caller retains its old sky until verification. Redraw synchronously while
          // still held, or let the normal recovery path rebuild the retained sky.
          if (target === renderer) {
            if (error instanceof GraphicsError && ['lost', 'shader'].includes(error.issue)) {
              fail(error, 'draw')
            } else {
              ui.invalidate()
              flushFrame()
            }
          }
          throw error
        }
      },
    }
  }
  function presentOpening(next: InstalledLandscape | undefined, paint: (target: Renderer) => void) {
    stageOpening(next).present(paint)
  }
  function detach() {
    surface?.removeEventListener('webglcontextlost', lost)
    surface?.removeEventListener('webglcontextrestored', restored)
    surface = undefined
    renderer?.dispose()
    renderer = undefined
  }
  async function initialize(replaceCanvas = false) {
    attempt?.abort()
    const run = new AbortController()
    attempt = run
    graphics.value = { stage: assets ? 'renderer' : 'assets' }
    timing.begin()
    detach()
    if (replaceCanvas) {
      canvasKey.value++
      await nextTick()
    }
    if (run.signal.aborted || !canvas.value) return
    const current = canvas.value
    surface = current
    current.addEventListener('webglcontextlost', lost)
    current.addEventListener('webglcontextrestored', restored)
    try {
      const built = await createRenderer(
        current,
        run.signal,
        () => {
          graphics.value = { stage: 'renderer' }
          timing.progress()
        },
        ui.openingTerrain,
        assets,
        ui.invalidate,
        ui.openingLandscape,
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
      document.addEventListener('fullscreenchange', ui.invalidate)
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
      document.removeEventListener('fullscreenchange', ui.invalidate)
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
    presentOpening,
    stageOpening,
    publishLandscape(next: InstalledLandscape) {
      if (!renderer || graphics.value.stage !== 'ready') throw new Error('Graphics unavailable')
      renderer.setLandscape(next)
      assets = renderer.assets
    },
    schedule,
    flushFrame,
    graphics,
    graphicsPhase: timing.phase,
    activeRenderer: () => (graphics.value.stage === 'ready' ? renderer : undefined),
    retryGraphics: () => initialize(true),
  }
}
