import { afterEach, expect, it, vi } from 'vitest'
import { landscapeSources, loadLandscape, panoramaSource, releaseLandscape } from './skyAssets'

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
        if (url.includes('mask')) {
          this.naturalWidth = 8192
          this.naturalHeight = valley ? 816 : 364
        } else {
          this.naturalWidth = url.includes('8192') ? 8192 : 4096
          this.naturalHeight = (valley ? 1020 : 819) * (this.naturalWidth / 4096)
        }
        queueMicrotask(() => this.onload())
      }
    },
  )
  return urls
}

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
  expect(() => panoramaSource('open-prairie', 2048, 'auto')).toThrow('landscape')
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
  const mountain = await loadLandscape('mountain-valley', signal)
  expect(mountain.image).toMatchObject({ naturalWidth: 8192, naturalHeight: 2040 })
  expect(mountain.mask).toMatchObject({ naturalWidth: 8192, naturalHeight: 816 })
  expect(urls).toHaveLength(2)
  const compact = await loadLandscape(
    'open-prairie',
    signal,
    panoramaSource('open-prairie', 4096, 'high').image,
  )
  expect(compact.image).toMatchObject({ naturalWidth: 4096, naturalHeight: 819 })
  expect(compact.mask).toMatchObject({ naturalWidth: 8192, naturalHeight: 364 })
  expect(urls).toHaveLength(4)
})

it('decodes each Open Prairie tier without downloading another mask', async () => {
  const urls = fakeImages()
  vi.stubGlobal('createImageBitmap', undefined)
  const signal = new AbortController().signal
  const full = await loadLandscape('open-prairie', signal)
  const compact = await loadLandscape(
    'open-prairie',
    signal,
    landscapeSources['open-prairie'].compact,
    full.mask,
  )
  expect(full.mask).toMatchObject({ naturalWidth: 8192, naturalHeight: 364 })
  expect(compact.mask).toBe(full.mask)
  expect(full.image).toMatchObject({ naturalWidth: 8192, naturalHeight: 1638 })
  expect(compact.image).toMatchObject({ naturalWidth: 4096, naturalHeight: 819 })
  expect(urls).toHaveLength(3)
})

it('closes decoded panoramas that failed validation or were superseded', async () => {
  fakeImages()
  const controller = new AbortController()
  const close = vi.fn()
  const valid = { width: 8192, height: 1638, close }
  vi.stubGlobal('fetch', async () => new Response(new Blob()))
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
})
