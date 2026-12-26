import type {
  PerspectiveCamera,
  WebGLRenderer,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Scene,
  Vector2,
} from 'three'
import type { clearLight } from '../../../src/renderer/clearSky'
import type { Illumination } from '../../../src/renderer/illumination'
import { cloudRenderer, type CloudMode } from '../../../src/renderer/clouds'
import { airProfile } from '../../../src/simulation/optics/profile'
import { lightingPair } from './lighting'
import { spatialPair } from './spatial'
import { candidate as configurationB, optimizationPair } from './optimization'
import { reportStorage } from './lightingStats'
import {
  adaptiveStudy,
  diagnostics,
  lightingStudy,
  optimizationStudy,
  spatialStudy,
  reconstructionStudy,
  type Method,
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
    measureCloudPasses?: typeof measurePasses
    cloudResources?: () => ReturnType<typeof cloudRenderer>['stats']
    studySources?: () => Record<'sun' | 'moon', [number, number, number, number]>
  }
}
export function createStudyWeather(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  scene: Scene,
  terrain: Mesh<PlaneGeometry, ShaderMaterial>,
  light: Illumination,
) {
  const clouds = cloudRenderer(
    renderer,
    camera,
    scene,
    terrain,
    light,
    spatialStudy
      ? 'spatial'
      : optimizationStudy
        ? 'optimization'
        : adaptiveStudy
          ? 'sampling'
          : reconstructionStudy
            ? 'reconstruction'
            : lightingStudy
              ? 'lighting'
              : 'clouds',
  )
  const stats = () => clouds.stats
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
    prepareAir(shared: ReturnType<typeof clearLight>, ...args: Parameters<typeof shared.prepare>) {
      air = shared
      profile = airProfile(0.2, current!.elevationM, current!.settings.air)
      shared.prepare(renderer, camera, profile, args[3], args[4])
    },
    draw(utc: number, size: Vector2, city: number) {
      const s = current!.settings
      const timer = batch
      const shapes = !lightingStudy && s.axis === 'shape'
      const weather = resolveField(s, 'left')
      const other = shapes && s.split ? resolveField(s, 'right') : undefined
      const render = () =>
        clouds.render(
          {
            ...(spatialStudy
              ? {
                  spatial: { pair: spatialPair(s), view: s.spatialView },
                  optimization: {
                    pair: [configurationB, configurationB] as const,
                    view: 'final' as const,
                  },
                }
              : optimizationStudy && {
                  optimization: { pair: optimizationPair(s), view: s.optView },
                }),
            ...(adaptiveStudy && { traversal: s }),
            ...(reconstructionStudy && {
              reconstruction: { filters: [s.filterLeft, s.filterRight], precision: s.precision },
            }),
            ...(lightingStudy
              ? {
                  study: {
                    pair: reconstructionStudy ? [s.lightingLeft, s.lightingLeft] : lightingPair(s),
                    diagnostic: s.diagnostic,
                    tuning: s.tuning,
                    forceRebuild: timer?.forceRebuild ?? false,
                  },
                }
              : !shapes && { comparison: trials[s.trial].config }),
            ...(timer && timer.scope !== 'combined' && { measure: timer.measure }),
            weather,
            ...(other && { rightWeather: other }),
            quality: s.quality,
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
