import {
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  type Scene,
} from 'three'
import type { GuideSegment } from './guidesProjection'
import type { Illumination } from './illumination'
import vertexShader from './shaders/guides.vert.glsl?raw'
import fragmentShader from './shaders/guides.frag.glsl?raw'

export type Stroke = 'figure' | 'highlight' | 'extension' | 'flight'
const styles: Record<Stroke, number> = { figure: 0, highlight: 1, extension: 2, flight: 3 }

// One dynamic instance per intersecting arc. Each row contains the two
// endpoints in CSS pixels and a style plus flags for the real star ends.
export function guideLines(scene: Scene, light: Illumination, capacity: number) {
  const geometry = new InstancedBufferGeometry()
  const bounds = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    DynamicDrawUsage,
  )
  const style = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    DynamicDrawUsage,
  )
  geometry.setAttribute(
    'position',
    new BufferAttribute(Float32Array.of(0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0), 3),
  )
  geometry.setAttribute('bounds', bounds)
  geometry.setAttribute('style', style)
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  const viewport = { value: new Vector2() },
    opacity = { value: 1 }
  const material = new ShaderMaterial({
    uniforms: {
      viewport,
      guideAlpha: opacity,
      moon: light.moon,
      moonRadius: light.moonRadius,
      sun: light.sun,
      sunRadius: light.sunRadius,
      diskScale: light.diskScale,
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: DoubleSide,
    forceSinglePass: true,
  })
  const mesh = new Mesh(geometry, material)
  mesh.visible = false
  mesh.frustumCulled = false
  // Stellar layer -1, flights 0, opaque parts of the panorama +1.
  mesh.renderOrder = -0.5
  scene.add(mesh)
  let count = 0
  function append(segment: GuideSegment | null, kind: Stroke) {
    if (!segment) return
    const { a, b, trimA, trimB } = segment
    if (Math.hypot(a.x - b.x, a.y - b.y) < 0.25) return
    const gap = kind === 'figure' || kind === 'highlight'
    bounds.setXYZW(count, a.x, a.y, b.x, b.y)
    style.setXYZ(count, styles[kind], gap && trimA ? 1 : 0, gap && trimB ? 1 : 0)
    count++
  }
  function commit(w: number, h: number, alpha: number) {
    viewport.value.set(w, h)
    opacity.value = alpha
    geometry.instanceCount = count
    mesh.visible = count > 0 && alpha > 0
    if (mesh.visible) {
      bounds.needsUpdate = style.needsUpdate = true
    }
    count = 0
  }
  return {
    append,
    commit,
    hide() {
      mesh.visible = false
    },
    dispose() {
      scene.remove(mesh)
      material.dispose()
      geometry.dispose()
    },
  }
}
