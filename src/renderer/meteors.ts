import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import type { MeteorSample } from '../simulation'
import fragmentShader from './shaders/meteor.frag.glsl?raw'
import vertexShader from './shaders/meteor.vert.glsl?raw'

export function meteorStrip(
  geometry: PlaneGeometry,
  resolution: Vector2,
  pixelScale: { value: number },
) {
  const uniforms = {
    resolution: { value: resolution },
    pixelScale,
    head: { value: { x: 0, y: 0, z: 0 } },
    tail: { value: { x: 0, y: 0, z: 0 } },
    intensity: { value: 0 },
    eventId: { value: 0 },
    progress: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  return {
    mesh,
    update(sample: MeteorSample | undefined) {
      mesh.visible = !!sample
      if (!sample) return
      uniforms.head.value = sample.head
      uniforms.tail.value = sample.tail
      uniforms.intensity.value = sample.intensity
      uniforms.eventId.value = sample.id
      uniforms.progress.value = sample.progress
    },
  }
}
