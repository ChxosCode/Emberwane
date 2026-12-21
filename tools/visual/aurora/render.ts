import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import { bindTarget } from '../../../src/renderer/graphics'
import illumination from '../../../src/renderer/shaders/illumination.glsl?raw'
import panorama from '../../../src/renderer/shaders/panorama.vert.glsl?raw'
import paths from './curtains.glsl?raw'
import direction from './direction.frag.glsl?raw'
import ribbonVertex from './ribbon.vert.glsl?raw'
import ribbonFragment from './ribbon.frag.glsl?raw'
import composite from './composite.frag.glsl?raw'
import { configuration } from './bridge'
import type { Form } from './settings'

declare global {
  interface Window {
    auroraStats(): { calls: number; bytes: number }
  }
}

// Radius in 100 km, fold amplitude, activity, relative energy.
// These are deliberately staged views, not forecasts for the scene sites.
const forms: Record<Form, readonly [number, number, number, number]> = {
  arc: [4.15, 0.08, 0.04, 0.13],
  curtain: [2.31, 0.94, 0.53, 0.31],
  active: [1.77, 1.08, 1.07, 0.375],
  corona: [0.35, 0.8, 0.81, 0.32],
  storm: [1.22, 1.16, 1.24, 0.55],
}

const segments = 2048
function ribbons() {
  const vertices = [],
    indices = []
  // A pair of endpoints per field line. The vertex shader bends the
  // footprint and lifts each ray along the same oblique field.
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i <= segments; i++) {
      const x = (i / segments - 0.5) * 5.8
      const id = vertices.length / 3
      vertices.push(x, 0.73, j, x, 3.8, j)
      if (i < segments) indices.push(id, id + 1, id + 2, id + 1, id + 3, id + 2)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  return geo
}
function noise() {
  const data = new Uint8Array(256 * 256 * 4)
  // Independent, fixed table. Scene seeds offset the sample paths.
  let bits = 0x4a9d8c15
  for (let i = 0; i < data.length; i++) {
    bits ^= bits << 13
    bits ^= bits >>> 17
    bits ^= bits << 5
    data[i] = bits >>> 24
  }
  const texture = new DataTexture(data, 256, 256)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createCurtains(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  display: ShaderMaterial,
) {
  const floating =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  const target = new WebGLRenderTarget(1, 1, {
    type: floating ? HalfFloatType : UnsignedByteType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  })
  const lookup = noise()
  const uniforms = {
    turbulence: { value: lookup },
    bearing: { value: new Vector2() },
    lean: { value: new Vector2() },
    shape: { value: new Vector4() },
    air: { value: new Vector3() },
    salt: { value: 0 },
    phase: { value: 0 },
    storageScale: { value: floating ? 1 : 0.65 },
  }
  const sky = new Scene()
  const options = { uniforms, depthTest: false, depthWrite: false }
  const a = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({ ...options, vertexShader: panorama, fragmentShader: paths + direction }),
  )
  const b = new Mesh(
    ribbons(),
    new ShaderMaterial({
      ...options,
      vertexShader: paths + ribbonVertex,
      fragmentShader: paths + ribbonFragment,
      transparent: true,
      blending: AdditiveBlending,
      side: DoubleSide,
      forceSinglePass: true,
    }),
  )
  a.frustumCulled = b.frustumCulled = false
  sky.add(a, b)
  const power = { value: 0 },
    size = { value: new Vector2() },
    halo = { value: 0 }
  // Reuse the existing backdrop and illumination bindings. Keep the
  // unmodified 9D material for Off, including during a fireball.
  const combine = new ShaderMaterial({
    uniforms: {
      ...display.uniforms,
      aurora: { value: target.texture },
      auroraPower: power,
      canvasSize: size,
      halo,
    },
    vertexShader: panorama,
    fragmentShader: illumination + '\n' + composite,
    depthTest: false,
    depthWrite: false,
  })
  // Warm both alternatives before starting the comparison clock.
  renderer.compile(sky, camera)
  const clear = new Color()
  let calls = 0,
    bytes = 0
  const stats = () => ({ calls, bytes })
  function draw(utcMs: number, resolution: Vector2, enabled: boolean) {
    calls++
    const { settings, azimuth, startUtcMs, scene } = configuration
    const { method, form, seed, brightness, activity, motion } = settings
    power.value = 0
    if (!enabled || method === 'off' || method === 'F' || brightness === 0) return false
    const [distance, fold, strength, gain] = forms[form]
    // Stage the main lower edge against the saddle, Galactic center,
    // faint crossing or lunar field. Panning never changes placement.
    let multiplier = 1
    if (form === 'curtain') {
      if (scene === 'AU03') multiplier = 1.52
      if (scene === 'AU06' || scene === 'AU07') multiplier = 0.53
    } else if (form === 'arc' && scene === 'AU09') multiplier = 0.29
    const az = (azimuth * Math.PI) / 180
    uniforms.bearing.value.set(Math.sin(az), -Math.cos(az))
    uniforms.lean.value.set(-0.13, -0.11)
    uniforms.shape.value.set(
      distance * multiplier,
      fold * (0.6 + 0.4 * activity),
      strength * activity,
      gain,
    )
    uniforms.air.value.set(+(form === 'arc'), +(form === 'corona'), +(form === 'storm'))
    uniforms.salt.value = (((seed - 1729) * 0.61803398875) % 1) * 7
    // Subtract the epoch in double precision so fractional UTCs survive
    // the float upload. All speeds share the reference pose at eight seconds.
    uniforms.phase.value = ((utcMs - startUtcMs) * 0.001 - 8) * motion
    const scale = Math.min(1, 1600 / resolution.x, 1200 / resolution.y)
    const w = Math.max(1, Math.round(resolution.x * scale)),
      h = Math.max(1, Math.round(resolution.y * scale))
    target.setSize(w, h)
    size.value.copy(resolution)
    halo.value = Math.max(1.1, Math.log2((0.01 * h) / Math.tan((camera.fov * Math.PI) / 360)))
    power.value = brightness / uniforms.storageScale.value
    a.visible = method === 'A'
    b.visible = method === 'B'
    b.geometry.setDrawRange(
      0,
      6 * segments * (form === 'arc' ? 1 : form === 'curtain' || form === 'active' ? 3 : 4),
    )
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setClearColor(0, 0)
    try {
      bindTarget(renderer, target)
      renderer.render(sky, camera)
    } finally {
      renderer.setRenderTarget(null)
      renderer.setClearColor(clear, alpha)
    }
    bytes =
      lookup.image.data!.byteLength +
      b.geometry.attributes.position!.array.byteLength +
      b.geometry.index!.array.byteLength +
      Math.ceil((w * h * (floating ? 8 : 4) * 4) / 3)
    return true
  }
  return {
    draw,
    stats,
    composite: combine,
    dispose() {
      combine.dispose()
      a.geometry.dispose()
      a.material.dispose()
      b.geometry.dispose()
      b.material.dispose()
      lookup.dispose()
      target.dispose()
    },
  }
}
