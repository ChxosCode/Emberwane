import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, shallowRef } from 'vue'
import { Playback } from './playback'
import { useSkyLifecycle } from './useSkyLifecycle'

const mount = vi.hoisted(() => vi.fn<(fn: () => Promise<void>) => void>())
const unmount = vi.hoisted(() => vi.fn<(fn: () => void) => void>())
const build = vi.hoisted(() => vi.fn())
vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onMounted: mount,
  onBeforeUnmount: unmount,
}))
vi.mock('../renderer/renderer', () => ({ createRenderer: build }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function fixture() {
  const canvas = new EventTarget() as HTMLCanvasElement
  const scope = effectScope()
  const initial = vi.fn()
  const invalidate = vi.fn()
  const state = scope.run(() =>
    useSkyLifecycle(shallowRef(canvas), new Playback(performance.now()), {
      openingTerrain: null,
      landscapeReady: vi.fn(),
      firstFrame: initial,
      draw: () => 0,
      invalidate,
      suspend: vi.fn(),
    }),
  )!
  const start = mount.mock.calls[0]![0]
  function close() {
    unmount.mock.calls[0]![0]()
    scope.stop()
  }
  return { canvas, state, start, close, initial, invalidate }
}

it('invalidates a paused sky on native fullscreen changes even without a window resize', async () => {
  const doc = new EventTarget()
  vi.stubGlobal('document', doc)
  const { start, close, invalidate } = fixture()
  build.mockResolvedValueOnce({
    dispose: vi.fn(),
    assets: { landscape: { image: { close: vi.fn() } } },
  })
  await start()
  doc.dispatchEvent(new Event('fullscreenchange'))
  expect(invalidate).toHaveBeenCalledOnce()
  close()
  doc.dispatchEvent(new Event('fullscreenchange'))
  expect(invalidate).toHaveBeenCalledOnce()
})

it('disposes a renderer that finishes after teardown without publishing any assets', async () => {
  const { start, close, initial } = fixture()
  const renderer = { dispose: vi.fn(), assets: { landscape: { image: { close: vi.fn() } } } }
  build.mockResolvedValueOnce(renderer)
  const result = start()
  close()
  await result
  expect(build.mock.calls[0]![1].aborted).toBe(true)
  expect(initial).not.toHaveBeenCalled()
  expect(renderer.dispose).toHaveBeenCalledOnce()
  expect(renderer.assets.landscape.image.close).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('releases every graphics generation while preserving one bitmap until unmount', async () => {
  const { canvas, state, start, close, initial, invalidate } = fixture()
  const bitmap = { close: vi.fn() }
  const assets = { landscape: { image: bitmap } }
  const release = vi.fn()
  build.mockImplementation(async () => ({ dispose: release, assets }))
  await start()
  for (let i = 1; i <= 3; i++) {
    canvas.dispatchEvent(new Event('webglcontextlost'))
    expect(state.activeRenderer()).toBeUndefined()
    expect(release).toHaveBeenCalledTimes(i)
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    await Promise.resolve()
    expect(build.mock.calls[i]![4]).toBe(assets)
    expect(invalidate).toHaveBeenCalledTimes(i)
    state.schedule()
    state.flushFrame()
    expect(state.graphics.value.stage).toBe('ready')
  }
  expect(initial).toHaveBeenCalledOnce()
  expect(bitmap.close).not.toHaveBeenCalled()
  close()
  expect(bitmap.close).toHaveBeenCalledOnce()
  expect(release).toHaveBeenCalledTimes(4)
  canvas.dispatchEvent(new Event('webglcontextlost'))
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  window.dispatchEvent(new Event('resize'))
  expect(build).toHaveBeenCalledTimes(4)
  expect(invalidate).toHaveBeenCalledTimes(3)
  expect(vi.getTimerCount()).toBe(0)
})
