import {
  Mesh,
  Scene,
  ShaderMaterial,
  type PerspectiveCamera,
  type PlaneGeometry,
  type Vector2,
  type Vector3,
  type WebGLRenderer,
} from 'three'
import type { Terrain } from '../../landscapes/obstruction'
import type { Weather } from '../../simulation/clouds/weather'
import type { FlashField } from '../../simulation/illumination/types'
import type { TrainSample } from '../../simulation/trains/types'
import { luminance, stellarLimit, type Environment } from '../../simulation/visibility/environment'
import { createCloudOptics, cloudExtinctionMag } from '../../simulation/clouds/direct'
import { bearing } from '../guidesProjection'
import { flightLayer, type FlightFrame } from '../flights'
import type { Illumination } from '../illumination'
import type { LandscapeLight } from '../landscape'
import type { createSky } from '../sky'
import { createDisplayBeam } from './displayBeam'
import { bindWeatherLighting } from './lighting'
import { weatherMotions, weatherResponse, weatherStars } from './programs'
import { resolveProfiles, type CloudQuality } from './profiles'
import { cloudRenderer } from './index'

function displayProfile(quality: CloudQuality) {
  return resolveProfiles(
    {
      profileLeft: quality,
      profileRight: quality,
      profileView: 'final',
      profileVariant: 'integrated',
      precision: 'auto',
      tuning: { direction: 1, fill: 1, softness: 1, penetration: 1 },
    },
    true,
  )
}

type Sky = ReturnType<typeof createSky>

/** Attach only to an active weather sky. The observer supplies real sources
 * and shutter-integrated flash fields; no separate transport runs here. */
export function createCloudLayer(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  scene: Scene,
  terrain: Mesh<PlaneGeometry, ShaderMaterial>,
  light: Illumination,
  sky: Sky,
  resolution: Vector2,
) {
  // Share the panorama texture, masks and incoming light with the clear
  // material. Its shader and uniforms must survive a failed scenario swap.
  const ground = new ShaderMaterial({
    uniforms: { ...terrain.material.uniforms },
    vertexShader: terrain.material.vertexShader,
    fragmentShader: terrain.material.fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const foreground = new Mesh(terrain.geometry, ground)
  foreground.frustumCulled = false
  foreground.renderOrder = terrain.renderOrder
  const lighting = bindWeatherLighting(ground)
  const volume = cloudRenderer(renderer, camera, scene, foreground, light, 'production', {
    uniforms: { ...lighting.uniforms, ...sky.comet.uniforms },
    cometShader: sky.comet.cloudShader,
    shader: weatherResponse,
  })
  const uniforms = { ...volume.fieldUniforms, ...lighting.uniforms }
  const sources = new Scene()
  const motions = flightLayer(
    renderer,
    sources,
    terrain.geometry,
    resolution,
    sky.pixelScale,
    { ...light, ...uniforms },
    sky.faintGain,
    weatherMotions,
  )
  const stellar = [sky.points, sky.planets].map((points) => {
    const clear = points.material
    const material = new ShaderMaterial({
      vertexShader: weatherStars,
      fragmentShader: clear.fragmentShader,
      uniforms: { ...clear.uniforms, ...uniforms },
      defines: { ...clear.defines, MORPHOLOGY: 1, ARTISTIC_STUDY: 1 },
      transparent: true,
      blending: clear.blending,
      depthTest: false,
      depthWrite: false,
    })
    return { points, clear, material }
  })

  // Commit after resource construction. These are the same catalog
  // geometries and Recovery weights; only their optical path changes.
  terrain.visible = false
  for (const { points, material } of stellar) {
    points.material = material
    sources.add(points)
  }
  volume.routeSources(sources, true)

  let prior: Weather | undefined
  let beam: ReturnType<typeof createDisplayBeam>
  let visible: ReturnType<typeof createCloudOptics>
  function configure(weather: Weather) {
    if (prior === weather) return
    beam = createDisplayBeam(weather)
    visible = createCloudOptics(weather, 96)
    prior = weather
  }
  // Only project visible labels and nearby picks, using the same fixed
  // display threshold and optical depth as the stellar vertex shader.
  function threshold(env: Environment, utc: number, d: Vector3) {
    const sky = env.sample(bearing(d), utc)
    return stellarLimit(luminance(sky.skyMag)) + 0.2 - cloudExtinctionMag(visible.depth(d, utc))
  }
  function prepare(
    weather: Weather,
    utc: number,
    env: Environment,
    horizon: Terrain | null,
    aurora: boolean,
    surfaces?: LandscapeLight | null,
    cloudFlash?: FlashField | null,
  ) {
    const { baselineLux } = lighting.prepare(env, weather, utc, horizon, aurora)
    lighting.upload(cloudFlash)
    return surfaces && { ...surfaces, light: { ...surfaces.light, baselineLux } }
  }

  let selected: CloudQuality = 'balanced'
  let profile = displayProfile(selected)
  function draw(
    weather: Weather,
    utc: number,
    env: Environment,
    city: number,
    frame?: FlightFrame,
    train?: TrainSample | null,
    quality: CloudQuality = 'balanced',
  ) {
    if (!env.air) throw Error('Clouds require the current atmosphere')
    if (selected !== quality) {
      selected = quality
      profile = displayProfile(quality)
    }
    // The exposure integrator applies the direct loss to individual
    // components before merging. Train packets arrive already attenuated.
    if (frame?.flights.length || frame?.selected || train) volume.prepareMovingSources(weather, utc)
    motions.update(
      camera,
      frame && { ...frame, directBeam: beam },
      env.conditions.extinction,
      train,
    )
    volume.render(
      {
        ...profile,
        weather,
        sourcePass: { separated: true, solar: lighting.uniforms.cloudLight.value.x },
        quality: 'standard',
        left: 'clouds',
        right: null,
        divide: 100,
      },
      utc,
      resolution,
      city,
      env.air,
      sky.air.tables,
    )
  }

  return {
    configure,
    threshold,
    prepare,
    draw,
    dispose() {
      terrain.visible = true
      for (const { points, material, clear } of stellar) {
        points.material = clear
        scene.add(points)
        material.dispose()
      }
      sources.removeFromParent()
      foreground.removeFromParent()
      motions.dispose()
      volume.dispose()
      lighting.dispose()
      ground.dispose()
    },
  }
}
