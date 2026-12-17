import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { NoColorSpace, RepeatWrapping, type Texture, type WebGLRenderer } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { createIllumination } from './illumination'
import { installLunarSurface, loadLunarSurface, lunarSource } from './lunarSurface'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('pins the shipped north-up 2K map and releases its temporary URL after decode', async () => {
  const bytes = readFileSync('src/assets/lunar-surface.jpg')
  expect('sha256-' + createHash('sha256').update(bytes).digest('base64')).toBe(
    lunarSource.integrity,
  )
  const fetch = vi.fn(async () => new Response(new Uint8Array(bytes)))
  vi.stubGlobal('fetch', fetch)
  const decode = vi.fn(async () => {})
  const revoke = vi.spyOn(URL, 'revokeObjectURL')
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 2048
      naturalHeight = 1024
      decode = decode
    },
  )
  const { signal } = new AbortController()
  await loadLunarSurface(signal)
  expect(fetch).toHaveBeenCalledWith(lunarSource.url, {
    signal,
    integrity: lunarSource.integrity,
    cache: 'default',
  })
  expect(decode).toHaveBeenCalledOnce()
  expect(revoke).toHaveBeenCalledOnce()
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 1024
      naturalHeight = 512
      decode = decode
    },
  )
  await expect(loadLunarSurface(signal)).rejects.toThrow('dimensions')
  expect(revoke).toHaveBeenCalledTimes(2)
})

it('falls back on GPU failure and retains the correct longitude and pole convention on retry', () => {
  const light = createIllumination()
  const gl = {
    getError: vi.fn().mockReturnValueOnce(1285).mockReturnValue(0),
    isContextLost: () => false,
    NO_ERROR: 0,
  }
  const released = vi.fn()
  const gpu = {
    getContext: () => gl,
    initTexture: (texture: Texture) => texture.addEventListener('dispose', released),
  } as unknown as WebGLRenderer
  const image = {} as HTMLImageElement
  expect(installLunarSurface(gpu, light.uniforms, image)).toBe(false)
  expect(light.uniforms.lunarMapped.value).toBe(false)
  expect(released).toHaveBeenCalledOnce()
  expect(installLunarSurface(gpu, light.uniforms, image)).toBe(true)
  expect(light.uniforms.lunarMapped.value).toBe(true)
  const tex = light.uniforms.lunarSurface.value!
  expect(tex.flipY).toBe(true)
  expect(tex.wrapS).toBe(RepeatWrapping)
  expect(tex.colorSpace).toBe(NoColorSpace)
  expect(tex.generateMipmaps).toBe(true)
  gl.getError.mockReturnValueOnce(1285)
  expect(installLunarSurface(gpu, light.uniforms, image)).toBe(false)
  expect(light.uniforms.lunarMapped.value).toBe(false)
  expect(light.uniforms.lunarSurface.value).toBeNull()
  expect(released).toHaveBeenCalledTimes(3)
  expect(installLunarSurface(gpu, light.uniforms, image)).toBe(true)
  light.dispose()
  expect(released).toHaveBeenCalledTimes(4)
})
