import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
import { afterEach, expect, it, vi } from 'vitest'
import {
  LinearMipmapLinearFilter,
  NoColorSpace,
  RedFormat,
  RepeatWrapping,
  RGFormat,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { observeAt } from '../astronomy/observation'
import { enuToHorizontal, equatorialToEci, horizontalToEnu } from '../astronomy/frames'
import { createIllumination } from './illumination'
import { celestialMotion } from './celestialMotion'
import { createGalaxy, galaxySource, loadGalaxy } from './galaxy'

const file = readFileSync('src/assets/milky-way.bin')
const n = 4096 * 2048
const sky = inflateSync(file)
const data = { light: new Uint8Array(sky.subarray(0, n)), color: new Uint8Array(sky.subarray(n)) }
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('checks the shipped survey and decodes both planes together', async () => {
  const integrity = 'sha256-' + createHash('sha256').update(file).digest('base64')
  const fetch = vi.fn(async () => new Response(new Uint8Array(file)))
  vi.stubGlobal('fetch', fetch)
  const map = await loadGalaxy(new AbortController().signal)
  expect(fetch).toHaveBeenCalledWith(galaxySource.url, {
    signal: expect.any(AbortSignal),
    integrity,
    cache: 'default',
  })
  expect(map?.light.length).toBe(n)
  expect(map?.color.length).toBe(n / 8)
  expect(map?.light.buffer).toBe(map?.color.buffer)
  expect(Buffer.from(map!.light.buffer).equals(sky)).toBe(true)
})

it('degrades on invalid, cropped, or oversized payloads and respects cancellation', async () => {
  const controller = new AbortController()
  for (const bytes of [
    Uint8Array.of(1),
    deflateSync(Uint8Array.of(2)),
    deflateSync(new Uint8Array(sky.length + 1)),
  ]) {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(bytes)))
    expect(await loadGalaxy(controller.signal)).toBeNull()
  }
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    (_url: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => {
        signal!.addEventListener('abort', () => reject(signal!.reason))
      }),
  )
  const stalled = loadGalaxy(controller.signal)
  await vi.advanceTimersByTimeAsync(30000)
  expect(await stalled).toBeNull()
  const cancelled = loadGalaxy(controller.signal)
  controller.abort()
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
  expect(vi.getTimerCount()).toBe(0)
})

it('publishes both mapped textures atomically, retries without a download and frees them on context loss', () => {
  const release = vi.fn()
  const errors = [0, 1285, 1282]
  const gl = { isContextLost: () => false, NO_ERROR: 0, getError: () => errors.shift() ?? 0 }
  const gpu = {
    capabilities: { maxTextureSize: 4096 },
    initTexture: vi.fn((texture) => texture.addEventListener('dispose', release)),
    getContext: () => gl,
  } as unknown as WebGLRenderer
  const map = createGalaxy()
  const { surveyLight, surveyColor, surveyBlend } = map.uniforms
  expect(map.install(gpu, data)).toBe(false)
  expect(surveyBlend.value).toBe(0)
  expect(surveyLight.value).toBeNull()
  expect(surveyColor.value).toBeNull()
  expect(release).toHaveBeenCalledTimes(2)
  expect(map.install(gpu, data)).toBe(true)
  expect(surveyLight.value?.format).toBe(RedFormat)
  expect(surveyColor.value?.format).toBe(RGFormat)
  for (const [tex, width] of [
    [surveyLight.value, 4096],
    [surveyColor.value, 1024],
  ] as const) {
    expect(tex?.image.width).toBe(width)
    expect(tex?.image.height).toBe(width / 2)
    expect(tex?.wrapS).toBe(RepeatWrapping)
    expect(tex?.minFilter).toBe(LinearMipmapLinearFilter)
    expect(tex?.generateMipmaps).toBe(true)
    expect(tex?.flipY).toBe(false)
    expect(tex?.colorSpace).toBe(NoColorSpace)
  }
  surveyBlend.value = 1
  map.dispose()
  expect(release).toHaveBeenCalledTimes(4)
  expect(surveyBlend.value).toBe(0)
  expect(surveyLight.value).toBeNull()
  expect(surveyColor.value).toBeNull()
})

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chile = { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 }
it.each([
  [chicago, Date.UTC(2026, 11, 14, 8, 1, 20), -63.33],
  [chicago, Date.UTC(2026, 6, 14, 5), 18.22],
  [chile, Date.UTC(2026, 6, 14), 51.11],
] as const)(
  'registers the Galactic texture with the J2000 stars at %j, UTC %i',
  (site, epochUtcMs, altitude) => {
    const snapshot = observeAt({ site, epochUtcMs }, 0)
    const illumination = createIllumination()
    const motion = celestialMotion(illumination.uniforms)
    motion.reset(snapshot)
    expect(enuToHorizontal(snapshot.galacticToEnu[0]).altitudeDeg).toBeCloseTo(altitude, 1)
    // Independent J2000 axes (rounded) detect a transpose, mirror or wrong epoch.
    for (const [raDeg, decDeg, axis] of [
      [266.404995, -28.936174, [1, 0, 0]],
      [318.004387, 48.329642, [0, 1, 0]],
      [192.85948, 27.12825, [0, 0, 1]],
    ] as const) {
      const { x, y, z } = equatorialToEci({ raDeg, decDeg })
      for (const t of [0, 375, 999, 0]) {
        motion.sample(epochUtcMs + t, 92000)
        const galactic = new Vector3(x, y, z).applyMatrix3(motion.stars).applyMatrix3(motion.galaxy)
        expect(galactic.distanceTo(new Vector3(...axis))).toBeLessThan(3e-6)
      }
    }
    if (site === chile) {
      const { x, y, z } = horizontalToEnu({ azimuthDeg: 100, altitudeDeg: 51 })
      expect(new Vector3(x, z, -y).applyMatrix3(motion.galaxy).x).toBeGreaterThan(0.99999)
    }
    illumination.dispose()
  },
)
