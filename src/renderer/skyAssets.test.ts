import { afterEach, expect, it, vi } from 'vitest'
import { landscapeSources, loadLandscape, panoramaSource, releaseLandscape } from './skyAssets'
import { clearHorizon, terrainBlocks } from '../landscapes/obstruction'
import { maskFixture } from '../landscapes/maskFixture'
import type { LandscapeId } from '../landscapes/registry'

afterEach(() => vi.unstubAllGlobals())

function fakeImages() {
  const urls: string[] = []
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 0
      naturalHeight = 0
      onload = () => {}
      removeAttribute() {}
      set src(url: string) {
        urls.push(url)
        const valley = url.includes('mountain-valley')
        this.naturalWidth = url.includes('8192') ? 8192 : 4096
        this.naturalHeight = (valley ? 1020 : 819) * (this.naturalWidth / 4096)
        queueMicrotask(() => this.onload())
      }
    },
  )
  return urls
}

it('uses an analytical horizon for Open Sky with no panorama, decode or mask request', async () => {
  const requests = vi.fn()
  vi.stubGlobal('fetch', requests)
  const urls = fakeImages()
  const source = panoramaSource('open-sky', 2048, 'high')
  expect(source).toEqual({ tier: 'compact', fallback: false })
  const controller = new AbortController()
  const loadTerrain = vi.fn(async () => clearHorizon)
  const sky = await loadLandscape('open-sky', controller.signal, source.image, loadTerrain)
  expect(sky.image).toBeNull()
  expect(sky.mask).toBe(clearHorizon)
  expect(sky.mask?.stats).toEqual({ openFraction: 1, highestDeg: 0 })
  for (const azimuthDeg of [0, 90, 180, 270, 359.9]) {
    for (const altitudeDeg of [-0.001, 0, 0.001, 90]) {
      expect(terrainBlocks(sky.mask!, { azimuthDeg, altitudeDeg })).toBe(altitudeDeg < 0)
    }
  }
  releaseLandscape(sky)
  expect(loadTerrain).not.toHaveBeenCalled()
  expect(requests).not.toHaveBeenCalled()
  expect(urls).toEqual([])
  controller.abort()
  await expect(loadLandscape('open-sky', controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
})

it('selects the supported tier and reports the reason for a smaller texture', () => {
  expect(panoramaSource('open-prairie', 16384, 'high').image.slice(1)).toEqual([8192, 1638])
  expect(panoramaSource('open-prairie', 16384, 'compact').image.slice(1)).toEqual([4096, 819])
  expect(panoramaSource('open-prairie', 4096, 'high')).toMatchObject({
    tier: 'compact',
    fallback: true,
  })
  expect(panoramaSource('mountain-valley', 4096, 'compact')).toMatchObject({
    tier: 'compact',
    fallback: false,
  })
  expect(() => panoramaSource('open-prairie', 2048, 'auto')).toThrow('texture-limit')
})

it('resolves Auto using drawing size independent of device orientation', () => {
  const auto = (width: number, height: number, dpr: number, touch: boolean) => {
    vi.stubGlobal('window', {
      innerWidth: width,
      innerHeight: height,
      devicePixelRatio: dpr,
      matchMedia: () => ({ matches: touch }),
    })
    return panoramaSource('open-prairie', 8192, 'auto')
  }
  expect(auto(1280, 720, 1, false).tier).toBe('high')
  expect(auto(500, 720, 1, false).tier).toBe('compact')
  expect(auto(1180, 720, 1, true).tier).toBe('compact')
  expect(auto(1024, 768, 2, true).tier).toBe('high')
  expect(auto(844, 390, 3, true)).toEqual(auto(390, 844, 3, true))
  expect(auto(390, 844, 3, true)).toMatchObject({ tier: 'compact', fallback: false })
  expect(panoramaSource('open-prairie', 8192, 'high').tier).toBe('high')
})

it('keeps the compact panorama separate from the canonical scientific mask', async () => {
  const urls = fakeImages()
  vi.stubGlobal('createImageBitmap', undefined)
  const signal = new AbortController().signal
  const loadTerrain = vi.fn(async (id: LandscapeId) => maskFixture(id))
  const mountain = await loadLandscape('mountain-valley', signal, undefined, loadTerrain)
  expect(mountain.image).toMatchObject({ naturalWidth: 8192, naturalHeight: 2040 })
  expect(mountain.mask).toMatchObject({ width: 8192, height: 816 })
  expect(urls).toHaveLength(1)
  const compact = await loadLandscape(
    'open-prairie',
    signal,
    panoramaSource('open-prairie', 4096, 'high').image,
    loadTerrain,
  )
  expect(compact.image).toMatchObject({ naturalWidth: 4096, naturalHeight: 819 })
  expect(compact.mask).toMatchObject({ width: 8192, height: 364 })
  expect(urls).toHaveLength(2)
  expect(loadTerrain).toHaveBeenCalledTimes(2)
})

it('decodes each Open Prairie tier without downloading another mask', async () => {
  const urls = fakeImages()
  vi.stubGlobal('createImageBitmap', undefined)
  const signal = new AbortController().signal
  const full = await loadLandscape('open-prairie', signal, undefined, maskFixture('open-prairie'))
  const compact = await loadLandscape(
    'open-prairie',
    signal,
    landscapeSources['open-prairie'].compact,
    full.mask,
  )
  expect(full.mask).toMatchObject({ width: 8192, height: 364 })
  expect(compact.mask).toBe(full.mask)
  expect(full.image).toMatchObject({ naturalWidth: 8192, naturalHeight: 1638 })
  expect(compact.image).toMatchObject({ naturalWidth: 4096, naturalHeight: 819 })
  expect(urls).toHaveLength(2)
})

it('closes decoded panoramas that failed validation or were superseded', async () => {
  fakeImages()
  const controller = new AbortController()
  const close = vi.fn()
  const valid = { width: 8192, height: 1638, close }
  const request = vi.fn(async (_url: string, _options: RequestInit) => new Response(new Blob()))
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('createImageBitmap', async () => valid)
  const selected = await loadLandscape('open-prairie', controller.signal)
  expect(close).not.toHaveBeenCalled()
  releaseLandscape(selected)
  expect(close).toHaveBeenCalledTimes(1)
  vi.stubGlobal('createImageBitmap', async () => ({ ...valid, height: 1637 }))
  await expect(loadLandscape('open-prairie', controller.signal)).rejects.toMatchObject({
    issue: 'landscape',
  })
  expect(close).toHaveBeenCalledTimes(2)
  vi.stubGlobal('createImageBitmap', async () => {
    controller.abort()
    return valid
  })
  await expect(loadLandscape('open-prairie', controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(close).toHaveBeenCalledTimes(3)
  expect(request.mock.calls[2]![1].cache).toBe('reload')
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

function pendingLandscape() {
  const horizon = deferred<ReturnType<typeof maskFixture>>()
  const started = deferred<void>()
  const image = { width: 8192, height: 1638, close: vi.fn() }
  const decoded = deferred<typeof image>()
  const controller = new AbortController()
  vi.stubGlobal('fetch', async () => new Response(new Blob()))
  vi.stubGlobal('createImageBitmap', () => {
    started.resolve()
    return decoded.promise
  })
  const result = loadLandscape('open-prairie', controller.signal, undefined, () => horizon.promise)
  return { result, horizon, decoded, started: started.promise, image, controller }
}

it('decodes a cached panorama while the scientific horizon is pending, then publishes both', async () => {
  const { result, horizon, decoded, started, image } = pendingLandscape()
  const published = vi.fn()
  const observed = result.then(published)
  await started
  decoded.resolve(image)
  await decoded.promise
  await Promise.resolve()
  expect(published).not.toHaveBeenCalled()
  const mask = maskFixture('open-prairie')
  horizon.resolve(mask)
  await observed
  expect(published).toHaveBeenCalledWith({ id: 'open-prairie', image, mask })
  expect(image.close).not.toHaveBeenCalled()
})

it.each(['before', 'after'])(
  'releases the bitmap if the horizon fails %s decode',
  async (order) => {
    const { result, horizon, decoded, started, image } = pendingLandscape()
    await started
    const failure = new Error('terrain')
    if (order === 'after') {
      decoded.resolve(image)
      await decoded.promise
    }
    horizon.reject(failure)
    await expect(result).rejects.toBe(failure)
    if (order === 'before') decoded.resolve(image)
    await vi.waitFor(() => expect(image.close).toHaveBeenCalledTimes(1))
  },
)

it('discards a decoded panorama if the visit is canceled while awaiting the mask', async () => {
  const { result, horizon, decoded, started, image, controller } = pendingLandscape()
  await started
  decoded.resolve(image)
  await decoded.promise
  controller.abort()
  await expect(result).rejects.toMatchObject({ name: 'AbortError' })
  expect(image.close).toHaveBeenCalledTimes(1)
  horizon.resolve(maskFixture('open-prairie'))
  await horizon.promise
  expect(image.close).toHaveBeenCalledTimes(1)
})
