import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
  type PerspectiveCamera,
} from 'three'
import type { AirProfile } from '../simulation/optics/profile'
import { columnHeight, columnWidth, columns, direct } from '../simulation/optics/transport'
import { bindTarget } from './graphics'
import path from './shaders/airPath.glsl?raw'
import indirect from './shaders/indirect.frag.glsl?raw'
import radiance from './shaders/radiance.frag.glsl?raw'

export const viewWidth = 256,
  viewHeight = 128
const vertexShader = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'

// No projection or time history. Changing the observer's camera doesn't
// invalidate a light table. Use filtered fourth roots on byte-only devices.
export function createAirTables(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const floating =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  const target = (w: number, h: number) =>
    new WebGLRenderTarget(w, h, {
      depthBuffer: false,
      type: floating ? HalfFloatType : UnsignedByteType,
    })
  const diffuse = target(32, 32),
    solar = target(viewWidth, viewHeight),
    lunar = target(viewWidth, viewHeight)
  const data = new Uint16Array(columnWidth * columnHeight * 4)
  const table = new DataTexture(data, columnWidth, columnHeight, RGBAFormat, HalfFloatType)
  table.minFilter = table.magFilter = LinearFilter
  const uniforms = {
    airColumns: { value: table },
    molecular: { value: new Vector3() },
    aerosol: { value: new Vector3() },
    ozone: { value: new Vector3() },
    asymmetry: { value: 0 },
    scaleHeight: { value: 0 },
    groundRadius: { value: 0 },
    singleAlbedo: { value: 0 },
    groundAlbedo: { value: 0 },
    passSize: { value: new Vector2() },
    sourceUp: { value: 0 },
    indirect: { value: diffuse.texture },
  }
  const plane = new PlaneGeometry(2, 2)
  function stage(code: string) {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader: path + '\n' + code,
      uniforms,
      depthTest: false,
      depthWrite: false,
    })
    const scene = new Scene(),
      mesh = new Mesh(plane, material)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { material, scene }
  }
  const scatter = stage(indirect),
    dome = stage(radiance)
  const stats = { columns: 0, indirect: 0, solar: 0, lunar: 0 }
  function draw(buffer: WebGLRenderTarget, scene: Scene) {
    uniforms.passSize.value.set(buffer.width, buffer.height)
    try {
      bindTarget(renderer, buffer)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(null)
    }
  }
  let key = '',
    sunHeight = NaN,
    moonHeight = NaN
  function prepare(air: AirProfile, sun: number, moon: number) {
    const u = uniforms
    if (air.radius !== u.groundRadius.value || air.aerosolHeight !== u.scaleHeight.value) {
      const values = columns(air.radius, air.aerosolHeight)
      for (let i = 0; i < values.length; i++) data[i] = DataUtils.toHalfFloat(values[i]!)
      table.needsUpdate = true
      stats.columns++
    }
    const next = JSON.stringify(air)
    if (key !== next) {
      u.groundRadius.value = air.radius
      u.scaleHeight.value = air.aerosolHeight
      u.asymmetry.value = air.directionality
      u.singleAlbedo.value = air.albedo
      u.groundAlbedo.value = air.ground
      u.molecular.value.fromArray(air.molecularRGB)
      u.aerosol.value.fromArray(air.aerosolRGB)
      u.ozone.value.fromArray(air.ozoneRGB)
      draw(diffuse, scatter.scene)
      stats.indirect++
      key = next
      sunHeight = moonHeight = NaN
    }
    if (sun > -0.21 && sun !== sunHeight) {
      u.sourceUp.value = sun
      draw(solar, dome.scene)
      sunHeight = sun
      stats.solar++
    }
    if (moon > 0 && moon !== moonHeight) {
      u.sourceUp.value = moon
      draw(lunar, dome.scene)
      moonHeight = moon
      stats.lunar++
    }
  }
  return {
    solar,
    lunar,
    // Borrowed only while this atmospheric profile is active.
    columns: table,
    indirect: diffuse.texture,
    stats,
    prepare,
    dispose() {
      for (const resource of [dome.material, scatter.material, plane, solar, lunar, diffuse, table])
        resource.dispose()
    },
  }
}

export function clearLight() {
  const uniforms = {
    airRange: { value: new Vector2() },
    solarView: { value: null as Texture | null },
    lunarView: { value: null as Texture | null },
    groundLight: { value: new Vector3(1, 1, 1) },
  }
  let tables: ReturnType<typeof createAirTables> | undefined
  function prepare(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    air: AirProfile | null,
    sun: number,
    moon: number,
    left = 0,
    right = 1e7,
  ) {
    uniforms.airRange.value.set(left, air ? right : 0)
    uniforms.groundLight.value.setScalar(1)
    const active = air && (sun > -0.21 || moon > 0)
    if (!active) {
      if (!air && tables) {
        tables.dispose()
        tables = undefined
      }
      uniforms.solarView.value = uniforms.lunarView.value = null
      return
    }
    tables ??= createAirTables(renderer, camera)
    tables.prepare(air, sun, moon)
    uniforms.solarView.value = sun > -0.21 ? tables.solar.texture : null
    uniforms.lunarView.value = moon > 0 ? tables.lunar.texture : null
    if (sun > 0) {
      const t = direct(air, 0, sun)
      // Direct color only. Keep the existing panorama's diffuse base and
      // leave transient source powers and the calibrated horizon untouched.
      const mix = 0.32 * Math.min(1, sun * 22)
      uniforms.groundLight.value
        .set(...t)
        .multiplyScalar(mix)
        .addScalar(1 - 0.78 * mix)
    }
  }
  return {
    uniforms,
    prepare,
    get tables() {
      return tables
    },
    dispose: () => tables?.dispose(),
  }
}
