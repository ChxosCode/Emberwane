import type {
  PerspectiveCamera,
  WebGLRenderer,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Scene,
  Vector2,
} from 'three'
import type { createSky } from '../../../src/renderer/sky'
import { interactionStudy } from './weather'
import { interactionLighting } from './d2Lighting'
import skyResponse from '../../../src/renderer/clouds/environment.glsl?raw'
import weatherShader from './interaction.glsl?raw'
import { directLayer } from './directLayer'
import type { clearLight } from '../../../src/renderer/clearSky'
import type { Illumination } from '../../../src/renderer/illumination'
import { cloudRenderer, type CloudMode, type CloudView } from '../../../src/renderer/clouds'
import { airProfile } from '../../../src/simulation/optics/profile'
import { lightingPair } from './lighting'
import { spatialPair } from './spatial'
import type { CompositeStage } from '../../../src/renderer/clouds/profiles'
import type { TemporalStudy } from '../../../src/renderer/clouds/temporal'
import { profileView } from './profiles'
import { spatialFor } from './temporal'
import { installTemporalTrack } from './temporalTrack'
import { candidate as configurationB, optimizationPair } from './optimization'
import { reportStorage } from './lightingStats'
import {
  artStudy,
  integratedStudy,
  directStudy,
  adaptiveStudy,
  diagnostics,
  lightingStudy,
  optimizationStudy,
  spatialStudy,
  temporalStudy,
  reconstructionStudy,
  type Method,
  type Settings,
} from './weather'
import { trials } from './lab'
import { resolveField } from './morphology'
import { batch, measurePasses } from './passTimer'
import { current } from './bridge'
import { installCloudProbe } from './probeClouds'
import { installAirProbe } from './airProbe'
import { installFilterProbe } from './filterProbe'
import { installMarchProbe } from './marchProbe'

const modes: Record<Method, CloudMode> = {
  off: 'clear',
  B: 'clouds',
  C: 'reference',
  A: 'transmission',
}
declare global {
  interface Window {
    cloudProbeStage?: CompositeStage
    measureCloudPasses?: typeof measurePasses
    cloudResources?: () => ReturnType<typeof cloudRenderer>['stats']
    studySources?: () => Record<'sun' | 'moon', [number, number, number, number]>
  }
}
// Historical comparisons own their individual inputs. The integrated view
// resolves a single profile contract, independent of all of these choices.
function previousSettings(
  s: Settings,
  temporal: TemporalStudy | undefined,
  shapes: boolean,
  forceRebuild: boolean,
): Partial<CloudView> {
  const result: Partial<CloudView> = {}
  if (spatialStudy) {
    if (temporal) result.temporal = temporal
    result.spatial = temporal
      ? {
          pair: [spatialFor(temporal.pair[0]), spatialFor(temporal.pair[1])],
          view: temporal.view === 'rendered' ? 'rendered' : 'final',
        }
      : { pair: spatialPair(s), view: s.spatialView }
    result.optimization = { pair: [configurationB, configurationB], view: 'final' }
  } else if (optimizationStudy) result.optimization = { pair: optimizationPair(s), view: s.optView }
  if (adaptiveStudy) result.traversal = s
  if (reconstructionStudy)
    result.reconstruction = { filters: [s.filterLeft, s.filterRight], precision: s.precision }
  if (lightingStudy)
    result.study = {
      pair: reconstructionStudy ? [s.lightingLeft, s.lightingLeft] : lightingPair(s),
      diagnostic: s.diagnostic,
      tuning: s.tuning,
      forceRebuild,
    }
  else if (!shapes) result.comparison = trials[s.trial].config
  return result
}

function studyMode() {
  if (artStudy) return 'artistic'
  if (integratedStudy) return 'integrated'
  if (temporalStudy) return 'temporal'
  if (spatialStudy) return 'spatial'
  if (optimizationStudy) return 'optimization'
  if (adaptiveStudy) return 'sampling'
  if (reconstructionStudy) return 'reconstruction'
  return lightingStudy ? 'lighting' : 'clouds'
}
export function createStudyWeather(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  scene: Scene,
  terrain: Mesh<PlaneGeometry, ShaderMaterial>,
  light: Illumination,
  sky: ReturnType<typeof createSky>,
  sourcesScene: Scene,
) {
  const weatherLight = interactionStudy ? interactionLighting(terrain) : null
  const clouds = cloudRenderer(
    renderer,
    camera,
    scene,
    terrain,
    light,
    studyMode(),
    weatherLight
      ? { uniforms: weatherLight.uniforms, shader: skyResponse + '\n' + weatherShader }
      : undefined,
  )
  const sharp = directStudy
    ? directLayer(sky, sourcesScene, clouds, light, weatherLight?.uniforms)
    : undefined
  const stats = () => clouds.stats
  const track = temporalStudy ? installTemporalTrack() : undefined
  window.cloudResources = stats
  // Use the actual sky directions and angular radii to mask the source disks
  // in offline highlight measurements. Never expose mutable renderer vectors.
  const sources: NonNullable<Window['studySources']> = () => ({
    sun: [...light.sun.value.toArray(), light.sunRadius.value],
    moon: [...light.moon.value.toArray(), light.moonRadius.value],
  })
  if (optimizationStudy) window.studySources = sources
  if (diagnostics) window.measureCloudPasses = measurePasses
  const detach = installCloudProbe(renderer, camera)
  const detachAir = lightingStudy ? installAirProbe(renderer, camera) : undefined
  const detachFilter = reconstructionStudy ? installFilterProbe(renderer, camera) : undefined
  const detachMarch = adaptiveStudy ? installMarchProbe(renderer, camera) : undefined
  let air: ReturnType<typeof clearLight> | undefined
  let profile = airProfile(0.2, 0)
  return {
    interact: weatherLight?.prepare,
    motionUniforms: weatherLight
      ? { ...clouds.fieldUniforms, ...weatherLight.uniforms }
      : undefined,
    prepareSources: sharp?.prepare,
    prepareAir(shared: ReturnType<typeof clearLight>, ...args: Parameters<typeof shared.prepare>) {
      air = shared
      profile = airProfile(0.2, current!.elevationM, current!.settings.air)
      shared.prepare(renderer, camera, profile, args[3], args[4])
    },
    draw(utc: number, size: Vector2, city: number, aurora = false) {
      const s = current!.settings
      const timer = batch
      const shapes = !lightingStudy && s.axis === 'shape'
      const weather = resolveField(s, 'left')
      const other = shapes && s.split ? resolveField(s, 'right') : undefined
      const temporal = track?.sample(s, utc, !!timer, aurora)
      const render = () =>
        clouds.render(
          {
            ...(integratedStudy
              ? profileView(s, timer ? window.cloudProbeStage : undefined)
              : previousSettings(s, temporal, shapes, timer?.forceRebuild ?? false)),
            ...(timer && timer.scope !== 'combined' && { measure: timer.measure }),
            weather,
            ...(sharp && { sourcePass: sharp.sourcePass }),
            ...(other && { rightWeather: other }),
            quality: integratedStudy ? 'standard' : s.quality,
            left: modes[s.method],
            right: s.split ? modes[shapes || lightingStudy ? s.method : s.other] : null,
            divide: s.divide,
          },
          utc,
          size,
          city,
          profile,
          air?.tables,
        )
      if (timer?.scope === 'combined') timer.measure('combined', render)
      else render()
      if (lightingStudy && !timer) reportStorage(clouds.stats)
    },
    dispose() {
      weatherLight?.dispose()
      sharp?.dispose()
      track?.dispose()
      if (window.studySources === sources) delete window.studySources
      if (window.cloudResources === stats) {
        delete window.cloudResources
        if (lightingStudy) reportStorage(undefined)
      }
      if (diagnostics) delete window.measureCloudPasses
      detach()
      detachAir?.()
      detachFilter?.()
      detachMarch?.()
      clouds.dispose()
    },
  }
}
