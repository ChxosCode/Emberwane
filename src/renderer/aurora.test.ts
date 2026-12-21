import {
  Color,
  Mesh,
  PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  type Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { expect, it, vi } from 'vitest'
import type { AuroraSettings } from '../simulation/aurora/types'
import { createAurora } from './aurora'

const settings: AuroraSettings = {
  revision: 1,
  seed: 222,
  form: 'curtain',
  kp: 3,
  brightness: 1,
  motion: 1,
  activity: 1,
  quality: 'standard',
  placement: { kind: 'oval' },
}
const site = { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 }
const time = Date.UTC(2026, 11, 14, 10)
const size = new Vector2(2560, 1600)
function rig(float: boolean) {
  const camera = new PerspectiveCamera(72, 1.6)
  const gpu = {
    extensions: { has: () => float },
    properties: { has: () => true },
    getClearColor: (value: Color) => value.set(0x333344),
    getClearAlpha: () => 0.75,
    setClearColor: vi.fn(),
    setRenderTarget: vi.fn((_target: WebGLRenderTarget | null) => {}),
    render: vi.fn((_scene: Scene) => {}),
  }
  const display = new ShaderMaterial()
  const layer = createAurora(gpu as unknown as WebGLRenderer, camera, display)
  function draw(rate = 1, config = settings) {
    expect(layer.draw(config, site, time, rate, size)).toBe(true)
    return gpu.render.mock.lastCall![0].children[0] as Mesh
  }
  return { camera, gpu, layer, draw }
}
it.each([true, false])(
  'bounds the filtered target and restores WebGL state on success and failure (float %s)',
  (float) => {
    const { camera, gpu, draw, layer } = rig(float)
    const sheet = draw()
    const target = gpu.setRenderTarget.mock.calls[0]![0]!
    expect([target.width, target.height]).toEqual([1600, 1000])
    expect(layer.bytes).toBeLessThan(18 * 1024 ** 2)
    const { halo, gain } = layer.composite.uniforms
    expect(gain!.value).toBe(float ? 1 : 1 / 0.65)
    const original = halo!.value
    camera.setViewOffset(1280, 400, 0, 0, 1280, 800)
    draw()
    expect(halo!.value).toBeCloseTo(original - 1, 9)
    const version = sheet.geometry.getAttribute('position')
    expect(draw(600).geometry.getAttribute('position')).toBe(version)
    expect((sheet.material as ShaderMaterial).uniforms.detail!.value).toBeLessThan(0.1)
    draw(0)
    expect((sheet.material as ShaderMaterial).uniforms.detail!.value).toBe(1)
    draw(1, { ...settings, quality: 'low' })
    expect([target.width, target.height]).toEqual([900, 563])
    const release = vi.fn()
    target.addEventListener('dispose', release)
    gpu.render.mockImplementationOnce(() => {
      throw Error('interrupted')
    })
    expect(() => draw(1, { ...settings, quality: 'low' })).toThrow('interrupted')
    expect(gpu.setRenderTarget).toHaveBeenLastCalledWith(null)
    expect(gpu.setClearColor).toHaveBeenLastCalledWith(new Color(0x333344), 0.75)
    layer.dispose()
    expect(release).toHaveBeenCalledOnce()
  },
)

it('skips a geographically invisible layer on repeated draws and resumes at the same UTC', () => {
  const { gpu, layer, draw } = rig(true)
  const tropical = { ...site, latitudeDeg: 0 }
  for (let i = 0; i < 2; i++) expect(layer.draw(settings, tropical, time, 1, size)).toBe(false)
  expect(gpu.render).not.toHaveBeenCalled()
  draw()
  const first = gpu.setRenderTarget.mock.calls[0]![0]
  draw()
  expect(gpu.setRenderTarget.mock.calls[2]![0]).toBe(first)
  layer.dispose()
})
