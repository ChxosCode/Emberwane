import {
  Color,
  HalfFloatType,
  type InstancedBufferGeometry,
  type Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  type ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { describe, expect, it } from 'vitest'
import { horizontalToEnu } from '../astronomy/frames'
import { defaultAppearance } from '../simulation/appearance'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { compileComposition, compositionProfiles } from '../simulation/composition'
import { flightObserver } from '../simulation/flights/observer'
import { numericalSolution, solveTrace } from '../simulation/solutions'
import { compileTrain, defaultTrain, sampleTrain, type TrainSegment } from '../simulation/trains'
import { flightLayer } from './flights'
import { createIllumination } from './illumination'
import { trainProjection } from './trains'

const north = { x: 0, y: 100, z: 0 }
const segment: TrainSegment = {
  branchId: 'a',
  heightKm: 90,
  core: true,
  originalStartEnu: north,
  originalEndEnu: north,
  startEnu: north,
  endEnu: north,
  sigmaM: 100,
  flux: 1,
  color: [1, 1, 1],
}
const resolution = new Vector2(1280, 900)

describe('Train projection', () => {
  it('respects inspector offsets and preserves resolved surface brightness through zoom', () => {
    const camera = new PerspectiveCamera(30)
    camera.setViewOffset(1280, 541, 0, -58, 1280, 900)
    const p = trainProjection(camera, resolution, 1)(segment)!
    const expected = (0.001 * 541) / (2 * Math.tan(Math.PI / 12))
    expect(p.x0).toBe(0)
    expect(p.y0).toBeCloseTo(450 - 58 - 541 / 2)
    expect(p.along).toBeCloseTo(expected ** 2, 8)
    expect(p.across).toBeCloseTo(p.along, 8)
    camera.zoom = 2
    camera.updateProjectionMatrix()
    const q = trainProjection(camera, resolution, 1)(segment)!
    expect(q.along).toBeCloseTo(4 * p.along, 8)
    expect(q.areaScale / q.along).toBeCloseTo(p.areaScale / p.along, 8)
    const wider = trainProjection(camera, resolution, 1)({ ...segment, sigmaM: 200 })!
    expect(wider.areaScale / wider.along).toBeCloseTo(q.areaScale / q.along / 4, 8)
  })

  it('matches the 3D projection Jacobian off axis, including correlations and position angle', () => {
    const camera = new PerspectiveCamera(65, resolution.x / resolution.y)
    camera.lookAt(0.5, 0.8, -1)
    const a = { x: 90, y: 100, z: 50 },
      b = { x: 90.02, y: 99.96, z: 50.08 }
    const p = trainProjection(camera, resolution, 1)({ ...segment, startEnu: a, endEnu: b })!
    function project(point: Vector3) {
      const q = point.clone().project(camera)
      return new Vector2(q.x, q.y).multiply(resolution).multiplyScalar(0.5)
    }
    const center = new Vector3((a.x + b.x) / 2, (a.z + b.z) / 2, -(a.y + b.y) / 2)
    const axis = new Vector2(p.x1 - p.x0, p.y1 - p.y0).normalize()
    const normal = new Vector2(-axis.y, axis.x)
    let along = 0,
      across = 0,
      cross = 0
    for (const index of [0, 1, 2]) {
      const delta = new Vector3().setComponent(index, 0.001)
      const span = project(center.clone().add(delta)).sub(project(center.clone().sub(delta)))
      const x = axis.dot(span) * 50,
        y = normal.dot(span) * 50
      along += x * x
      across += y * y
      cross += x * y
    }
    expect(p.along).toBeCloseTo(along, 8)
    expect(p.across).toBeCloseTo(across, 8)
    expect(p.cross).toBeCloseTo(cross, 8)
    expect(Math.abs(p.cross)).toBeGreaterThan(0.001)
  })

  it('culls rear and dark parcels while retaining broad wings at the edge', () => {
    const camera = new PerspectiveCamera(90, 1)
    const project = trainProjection(camera, new Vector2(1000, 1000), 1)
    const shifted = (x: number, y: number, sigmaM: number) => {
      const point = { x, y, z: 0 }
      return project({ ...segment, startEnu: point, endEnu: point, sigmaM })
    }
    expect(shifted(0, -100, 500)).toBeNull()
    expect(shifted(102, 100, 10)).toBeNull()
    expect(shifted(102, 100, 500)).not.toBeNull()
    expect(project({ ...segment, flux: 0 })).toBeNull()
  })
})

describe('Train and flight composite', () => {
  it.each([true, false])(
    'renders long after the head is gone, then clears on dismissal (float %s)',
    (floating) => {
      const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
      const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
      const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
      const observer = flightObserver(site)
      const flight = numericalSolution(solveTrace(entry, 'thermal'))
      const record = compileTrain(compileComposition(flight, compositionProfiles.ci))
      const utcMs = start + 100_000
      const sample = sampleTrain(record, utcMs, defaultTrain, observer, 0.2)
      const frame = { utcMs, observer, flights: [], enhanced: false, appearance: defaultAppearance }
      const camera = new PerspectiveCamera(30, resolution.x / resolution.y)
      const d = horizontalToEnu(sample.centroid!)
      const aim = new Vector3(d.x, d.z, -d.y)
      camera.lookAt(aim)
      let alpha = 1
      let target: WebGLRenderTarget | null = null
      const renders: Scene[] = []
      const renderer = {
        extensions: { has: () => floating },
        getPixelRatio: () => 1,
        getClearColor: (out: Color) => out.set(0),
        getClearAlpha: () => alpha,
        setClearColor(_: unknown, a: number) {
          alpha = a
        },
        properties: { has: () => true },
        setRenderTarget(value: WebGLRenderTarget | null) {
          target = value
        },
        render(s: Scene) {
          expect(target?.texture.type).toBe(floating ? HalfFloatType : UnsignedByteType)
          expect(alpha).toBe(0)
          renders.push(s)
        },
      } as unknown as WebGLRenderer
      const illumination = createIllumination()
      const scene = new Scene()
      const plane = new PlaneGeometry()
      const layer = flightLayer(
        renderer,
        scene,
        plane,
        resolution,
        { value: 1 },
        illumination.uniforms,
      )
      const composite = scene.children.at(-1) as Mesh<PlaneGeometry, ShaderMaterial>
      const uniforms = composite.material.uniforms
      layer.update(camera, frame, 0.2, sample)
      expect(renders).toHaveLength(1)
      expect(alpha).toBe(1)
      expect(target).toBeNull()
      expect(composite.visible).toBe(true)
      expect(uniforms.hasMeteor!.value).toBe(false)
      expect(uniforms.trainMap!.value.image.width).toBe(resolution.x)
      const mesh = renders[0]!.children[0] as Mesh<InstancedBufferGeometry, ShaderMaterial>
      const weights = mesh.material.uniforms.weight!.value as Vector3
      expect(weights.z).toBe(0.035)
      expect(mesh.geometry.instanceCount).toBeGreaterThan(10)
      const light = mesh.geometry.getAttribute('radiance')
      const intensity = light.getW(0)
      expect(intensity).toBeGreaterThan(0)
      expect(light.getY(0) / intensity).toBeCloseTo(sample.segments[0]!.color[1], 5)
      expect(mesh.material.uniforms.storeScale!.value * uniforms.trainFactor!.value).toBeCloseTo(1)
      layer.update(camera, { ...frame, enhanced: true }, 0.2, sample)
      expect(light.getW(0) / intensity).toBeCloseTo(40, 4)
      camera.fov = 2
      camera.updateProjectionMatrix()
      layer.update(camera, undefined, 0.2, sample)
      const trainImage = uniforms.trainMap!.value.image
      const faintImage = uniforms.trainFaint!.value?.image
      const width = trainImage.width
      expect(width).toBeLessThan(resolution.x)
      expect(width).toBeGreaterThan(1)
      camera.lookAt(aim.clone().negate())
      layer.update(camera, frame, 0.2, sample)
      expect(composite.visible).toBe(false)
      // Panning away or scrubbing before deposition keeps storage for reuse.
      expect(trainImage.width).toBe(width)
      layer.update(camera, frame, 0.2, { ...sample, segments: [] })
      expect(trainImage.width).toBe(width)
      camera.lookAt(aim)
      layer.update(camera, frame, 0.2, null)
      expect(composite.visible).toBe(false)
      expect(trainImage.width).toBe(1)
      if (!floating) expect(faintImage.width).toBe(1)
      expect(uniforms.trainMap!.value).toBeNull()
      expect(uniforms.trainFaint!.value).toBeNull()
      expect(uniforms.trainFactor!.value).toBe(0)
      expect(renders).toHaveLength(3)
      // Rewind into luminous flight. Removing just the train must leave
      // the existing head path intact without sampling either train map.
      camera.fov = 30
      camera.updateProjectionMatrix()
      const peak = { ...frame, selected: flight, utcMs: flight.peakMs }
      const forming = sampleTrain(record, peak.utcMs, defaultTrain, observer, 0.2)
      layer.update(camera, peak, 0.2, forming)
      expect(weights.z).toBe(0.035)
      expect(composite.visible).toBe(true)
      expect(uniforms.hasMeteor!.value).toBe(floating)
      expect(uniforms.trainFactor!.value).toBeGreaterThan(0)
      expect(trainImage.width).toBeGreaterThan(1)
      expect(!!uniforms.trainFaint!.value).toBe(!floating)
      expect(renders).toHaveLength(floating ? 5 : 4)
      layer.update(camera, peak, 0.2)
      expect(composite.visible).toBe(floating)
      expect(uniforms.trainMap!.value).toBeNull()
      expect(uniforms.trainFaint!.value).toBeNull()
      expect(uniforms.trainFactor!.value).toBe(0)
      expect(renders).toHaveLength(floating ? 6 : 4)
      const edited = { ...defaultAppearance, trainGlare: 0 }
      layer.update(camera, { ...peak, appearance: edited }, 0.2, forming)
      expect(weights.z).toBe(0)
      layer.update(
        camera,
        { ...peak, appearance: { ...edited, optics: 'reference' } },
        0.2,
        forming,
      )
      expect(weights.z).toBe(0.035)
      layer.dispose()
      illumination.dispose()
      plane.dispose()
    },
  )
})
