import {
  LinearSRGBColorSpace,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { horizontalToEnu, type Horizontal } from '../astronomy/frames'
import type { SkySnapshot } from '../astronomy/observation'
import type { StarPreferences } from '../observer/useStars'
import type { PreviewRect, View } from '../observer/view'
import type { MeteorSample } from '../simulation'
import type { TrainSample } from '../simulation/trains/types'
import type { FlashField } from '../simulation/illumination/types'
import type { Environment } from '../simulation/visibility/environment'
import panoramaVertex from './shaders/panorama.vert.glsl?raw'
import illuminationShader from './shaders/illumination.glsl?raw'
import flashFragment from './shaders/flash.frag.glsl?raw'
import landscapeShader from './shaders/landscape.glsl?raw'
import terrainFragment from './shaders/terrain.frag.glsl?raw'
import type { GalaxyData } from './galaxy'
import { createSky } from './sky'
import { createGuides, type GuideSettings } from './guides'
import { meteorStrip } from './meteors'
import {
  GraphicsError,
  LandscapeAllocationError,
  loadLandscape,
  panoramaSource,
  skyAssets,
  releaseLandscape,
  type SkyAssets,
  type LandscapeAssets,
  type InstalledLandscape,
} from './skyAssets'
import { landscapes } from '../landscapes/registry'
import { clearLunarSurface, installLunarSurface } from './lunarSurface'
import { createIllumination } from './illumination'
import { createLandscape, type LandscapeLight } from './landscape'
import { sampleGrassMotion } from './grassMotion'
import type { PerceptionPreview } from './perception'
import perceptionShader from './shaders/perception.glsl?raw'
import { flightLayer, type FlightFrame } from './flights'

export async function createRenderer(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  preparing: () => void,
  previous?: SkyAssets,
) {
  signal.throwIfAborted()
  // Get the actual device limit before requesting the opening panorama.
  // Match Three's WebGL2 attributes so the renderer reuses this context.
  const context = canvas.getContext('webgl2', { alpha: true, antialias: false })
  const limit: number = context ? context.getParameter(context.MAX_TEXTURE_SIZE) : 4096
  let assets = previous ?? (await skyAssets(signal, limit))
  const resources: { dispose(): void }[] = []
  function dispose() {
    while (resources.length) resources.pop()!.dispose()
  }
  try {
    signal.throwIfAborted()
    preparing()
    if (!context) throw new GraphicsError('webgl')
    const renderer = new WebGLRenderer({ canvas, antialias: false })
    resources.push(renderer)
    let texture: Texture
    try {
      texture = uploadPanorama(renderer, assets.landscape)
    } catch (error) {
      const landscape = await compactFallback(assets.landscape, signal, limit, error, !!previous)
      assets = { ...assets, landscape }
      signal.throwIfAborted()
      texture = uploadPanorama(renderer, landscape)
    }
    return assemble(renderer, canvas, assets, texture, resources, dispose)
  } catch (error) {
    dispose()
    if (assets !== previous) releaseLandscape(assets.landscape)
    throw error
  }
}

async function compactFallback(
  current: InstalledLandscape,
  signal: AbortSignal,
  limit: number,
  error: unknown,
  retained: boolean,
): Promise<InstalledLandscape> {
  if (!(error instanceof LandscapeAllocationError) || current.tier !== 'high') throw error
  // A replacement renderer may still need the retained image on retry.
  // Release an uncommitted high-res bitmap before decoding its fallback.
  if (!retained) releaseLandscape(current)
  const compact = panoramaSource(current.id, limit, 'compact')
  try {
    const next = await loadLandscape(current.id, signal, compact.image, current.mask)
    return { ...next, tier: compact.tier, fallback: true }
  } catch (cause) {
    signal.throwIfAborted()
    throw new GraphicsError('landscape', cause)
  }
}

// Validate startup and replacements before touching any active uniforms.
// Both the ordinary image and ImageBitmap paths use top-down UVs.
function uploadPanorama(renderer: WebGLRenderer, { image }: LandscapeAssets) {
  const gl = renderer.getContext()
  if (gl.isContextLost()) throw new GraphicsError('landscape')
  if (image.width > renderer.capabilities.maxTextureSize) throw new LandscapeAllocationError()
  const texture = new Texture(image)
  texture.flipY = false
  texture.needsUpdate = true
  texture.wrapS = RepeatWrapping
  try {
    renderer.initTexture(texture)
    // Storage, transfer and mipmap creation can each flag errors after a
    // failed allocation. Drain them all before attempting a smaller texture.
    let failed = false
    let allocationFailed = false
    for (;;) {
      const error = gl.getError()
      if (gl.isContextLost() || error === gl.CONTEXT_LOST_WEBGL)
        throw new GraphicsError('landscape')
      if (error === gl.NO_ERROR) break
      failed = true
      if (error === gl.OUT_OF_MEMORY) allocationFailed = true
    }
    if (allocationFailed) throw new LandscapeAllocationError()
    if (failed) throw new GraphicsError('landscape')
    return texture
  } catch (error) {
    texture.dispose()
    throw error
  }
}

function assemble(
  renderer: WebGLRenderer,
  canvas: HTMLCanvasElement,
  assets: SkyAssets,
  initialPanorama: Texture,
  resources: { dispose(): void }[],
  dispose: () => void,
) {
  const { catalog } = assets
  const maxTextureSize = renderer.capabilities.maxTextureSize
  let definition = landscapes[assets.landscape.id]
  const ridgeline = { value: initialPanorama }
  const centerBearing = { value: 0 }
  const bandBounds = { value: new Vector2() }
  const prairieLighting = { value: false }
  const artificialLight = { value: 0 }
  function orientLandscape() {
    const { projection, centerAzimuthDeg, lighting } = definition
    centerBearing.value = MathUtils.degToRad(centerAzimuthDeg)
    bandBounds.value.set(projection.bottomDeg, projection.topDeg)
    prairieLighting.value = lighting.material === 'prairie'
  }
  orientLandscape()
  resources.push({
    dispose() {
      ridgeline.value.dispose()
    },
  })

  // Upload and check the replacement before touching the uniforms. Only
  // two textures coexist during the commit; the frame loop never polls GL.
  function setLandscape(next: InstalledLandscape) {
    const texture = uploadPanorama(renderer, next)
    const previous = ridgeline.value
    definition = landscapes[next.id]
    if (next.image !== assets.landscape.image) releaseLandscape(assets.landscape)
    assets = { ...assets, landscape: next }
    ridgeline.value = texture
    orientLandscape()
    previous.dispose()
  }

  // Three's first implicit draw after recovery would skip our allocation
  // checks. Rebind the retained image before allowing the clock to advance.
  async function restoreLandscape(signal: AbortSignal) {
    try {
      setLandscape(assets.landscape)
      return null
    } catch (error) {
      const next = await compactFallback(assets.landscape, signal, maxTextureSize, error, true)
      try {
        signal.throwIfAborted()
        setLandscape(next)
        return next
      } catch (cause) {
        releaseLandscape(next)
        throw cause
      }
    }
  }
  // Three reports shader link failures through this hook rather than throwing.
  let shaderFailed = false
  renderer.debug.onShaderError = () => {
    shaderFailed = true
  }
  // Our GLSL layers already produce display values. Copy the cached sky unchanged.
  renderer.outputColorSpace = LinearSRGBColorSpace
  const camera = new PerspectiveCamera()
  const illumination = createIllumination()
  resources.push(illumination)
  const sky = createSky(catalog, illumination.uniforms)
  resources.push(sky)
  function setGalaxy(data: GalaxyData | null) {
    assets = { ...assets, galaxy: data }
    return sky.installGalaxy(renderer, data)
  }
  const galaxyReady = setGalaxy(assets.galaxy)
  // Recompute the cached sky on camera, viewport or sky orientation changes.
  const backdrop = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  resources.push(backdrop)
  const scene = new Scene()
  scene.background = backdrop.texture
  const guides = createGuides(scene, camera, sky, illumination.uniforms, catalog)
  resources.push(guides)
  let cssWidth = 0,
    cssHeight = 0,
    stellarTime = 0,
    detailed = false
  const resolution = new Vector2()
  const plane = new PlaneGeometry(2, 2)
  resources.push(plane)
  // Replace the plain background copy only while a meteor illuminates
  // the sky. Keep cached stars and noise, then draw direct light and terrain.
  const flash = new Mesh(
    plane,
    new ShaderMaterial({
      uniforms: { ...illumination.uniforms, backdrop: { value: backdrop.texture } },
      vertexShader: panoramaVertex,
      fragmentShader: illuminationShader + '\n' + flashFragment,
      depthTest: false,
      depthWrite: false,
    }),
  )
  resources.push(flash.material)
  flash.frustumCulled = false
  flash.visible = false
  scene.add(flash, sky.points, sky.planets)
  const flights = flightLayer(
    renderer,
    scene,
    plane,
    resolution,
    sky.pixelScale,
    illumination.uniforms,
    sky.faintGain,
  )
  resources.push(flights)
  let extinction = 0
  const mapMode = { value: false }
  const prairieWind = { value: new Vector4(0, 0, 0, 0) }
  const landscape = createLandscape()
  const terrain = new Mesh(
    plane,
    new ShaderMaterial({
      uniforms: {
        ...landscape.uniforms,
        ridgeline,
        centerBearing,
        bandBounds,
        prairieLighting,
        prairieWind,
        artificialLight,
        mapMode,
        sun: illumination.uniforms.sun,
        moon: illumination.uniforms.moon,
        moonPhase: illumination.uniforms.moonPhase,
        moonRadius: illumination.uniforms.moonRadius,
        faintGain: sky.faintGain,
      },
      vertexShader: panoramaVertex,
      fragmentShader: [landscapeShader, perceptionShader, terrainFragment].join('\n'),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  resources.push(terrain.material)
  terrain.renderOrder = 1
  terrain.frustumCulled = false
  scene.add(terrain)
  const strips: ReturnType<typeof meteorStrip>[] = []

  function setView(
    view: Readonly<View>,
    snapshot: SkySnapshot | null,
    environment: Environment | null,
    preview: PreviewRect | null = null,
  ) {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    cssWidth = width
    cssHeight = height
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(5_000_000 / (width * height)))
    if (
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(height * ratio)
    ) {
      renderer.setDrawingBufferSize(width, height, ratio)
    }
    renderer.getDrawingBufferSize(resolution)
    backdrop.setSize(resolution.x, resolution.y)
    sky.pixelScale.value = ratio * MathUtils.clamp(height / 930, 0.85, 1.25)
    // Frame the clear part of the sky. Draw the rest as well so hiding
    // the inspection deck reveals the sky without shifting the projection.
    if (preview) {
      camera.setViewOffset(
        preview.width,
        preview.height,
        -preview.left,
        -preview.top,
        width,
        height,
      )
    } else {
      camera.clearViewOffset()
      camera.aspect = width / height
    }
    camera.fov = view.fov
    camera.rotation.set(
      MathUtils.degToRad(view.altitude),
      -MathUtils.degToRad(view.azimuth),
      0,
      'YXZ',
    )
    camera.updateProjectionMatrix()
    // Guides and hit tests project before render() draws the cached sky.
    // A paused camera turn must update its inverse on this very frame.
    camera.updateMatrixWorld()
    illumination.setEnvironment(environment)
    artificialLight.value = environment
      ? MathUtils.clamp((21.7 - environment.conditions.skyMag) / 5, 0, 1)
      : 0
    mapMode.value = !!environment
    extinction = environment?.conditions.extinction ?? 0
    sky.setOrientation(snapshot)
  }

  // Project guides with the same perspective matrix used for the stars.
  function setSceneTime(
    utcMs: number,
    rate: number,
    settings: StarPreferences,
    grassMotion: boolean,
  ) {
    sampleGrassMotion(
      prairieWind.value,
      utcMs,
      rate,
      camera.fov,
      grassMotion && prairieLighting.value,
    )
    stellarTime = utcMs
    detailed = settings.appearance === 'detailed'
    // Includes the sky preview's view offset, DPR and drawing-buffer cap.
    const focalLengthPx = resolution.y * camera.projectionMatrix.elements[5] * 0.5
    sky.sample(
      utcMs,
      rate,
      settings.appearance === 'detailed',
      settings.twinkling,
      focalLengthPx,
      settings.milkyWay,
      settings.planets,
    )
  }

  function setGuides(settings: GuideSettings | null) {
    if (!settings || !mapMode.value || !cssWidth || !cssHeight) {
      guides.hide()
      return null
    }
    guides.update(cssWidth, cssHeight, detailed)
    return guides.frame(settings, cssWidth, cssHeight, stellarTime)
  }

  function pickStars(
    x: number,
    y: number,
    radius: number,
    blocked: (direction: Horizontal) => boolean,
  ) {
    if (!mapMode.value || !cssWidth || !cssHeight) return []
    guides.update(cssWidth, cssHeight, detailed)
    return guides.pickStars(x, y, radius, blocked)
  }

  function project(direction: Horizontal | null, celestial = false) {
    if (!direction || direction.altitudeDeg < 0) return null
    const enu = horizontalToEnu(direction)
    const point = new Vector3(enu.x, enu.z, -enu.y)
    if (celestial) point.applyQuaternion(sky.change)
    point.project(camera)
    if (Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null
    return { x: (point.x + 1) * 50, y: (1 - point.y) * 50 }
  }

  function render(
    samples: readonly MeteorSample[],
    frame?: FlightFrame,
    train?: TrainSample | null,
    field?: FlashField | null,
    surfaces?: LandscapeLight | null,
    perception?: PerceptionPreview | null,
  ) {
    flash.visible = illumination.setFlash(mapMode.value && field ? field : null)
    sky.render(renderer, camera, backdrop, perception)
    landscape.update(mapMode.value && surfaces ? surfaces : null, definition.lighting.ambientLux)
    scene.background = flash.visible ? null : backdrop.texture
    flights.update(camera, frame, extinction, train)
    while (strips.length < samples.length) {
      const strip = meteorStrip(plane, resolution, sky.pixelScale)
      resources.push(strip.mesh.material)
      strips.push(strip)
      scene.add(strip.mesh)
    }
    strips.forEach((strip, i) => strip.update(samples[i]))
    renderer.render(scene, camera)
    if (shaderFailed) throw new GraphicsError('draw')
  }

  return {
    setView,
    setSceneTime,
    setGuides,
    pickStars,
    get lunarMapped() {
      return illumination.uniforms.lunarMapped.value
    },
    invalidateLunarSurface() {
      clearLunarSurface(illumination.uniforms)
    },
    setLunarSurface(image: HTMLImageElement) {
      return installLunarSurface(renderer, illumination.uniforms, image)
    },
    render,
    project,
    dispose,
    catalog,
    get assets() {
      return assets
    },
    maxTextureSize,
    setLandscape,
    invalidateLandscape() {
      ridgeline.value.dispose()
    },
    restoreLandscape,
    galaxyReady,
    setGalaxy,
    invalidateGalaxy: sky.invalidateGalaxy,
  }
}
