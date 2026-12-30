import {
  Color,
  CustomBlending,
  HalfFloatType,
  InstancedBufferGeometry,
  type Mesh,
  OneFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  Vector2,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { compileEmission, emissionProfiles } from '../simulation/emission'
import { createFlight, positionAt } from '../simulation/flights/model'
import { flightObserver } from '../simulation/flights/observer'
import { defaultAppearance, exposurePresets } from '../simulation/appearance'
import { opticalProfile, referenceArea } from '../simulation/appearance/optics'
import { integrateFrame } from '../simulation/flights/exposure'
import { flightLayer } from './flights'
import { createIllumination } from './illumination'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const flight = createFlight(entry)!
const frame = {
  flights: [flight],
  observer: flightObserver(site),
  enhanced: false,
  utcMs: flight.peakMs,
}
const emission = compileEmission({ ...emissionProfiles.depleted, lines: 1 })

describe('Meteor color batch', () => {
  it.each([true, false])(
    'grows the interval buffer, retains previous rays and switches optical profiles (float %s)',
    (floating) => {
      const scene = new Scene()
      const pixels = new Vector2(2560, 1800)
      const camera = new PerspectiveCamera(30)
      camera.setViewOffset(1280, 541, 0, -58, 1280, 900)
      const { enu } = frame.observer.direction(positionAt(flight, frame.utcMs))
      const aim = new Vector3(enu.x, enu.z, -enu.y)
      camera.lookAt(aim)
      let batch = scene
      let renders = 0
      const renderer = {
        extensions: { has: () => floating },
        getPixelRatio: () => 2,
        getClearColor: () => new Color(0),
        getClearAlpha: () => 1,
        setClearColor: () => {},
        properties: { has: () => true },
        setRenderTarget: () => {},
        render(value: Scene) {
          batch = value
          renders++
        },
      } as unknown as WebGLRenderer
      const illumination = createIllumination()
      const plane = new PlaneGeometry()
      const layer = flightLayer(
        renderer,
        scene,
        plane,
        pixels,
        { value: 1.25 },
        illumination.uniforms,
      )
      const exposure = { ...frame, emission, appearance: defaultAppearance }
      const expected: number[] = []
      integrateFrame(exposure, (_, h, w) => expected.push(h + w), 0.2)
      expect(expected.length).toBeGreaterThan(16)
      layer.update(camera, exposure, 0.2)
      const sweep = batch.children[1] as Mesh<InstancedBufferGeometry>
      const points = batch.children[0] as Points
      expect(sweep.geometry).toBeInstanceOf(InstancedBufferGeometry)
      expect(sweep.geometry.instanceCount).toBe(expected.length)
      expect(sweep.visible).toBe(true)
      expect(points.visible).toBe(false)
      const attributes = sweep.geometry.attributes
      for (let i = 0; i < expected.length; i++) {
        const energy = attributes.energy!
        expect(energy.getX(i) + energy.getY(i)).toBeCloseTo(expected[i]!, 7)
        expect(attributes.emission!.getX(i)).toBeLessThan(0)
        expect(attributes.emission!.getW(i)).toBe(1)
      }
      expect(attributes.startRay!.getZ(0)).not.toBe(attributes.endRay!.getZ(0))
      const optics = opticalProfile(defaultAppearance, 2)
      expect(sweep.material).toMatchObject({
        uniforms: { radius: { value: optics.radius }, detectorScale: { value: 4 * referenceArea } },
      })
      // A rear-facing camera submits no points or full-screen composite.
      camera.lookAt(aim.clone().negate())
      layer.update(camera, exposure, 0.2)
      expect(sweep.visible).toBe(false)
      expect(scene.children[0]!.visible).toBe(false)
      expect(renders).toBe(floating ? 1 : 0)
      camera.lookAt(aim)
      // The projected center misses the left image edge by five CSS pixels.
      // Optical wings must still be submitted, including at a view offset.
      camera.setViewOffset(1280, 541, 645, -58, 640, 900)
      const instant = {
        ...exposure,
        appearance: { ...defaultAppearance, exposure: exposurePresets.instant },
      }
      layer.update(camera, instant, 0.2)
      expect(sweep.visible).toBe(true)
      expect(sweep.geometry.instanceCount).toBe(1)
      expect(attributes.startRay!.getX(0)).toBe(attributes.endRay!.getX(0))
      expect(attributes.startRay!.getY(0)).toBe(attributes.endRay!.getY(0))
      expect(attributes.startRay!.getZ(0)).toBe(attributes.endRay!.getZ(0))
      layer.update(camera, frame, 0.2)
      expect(sweep.visible).toBe(false)
      expect(points.visible).toBe(true)
      layer.dispose()
      illumination.dispose()
      plane.dispose()
    },
  )
  // Inspect the actual Three materials, clear state and reusable buffers.
  // The browser suite covers GLSL compilation and resulting pixels.
  it.each([true, false])(
    'keeps signed RGB independent of intensity (floating target %s)',
    (floating) => {
      const scene = new Scene()
      const clear = new Color(0x203040)
      let alpha = 1
      let target: WebGLRenderTarget | null = null
      let batch = scene
      const renderer = {
        extensions: { has: () => floating },
        getClearColor: (out: Color) => out.copy(clear),
        getClearAlpha: () => alpha,
        setClearColor(value: Color | number, a: number) {
          clear.set(value)
          alpha = a
        },
        properties: { has: () => true },
        setRenderTarget(value: WebGLRenderTarget | null) {
          target = value
        },
        render(value: Scene) {
          expect(floating).toBe(true)
          expect(target?.texture.type).toBe(HalfFloatType)
          expect(clear.getHex()).toBe(0)
          expect(alpha).toBe(0)
          batch = value
        },
      } as unknown as WebGLRenderer
      const illumination = createIllumination()
      const camera = new PerspectiveCamera()
      const plane = new PlaneGeometry()
      const layer = flightLayer(
        renderer,
        scene,
        plane,
        new Vector2(80, 60),
        { value: 1 },
        illumination.uniforms,
      )
      layer.update(camera, { ...frame, emission }, 0.2)
      expect(target).toBeNull()
      expect(clear.getHex()).toBe(0x203040)
      expect(alpha).toBe(1)
      const points = batch.children[0] as Points
      expect(points.isPoints).toBe(true)
      expect(points.material).toMatchObject({
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneFactor,
        defines: floating ? {} : { DIRECT_LIGHT: 1 },
      })
      const tints = points.geometry.getAttribute('emission')
      const energy = points.geometry.getAttribute('energy')
      const brightness = energy.getZ(0)
      expect(brightness).toBeGreaterThan(0)
      expect(tints.getX(0)).toBeLessThan(0)
      expect(tints.getW(0)).toBe(1)
      layer.update(camera, frame, 0.2)
      expect(tints.getW(0)).toBe(0)
      expect(energy.getZ(0)).toBe(brightness)
      for (const displayGain of [2, 5, 12, 40]) {
        layer.update(camera, { ...frame, displayGain }, 0.2)
        expect(energy.getZ(0) / brightness).toBeCloseTo(displayGain, 4)
      }
      layer.update(camera, { ...frame, enhanced: true }, 0.2)
      expect(energy.getZ(0) / brightness).toBeCloseTo(40, 4)
      layer.update(camera, undefined, 0.2)
      expect(scene.children[0]!.visible).toBe(false)
      layer.dispose()
      illumination.dispose()
      plane.dispose()
    },
  )
})
