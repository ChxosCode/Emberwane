import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
  Vector4,
  type ShaderMaterial,
} from 'three'
import type { FlashField } from '../../simulation/illumination/types'
import type { Environment } from '../../simulation/visibility/environment'
import type { Weather } from '../../simulation/clouds/weather'
import { createCloudLighting } from '../../simulation/clouds/environment'
import { terrainBlocks, type Terrain } from '../../landscapes/obstruction'
import type { Horizontal } from '../../astronomy/frames'
import receiver from './receiver.glsl?raw'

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

/** Shared by the live sky, previews and the isolated comparison viewer.
 * Attach to a new material before its first draw. The panorama has normals
 * and sky access but no per-pixel distance for projected shadows. */
export function bindWeatherLighting(mat: ShaderMaterial) {
  const sample = createCloudLighting()
  const burst = flashTexture()
  const uniforms = {
    ...burst.uniforms,
    curtainTint: { value: new Vector3() },
    weatherLit: { value: false },
    cloudLight: { value: new Vector4(1, 1, 0, 0) },
    terrainWeather: { value: new Vector4(0, 0, 1, 1) },
  }
  const u = uniforms
  Object.assign(mat.uniforms, u)
  mat.defines.CLOUD_RECEIVER = 1
  mat.fragmentShader = receiver + '\n' + mat.fragmentShader
  let mask: Terrain | null | undefined, blocked: ((d: Horizontal) => boolean) | undefined
  function prepare(
    base: Environment,
    weather: Weather | null,
    utc: number,
    horizon: Terrain | null,
    aurora: boolean,
  ) {
    if (mask !== horizon) {
      mask = horizon
      blocked = horizon ? (d) => terrainBlocks(horizon, d) : undefined
    }
    const light = sample(base, weather, utc, blocked)
    u.weatherLit.value = !!weather
    u.cloudLight.value.set(light.sun, light.moonBeam, light.cityReturn, light.diskFill)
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
    return light
  }
  return { uniforms, prepare, upload: burst.upload, dispose: burst.dispose }
}
export type InteractionUniforms = ReturnType<typeof bindWeatherLighting>['uniforms']
