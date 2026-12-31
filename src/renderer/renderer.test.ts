import { Mesh, Points, ShaderMaterial, type Scene, type Texture, type Vector2 } from 'three'
import { expect, it, vi } from 'vitest'
import { createRenderer } from './renderer'
import { LandscapeAllocationError, type InstalledLandscape } from './skyAssets'
import { observeAt } from '../astronomy/observation'
import { defaultClouds, resolveClouds } from '../simulation/clouds/config'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { prepareCloudRenderer } from './clouds/production'
import type { CloudQuality } from './clouds/profiles'

const createGPU = vi.hoisted(() => vi.fn())
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: createGPU,
}))

function panorama(id: InstalledLandscape['id'], tier: InstalledLandscape['tier'] = 'high') {
  return {
    id,
    mask: null,
    tier,
    fallback: tier === 'compact',
    image: { width: tier === 'high' ? 8192 : 4096, close: vi.fn() } as unknown as ImageBitmap,
  } satisfies InstalledLandscape
}

// Build the regular Three scene. Observe texture lifetimes and the actual
// uniforms bound at each draw without a browser or asynchronous GL driver.
async function setup() {
  const gl = {
    NO_ERROR: 0,
    OUT_OF_MEMORY: 1285,
    MAX_VIEWPORT_DIMS: 1,
    FRAMEBUFFER_COMPLETE: 36053,
    checkFramebufferStatus: vi.fn(() => 36053),
    getParameter: (key: number) => (key === 1 ? [8192, 8192] : 8192),
    isContextLost: vi.fn(() => false),
    getError: vi.fn(() => 0),
  }
  const disposed: Texture[] = []
  const textures: Texture[] = []
  const gpu = {
    getContext: () => gl,
    getPixelRatio: () => 1,
    getDrawingBufferSize: (size: Vector2) => size.set(800, 500),
    capabilities: { maxTextureSize: 8192 },
    initTexture(texture: Texture) {
      textures.push(texture)
      texture.addEventListener('dispose', () => disposed.push(texture))
    },
    properties: { has: vi.fn((_target: { width: number }) => true) },
    extensions: { has: () => false },
    debug: { onShaderError() {} },
    setRenderTarget() {},
    render: vi.fn((_scene: Scene) => {}),
    dispose() {},
  }
  createGPU.mockImplementationOnce(function () {
    return gpu
  })
  const canvas = {
    getContext: () => gl,
    clientWidth: 800,
    clientHeight: 500,
    width: 800,
    height: 500,
  } as unknown as HTMLCanvasElement
  const source = panorama('open-prairie')
  const target = panorama('mountain-valley')
  const renderer = await createRenderer(canvas, new AbortController().signal, vi.fn(), null, {
    catalog: [],
    landscape: source,
  })
  function terrain() {
    renderer.render([])
    const scene = gpu.render.mock.lastCall![0]
    for (const child of scene.children) {
      if (child instanceof Mesh && child.material instanceof ShaderMaterial) {
        const { ridgeline, bandBounds, prairieLighting } = child.material.uniforms
        if (ridgeline)
          return {
            texture: ridgeline.value,
            band: bandBounds!.value.toArray(),
            prairie: prairieLighting!.value,
          }
      }
    }
    throw Error('Missing terrain layer')
  }
  return { gl, gpu, source, target, renderer, textures, disposed, terrain }
}

it('keeps the previous landscape through a trial draw and rolls back without another upload', async () => {
  const { renderer, terrain, source, target, textures, disposed, gl } = await setup()
  const before = terrain()
  const swap = renderer.stageLandscape(target)
  expect(terrain()).toEqual({ texture: textures[1], band: [-54, 36], prairie: false })
  expect(renderer.assets.landscape).toBe(source)
  expect(() => renderer.setLandscape(source)).toThrow('renderer')
  gl.getError.mockReturnValueOnce(1282)
  expect(() => renderer.verifyOpeningFrame()).toThrow('renderer')
  swap.rollback()
  expect(terrain()).toEqual(before)
  expect(textures).toHaveLength(2)
  expect(disposed).toEqual([textures[1]])
  expect(source.image.close).not.toHaveBeenCalled()
  expect(target.image.close).not.toHaveBeenCalled()
  renderer.dispose()
  expect(disposed).toEqual([textures[1], textures[0]])
})

it('publishes a successful opening once and still supports immediate swaps', async () => {
  const { renderer, terrain, source, target, textures, disposed, gl } = await setup()
  const swap = renderer.stageLandscape(target)
  gl.getError.mockClear()
  terrain()
  expect(gl.getError).not.toHaveBeenCalled()
  renderer.verifyOpeningFrame()
  expect(disposed).toEqual([])
  swap.commit()
  swap.rollback()
  swap.commit()
  expect(renderer.assets.landscape).toBe(target)
  expect(disposed).toEqual([textures[0]])
  expect(source.image.close).toHaveBeenCalledOnce()
  renderer.setLandscape(target)
  expect(disposed).toEqual([textures[0], textures[1]])
  expect(target.image.close).not.toHaveBeenCalled()
  renderer.dispose()
})

it('keeps the current landscape intact on a failed upload and permits a compact retry', async () => {
  const { renderer, source, target, textures, disposed, gl } = await setup()
  gl.getError.mockReturnValueOnce(gl.OUT_OF_MEMORY)
  expect(() => renderer.stageLandscape(target)).toThrow(LandscapeAllocationError)
  expect(disposed).toEqual([textures[1]])
  expect(renderer.assets.landscape).toBe(source)
  expect(source.image.close).not.toHaveBeenCalled()
  renderer.setLandscape(panorama(target.id, 'compact'))
  expect(renderer.assets.landscape.tier).toBe('compact')
  expect(source.image.close).toHaveBeenCalledOnce()
  renderer.dispose()
})

it('drops both textures on loss during a staged opening but retains the committed bitmap', async () => {
  const { renderer, source, target, textures, disposed, gl } = await setup()
  const swap = renderer.stageLandscape(target)
  gl.isContextLost.mockReturnValue(true)
  expect(() => renderer.verifyOpeningFrame()).toThrow('lost')
  renderer.dispose()
  swap.rollback()
  swap.commit()
  expect(disposed).toEqual([textures[1], textures[0]])
  expect(renderer.assets.landscape).toBe(source)
  expect(source.image.close).not.toHaveBeenCalled()
  expect(target.image.close).not.toHaveBeenCalled()
})

it('also rejects a failed shader on a same-landscape opening', async () => {
  const { renderer, gpu } = await setup()
  gpu.debug.onShaderError()
  expect(() => renderer.verifyOpeningFrame()).toThrow('shader')
  renderer.dispose()
})

it('repaints the sky once per disk change and leaves illumination and atmospheric tables intact', async () => {
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  const { renderer, gpu } = await setup()
  try {
    const epochUtcMs = Date.UTC(2026, 1, 2, 1)
    const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
    const sky = observeAt({ site, epochUtcMs }, 0)
    const env = environment(sky, defaultConditions)
    renderer.setView({ azimuth: 83.42, altitude: 15, fov: 72 }, sky, env)
    renderer.setSceneTime(
      epochUtcMs,
      1,
      { appearance: 'natural', milkyWay: true, planets: true, twinkling: false },
      false,
    )
    renderer.render([])
    const back = gpu.render.mock.calls[0]![0]
    const mesh = back.children.find((o) => o instanceof Mesh && o.material.uniforms.diskScale)
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof ShaderMaterial))
      throw Error('Missing sky layer')
    const u = mesh.material.uniforms
    const original = {
      sunFactor: 1,
      moonFactor: 1,
      glare: 0,
      sunRadius: u.sunRadius!.value,
      moonRadius: u.moonRadius!.value,
    }
    const enhanced = {
      ...original,
      sunFactor: 3,
      moonFactor: 4,
      glare: 1,
      sunRadius: 3 * original.sunRadius,
      moonRadius: 4 * original.moonRadius,
    }
    const versions = () => ['skyLight', 'starLimit', 'airLoss'].map((k) => u[k]!.value.version)
    const before = versions()
    const draw = (presentation: typeof original, refresh: boolean) => {
      gpu.render.mockClear()
      renderer.setDiskPresentation(presentation)
      renderer.render([])
      expect(gpu.render.mock.calls.filter(([s]) => s === back)).toHaveLength(Number(refresh))
      expect(u.diskScale!.value.toArray()).toEqual([
        presentation.sunFactor,
        presentation.moonFactor,
      ])
      expect(u.diskGlare!.value).toBe(presentation.glare)
      expect(u.sunRadius!.value).toBe(original.sunRadius)
      expect(u.moonRadius!.value).toBe(original.moonRadius)
      expect(versions()).toEqual(before)
    }
    draw(original, false)
    draw(enhanced, true)
    draw({ ...enhanced }, false)
    draw({ ...enhanced, glare: 0.5 }, true)
    draw(original, true)
  } finally {
    renderer.dispose()
    vi.unstubAllGlobals()
  }
})

it('changes only the diffuse target, retains device quality in previews and recovers a failed allocation', async () => {
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  const { renderer, gpu, gl } = await setup()
  try {
    const epochUtcMs = Date.UTC(2026, 11, 14, 8)
    const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
    const sky = observeAt({ site, epochUtcMs }, 0)
    const weather = resolveClouds(
      { ...defaultClouds(), enabled: true },
      epochUtcMs,
      site.elevationM,
    )!
    const env = environment(sky, { ...defaultConditions, atmosphere: 2, weather })
    const quality = {
      value: 'high' as CloudQuality,
      recovered: vi.fn((_failed: CloudQuality, next: CloudQuality) => {
        quality.value = next
      }),
    }
    renderer.setWeather(null, quality)
    await prepareCloudRenderer()
    renderer.setWeather(weather)
    renderer.setView({ azimuth: 0, altitude: 30, fov: 65 }, sky, env)
    renderer.setSceneTime(
      epochUtcMs,
      1,
      { appearance: 'natural', milkyWay: false, planets: true, twinkling: false },
      false,
    )
    function draw() {
      renderer.render([])
      const scene = gpu.render.mock.lastCall![0]
      const quad = scene.children.find((o) => o instanceof Mesh && o.material.uniforms.layerLeft)
      if (!(quad instanceof Mesh) || !(quad.material instanceof ShaderMaterial))
        throw Error('Missing cloud composite')
      const { width, height } = quad.material.uniforms.layerLeft!.value.image
      return [width, height]
    }
    function rejectDiffuse() {
      // The full-size capture is shared by all qualities. Fail only the
      // next allocation of the following cloud buffer.
      gpu.properties.has.mockImplementation((target) => target.width !== 640)
      gl.checkFramebufferStatus.mockReturnValueOnce(0)
      gl.getError.mockReturnValueOnce(gl.OUT_OF_MEMORY)
    }
    rejectDiffuse()
    expect(draw()).toEqual([448, 280])
    expect(quality.recovered).toHaveBeenCalledWith('high', 'balanced')
    for (const [profile, width] of [
      ['linear', 384],
      ['balanced', 448],
      ['high', 640],
      ['detail', 512],
    ] as const) {
      quality.value = profile
      renderer.setWeather(weather, quality)
      expect(draw()).toEqual([width, width * 0.625])
    }
    quality.value = 'high'
    rejectDiffuse()
    expect(draw()).toEqual([512, 320])
    expect(quality.recovered).toHaveBeenLastCalledWith('high', 'detail')
    renderer.verifyOpeningFrame()
    renderer.setWeather(null)
    renderer.setWeather(weather)
    expect(draw()).toEqual([512, 320])
  } finally {
    renderer.dispose()
    vi.unstubAllGlobals()
  }
})

it('separates sharp sources, reuses the active volume and releases it after a failed draw or Off', async () => {
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  const { renderer, gpu, terrain } = await setup()
  try {
    const before = terrain()
    const epochUtcMs = Date.UTC(2026, 11, 14, 8)
    const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
    const sky = observeAt({ site, epochUtcMs }, 0)
    const weather = resolveClouds(
      { ...defaultClouds(), enabled: true },
      epochUtcMs,
      site.elevationM,
    )!
    const env = environment(sky, { ...defaultConditions, atmosphere: 2, weather })
    await prepareCloudRenderer()
    renderer.setWeather(weather)
    renderer.setView({ azimuth: 0, altitude: 30, fov: 65 }, sky, env)
    renderer.setSceneTime(
      epochUtcMs,
      1,
      { appearance: 'natural', milkyWay: false, planets: true, twinkling: false },
      false,
    )
    renderer.render([])
    const composite = gpu.render.mock.lastCall![0]
    const sharp: Points[] = []
    composite.traverseVisible((o) => {
      if (o instanceof Points) sharp.push(o)
    })
    expect(sharp).toHaveLength(2)
    const mat = sharp[0]!.material as ShaderMaterial
    expect(mat.uniforms.weatherLit!.value).toBe(true)
    const quad = composite.children.find((o) => o instanceof Mesh && o.material.uniforms.layerLeft)
    if (!(quad instanceof Mesh) || !(quad.material instanceof ShaderMaterial))
      throw Error('Missing cloud composite')
    const volume = quad.material
    expect(mat.uniforms.diskScale).toBe(volume.uniforms.diskScale)
    // The receiver is a separate material in cloudy skies. Confirm its
    // illumination shares the same mutable uniform as the disk and volume.
    const receiver = composite.children.find(
      (o) => o instanceof Mesh && o.material.uniforms.terrainWeather,
    )
    if (!(receiver instanceof Mesh) || !(receiver.material instanceof ShaderMaterial))
      throw Error('Missing weather receiver')
    expect(receiver.material.uniforms.eclipseLight).toBe(volume.uniforms.eclipseLight)
    const eclipseSky = observeAt({ site, epochUtcMs: Date.UTC(2025, 2, 14, 6, 59) }, 0)
    const eclipse = environment(eclipseSky, {
      ...defaultConditions,
      atmosphere: 2,
      lunarEclipses: 1,
      weather,
    })
    renderer.setView({ azimuth: 200, altitude: 30, fov: 72 }, eclipseSky, eclipse)
    expect(volume.uniforms.eclipseLight!.value).toBe(eclipse.eclipseLight)
    expect(volume.uniforms.eclipseRadii!.value.x).toBe(eclipse.eclipse!.umbraKm)
    renderer.setView(
      { azimuth: 200, altitude: 30, fov: 72 },
      eclipseSky,
      environment(eclipseSky, { ...eclipse.conditions, moonlight: false }),
    )
    expect(receiver.material.uniforms.moonPhase!.value).toBe(0)
    expect(receiver.material.uniforms.moonRadius!.value).toBe(0)
    expect(receiver.material.uniforms.eclipseLight!.value).toBe(1)
    renderer.setView({ azimuth: 0, altitude: 30, fov: 65 }, sky, env)
    expect(receiver.material.uniforms.eclipseLight!.value).toBe(1)
    expect(volume.uniforms.eclipseRadii!.value.x).toBe(0)
    renderer.setDiskPresentation({
      sunFactor: 3,
      moonFactor: 4,
      glare: 1,
      sunRadius: 0.015,
      moonRadius: 0.02,
    })
    expect(volume.uniforms.diskScale!.value.toArray()).toEqual([3, 4])
    expect(volume.uniforms.diskGlare!.value).toBe(1)
    expect(volume.uniforms.layerLeft!.value.image.width).toBe(448)
    const released = vi.fn()
    mat.uniforms.weatherMap!.value.addEventListener('dispose', released)
    renderer.setWeather(weather)
    renderer.render([])
    expect(gpu.render.mock.lastCall![0]).toBe(composite)
    expect(released).not.toHaveBeenCalled()
    renderer.setWeather(null)
    expect(released).toHaveBeenCalledOnce()
    expect(terrain()).toEqual(before)
    renderer.setWeather(weather)
    gpu.debug.onShaderError()
    expect(() => renderer.render([])).toThrow('draw')
    renderer.setWeather(null)
    expect(terrain()).toEqual(before)
    renderer.verifyOpeningFrame()
  } finally {
    renderer.dispose()
    vi.unstubAllGlobals()
  }
})
