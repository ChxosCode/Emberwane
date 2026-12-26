// Isolated sharp-source pass for D.1. The diffuse capture still contains
// the Milky Way, aurora and foreground air. Stellar and meteor light enters
// once, after the diffuse blend but before the foreground panorama.
import { ShaderMaterial, type Scene } from 'three'
import type { createSky } from '../../../src/renderer/sky'
import type { FlightFrame } from '../../../src/renderer/flights'
import type { TrainSample } from '../../../src/simulation/trains/types'
import type { cloudRenderer } from '../../../src/renderer/clouds'
import type { Illumination } from '../../../src/renderer/illumination'
import { active } from '../../../src/simulation/clouds/weather'
import { createCloudOptics } from '../../../src/simulation/clouds/direct'
import { inject } from '../studyPlugin'
import { current } from './bridge'
import { artStudy, isOriginal } from './weather'
import { directFixture } from './directFixtures'
import { createDisplayBeam } from './displayBeam'
import { resolveField } from './morphology'
import field from '../../../src/renderer/clouds/field.glsl?raw'
import type { InteractionUniforms } from './d2Lighting'
import skyResponse from '../../../src/renderer/clouds/environment.glsl?raw'
import weatherShader from './interaction.glsl?raw'
import stellar from './stellarTransmission.glsl?raw'

// Use the same catalog geometry, projection, stellar threshold, twinkle,
// planet diameter and optical response. The field is sampled once per
// surviving vertex, before the point-spread function distributes its light.
function pointLight(
  points: ReturnType<typeof createSky>['points'] | ReturnType<typeof createSky>['planets'],
  uniforms: ReturnType<typeof cloudRenderer>['fieldUniforms'],
  interaction?: InteractionUniforms,
) {
  const original = points.material
  const variants = new Map<boolean, ShaderMaterial>()
  const anchor = 'float gain = contrastGain(skyMag);'
  // With weather, recompute the sky limit before the clear-sky cull. A
  // shadow can improve contrast through a neighboring gap.
  const source = interaction
    ? inject(
        original.vertexShader,
        'void main() {',
        skyResponse + '\n' + weatherShader + '\nvoid main() {',
      )
    : original.vertexShader
  const vertexShader =
    field +
    '\n' +
    (interaction
      ? inject(
          source,
          '  float visible = smoothstep',
          `
      vec3 sightline=normalize(local);
      float depth=depthAlong(0,sightline,1e5,96);
      magnitude+=1.08573620475813*depth;
      if (weatherLit) {
        skyMag=weatherMagnitude(sightline,exp(-depth));
        margin=cloudStellarLimit(skyMag)+.2-magnitude;
      } else margin-=1.08573620475813*depth;
      float visible = smoothstep`,
        )
      : inject(source, anchor, stellar + '\n' + anchor))
  function use(enabled: boolean, morphology: boolean) {
    if (!enabled) {
      points.material = original
      return
    }
    let material = variants.get(morphology)
    if (!material) {
      material = new ShaderMaterial({
        vertexShader,
        fragmentShader: original.fragmentShader,
        uniforms: { ...original.uniforms, ...uniforms, ...interaction },
        defines: {
          ...original.defines,
          ...(morphology && { MORPHOLOGY: 1 }),
          ...(artStudy && { ARTISTIC_STUDY: 1 }),
        },
        transparent: true,
        blending: original.blending,
        depthTest: false,
        depthWrite: false,
      })
      variants.set(morphology, material)
    }
    points.material = material
  }
  return {
    use,
    dispose() {
      points.material = original
      for (const material of variants.values()) material.dispose()
    },
  }
}

export function directLayer(
  sky: ReturnType<typeof createSky>,
  sources: Scene,
  clouds: ReturnType<typeof cloudRenderer>,
  light: Illumination,
  interaction?: InteractionUniforms,
) {
  const points = [sky.points, sky.planets].map((p) =>
    pointLight(p, clouds.fieldUniforms, interaction),
  )
  let previous: typeof current
  function resolve() {
    const w = resolveField(current!.settings, 'left')
    if (!active(w, 'low') && !active(w, 'high')) return null
    return { weather: w, beam: createDisplayBeam(w), glare: createCloudOptics(w, 32) }
  }
  let cache: ReturnType<typeof resolve> | undefined
  let solar: number | undefined
  let separateDisks = false
  function prepare(utcMs: number, frame?: FlightFrame, train?: TrainSample | null) {
    const { sceneId, settings: s } = current!
    const enabled = !isOriginal(s) && s.directMode === 'direct' && s.method !== 'off'
    // Avoid rebuilding a weather cache for the clear comparison or an
    // unrelated profile change. The study replaces weather edits immutably.
    const before = previous?.settings
    if (!enabled) cache = undefined
    else if (
      cache === undefined ||
      !before ||
      before.field !== s.field ||
      before.treatment !== s.treatment ||
      before.art !== s.art ||
      before.left !== s.left ||
      before.structure !== s.structure ||
      before.frozen !== s.frozen ||
      before.isolation !== s.isolation
    )
      cache = resolve()
    previous = current
    separateDisks = !!cache
    const image = s.method === 'C' || (s.method === 'B' && s.profileView === 'final')
    const separated = separateDisks && image
    // No sharp layers in diagnostic maps. The clear and C.5.5 modes restore
    // their original order and shaders, including the flash backdrop.
    sources.visible = image || s.method === 'off'
    for (const point of points) point.use(separated, !!cache?.weather.morphology)
    clouds.routeSources(sources, separated)
    solar = undefined
    const sun = light.sun.value,
      radius = light.sunRadius.value
    if (separated && cache && radius > 0 && sun.y > 0) {
      solar = interaction?.weatherLit.value
        ? interaction.cloudLight.value.x
        : cache.glare.disk(sun, utcMs, radius, { samples: 37 }).receivedFraction
    }
    const beam = separated ? cache?.beam : undefined
    if (
      interaction?.weatherLit.value &&
      cache &&
      (frame?.flights.length || sceneId === 'CL37' || sceneId === 'CL38')
    ) {
      clouds.prepareMovingSources(cache.weather, utcMs)
    }
    const fixture = directFixture(sceneId, utcMs, beam)
    if (fixture) return { ...fixture, active: separated }
    return {
      frame: frame && beam ? { ...frame, directBeam: beam } : frame,
      train,
      active: separated,
    }
  }
  return {
    prepare,
    get sourcePass() {
      return { separated: separateDisks, solar }
    },
    dispose() {
      sources.removeFromParent()
      for (const point of points) point.dispose()
    },
  }
}
