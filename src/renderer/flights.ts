import { bindTarget } from './graphics'
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  OneFactor,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type PlaneGeometry,
  type Texture,
  type Vector2,
  type WebGLRenderer,
} from 'three'
import type { Vec3 } from '../astronomy/vector'
import type { TrainSample } from '../simulation/trains/types'
import { trainLayer } from './trains'
import {
  integrateFrame,
  exposureCapacity,
  type FlightExposure,
  type LightSample,
} from '../simulation/flights/exposure'
import { LIGHT_HISTORY_MS, leaderAt } from '../simulation/flights/shutter'
import { opticalProfile, referenceArea } from '../simulation/appearance/optics'
import { DISPLAY_POWER_GLSL } from './catalog'
import type { Illumination } from './illumination'
import illuminationShader from './shaders/illumination.glsl?raw'
import flightVertex from './shaders/flight.vert.glsl?raw'
import flightFragment from './shaders/flight.frag.glsl?raw'
import sweepVertex from './shaders/sweep.vert.glsl?raw'
import sweepFragment from './shaders/sweep.frag.glsl?raw'
import gaussian from './shaders/gaussian.glsl?raw'
import flightColor from './shaders/flight-color.glsl?raw'
import lightFragment from './shaders/light.frag.glsl?raw'
import panoramaVertex from './shaders/panorama.vert.glsl?raw'

export interface FlightFrame extends FlightExposure {
  readonly enhanced: boolean
  /** Presentation-only multiplier. Lighting and readings use the unscaled solution. */
  readonly displayGain?: number
}

/** Conservative rejection only. Intervals crossing a screen edge or the
 * camera plane still go to the vertex shader for exact clipping. Include
 * the entire optical footprint, the off-center inspector and a 1 px guard. */
function clipMask(camera: PerspectiveCamera, resolution: Vector2, radius: number) {
  camera.updateMatrixWorld()
  const e = new Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  ).elements
  const right = 1 + (2 * (radius + 1)) / Math.max(1, resolution.x)
  const top = 1 + (2 * (radius + 1)) / Math.max(1, resolution.y)
  return ({ x, y, z }: Vec3) => {
    // ENU → world coordinates (east, up, south). Keep homogeneous signs.
    const w = e[3] * x + e[7] * z - e[11] * y + e[15]
    const a = e[0] * x + e[4] * z - e[8] * y + e[12]
    const b = e[1] * x + e[5] * z - e[9] * y + e[13]
    return (
      (w <= 0 ? 1 : 0) |
      (a < -right * w ? 2 : 0) |
      (a > right * w ? 4 : 0) |
      (b < -top * w ? 8 : 0) |
      (b > top * w ? 16 : 0)
    )
  }
}

/** One batch per lens. A refined instance spans a single physical interval,
 * while a reference point represents its midpoint. Both reuse their storage
 * and the same linear target. Temporal refinement can exceed the estimate. */
function lightBuffer(drawable: Points | Mesh<InstancedBufferGeometry>) {
  const swept = drawable.geometry instanceof InstancedBufferGeometry
  const Attribute = swept ? InstancedBufferAttribute : BufferAttribute
  let capacity = 0
  let count = 0
  let gain = 1
  let mask: ReturnType<typeof clipMask> | undefined
  let position: BufferAttribute
  let ray: BufferAttribute
  let energy: BufferAttribute
  let emission: BufferAttribute
  let end: BufferAttribute
  let uploads: BufferAttribute[]

  function reserve(required: number) {
    if (required <= capacity) return
    capacity = Math.max(16, 2 ** Math.ceil(Math.log2(required)))
    const geometry = swept ? new InstancedBufferGeometry() : new BufferGeometry()
    uploads = []
    function attribute(name: string, size: number, old?: BufferAttribute) {
      const array = new Float32Array(size * capacity)
      if (count && old) array.set(old.array)
      const buffer = new Attribute(array, size).setUsage(DynamicDrawUsage)
      geometry.setAttribute(name, buffer)
      uploads.push(buffer)
      return buffer
    }
    if (swept) {
      geometry.setIndex([0, 1, 2, 2, 1, 3])
      geometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3),
      )
      end = attribute('endRay', 3, end)
    }
    position = attribute(swept ? 'startRay' : 'position', 3, position)
    ray = attribute('sourceRay', 3, ray)
    energy = attribute('energy', 3, energy)
    emission = attribute('emission', 4, emission)
    drawable.geometry.dispose()
    drawable.geometry = geometry
  }
  const emit: LightSample = (enu, head, wake, source, color, start, finish, physical = enu) => {
    const p = swept && start ? start : enu
    if (mask && mask(p) & mask(finish ?? enu)) return
    if (count === capacity) reserve(count + 1)
    position.setXYZ(count, p.x, p.z, -p.y)
    if (swept) {
      const q = finish ?? enu
      end.setXYZ(count, q.x, q.z, -q.y)
    }
    ray.setXYZ(count, physical.x, physical.z, -physical.y)
    energy.setXYZ(count, head * gain, wake * gain, source * gain)
    if (color) emission.setXYZW(count, color[0], color[1], color[2], 1)
    else emission.setXYZW(count, 0, 0, 0, 0)
    count++
  }
  return (
    frame: FlightFrame,
    extinction: number,
    clip?: ReturnType<typeof clipMask>,
    scale = 1,
  ) => {
    count = 0
    mask = clip
    gain = (frame.displayGain ?? (frame.enhanced ? 40 : 1)) * scale
    // With culling the all-sky estimate may be thousands of times larger
    // than the batch in the camera. Grow on demand for the visible subset.
    if (!clip) reserve(exposureCapacity(frame))
    if (frame.directBeam && clip && !frame.appearance?.exposure.tracking) {
      // Ordinary tracks follow a straight ECEF line. Reject the *whole*
      // live history only if both ends are outside the same padded plane.
      // A fragmented leader can change, so keep all of those branches.
      // This drops no sources from the physical, flash or observer queries.
      const flights = frame.flights.filter((f) => {
        if ('sampleMotion' in f && f.system) return true
        const from = Math.max(f.onsetMs, frame.utcMs - LIGHT_HISTORY_MS)
        const to = Math.min(f.endMs, frame.utcMs)
        if (from > to) return false
        const a = leaderAt(f, frame.observer, from)
        const b = leaderAt(f, frame.observer, to)
        return !a || !b || !(clip(a) & clip(b))
      })
      integrateFrame({ ...frame, flights }, emit, extinction)
    } else integrateFrame(frame, emit, extinction)
    if (!count) return false
    for (const buffer of uploads) {
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, count * buffer.itemSize)
      buffer.needsUpdate = true
    }
    if (drawable.geometry instanceof InstancedBufferGeometry)
      drawable.geometry.instanceCount = count
    else drawable.geometry.setDrawRange(0, count)
    drawable.visible = true
    return true
  }
}

export function flightLayer(
  renderer: WebGLRenderer,
  scene: Scene,
  plane: PlaneGeometry,
  resolution: Vector2,
  pixelScale: { value: number },
  illumination: Illumination,
  faintGain = { value: 1 },
  sourceShader = illuminationShader,
) {
  const floating =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
  const batch = new Scene()
  const clearColor = new Color()
  const settings = {
    transparent: true,
    // Every component, including the independent intensity in alpha,
    // adds exactly once. Default additive blending premultiplies by alpha.
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendEquationAlpha: AddEquation,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneFactor,
    depthTest: false,
    depthWrite: false,
  } as const
  const response = DISPLAY_POWER_GLSL + '\n' + flightColor + '\n'
  const points = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      ...settings,
      uniforms: { ...illumination, pixelScale },
      defines: floating ? {} : { DIRECT_LIGHT: 1 },
      vertexShader: sourceShader + '\n' + flightVertex,
      fragmentShader: response + flightFragment,
    }),
  )
  points.frustumCulled = false
  const refined = { value: false }
  const detectorScale = { value: 1 }
  const sigma = { value: new Vector3() }
  const weight = { value: new Vector3() }
  const radius = { value: 0 }
  const sweeps = new Mesh(
    new InstancedBufferGeometry(),
    new ShaderMaterial({
      ...settings,
      uniforms: {
        ...illumination,
        sigma,
        weight,
        radius,
        detectorScale,
        resolution: { value: resolution },
      },
      defines: floating ? {} : { DIRECT_LIGHT: 1 },
      vertexShader: sourceShader + '\n' + sweepVertex,
      fragmentShader: response + gaussian + '\n' + sweepFragment,
    }),
  )
  sweeps.frustumCulled = false
  const referenceBuffer = lightBuffer(points)
  const refinedBuffer = lightBuffer(sweeps)
  const trains = trainLayer(renderer, resolution, illumination, settings, floating, sourceShader)
  const hasMeteor = { value: false }
  const trainFactor = { value: 0 }
  const accumulated = { value: null as Texture | null }
  const trainMap = { value: null as Texture | null }
  const trainFaint = { value: null as Texture | null }
  const composite = new Mesh(
    plane,
    new ShaderMaterial({
      ...settings,
      defines: floating ? {} : { BYTE_TRAIN: 1 },
      uniforms: {
        accumulated,
        detectorScale,
        refined,
        hasMeteor,
        trainMap,
        trainFaint,
        trainFactor,
        faintGain,
        resolution: { value: resolution },
      },
      vertexShader: panoramaVertex,
      fragmentShader: response + lightFragment,
    }),
  )
  composite.frustumCulled = false
  composite.visible = false
  if (floating) {
    batch.add(points, sweeps)
    scene.add(composite)
  } else scene.add(points, sweeps, composite)

  // A different point-spread function needs its own uniforms, but still
  // contributes to the same linear target. Reuse slots across seeks.
  function extraBatch(refined: boolean) {
    const original = refined ? sweeps : points
    const material = original.material.clone()
    const width = new Vector3()
    const shares = new Vector3()
    const bound = { value: 0 }
    const area = { value: 1 }
    material.uniforms = {
      ...original.material.uniforms,
      sigma: { value: width },
      weight: { value: shares },
      radius: bound,
      detectorScale: area,
    }
    const drawable = refined
      ? new Mesh(new InstancedBufferGeometry(), material)
      : new Points(new BufferGeometry(), material)
    drawable.frustumCulled = false
    ;(floating ? batch : scene).add(drawable)
    return {
      refined,
      drawable,
      width,
      shares,
      bound,
      area,
      fill: lightBuffer(drawable),
      dispose() {
        drawable.removeFromParent()
        drawable.geometry.dispose()
        material.dispose()
      },
    }
  }
  const extra: ReturnType<typeof extraBatch>[] = []
  function update(
    camera: PerspectiveCamera,
    frame: FlightFrame | undefined,
    extinction: number,
    train?: TrainSample | null,
  ) {
    composite.visible = points.visible = sweeps.visible = false
    for (const slot of extra) slot.drawable.visible = false
    const live = frame && (frame.flights.length || frame.selected)
    // A study can stay active in Flight or Recovery, even with no train
    // segments in view. Release its GPU storage only after dismissal.
    if (!train && (trains.target.width > 1 || trains.target.height > 1)) trains.target.setSize(1, 1)
    const lens = frame?.appearance
    const hasTrain = !!train && trains.prepare(camera, train, lens, frame?.enhanced ?? false)
    trainFactor.value = 0
    trainMap.value = hasTrain ? trains.target.texture : null
    trainFaint.value = hasTrain ? (trains.target.textures[1] ?? null) : null
    if (!live && !hasTrain) return
    refined.value = lens?.optics === 'refined' || !frame
    detectorScale.value = 1
    hasMeteor.value = false
    const individual: FlightFrame[] = []
    if (frame?.eventOptics && lens && frame.flights.some((f) => f.entry.draws)) {
      const current = frame
      const flights = current.flights.filter((f) => {
        if (!f.entry.draws || f.entry.id === current.selected?.entry.id) return true
        const look = current.eventOptics?.(f.entry.id)
        if (!look) return true
        individual.push({
          ...current,
          flights: [f],
          selected: null,
          appearance: { ...lens, ...look },
        })
        return false
      })
      frame = { ...frame, flights }
    }
    if (frame && live && lens?.optics === 'refined') {
      // Use the renderer's actual, capped DPR for CSS pixel widths. Keep
      // detector area compensation outside the linear energy accumulation.
      const dpr = renderer.getPixelRatio()
      const profile = opticalProfile(lens, dpr)
      detectorScale.value = dpr * dpr * referenceArea
      sigma.value.fromArray(profile.sigma)
      weight.value.fromArray(profile.weight)
      radius.value = profile.radius
      hasMeteor.value = refinedBuffer(
        frame,
        extinction,
        clipMask(camera, resolution, profile.radius),
      )
    } else if (frame && live) hasMeteor.value = referenceBuffer(frame, extinction)
    for (const [i, event] of individual.entries()) {
      const look = event.appearance!
      const swept = look.optics === 'refined'
      if (extra[i]?.refined !== swept) {
        extra[i]?.dispose()
        extra[i] = extraBatch(swept)
      }
      const slot = extra[i]!
      const dpr = renderer.getPixelRatio()
      if (swept) {
        const profile = opticalProfile(look, dpr)
        slot.width.fromArray(profile.sigma)
        slot.shares.fromArray(profile.weight)
        slot.bound.value = profile.radius
        slot.area.value = dpr * dpr * referenceArea
      }
      // The composite multiplies the whole target by the sky detector area.
      const scale = floating ? slot.area.value / detectorScale.value : 1
      if (
        slot.fill(
          event,
          extinction,
          swept ? clipMask(camera, resolution, slot.bound.value) : undefined,
          scale,
        )
      )
        hasMeteor.value = true
    }
    // On the 8-bit path the head and prompt wake draw directly as before.
    hasMeteor.value = hasMeteor.value && floating
    accumulated.value = hasMeteor.value ? target.texture : null
    if (hasMeteor.value || hasTrain) {
      // WebGLRenderer normally clears opaque alpha to one. Reset all
      // four sums to zero for this pass only, even for a paused redraw.
      renderer.getClearColor(clearColor)
      const alpha = renderer.getClearAlpha()
      try {
        renderer.setClearColor(0, 0)
        if (hasMeteor.value) {
          target.setSize(resolution.x, resolution.y)
          bindTarget(renderer, target)
          renderer.render(batch, camera)
        }
        if (hasTrain) trainFactor.value = trains.render(camera)
      } finally {
        renderer.setRenderTarget(null)
        renderer.setClearColor(clearColor, alpha)
      }
      composite.visible = true
    }
  }
  return {
    update,
    // A cloud-aware batch temporarily owns the shutter. Release the
    // full-size offscreen targets instead of retaining two sets.
    park() {
      composite.visible = points.visible = sweeps.visible = false
      for (const slot of extra) slot.drawable.visible = false
      target.setSize(1, 1)
      trains.target.setSize(1, 1)
    },
    dispose() {
      for (const slot of extra) slot.dispose()
      points.geometry.dispose()
      points.material.dispose()
      sweeps.geometry.dispose()
      sweeps.material.dispose()
      composite.material.dispose()
      trains.dispose()
      target.dispose()
    },
  }
}
