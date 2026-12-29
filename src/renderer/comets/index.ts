import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Vector2,
  Vector3,
  Vector4,
  type PerspectiveCamera,
} from 'three'
import { cometCatalog, cometPosition, covers } from '../../astronomy/comets'
import { activityAt } from '../../astronomy/comets/activity'
import { createDustCache } from '../../astronomy/comets/dustCache'
import { dustSize, type DustFrame } from '../../astronomy/comets/dustProtocol'
import type { CometMaps } from '../../astronomy/comets/tail'
import { observeAt, type SkySnapshot } from '../../astronomy/observation'
import type { AirProfile } from '../../simulation/optics/profile'
import { comaProfile, tailLight } from './evolution'
import { extinctionBands, outsideField, renderTime } from './renderPolicy'
import coma from './evolution.glsl?raw'
import refined from './refined.glsl?raw'
import integrated from './integrated.glsl?raw'

// The study replaces this layer with a comparison adapter. Production has
// just one response, sharing the adopted calculation and fragment sources.
const source = [
  'uniform vec3 cometAxis, cometRight, cometUp;',
  'uniform float cometStrength, cometKind;',
  'float softProfile(float x){ return exp(-.5*x*x); }',
  coma,
  refined,
  integrated,
].join('\n')
const shader =
  source +
  `
vec3 cometLight(vec3 base,vec3 d,float pixel,float skyMag,float loss){
  if(cometWet || cometStrength<=0.)return base;
  return integratedLight(base,d,pixel,1.);
}`
const cloudShader =
  '#define COMET_WEATHER 1\n' +
  source +
  `
vec3 weatherComet(vec3 base,vec3 d,float pixel,float t){
  if(cometStrength<=0.)return base;
  return integratedLight(base,d,pixel,t);
}`

function upload(previous: DataTexture | null, frame: DustFrame) {
  if (previous?.image.data === frame.data) return previous
  const texture = previous ?? new DataTexture()
  texture.image = { width: dustSize, height: dustSize, data: frame.data }
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export type CometStatus = 'off' | 'preparing' | 'ready' | 'failed'

export function createCometLayer(invalidate: () => void) {
  const uniforms = {
    cometAxis: { value: new Vector3() },
    cometRight: { value: new Vector3() },
    cometUp: { value: new Vector3() },
    cometStrength: { value: 0 },
    cometKind: { value: 0 },
    cometWet: { value: false },
    cometExtinction: { value: new Vector3(1, 1, 1) },
    cometBeamMode: { value: 1 },
    earlierDust: { value: null as DataTexture | null },
    laterDust: { value: null as DataTexture | null },
    dustCoverage: { value: 0 },
    dustBlend: { value: 0 },
    dustRadii: { value: new Vector2() },
    dustGuide: { value: 0 },
    reverseMotion: { value: new Vector2() },
    comaSigma: { value: new Vector4() },
    comaWeight: { value: new Vector4() },
    comaFlux: { value: 0 },
    tailProfile: { value: new Vector4() },
    shellPhase: { value: 0 },
    ionPhase: { value: 0 },
  }
  const forward = new Vector3()
  let cache: ReturnType<typeof createDustCache> | undefined
  let maps: CometMaps | null = null
  let refresh = false
  let previousTime = NaN
  let previousSky: SkySnapshot | null = null
  let air: AirProfile | null = null
  function setAir(next: AirProfile | null) {
    if (next === air) return
    air = next
    uniforms.cometExtinction.value.set(...extinctionBands(next))
  }
  function reset() {
    const changed = uniforms.cometStrength.value > 0
    uniforms.cometStrength.value = 0
    uniforms.dustCoverage.value = 0
    previousSky = null
    previousTime = NaN
    maps = null
    if (cache) {
      cache.dispose()
      cache = undefined
      for (const slot of [uniforms.earlierDust, uniforms.laterDust]) {
        slot.value?.dispose()
        slot.value = null
      }
    }
    return changed
  }
  function update(
    camera: PerspectiveCamera,
    wet: boolean,
    dirty: boolean,
    sky: SkySnapshot | null,
    utcMs: number,
    playing: boolean,
    focalPx: number,
  ) {
    if (!sky) return reset()
    const apparition = cometCatalog.find((a) => covers(a, utcMs))
    if (!apparition) return reset()
    const at = renderTime(utcMs, playing, focalPx)
    if (
      !dirty &&
      !refresh &&
      previousSky === sky &&
      previousTime === at &&
      uniforms.cometWet.value === wet
    )
      return false
    previousSky = sky
    previousTime = at
    refresh = false
    const instant = at === sky.utcMs ? sky : observeAt({ epochUtcMs: at, site: sky.site }, 0)
    const head = cometPosition(apparition, instant)
    const activity = activityAt(apparition.id, at)
    if (!head?.antiSunEnu || !activity) return reset()
    cache ??= createDustCache((changed) => {
      if (!changed) return
      refresh = true
      invalidate()
    })
    // Keep the pair available for Find and Frame tail even when looking
    // away. A seek never samples old textures while a new pair is pending.
    maps = cache.read({ id: apparition.id, site: sky.site, utcMs: at })
    const axis = uniforms.cometAxis.value
    const up = uniforms.cometUp.value
    const h = head.axisEnu,
      a = head.antiSunEnu
    axis.set(h.x, h.z, -h.y)
    up.set(a.x, a.z, -a.y)
    uniforms.cometRight.value.crossVectors(axis, up).normalize()
    const coverage = maps ? Math.max(maps.before.coverageDeg, maps.after.coverageDeg) : 0
    const previous = uniforms.cometStrength.value > 0
    const weatherChanged = uniforms.cometWet.value !== wet
    uniforms.cometWet.value = wet
    if (
      !camera.view?.enabled &&
      outsideField(
        camera.getWorldDirection(forward).dot(axis),
        camera.fov,
        camera.aspect,
        Math.max(34, coverage),
      )
    ) {
      uniforms.cometStrength.value = 0
      return previous
    }
    uniforms.cometStrength.value = 1
    uniforms.cometKind.value =
      apparition.id === 'neowise' ? 0 : apparition.id === 'hale-bopp' ? 1 : 2
    uniforms.dustCoverage.value = coverage
    if (maps) {
      const { before, after, mix } = maps
      const early = uniforms.earlierDust,
        late = uniforms.laterDust
      if (late.value?.image.data === before.data || early.value?.image.data === after.data)
        [early.value, late.value] = [late.value, early.value]
      early.value = upload(early.value, before)
      late.value = upload(late.value, after)
      uniforms.dustRadii.value.set(before.coverageDeg, after.coverageDeg)
      uniforms.dustBlend.value = mix
    }
    const shape = comaProfile(activity)
    uniforms.comaFlux.value = activity.comaFlux
    uniforms.comaSigma.value.set(...shape.sigma)
    uniforms.comaWeight.value.set(...shape.weights)
    uniforms.tailProfile.value.set(0, activity.plasmaLengthDeg, 0, tailLight(activity).plasma)
    uniforms.shellPhase.value =
      (((activity.days * 24) / (activity.id === 'neowise' ? 7.5 : 11)) % 1) * 2 * Math.PI
    uniforms.ionPhase.value = activity.days * 24 * 1.9
    return !wet || weatherChanged
  }
  return {
    uniforms,
    shader,
    cloudShader,
    setAir,
    update,
    reset,
    dispose: reset,
    maps: () => maps,
    status: (): CometStatus =>
      !cache ? 'off' : cache.stats.error ? 'failed' : maps ? 'ready' : 'preparing',
    retry: () => cache?.retry(),
  }
}
