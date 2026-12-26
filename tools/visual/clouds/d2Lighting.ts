import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
  Vector4,
  type Mesh,
  type PlaneGeometry,
  type ShaderMaterial,
} from 'three'
import { environment, type Environment } from '../../../src/simulation/visibility/environment'
import type { FlashField } from '../../../src/simulation/illumination/types'
import type { FlightFrame } from '../../../src/renderer/flights'
import type { AuroraDisplay } from '../../../src/renderer/aurora'
import type { LandscapeLight } from '../../../src/renderer/landscape'
import { terrainBlocks, type Terrain } from '../../../src/landscapes/obstruction'
import { createCloudLighting, type CloudLighting } from '../../../src/simulation/clouds/environment'
import { type Horizontal } from '../../../src/astronomy/frames'
import { interactionField, type Treatment } from './interaction'
import { createInteractionFlash, type InteractionFlash } from './d2Flash'
import { current } from './bridge'
import { inject } from '../studyPlugin'
import receiver from './receiver.glsl?raw'

export interface D2Snapshot {
  utc: number
  scene: string
  treatment: Treatment
  lighting: CloudLighting
  flash: InteractionFlash['stats'] | null
  base: Environment
  inputs: import('./weather').Settings
}
declare global {
  interface Window {
    cloudLighting?: () => D2Snapshot | undefined
  }
}

// One temporary source grid in the same spherical projection as flashAt.
// Store the cloud's incident term per opacity. The volume applies the
// outgoing opacity once. The unclouded atmosphere keeps its own grid.
function flashTexture() {
  let pixels: Uint16Array<ArrayBuffer> | undefined
  let texture: DataTexture | null = null
  const uniforms = {
    cloudBurst: { value: texture as DataTexture | null },
    burstScale: { value: 0 },
  }
  function upload(field?: FlashField | null) {
    uniforms.burstScale.value = 0
    if (!field?.gain) return
    const { width, height, rgba } = field
    if (!pixels || !texture || texture.image.width !== width || texture.image.height !== height) {
      texture?.dispose()
      pixels = new Uint16Array(width * height * 4)
      texture = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType)
      texture.minFilter = texture.magFilter = LinearFilter
      texture.wrapS = RepeatWrapping
      uniforms.cloudBurst.value = texture
    }
    let peak = 0
    for (let i = 0; i < rgba.length; i++) peak = Math.max(peak, Math.abs(rgba[i]!))
    if (!(peak > 0)) return
    const scale = 1024 / peak
    for (let i = 0; i < rgba.length; i++) pixels[i] = DataUtils.toHalfFloat(scale * rgba[i]!)
    texture.needsUpdate = true
    uniforms.burstScale.value = field.gain / scale
  }
  return { uniforms, upload, dispose: () => texture?.dispose() }
}

export function interactionLighting(terrain: Mesh<PlaneGeometry, ShaderMaterial>) {
  const sample = createCloudLighting()
  const flash = createInteractionFlash()
  const burst = flashTexture()
  const uniforms = {
    ...burst.uniforms,
    curtainTint: { value: new Vector3() },
    weatherLit: { value: false },
    cloudLight: { value: new Vector4(1, 1, 0, 0) },
    terrainWeather: { value: new Vector4(0, 0, 1, 1) },
  }
  const u = uniforms
  const mat = terrain.material
  Object.assign(mat.uniforms, u)
  // Reuse the existing per-material normals and sky access. The panorama
  // encodes no distance map, so this is a broad local response.
  let shader = inject(
    mat.fragmentShader,
    'vec3 landscapeResponse(',
    receiver + '\nvec3 landscapeResponse(',
  )
  shader = inject(
    shader,
    'vec2 uv, vec4 texel) {',
    'vec2 uv, vec4 texel, vec3 sun, vec3 moon, float moonPhase, float artificialLight) {',
  )
  shader = inject(
    shader,
    'landscapeResponse(base, d, coord, terrain)',
    'landscapeResponse(base, d, coord, terrain,sun,moon,moonPhase,artificialLight)',
  )
  shader = inject(
    shader,
    '  vec4 light = vec4(0.);',
    '  if(weatherLit)base=weatherSurface(base,n,skyAccess,sun,moon,moonPhase,artificialLight);\n  vec4 light = vec4(0.);',
  )
  shader = inject(
    shader,
    'material * auroraAmbient;',
    'material * auroraAmbient * (weatherLit ? terrainWeather.w : 1.);',
  )
  mat.fragmentShader = inject(
    shader,
    '(landscapeScale > 0.0 || auroraIncident.z > 0.0)',
    '(weatherLit || landscapeScale > 0.0 || auroraIncident.z > 0.0)',
  )
  let last: D2Snapshot | undefined
  const read = () => last
  window.cloudLighting = read
  let prior: Environment | undefined, base: Environment
  let previousAurora: AuroraDisplay | null | undefined
  let mask: Terrain | null | undefined, blocked: ((d: Horizontal) => boolean) | undefined
  function prepare(
    utc: number,
    env: Environment | null,
    horizon: Terrain | null,
    aurora: AuroraDisplay | null,
    frame: FlightFrame | undefined,
    field: FlashField | null | undefined,
    surfaces: LandscapeLight | null | undefined,
  ) {
    u.weatherLit.value = false
    burst.upload()
    if (!env || !current) {
      last = undefined
      return { field, surfaces }
    }
    if (env !== prior || previousAurora !== aurora) {
      prior = env
      previousAurora = aurora
      base = environment(env.sky, {
        ...env.conditions,
        atmosphere: 2,
        ...(aurora && { aurora: aurora.settings }),
      })
    }
    if (mask !== horizon) {
      mask = horizon
      blocked = horizon ? (d) => terrainBlocks(horizon, d) : undefined
    }
    const s = current.settings
    const weather = interactionField(s)
    const integrated = s.treatment === 'integrated' && !!weather
    const light = sample(base, integrated ? weather : null, utc, blocked)
    u.weatherLit.value = integrated
    u.cloudLight.value.set(light.sun, light.moon, light.cityReturn, light.diskFill)
    u.terrainWeather.value.set(
      light.sunLoss,
      light.moonLoss,
      light.diffuseWithoutAurora,
      light.aurora,
    )
    const color = mat.uniforms.auroraAmbient?.value
    if (color && aurora)
      u.curtainTint.value
        .set(color.r, color.g, color.b)
        .divideScalar(Math.max(1e-12, color.r, color.g, color.b))
    else u.curtainTint.value.setScalar(0)
    // D.1.5 already supplies clear-weather authored flashes. Add eligible
    // generated sources on every comparison path, even away from a fixture.
    const generated = frame?.flights.some(
      (f) => !f.entry.draws && 'model' in f && f.model === 'thermal',
    )
    const emission =
      integrated || generated
        ? flash(frame, base, integrated ? weather : null, light.baselineLux)
        : null
    if (emission) {
      field = emission.field
      surfaces = emission.landscape
      burst.upload(emission.cloud)
    }
    last = {
      scene: current.sceneId,
      inputs: s,
      utc,
      treatment: s.treatment,
      lighting: light,
      flash: emission?.stats ?? null,
      base,
    }
    return { field, surfaces }
  }
  return {
    uniforms,
    prepare,
    dispose() {
      if (window.cloudLighting === read) delete window.cloudLighting
      burst.dispose()
    },
  }
}
export type InteractionUniforms = ReturnType<typeof interactionLighting>['uniforms']
