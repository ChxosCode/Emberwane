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
import type { DiskPresentation } from '../observer/diskPresentation'
import type { StarPreferences } from '../observer/useStars'
import type { PreviewRect, View } from '../observer/view'
import type { MeteorSample } from '../simulation'
import type { TrainSample } from '../simulation/trains/types'
import type { Weather } from '../simulation/clouds/weather'
import type { FlashField } from '../simulation/illumination/types'
import { luminance, type Environment } from '../simulation/visibility/environment'
import panoramaVertex from './shaders/panorama.vert.glsl?raw'
import illuminationShader from './shaders/illumination.glsl?raw'
import flashFragment from './shaders/flash.frag.glsl?raw'
import landscapeShader from './shaders/landscape.glsl?raw'
import terrainFragment from './shaders/terrain.frag.glsl?raw'
import type { GalaxyData } from './galaxy'
import { textureLimit, drawingLimits, drawingRatio, validateUpload } from './graphics'
import { createSky } from './sky'
import type { AuroraDisplay, createAurora } from './aurora'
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
  type LoadTerrain,
  type LandscapeAssets,
  type InstalledLandscape,
} from './skyAssets'
import { landscapes, type LandscapeId } from '../landscapes/registry'
import { installLunarSurface } from './lunarSurface'
import { createIllumination } from './illumination'
import { createLandscape, type LandscapeLight } from './landscape'
import { sampleGrassMotion } from './grassMotion'
import type { PerceptionPreview } from './perception'
import perceptionShader from './shaders/perception.glsl?raw'
import { flightLayer, type FlightFrame } from './flights'
import { CloudBufferError, mountCloudRenderer } from './clouds/production'
import type { CloudQuality, CloudQualityPreference } from './clouds/profiles'

export async function createRenderer(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  preparing: () => void,
  openingTerrain: LoadTerrain | null,
  previous?: SkyAssets,
  invalidate: () => void = () => {},
  openingLandscape?: LandscapeId,
  fixedSize?: { width: number; height: number },
) {
  signal.throwIfAborted()
  // Get the actual device limit before requesting the opening panorama.
  // Match Three's WebGL2 attributes so the renderer reuses this context.
  const context = canvas.getContext('webgl2', { alpha: true, antialias: false })
  if (!context) throw new GraphicsError('webgl')
  const limit = textureLimit(context)
  let assets = previous ?? (await skyAssets(signal, limit, openingTerrain, openingLandscape))
  const resources: { dispose(): void }[] = []
  function dispose() {
    while (resources.length) resources.pop()!.dispose()
  }
  try {
    signal.throwIfAborted()
    if (context.isContextLost()) throw new GraphicsError('lost')
    preparing()
    const renderer = new WebGLRenderer({ canvas, context, antialias: false })
    resources.push(renderer)
    let texture: Texture | null
    try {
      texture = uploadPanorama(renderer, assets.landscape)
    } catch (error) {
      const landscape = await compactFallback(assets.landscape, signal, limit, error, !!previous)
      assets = { ...assets, landscape }
      signal.throwIfAborted()
      texture = uploadPanorama(renderer, landscape)
    }
    return assemble(renderer, canvas, assets, texture, resources, dispose, invalidate, fixedSize)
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
function uploadPanorama(renderer: WebGLRenderer, { id, image }: LandscapeAssets) {
  const gl = renderer.getContext()
  if (gl.isContextLost()) throw new GraphicsError('lost')
  if (id === 'open-sky') return null
  if (!image) throw new GraphicsError('landscape')
  if (image.width > renderer.capabilities.maxTextureSize) throw new LandscapeAllocationError()
  const texture = new Texture(image)
  texture.flipY = false
  texture.needsUpdate = true
  texture.wrapS = RepeatWrapping
  try {
    renderer.initTexture(texture)
    validateUpload(gl, true)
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
  initialPanorama: Texture | null,
  resources: { dispose(): void }[],
  dispose: () => void,
  invalidate: () => void,
  fixedSize?: { width: number; height: number },
) {
  const { catalog } = assets
  const openSky = { value: false }
  let ambientLux = 0
  const ridgeline = { value: initialPanorama }
  const centerBearing = { value: 0 }
  const bandBounds = { value: new Vector2() }
  const prairieLighting = { value: false }
  let installedHorizon = assets.landscape.mask
  let horizon = installedHorizon
  const artificialLight = { value: 0 }
  function orientLandscape(landscape: InstalledLandscape, texture: Texture | null) {
    const definition = landscapes[landscape.id]
    horizon = installedHorizon = landscape.mask
    ridgeline.value = texture
    openSky.value = definition.id === 'open-sky'
    if (definition.id === 'open-sky') {
      prairieLighting.value = false
      return
    }
    const { projection, centerAzimuthDeg, lighting } = definition
    ambientLux = lighting.ambientLux
    centerBearing.value = MathUtils.degToRad(centerAzimuthDeg)
    bandBounds.value.set(projection.bottomDeg, projection.topDeg)
    prairieLighting.value = lighting.material === 'prairie'
  }
  orientLandscape(assets.landscape, initialPanorama)
  let pending: { rollback(): void } | undefined
  let disposed = false
  resources.push({
    dispose() {
      disposed = true
      pending?.rollback()
      ridgeline.value?.dispose()
    },
  })

  const limits = drawingLimits(renderer.getContext())
  // Keep both textures just through the synchronous opening draw. Recovery
  // reads the committed assets. The caller owns the new image until commit.
  function stageLandscape(next: InstalledLandscape) {
    if (disposed || pending) throw new GraphicsError('renderer')
    const texture = uploadPanorama(renderer, next)
    const previous = ridgeline.value
    const swap = {
      commit() {
        if (pending !== swap) return
        pending = undefined
        if (next.image !== assets.landscape.image) releaseLandscape(assets.landscape)
        assets = { ...assets, landscape: next }
        previous?.dispose()
      },
      rollback() {
        if (pending !== swap) return
        pending = undefined
        orientLandscape(assets.landscape, previous)
        texture?.dispose()
      },
    }
    pending = swap
    orientLandscape(next, texture)
    return swap
  }
  function setLandscape(next: InstalledLandscape) {
    stageLandscape(next).commit()
  }

  // Three reports shader link failures through this hook rather than throwing.
  let shaderFailed = false
  renderer.debug.onShaderError = () => {
    shaderFailed = true
  }
  // Only inspect GL on scenario activation, including same-landscape opens.
  function verifyOpeningFrame() {
    if (disposed) throw new GraphicsError('lost')
    validateUpload(renderer.getContext())
    if (shaderFailed) throw new GraphicsError('shader')
  }
  // Our GLSL layers already produce display values. Copy the cached sky unchanged.
  renderer.outputColorSpace = LinearSRGBColorSpace
  const camera = new PerspectiveCamera()
  const illumination = createIllumination()
  resources.push(illumination)
  const sky = createSky(catalog, illumination.uniforms, invalidate)
  resources.push(sky)
  function setGalaxy(data: GalaxyData) {
    return sky.installGalaxy(renderer, data)
  }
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
  // Reuse the astronomical backdrop for both atmospheric layers.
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
  const flashOnly = flash.material
  let curtains: ReturnType<typeof createAurora> | undefined
  let aurora: AuroraDisplay | null = null
  let transport = 0
  let site: SkySnapshot['site'] | undefined
  resources.push({ dispose: () => curtains?.dispose() })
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
  let clearSky: Environment | null = null
  const mapMode = { value: false }
  const prairieWind = { value: new Vector4(0, 0, 0, 0) }
  const landscape = createLandscape()
  const terrain = new Mesh(
    plane,
    new ShaderMaterial({
      uniforms: {
        ...landscape.uniforms,
        airRange: sky.air.uniforms.airRange,
        groundLight: sky.air.uniforms.groundLight,
        ridgeline,
        openSky,
        centerBearing,
        bandBounds,
        prairieLighting,
        prairieWind,
        artificialLight,
        mapMode,
        sun: illumination.uniforms.sun,
        moon: illumination.uniforms.moon,
        moonPhase: illumination.uniforms.moonPhase,
        eclipseLight: illumination.uniforms.eclipseLight,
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
  let clouds: ReturnType<typeof mountCloudRenderer> | undefined
  let activeWeather: Weather | null = null
  let cloudQuality: CloudQualityPreference | undefined
  let lastQuality: CloudQuality | undefined
  function releaseClouds() {
    clouds?.dispose()
    clouds = undefined
    activeWeather = null
  }
  resources.push({ dispose: releaseClouds })
  function setWeather(next: Weather | null, quality?: CloudQualityPreference) {
    // The same renderer serves scenario openings and previews. They borrow
    // the observer's local preference even when supplying their own sky.
    if (quality) cloudQuality = quality
    if (next === activeWeather) return
    if (!next) return releaseClouds()
    if (disposed) throw new GraphicsError('lost')
    try {
      if (!clouds) {
        // A pending opening and the live sky borrow the same renderer.
        // Hide any residual clear-sky shutter before the first cloud capture.
        flights.park()
        clouds = mountCloudRenderer(
          renderer,
          camera,
          scene,
          terrain,
          illumination.uniforms,
          sky,
          resolution,
        )
      }
      clouds.configure(next)
      activeWeather = next
    } catch (error) {
      releaseClouds()
      throw new GraphicsError('draw', error)
    }
  }
  const strips: ReturnType<typeof meteorStrip>[] = []

  let observedSky: Environment | null = null
  function pointThreshold(direction: Vector3) {
    return clouds!.threshold(observedSky!, stellarTime, direction)
  }
  function setView(
    view: Readonly<View>,
    snapshot: SkySnapshot | null,
    environment: Environment | null,
    preview: PreviewRect | null = null,
    observedHorizon?: LandscapeAssets['mask'],
  ) {
    // Detached photographic previews have no CSS box. Their output size is
    // independent of the viewer's viewport and device pixel ratio.
    const width = fixedSize?.width ?? canvas.clientWidth
    const height = fixedSize?.height ?? canvas.clientHeight
    if (!width || !height) return
    cssWidth = width
    cssHeight = height
    const ratio = drawingRatio(width, height, fixedSize ? 1 : window.devicePixelRatio, limits)
    if (
      renderer.getPixelRatio() !== ratio ||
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
    // The cloud pass owns the extra optical path. Cache only clear air
    // here so moving weather never enters the background table twice.
    observedSky = environment
    environment = environment?.clouds?.base ?? environment
    illumination.setEnvironment(environment)
    // Use the immutable whole-second sky. The disk uniforms are normalized
    // and interpolated for zoom between draws, including on camera turns.
    sky.air.prepare(
      renderer,
      camera,
      environment?.air ?? null,
      environment?.conditions.sunlight
        ? Math.sin(MathUtils.degToRad(environment.sky.sun.altitudeDeg))
        : -1,
      environment?.conditions.moonlight
        ? Math.sin(MathUtils.degToRad(environment.moon.altitudeDeg))
        : -1,
    )
    artificialLight.value = environment
      ? MathUtils.clamp((21.7 - environment.conditions.skyMag) / 5, 0, 1)
      : 0
    mapMode.value = !!environment
    extinction = environment?.conditions.extinction ?? 0
    clearSky = environment
    // A direct demo opening can acquire its terrain after the panorama.
    horizon = observedHorizon ?? installedHorizon
    if (!environment) releaseAurora()
    site = snapshot?.site
    sky.comet.setAir(environment?.air ?? null)
    sky.setOrientation(snapshot)
  }

  function releaseAurora() {
    if (!curtains) return
    illumination.setAurora(null)
    landscape.setAurora(null, 0)
    curtains.dispose()
    curtains = undefined
    flash.material = flashOnly
  }

  function setSceneTime(
    utcMs: number,
    rate: number,
    settings: StarPreferences,
    grassMotion: boolean,
    display: AuroraDisplay | null = null,
    playing = true,
  ) {
    aurora =
      display &&
      display.settings.enabled !== false &&
      display.settings.brightness > 0 &&
      display.settings.coverage !== 0
        ? display
        : null
    // Prepare the directional field before guide picking. The display can
    // still be in its first staged draw when the new horizon is in effect.
    if (aurora && site && clearSky) {
      curtains ??= aurora.create(renderer, camera, flashOnly)
      const light = curtains.prepare(
        aurora.settings,
        site,
        utcMs,
        extinction,
        horizon,
        clearSky.conditions.aurora,
      )
      illumination.setAurora(light)
      const referenceLux = light
        ? Math.PI * luminance(clearSky.clearSample({ azimuthDeg: 0, altitudeDeg: 90 }).skyMag)
        : 0
      if (!openSky.value) landscape.setAurora(light, Math.max(referenceLux, ambientLux))
    } else releaseAurora()
    transport = playing ? rate : 0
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
      camera,
      !!activeWeather,
      playing,
    )
  }

  function setDiskPresentation({ sunFactor, moonFactor, glare }: DiskPresentation) {
    const { diskScale, diskGlare } = illumination.uniforms
    if (
      diskScale.value.x === sunFactor &&
      diskScale.value.y === moonFactor &&
      diskGlare.value === glare
    )
      return
    diskScale.value.set(sunFactor, moonFactor)
    diskGlare.value = glare
    sky.invalidateDisks()
  }

  function setGuides(settings: GuideSettings | null) {
    if (!settings || !mapMode.value || !cssWidth || !cssHeight) {
      guides.hide()
      return null
    }
    guides.update(cssWidth, cssHeight, detailed, clouds && observedSky ? pointThreshold : undefined)
    return guides.frame(settings, cssWidth, cssHeight, stellarTime)
  }

  function pickStars(
    x: number,
    y: number,
    radius: number,
    blocked: (direction: Horizontal) => boolean,
  ) {
    if (!mapMode.value || !cssWidth || !cssHeight) return []
    guides.update(cssWidth, cssHeight, detailed, clouds && observedSky ? pointThreshold : undefined)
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
    cloudFlash?: FlashField | null,
    thumbnail = false,
  ) {
    flash.visible = illumination.setFlash(mapMode.value && field ? field : null)
    flash.material = flashOnly
    if (aurora && curtains && site && mapMode.value) {
      if (curtains.draw(aurora.settings, site, stellarTime, transport, resolution)) {
        flash.material = curtains.composite
        flash.visible = true
      }
    }
    if (clouds && activeWeather) {
      try {
        if (!clearSky) throw new GraphicsError('draw')
        for (const strip of strips) strip.update(undefined)
        const ground = clouds.prepare(
          activeWeather,
          stellarTime,
          clearSky,
          horizon,
          !!aurora,
          surfaces,
          cloudFlash,
        )
        sky.render(renderer, camera, backdrop, perception, true)
        if (!openSky.value) landscape.update(ground ?? null, ambientLux)
        scene.background = flash.visible ? null : backdrop.texture
        const requested = cloudQuality?.value ?? 'balanced'
        const args = [
          activeWeather,
          stellarTime,
          clearSky,
          artificialLight.value,
          frame,
          train,
        ] as const
        let applied = requested
        try {
          clouds.draw(...args, requested)
        } catch (cause) {
          // An inactive sky may load a local preference before its first
          // allocation. Try the last working profile or the smaller default.
          if (shaderFailed || !(cause instanceof CloudBufferError) || !cloudQuality) throw cause
          if (lastQuality && lastQuality !== requested) applied = lastQuality
          else if (requested === 'high' || requested === 'detail') applied = 'balanced'
          else if (requested === 'balanced') applied = 'linear'
          else throw cause
          clouds.draw(...args, applied)
          validateUpload(renderer.getContext())
        }
        if (shaderFailed) throw new GraphicsError('shader')
        // A thumbnail is optional. Only a presented sky may commit a
        // fallback quality preference for the device.
        if (!thumbnail) {
          if (applied !== requested) cloudQuality?.recovered(requested, applied)
          lastQuality = applied
        }
      } catch (error) {
        // A failed optional pass cannot poison the previous sky's renderer.
        shaderFailed = false
        releaseClouds()
        if (renderer.getContext().isContextLost()) throw new GraphicsError('lost', error)
        renderer.setRenderTarget(null)
        throw new GraphicsError('draw', error)
      }
      return
    }
    sky.render(renderer, camera, backdrop, perception)
    if (!openSky.value) landscape.update(mapMode.value && surfaces ? surfaces : null, ambientLux)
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
    if (shaderFailed) throw new GraphicsError('shader')
  }

  return {
    setWeather,
    cometMaps: sky.comet.maps,
    cometStatus: sky.comet.status,
    retryComet: sky.comet.retry,
    setView,
    setSceneTime,
    setDiskPresentation,
    setGuides,
    pickStars,
    get lunarMapped() {
      return illumination.uniforms.lunarMapped.value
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
    get maxTextureSize() {
      return renderer.capabilities.maxTextureSize
    },
    stageLandscape,
    verifyOpeningFrame,
    setLandscape,
    get galaxyReady() {
      return sky.galaxyReady
    },
    setGalaxyBlend: sky.setGalaxyBlend,
    setGalaxy,
  }
}
