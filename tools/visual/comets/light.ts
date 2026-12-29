import { motionRange } from './motion'
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  Vector2,
  Vector3,
  Vector4,
  type PerspectiveCamera,
} from 'three'
import { comparison, sample, lightUtcMs, sides, type Method, type HistoricalMode } from './bridge'
import { dustTextures } from './dustTextures'
import refinement from '../../../src/renderer/comets/refined.glsl?raw'
import refined from './refined.glsl?raw'
import { activityAt } from '../../../src/astronomy/comets/activity'
import { comaProfile, tailLight } from './evolution'
import coma from '../../../src/renderer/comets/evolution.glsl?raw'
import evolution from './evolution.glsl?raw'
import { dustMap, dustSample } from './dust'
import { references, type PlateId } from './reference'
import type { Vec3 } from '../../../src/astronomy/vector'
import shader from './comet.glsl?raw'
import integration from '../../../src/renderer/comets/integrated.glsl?raw'
import type { AirProfile } from '../../../src/simulation/optics/profile'
import { cometPerformance, extinctionBands, outsideField, renderTime } from './renderPolicy'

const method: Record<Method, number> = { off: 0, A: 1, B: 2, C: 3 }
const historical: Record<HistoricalMode, number> = {
  integrated: 8,
  sky: 0,
  fixed: 3,
  evolving: 4,
  historical: 5,
  refined: 6,
  refined2: 7,
}
// Matched study exposures, independent of the Horizons magnitude formula.
// Share the same source and grain distribution through each continuous track.
const light: Record<PlateId, number> = {
  N1: 0.61,
  N2: 0.72,
  N3: 1,
  N4: 1,
  H1: 1,
  H2: 1,
  M1: 1.1,
  M2: 1.16,
  M3: 1.06,
  M4: 1.06,
}
function world(target: Vector3, v: Vec3) {
  target.set(v.x, v.z, -v.y)
}

export function createCometStudy() {
  const control = new URLSearchParams(location.search).get('beam')
  const maps = dustTextures()
  const dust = new DataTexture(new Uint8Array(1), 1, 1, RedFormat)
  dust.magFilter = LinearFilter
  dust.minFilter = LinearMipmapLinearFilter
  dust.generateMipmaps = true
  dust.needsUpdate = true
  const uniforms = {
    ...maps.uniforms,
    cometExtinction: { value: new Vector3(1, 1, 1) },
    cometBeamMode: { value: control === 'diffuse' ? 0 : control === 'direct' ? 2 : 1 },
    cometWet: { value: false },
    cometAxis: { value: new Vector3() },
    cometRight: { value: new Vector3() },
    cometUp: { value: new Vector3() },
    cometMethods: { value: new Vector2() },
    cometSplit: { value: -1 },
    cometWidth: { value: 1 },
    cometStrength: { value: 0 },
    cometKind: { value: 0 },
    cometTime: { value: 0 },
    dustLength: { value: 1 },
    cometDust: { value: dust },
    comaFlux: { value: 0 },
    comaSigma: { value: new Vector4() },
    comaWeight: { value: new Vector4() },
    tailProfile: { value: new Vector4() },
    shellPhase: { value: 0 },
    ionPhase: { value: 0 },
  }
  let loaded: PlateId | undefined
  const forward = new Vector3()
  let time = 0,
    playing = false,
    focalPx = 0
  let lastSky = NaN,
    lastAppearance = NaN
  let prior: typeof comparison = null
  let air: AirProfile | null = null
  function setAir(profile: AirProfile | null) {
    if (air === profile) return
    air = profile
    uniforms.cometExtinction.value.set(...extinctionBands(profile))
  }
  function disable() {
    const changed = uniforms.cometStrength.value > 0
    uniforms.cometStrength.value = 0
    if (changed) maps.hide()
    return changed
  }
  function update(camera: PerspectiveCamera, wet: boolean, dirty: boolean) {
    if (!comparison) return disable()
    const { scene, settings: s } = comparison
    const { id } = scene
    const at = s.freeze
      ? Date.parse(references[id].utc)
      : renderTime(time, playing && s.hold?.kind !== 'sky', focalPx)
    const appearance = renderTime(lightUtcMs, playing && s.hold?.kind !== 'appearance', focalPx)
    if (
      !dirty &&
      prior === comparison &&
      lastSky === at &&
      lastAppearance === appearance &&
      uniforms.cometWet.value === wet &&
      !maps.stale
    )
      return false
    prior = comparison
    lastSky = at
    lastAppearance = appearance
    uniforms.cometWet.value = wet
    const [left, right] = sides(s)
    if (scene.history && left === 'sky' && right === 'sky') return disable()
    const obj = sample(scene, at)
    if (!obj) return disable()
    world(uniforms.cometAxis.value, obj.head.axis)
    if (scene.history && !camera.view?.enabled) {
      // Maximum radii include the late, expanded dust grids and all
      // earlier methods. Never reject on the head's elevation alone.
      const extent =
        scene.history.id === 'mcnaught' ? 126 : scene.history.id === 'neowise' ? 114 : 56
      const cosine = camera.getWorldDirection(forward).dot(uniforms.cometAxis.value)
      if (outsideField(cosine, camera.fov, camera.aspect, extent)) return disable()
    }
    const useTemplate =
      !scene.history || [left, right].some((m) => m === 'fixed' || m === 'evolving')
    if (useTemplate && loaded !== id) {
      const map = dustMap(id)
      if (loaded === undefined) dust.dispose()
      dust.image = { data: map.data, width: map.width, height: map.height }
      dust.needsUpdate = true
      uniforms.dustLength.value = map.lengthDeg
      loaded = id
    }
    const a = (obj.away * Math.PI) / 180
    const x = uniforms.cometRight.value,
      y = uniforms.cometUp.value
    world(x, obj.head.right)
    world(y, obj.head.up)
    x.applyAxisAngle(uniforms.cometAxis.value, a)
    y.applyAxisAngle(uniforms.cometAxis.value, a)
    uniforms.cometKind.value = id.startsWith('N') ? 0 : id.startsWith('H') ? 1 : 2
    if (scene.history) {
      uniforms.cometMethods.value.set(historical[left], historical[right])
      const level = Math.max(historical[left], historical[right])
      if (level >= 5 && obj.position) {
        const angle =
          (obj.position.antiSunPositionAngleDeg ?? 0) - obj.position.negativeVelocityGeocentricDeg
        maps.update(
          { id: scene.history.id, site: scene.site, utcMs: appearance },
          s.diagnostic,
          (angle * Math.PI) / 180,
        )
      } else maps.hide()
      if (level >= 4) {
        const a = activityAt(scene.history.id, appearance)
        if (!a) return disable()
        const shape = comaProfile(a)
        const tail = tailLight(a)
        uniforms.comaFlux.value = a.comaFlux
        uniforms.comaSigma.value.set(...shape.sigma)
        uniforms.comaWeight.value.set(...shape.weights)
        uniforms.tailProfile.value.set(a.dustLengthDeg, a.plasmaLengthDeg, tail.dust, tail.plasma)
        // Wrap the shell phase only. Ion waves use nonintegral frequencies.
        uniforms.shellPhase.value =
          (((a.days * 24) / (a.id === 'neowise' ? 7.5 : 11)) % 1) * 2 * Math.PI
        uniforms.ionPhase.value = a.days * 24 * 1.9
      }
    } else uniforms.cometMethods.value.set(method[s.primary], method[s.secondary])
    uniforms.cometSplit.value = s.split ? s.divider : -1
    uniforms.cometStrength.value = light[id]
    // Use small UTC-relative phases for the original Phase B plasma threads.
    // C.1 holds the study model fixed at its reference appearance, including
    // the filaments. Only angular placement, orientation and local optics vary.
    const detailUtc = scene.history ? Date.parse(references[id].utc) : at
    uniforms.cometTime.value = (detailUtc - motionRange(id).startUtcMs) / 600000
    // Only the cloud composite needs the new signal in a solo weather draw.
    return !(wet && left === 'integrated' && right === 'integrated')
  }
  const source = shader
    .replace('/* DUST_MAP */', dustSample)
    .replace('/* EVOLUTION */', [coma, evolution, refinement, refined].join('\n'))
    .replace('/* ENVIRONMENT */', integration)
  return {
    uniforms,
    update,
    submitted() {
      cometPerformance.lastUtcMs = time
      cometPerformance.submissions++
    },
    setAir,
    sample(utc: number, active: boolean, focal: number) {
      time = utc
      playing = active
      focalPx = focal
    },
    shader: source,
    cloudShader:
      '#define COMET_WEATHER 1\n' +
      source +
      `
vec3 weatherComet(vec3 base,vec3 d,float pixel,float t){
  float method=cometSplit>=0. && gl_FragCoord.x>=cometSplit*cometWidth ? cometMethods.y : cometMethods.x;
  return method>7.5 ? integratedLight(base,d,pixel,t) : base;
}`,
    dispose: () => {
      maps.dispose()
      dust.dispose()
    },
  }
}

// The isolated comparison build swaps only the layer factory. Its controls
// never register production selection or start another dust worker.
export function createCometLayer() {
  const study = createCometStudy()
  return {
    ...study,
    reset: () => {},
    maps: () => null,
    status: () => 'off' as const,
    retry: () => {},
    update(
      camera: PerspectiveCamera,
      wet: boolean,
      dirty: boolean,
      _sky: unknown,
      utcMs: number,
      playing: boolean,
      focalPx: number,
    ) {
      study.sample(utcMs, playing, focalPx)
      return study.update(camera, wet, dirty)
    },
  }
}
