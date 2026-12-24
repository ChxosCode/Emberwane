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
import type { Method } from './weather'
import { current } from './bridge'
import { installCloudProbe } from './probeClouds'

const modes: Record<Method, CloudMode> = {
  off: 'clear',
  B: 'clouds',
  C: 'reference',
  A: 'transmission',
}
declare global {
  interface Window {
    cloudResources?: () => ReturnType<typeof cloudRenderer>['stats']
  }
}
export function createStudyWeather(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  scene: Scene,
  terrain: Mesh<PlaneGeometry, ShaderMaterial>,
  light: Illumination,
) {
  const clouds = cloudRenderer(renderer, camera, scene, terrain, light)
  const stats = () => clouds.stats
  window.cloudResources = stats
  const detach = installCloudProbe(renderer, camera)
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
      clouds.render(
        {
          weather: s.field!,
          quality: s.quality,
          left: modes[s.method],
          right: s.split ? modes[s.other] : null,
          divide: s.divide,
        },
        utc,
        size,
        city,
        profile,
        air?.tables,
      )
    },
    dispose() {
      if (window.cloudResources === stats) delete window.cloudResources
      detach()
      clouds.dispose()
    },
  }
}
