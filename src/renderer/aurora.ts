import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  HalfFloatType,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import type { ObserverSite } from '../astronomy/earth'
import { buildAurora } from '../simulation/aurora/curtains'
import { auroraPair } from '../simulation/aurora/field'
import type { Terrain } from '../landscapes/obstruction'
import { bottomKm, topKm, type AuroraFrame, type AuroraSettings } from '../simulation/aurora/types'
import { bindTarget } from './graphics'
import { createAuroraLight } from './auroraLight'
import vertexShader from './shaders/aurora.vert.glsl?raw'
import fragmentShader from './shaders/aurora.frag.glsl?raw'
import compositeShader from './shaders/aurora-composite.glsl?raw'

/** The optional layer brings its own factory. Clear skies need neither
 * the GPU resources nor the shader and simulation code at startup. */
export interface AuroraDisplay {
  readonly settings: AuroraSettings
  readonly create: typeof createAurora
}

export function auroraDisplay(settings: AuroraSettings): AuroraDisplay {
  return { settings, create: createAurora }
}

function noiseTable() {
  const data = new Uint8Array(256 * 256 * 4)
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

// Every sheet in a frame uses the same sampling interval. Reuse one index
// buffer until placement or the number of sheets changes.
function ribbons(rows: number, count: number) {
  const geometry = new BufferGeometry()
  const data = new InterleavedBuffer(new Float32Array(count * rows * 2 * 8), 8).setUsage(
    DynamicDrawUsage,
  )
  geometry.setAttribute('position', new InterleavedBufferAttribute(data, 3, 0))
  geometry.setAttribute('path', new InterleavedBufferAttribute(data, 2, 3))
  geometry.setAttribute('excitation', new InterleavedBufferAttribute(data, 3, 5))
  const indices = []
  for (let j = 0; j < count; j++) {
    for (let i = 0; i < rows - 1; i++) {
      const b = 2 * (j * rows + i)
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
    }
  }
  geometry.setIndex(indices)
  function write(frame: AuroraFrame) {
    let n = 0
    for (const strip of frame.strips) {
      for (const column of strip) {
        for (let end = 0; end < 2; end++) {
          const p = end ? column.top : column.bottom
          data.array[n++] = p.x
          data.array[n++] = p.y
          data.array[n++] = p.z
          data.array[n++] = column.along
          data.array[n++] = end ? topKm : bottomKm
          data.array[n++] = column.green
          data.array[n++] = column.violet
          data.array[n++] = column.red
        }
      }
    }
    data.needsUpdate = true
  }
  return {
    geometry,
    rows,
    count,
    write,
    bytes: data.array.byteLength + geometry.index!.array.byteLength,
  }
}

/** All resources belong to this WebGL context and are released on Off.
 * Neither transport speed nor target resolution enters the physical paths. */
export function createAurora(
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
  const noise = noiseTable()
  const uniforms = {
    turbulence: { value: noise },
    evolution: { value: new Vector4() },
    activity: { value: 0 },
    detail: { value: 1 },
    quiet: { value: 0 },
    edgeWidth: { value: 1 },
    rayDensity: { value: 1 },
    rayDefinition: { value: 1 },
    customPalette: { value: false },
    primaryTint: { value: new Color() },
    lowerTint: { value: new Color() },
    upperTint: { value: new Color() },
    storageScale: { value: floating ? 1 : 0.65 },
  }
  const scene = new Scene()
  let buffer = ribbons(1, 0)
  const mesh = new Mesh(
    buffer.geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
      transparent: true,
      blending: AdditiveBlending,
      forceSinglePass: true,
    }),
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  const halo = { value: 0 }
  const size = { value: new Vector2() }
  const saturation = { value: 1 }
  const glow = { value: 1 }
  const composite = new ShaderMaterial({
    defines: { AURORA: 1 },
    uniforms: {
      ...display.uniforms,
      aurora: { value: target.texture },
      halo,
      saturation,
      glow,
      canvasSize: size,
      gain: { value: 1 / uniforms.storageScale.value },
    },
    vertexShader: display.vertexShader,
    fragmentShader: compositeShader + '\n' + display.fragmentShader,
    depthTest: false,
    depthWrite: false,
  })
  const clear = new Color()
  let lighting: ReturnType<typeof createAuroraLight> | undefined
  let style: AuroraSettings | undefined
  let last:
    { settings: AuroraSettings; site: ObserverSite; utcMs: number; visible: boolean } | undefined
  function appearance(settings: AuroraSettings) {
    if (settings !== style) {
      style = settings
      uniforms.edgeWidth.value = Math.sqrt(settings.thickness ?? 1)
      uniforms.rayDensity.value = settings.rays ?? 1
      uniforms.rayDefinition.value = settings.definition ?? 1
      uniforms.customPalette.value = settings.palette === 'custom'
      if (uniforms.customPalette.value) {
        uniforms.lowerTint.value.set(settings.lowerColor!)
        uniforms.primaryTint.value.set(settings.primaryColor!)
        uniforms.upperTint.value.set(settings.upperColor!)
      } else {
        uniforms.lowerTint.value.setRGB(0.9, 0.041, 0.6)
        uniforms.upperTint.value.setRGB(0.82, 0.064, 0.25)
        uniforms.primaryTint.value.setRGB(0.09, 0.94, 0.38)
      }
      saturation.value = settings.saturation ?? 1
      glow.value = settings.glow ?? 1
    }
  }
  function prepare(
    settings: AuroraSettings,
    site: ObserverSite,
    utcMs: number,
    extinction: number,
    mask: Terrain | null,
    emission: AuroraSettings = settings,
  ) {
    // Preserve the simulation's cache identity across palette and quality edits.
    const pair = auroraPair(emission, site, utcMs, extinction)
    if (!pair) return null
    appearance(settings)
    lighting ??= createAuroraLight()
    return lighting.prepare(
      pair,
      mask,
      uniforms.primaryTint.value,
      uniforms.upperTint.value,
      uniforms.lowerTint.value,
      saturation.value,
    )
  }
  function draw(
    settings: AuroraSettings,
    site: ObserverSite,
    utcMs: number,
    rate: number,
    resolution: Vector2,
  ) {
    appearance(settings)
    if (last?.settings !== settings || last.site !== site || last.utcMs !== utcMs) {
      const frame = buildAurora(settings, site, utcMs)
      const rows = frame.strips[0]?.length ?? 0
      last = { settings, site, utcMs, visible: rows > 0 }
      if (!rows) return false
      if (rows !== buffer.rows || frame.strips.length !== buffer.count) {
        buffer.geometry.dispose()
        buffer = ribbons(rows, frame.strips.length)
        mesh.geometry = buffer.geometry
      }
      buffer.write(frame)
      // Reduce independent paths modulo the texture period before float upload.
      const t = frame.seconds
      const phase = (speed: number) => (((t * speed) % 256) + 256) % 256
      uniforms.evolution.value.set(phase(0.073), phase(0.157), phase(-0.213), phase(0.413))
      uniforms.activity.value = frame.excitation
      uniforms.quiet.value = Number(frame.quiet)
    }
    if (!last.visible) return false
    const low = settings.quality === 'low'
    uniforms.detail.value = (low ? 0.7 : 1) * Math.min(1, 8 / Math.max(1, Math.abs(rate)))
    const scale = Math.min(
      low ? 0.67 : 1,
      (low ? 900 : 1600) / resolution.x,
      (low ? 720 : 1200) / resolution.y,
    )
    const w = Math.max(1, Math.round(resolution.x * scale))
    const h = Math.max(1, Math.round(resolution.y * scale))
    target.setSize(w, h)
    size.value.copy(resolution)
    halo.value = Math.max(
      1.1,
      Math.log2(0.01 * h * camera.projectionMatrix.elements[5] * uniforms.edgeWidth.value),
    )
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setClearColor(0, 0)
    try {
      bindTarget(renderer, target)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(null)
      renderer.setClearColor(clear, alpha)
    }
    return true
  }
  return {
    prepare,
    draw,
    composite,
    get bytes() {
      return (
        buffer.bytes +
        (lighting?.bytes ?? 0) +
        noise.image.data!.byteLength +
        Math.ceil((target.width * target.height * (floating ? 8 : 4) * 4) / 3)
      )
    },
    dispose() {
      lighting?.dispose()
      mesh.material.dispose()
      mesh.geometry.dispose()
      target.dispose()
      noise.dispose()
      composite.dispose()
    },
  }
}
