import { bindTarget } from './graphics'
import {
  DynamicDrawUsage,
  BufferAttribute,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type ShaderMaterialParameters,
  type Vector2,
  type WebGLRenderer,
} from 'three'
import type { Vec3 } from '../astronomy/vector'
import { DEG } from '../astronomy/frames'
import type { TrainSample, TrainSegment } from '../simulation/trains/types'
import { opticalProfile, referenceArea } from '../simulation/appearance/optics'
import { trainOptics, type AppearanceSettings } from '../simulation/appearance'
import type { Illumination } from './illumination'
import illuminationShader from './shaders/illumination.glsl?raw'
import trainVertex from './shaders/train.vert.glsl?raw'
import trainFragment from './shaders/train.frag.glsl?raw'
import gaussian from './shaders/gaussian.glsl?raw'

// Relative surface brightness scale of the atmospheric experiment. An
// extended source occupies more pixels when magnified. Compensate for the
// local solid angle per pixel before adding it to the point-source image.
const referenceFocalPx = 2400

/** Perspective projection and local covariance at the center of each
 * short deposition segment. Distances and blur are in full drawing pixels,
 * even when the train buffer uses a coarser grid. */
export function trainProjection(camera: PerspectiveCamera, resolution: Vector2, lensSigma: number) {
  camera.updateMatrixWorld()
  const m = camera.matrixWorldInverse.elements
  const p = camera.projectionMatrix.elements
  const hw = resolution.x / 2,
    hh = resolution.y / 2
  const fx = hw * p[0],
    fy = hh * p[5]
  function cameraSpace(v: Vec3) {
    // Stationary camera. East, north and up become east, up and south.
    return {
      x: m[0] * v.x + m[4] * v.z - m[8] * v.y,
      y: m[1] * v.x + m[5] * v.z - m[9] * v.y,
      d: -m[2] * v.x - m[6] * v.z + m[10] * v.y,
    }
  }
  return function project(s: TrainSegment) {
    if (!(s.flux > 0)) return null
    const a = cameraSpace(s.startEnu),
      b = cameraSpace(s.endEnu)
    if (a.d <= 0 || b.d <= 0) return null
    const x0 = (fx * a.x) / a.d - hw * p[8],
      y0 = (fy * a.y) / a.d - hh * p[9]
    const x1 = (fx * b.x) / b.d - hw * p[8],
      y1 = (fy * b.y) / b.d - hh * p[9]
    const depth = (a.d + b.d) / 2
    const rx = (a.x + b.x) / (2 * depth),
      ry = (a.y + b.y) / (2 * depth)
    const secant = Math.hypot(1, rx, ry)
    const spread = (s.sigmaM * 0.001) / depth
    // A parcel at the camera plane projects to infinity. Reject it
    // before its divergent Jacobian can create a spurious wide glow.
    if (spread >= 1 / 4.5) return null
    const margin = 4.5 * Math.hypot(lensSigma, spread * Math.max(fx, fy) * secant)
    if (
      Math.max(x0, x1) < -hw - margin ||
      Math.min(x0, x1) > hw + margin ||
      Math.max(y0, y1) < -hh - margin ||
      Math.min(y0, y1) > hh + margin
    )
      return null

    // Project an isotropic physical Gaussian using the full Jacobian
    // of (fx X/Z, fy Y/Z), then rotate into the projected segment basis.
    const xx = (fx * spread) ** 2 * (1 + rx * rx)
    const xy = fx * fy * spread ** 2 * rx * ry
    const yy = (fy * spread) ** 2 * (1 + ry * ry)
    const length = Math.hypot(x1 - x0, y1 - y0)
    const u = length > 1e-4 ? (x1 - x0) / length : 1
    const v = length > 1e-4 ? (y1 - y0) / length : 0
    return {
      x0,
      y0,
      x1,
      y1,
      along: xx * u * u + 2 * xy * u * v + yy * v * v,
      across: xx * v * v - 2 * xy * u * v + yy * u * u,
      cross: xy * (u * u - v * v) + (yy - xx) * u * v,
      minSigma: Math.min(fx, fy) * spread,
      // Projected area in pixels per steradian = fx fy / cos³(angle).
      areaScale: (fx * fy * secant ** 3) / referenceFocalPx ** 2,
    }
  }
}

/** A dedicated linear surface keeps late diffuse trains inexpensive at
 * high magnification. The existing meteor compositor adds this texture
 * to the flight image before applying the nonlinear display response. */
export function trainLayer(
  renderer: WebGLRenderer,
  resolution: Vector2,
  illumination: Illumination,
  blending: ShaderMaterialParameters,
  floating: boolean,
  sourceShader = illuminationShader,
) {
  const target = new WebGLRenderTarget(1, 1, {
    type: floating ? HalfFloatType : UnsignedByteType,
    count: floating ? 1 : 2,
    depthBuffer: false,
  })
  const scene = new Scene()
  const sigma = { value: new Vector3() },
    weight = { value: new Vector3() },
    storeScale = { value: 1 }
  const mesh = new Mesh(
    new InstancedBufferGeometry(),
    new ShaderMaterial({
      ...blending,
      defines: floating ? {} : { BYTE_TRAIN: 1 },
      uniforms: { ...illumination, resolution: { value: resolution }, sigma, weight, storeScale },
      vertexShader: sourceShader + '\n' + trainVertex,
      fragmentShader: gaussian + '\n' + trainFragment,
    }),
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  let capacity = 0
  let endpoints: InstancedBufferAttribute
  let covariance: InstancedBufferAttribute
  let radiance: InstancedBufferAttribute
  let ray: InstancedBufferAttribute
  function reserve(n: number) {
    if (n <= capacity) return
    capacity = 2 ** Math.ceil(Math.log2(n))
    mesh.geometry.dispose()
    const geometry = (mesh.geometry = new InstancedBufferGeometry())
    geometry.setIndex([0, 1, 2, 2, 1, 3])
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3),
    )
    function attribute(name: string, size: number) {
      const buffer = new InstancedBufferAttribute(new Float32Array(size * capacity), size).setUsage(
        DynamicDrawUsage,
      )
      geometry.setAttribute(name, buffer)
      return buffer
    }
    endpoints = attribute('endpoints', 4)
    covariance = attribute('covariance', 3)
    radiance = attribute('radiance', 4)
    ray = attribute('sourceRay', 3)
  }
  function prepare(
    camera: PerspectiveCamera,
    sample: TrainSample,
    lens: AppearanceSettings | undefined,
    enhanced: boolean,
  ) {
    if (!sample.segments.length) return false
    const profile = opticalProfile(trainOptics(lens), renderer.getPixelRatio())
    sigma.value.fromArray(profile.sigma)
    weight.value.fromArray(profile.weight)
    reserve(sample.segments.length)
    const project = trainProjection(camera, resolution, profile.sigma[2])
    let count = 0,
      minSigma = Infinity,
      maxPeak = 0
    const gain = referenceArea * (enhanced ? 40 : 1)
    for (const s of sample.segments) {
      const projected = project(s)
      if (!projected) continue
      const { x0, y0, x1, y1, along, across, cross, areaScale } = projected
      const i = count++
      const a = s.startEnu,
        b = s.endEnu
      const power = s.flux * areaScale * gain
      endpoints.setXYZW(i, x0, y0, x1, y1)
      covariance.setXYZ(i, along, cross, across)
      ray.setXYZ(i, a.x + b.x, a.z + b.z, -a.y - b.y)
      radiance.setXYZW(i, power * s.color[0], power * s.color[1], power * s.color[2], power)
      minSigma = Math.min(minSigma, projected.minSigma)
      const variance = projected.minSigma ** 2 + profile.sigma[0] ** 2
      maxPeak = Math.max(maxPeak, power / (2 * Math.PI * variance))
    }
    if (!count) return false
    for (const buffer of [endpoints, covariance, radiance, ray]) {
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, count * buffer.itemSize)
      buffer.needsUpdate = true
    }
    mesh.geometry.instanceCount = count
    // A resolved width always spans at least four samples per sigma when
    // downsampling. Narrow fresh trails render at full device resolution.
    const factor = 2 ** Math.max(0, Math.min(6, Math.floor(Math.log2(minSigma / 4))))
    target.setSize(Math.ceil(resolution.x / factor), Math.ceil(resolution.y / factor))
    // Precondition the sums for half-float subnormals or the short range
    // of RGBA8. Use the estimated angular peak including overlapping
    // deposits. A single unresolved packet can be much dimmer after blur.
    const peak = (sample.peakSurface * gain) / (referenceFocalPx * DEG) ** 2
    storeScale.value = floating
      ? Math.min(256, 1024 / maxPeak)
      : Math.min(1e10, 0.32 / Math.min(peak, maxPeak * 20))
    return true
  }
  return {
    target,
    prepare,
    render(camera: PerspectiveCamera) {
      bindTarget(renderer, target)
      renderer.render(scene, camera)
      return 1 / storeScale.value
    },
    dispose() {
      target.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}
