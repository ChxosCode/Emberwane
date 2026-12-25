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
import { observeAt } from '../astronomy/observation'
import { referenceAurora } from '../simulation/aurora/config'
import type { AuroraSettings } from '../simulation/aurora/types'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { guideProjection, worldDirection } from './guidesProjection'
import { createIllumination } from './illumination'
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

it('uses the atmospheric field for star and planet contrast and restores the clear sky on Off', () => {
  const { layer, camera } = rig(true)
  const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
  const instant = Date.UTC(2026, 11, 14, 8, 1, 4, 196)
  const snapshot = observeAt({ site: chicago, epochUtcMs: instant }, 0)
  const bright = {
    ...referenceAurora(),
    enabled: true,
    kp: 9,
    seed: 61,
    quality: 'standard',
  } as const
  const gap = { ...bright, seed: 311 }
  const dir = { azimuthDeg: 350.6, altitudeDeg: 50.28 }
  const d = worldDirection(dir)
  const illumination = createIllumination()
  const guide = guideProjection(camera, illumination.uniforms)
  const clear = environment(snapshot)
  illumination.setEnvironment(clear)
  const original = guide.margin(d, 4)
  const { skyLight, starLimit } = illumination.uniforms
  const base = [skyLight.value.version, starLimit.value.version]
  const active = environment(snapshot, { ...defaultConditions, aurora: bright })
  illumination.setEnvironment(active)
  illumination.setAurora(layer.prepare(bright, chicago, instant, 0.2, null))
  const change = guide.margin(d, 4) - original
  expect(change).toBeLessThan(-0.2)
  expect(change).toBeCloseTo(active.sample(dir).limit - clear.sample(dir).limit, 2)
  // Direct sample and interpolated texture must both have no light here.
  illumination.setAurora(layer.prepare(gap, chicago, instant, 0.2, null))
  expect(guide.margin(d, 4)).toBe(original)
  illumination.setAurora(layer.prepare(bright, chicago, instant, 0.2, null))
  illumination.setEnvironment(
    environment(snapshot, { ...defaultConditions, aurora: bright, limit: 3, sensitivity: -1 }),
  )
  expect(guide.margin(d, 4) - original).toBe(change)
  expect([skyLight.value.version, starLimit.value.version]).toEqual(base)
  illumination.setAurora(null)
  expect(guide.margin(d, 4)).toBe(original)
  expect(illumination.uniforms.auroraField.value).toBeNull()
  expect(illumination.uniforms.auroraWeights.value.length()).toBe(0)
  illumination.dispose()
  layer.dispose()
})

it('keeps appearance and quality out of the light field and changes only the displayed ambient tint', () => {
  const { layer, draw } = rig(false)
  const original = { ...referenceAurora(), enabled: true, quality: 'standard' } as const
  const prepared = layer.prepare(original, site, time, 0.2, null)!
  const { texture, response } = prepared
  const emitted = (texture.image.data as Uint16Array).slice()
  const lux = prepared.ambient.g
  expect(lux).toBeGreaterThan(prepared.ambient.b)
  const uploaded = texture.version
  const custom = {
    ...original,
    lowerColor: '#0000ff',
    upperColor: '#0000ff',
    primaryColor: '#0000ff',
    palette: 'custom',
    quality: 'low',
    rays: 1.4,
    definition: 0.2,
    glow: 0,
  } as const
  const next = layer.prepare(custom, site, time, 0.2, null, original)!
  expect(next.texture).toBe(texture)
  expect(texture.version).toBe(uploaded)
  expect(emitted.every((word, i) => word === (next.texture.image.data as Uint16Array)[i])).toBe(
    true,
  )
  expect(next.ambient.b).toBeCloseTo(lux, 10)
  expect(next.ambient.g).toBe(0)
  const sheet = draw(1, { ...custom, thickness: 1.44 })
  const uniforms = (sheet.material as ShaderMaterial).uniforms
  expect(uniforms.edgeWidth!.value).toBeCloseTo(1.2)
  expect(uniforms.rayDensity!.value).toBe(1.4)
  expect(uniforms.rayDefinition!.value).toBe(0.2)
  expect(uniforms.primaryTint!.value.b).toBe(1)
  expect(layer.composite.uniforms.glow!.value).toBe(0)
  const grey = layer.prepare({ ...custom, saturation: 0 }, site, time, 0.2, null)!.ambient
  expect(grey.r).toBe(grey.g)
  expect(grey.g).toBe(grey.b)
  draw()
  expect(uniforms.customPalette!.value).toBe(false)
  expect(layer.prepare(settings, site, time, 0.2, null)).toBeNull()
  const release = vi.fn()
  for (const map of [texture, response]) map.addEventListener('dispose', release)
  layer.dispose()
  expect(release).toHaveBeenCalledTimes(2)
})
