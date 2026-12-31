import { clearLight } from './clearSky'
import { createCometLayer } from './comets'
import clearShader from './shaders/clearSky.glsl?raw'
import { bindTarget } from './graphics'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  Points,
  RGFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import type { SkySnapshot } from '../astronomy/observation'
import type { Catalog } from './catalog'
import type { Illumination } from './illumination'
import { createPerception, type PerceptionPreview } from './perception'
import { createGalaxy, type GalaxyData } from './galaxy'
import { celestialMotion } from './celestialMotion'
import { stellarGeometry, stellarPhase, scintillationGain } from './stellar'
import { planetGeometry } from './planets'
import illuminationShader from './shaders/illumination.glsl?raw'
import gaussian from './shaders/gaussian.glsl?raw'
import panoramaVertex from './shaders/panorama.vert.glsl?raw'
import atmosphere from './shaders/atmosphere.glsl?raw'
import lunar from './shaders/lunar.glsl?raw'
import skyFragment from './shaders/sky.frag.glsl?raw'
import starsVertex from './shaders/stars.vert.glsl?raw'
import starsFragment from './shaders/stars.frag.glsl?raw'
import demoVertex from './shaders/demo-stars.vert.glsl?raw'
import demoFragment from './shaders/demo-stars.frag.glsl?raw'
import perceptionShader from './shaders/perception.glsl?raw'
import perceptionFragment from './shaders/perception.frag.glsl?raw'

const pointStyle = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const

// Keep the fictional demo's original PRNG stream. No synthetic points
// contribute to the astronomical map or its Recovery catalog.
function demoStars(random: () => number, pixelScale: { value: number }) {
  const count = 82000
  const positions = new Float32Array(count * 3)
  const photometry = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const y = random()
    const r = Math.sqrt(1 - y * y)
    const a = random() * 2 * Math.PI
    positions[3 * i] = r * Math.sin(a)
    positions[3 * i + 1] = y
    positions[3 * i + 2] = r * Math.cos(a)
    photometry[2 * i] = 0.086 + 0.92 * random() ** 24
    photometry[2 * i + 1] = random() ** 3
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('photometry', new BufferAttribute(photometry, 2))
  const points = new Points(
    geometry,
    new ShaderMaterial({
      ...pointStyle,
      uniforms: { pixelScale },
      vertexShader: demoVertex,
      fragmentShader: demoFragment,
    }),
  )
  points.frustumCulled = false
  return points
}

export function createSky(
  catalog: Catalog,
  illumination: Illumination,
  invalidate: () => void = () => {},
) {
  let state = 12095
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const noise = Uint8Array.from({ length: 256 * 256 * 2 }, () => random() * 256)
  const noiseMap = new DataTexture(noise, 256, 256, RGFormat)
  noiseMap.wrapS = noiseMap.wrapT = RepeatWrapping
  noiseMap.magFilter = noiseMap.minFilter = LinearFilter
  noiseMap.needsUpdate = true

  const motion = celestialMotion(illumination)
  const mapMode = { value: false }
  const galaxy = createGalaxy()
  const milkyWay = { value: true }
  const detailed = { value: false }
  const air = clearLight()
  const comet = createCometLayer(invalidate)
  const sky = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: {
        ...illumination,
        ...air.uniforms,
        ...comet.uniforms,
        noiseMap: { value: noiseMap },
        worldToGalactic: { value: motion.galaxy },
        mapMode,
        ...galaxy.uniforms,
        milkyWay,
        detailed,
      },
      vertexShader: panoramaVertex,
      defines: { CLEAR_SKY: 1 },
      fragmentShader: [
        illuminationShader,
        atmosphere,
        clearShader,
        lunar,
        comet.shader,
        skyFragment,
      ].join('\n'),
      depthTest: false,
      depthWrite: false,
    }),
  )
  sky.frustumCulled = false
  const pixelScale = { value: 1 }
  // Noise consumed the first part of the seeded stream. Nothing else uses
  // it until the first demo frame, including when returning from astronomy.
  let demo: ReturnType<typeof demoStars> | undefined
  const scene = new Scene()
  scene.add(sky)

  const observer = createPerception(catalog.length)
  const drawingSize = new Vector2()
  const controls = {
    detailed,
    scintillation: { value: 0 },
    phaseTime: { value: 0 },
    previewActive: { value: false },
  }
  const points = new Points(
    stellarGeometry(catalog, observer.response),
    new ShaderMaterial({
      ...pointStyle,
      uniforms: {
        ...illumination,
        ...controls,
        pixelScale,
        drawingSize: { value: drawingSize },
        celestialToWorld: { value: motion.stars },
      },
      vertexShader: illuminationShader + '\n' + starsVertex,
      fragmentShader: gaussian + '\n' + starsFragment,
    }),
  )
  points.frustumCulled = false
  // An independent draw shares all stellar optics. Keeping a separate
  // geometry leaves the HIP-indexed observer response exactly aligned.
  const orbit = planetGeometry()
  const planetDeficit = { value: 0 }
  const planetFocalPx = { value: 1 }
  const planets = new Points(
    orbit.geometry,
    new ShaderMaterial({
      ...pointStyle,
      defines: { PLANET_LAYER: 1 },
      uniforms: { ...points.material.uniforms, planetDeficit, planetFocalPx },
      vertexShader: points.material.vertexShader,
      fragmentShader: points.material.fragmentShader,
    }),
  )
  planets.frustumCulled = false
  planets.renderOrder = -1
  let snapshot: SkySnapshot | null = null
  let planetsEnabled = false
  // In ordinary observation draw over the cached sky, before meteors.
  // During a flash the same stars must pass through the flash composite.
  points.renderOrder = -1
  const exposed = points.clone()
  const exposedPlanets = planets.clone()
  scene.add(exposed, exposedPlanets)
  const surroundings = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  const previewScene = new Scene()
  const diffuse = new Mesh(
    sky.geometry,
    new ShaderMaterial({
      uniforms: { surroundings: { value: surroundings.texture }, faintGain: observer.faintGain },
      vertexShader: panoramaVertex,
      fragmentShader: perceptionShader + '\n' + perceptionFragment,
      depthTest: false,
      depthWrite: false,
    }),
  )
  diffuse.frustumCulled = false
  const previewPlanets = planets.clone()
  const previewPoints = points.clone()
  previewScene.add(diffuse, previewPoints, previewPlanets)

  let dirty = true
  let separated = false
  function render(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    backdrop: WebGLRenderTarget,
    preview?: PerceptionPreview | null,
    separateStars = false,
  ) {
    const active = observer.update(mapMode.value ? preview : null)
    const flash = !separateStars && mapMode.value && illumination.flashScale.value > 0 && !active
    const wasExposed = exposed.visible
    controls.previewActive.value = active
    // With clouds, stellar magnitudes and the Recovery response are drawn
    // together after the volume. Never also include them in the diffuse sky.
    points.visible = mapMode.value && (!active || separateStars) && !flash
    exposed.visible = flash
    planets.visible = planetsEnabled && points.visible
    exposedPlanets.visible = planetsEnabled && flash
    previewPoints.visible = active && !separateStars
    previewPlanets.visible = planetsEnabled && previewPoints.visible
    planetDeficit.value = active && preview ? preview.deficitMag * (preview.diagnostic ? 3 : 1) : 0
    if (!mapMode.value && !demo) {
      demo = demoStars(random, pixelScale)
      scene.add(demo)
    }
    if (demo) demo.visible = !mapMode.value
    drawingSize.set(backdrop.width, backdrop.height)
    if (dirty || separated !== active || flash || wasExposed) {
      if (active) surroundings.setSize(backdrop.width, backdrop.height)
      bindTarget(renderer, active ? surroundings : backdrop)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      dirty = false
      separated = active
    }
    if (active) {
      bindTarget(renderer, backdrop)
      renderer.render(previewScene, camera)
      renderer.setRenderTarget(null)
    } else if (!preview && surroundings.width > 1) {
      surroundings.setSize(1, 1)
    }
  }

  return {
    air,
    comet,
    invalidateDisks() {
      dirty = true
    },
    render,
    points,
    planets,
    faintGain: observer.faintGain,
    pixelScale,
    change: motion.change,
    celestialToWorld: motion.stars,
    installGalaxy(renderer: WebGLRenderer, data: GalaxyData | null) {
      dirty = true
      return galaxy.install(renderer, data)
    },
    get galaxyReady() {
      return galaxy.uniforms.surveyLight.value !== null
    },
    setGalaxyBlend(fraction: number) {
      galaxy.uniforms.surveyBlend.value = fraction
      dirty = true
    },
    setOrientation(sky: SkySnapshot | null) {
      snapshot = sky
      if (!sky) comet.reset()
      planetsEnabled = false
      mapMode.value = !!snapshot
      dirty = true
      motion.reset(snapshot)
    },
    sample(
      utcMs: number,
      rate: number,
      detailed: boolean,
      twinkling: boolean,
      focalLengthPx: number,
      showGalaxy: boolean,
      showPlanets: boolean,
      camera?: PerspectiveCamera,
      wet = false,
      playing = false,
    ) {
      const next = motion.nextSnapshot
      planetsEnabled = showPlanets && !!snapshot && !!next
      if (showPlanets && snapshot && next) {
        planetFocalPx.value = focalLengthPx
        orbit.sample(snapshot, next, utcMs)
      }
      if (controls.detailed.value !== detailed || milkyWay.value !== showGalaxy) dirty = true
      milkyWay.value = showGalaxy
      controls.detailed.value = detailed
      controls.phaseTime.value = stellarPhase(utcMs, rate)
      controls.scintillation.value = scintillationGain(twinkling, rate)
      if (motion.sample(utcMs, focalLengthPx)) dirty = true
      if (camera && comet.update(camera, wet, dirty, snapshot, utcMs, playing, focalLengthPx))
        dirty = true
    },
    dispose() {
      air.dispose()
      comet.dispose()
      sky.geometry.dispose()
      sky.material.dispose()
      noiseMap.dispose()
      galaxy.dispose()
      demo?.geometry.dispose()
      demo?.material.dispose()
      points.geometry.dispose()
      points.material.dispose()
      planets.geometry.dispose()
      planets.material.dispose()
      surroundings.dispose()
      diffuse.material.dispose()
    },
  }
}
