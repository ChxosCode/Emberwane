import {
  BufferAttribute,
  PerspectiveCamera,
  Points,
  Vector3,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from 'three'
import { expect, it } from 'vitest'
import { DEG, horizontalToEnu } from '../astronomy/frames'
import { observeAt } from '../astronomy/observation'
import { planetsAt } from '../astronomy/planets'
import { createIllumination } from './illumination'
import { createSky } from './sky'

const epochUtcMs = Date.parse('2026-07-14T00:00:00Z')
const chile = { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 }
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const viewport = new PerspectiveCamera(2, 1)
const setup = () => {
  const lighting = createIllumination()
  const sky = createSky([], lighting.uniforms)
  const target = new WebGLRenderTarget(800, 800)
  function dispose() {
    sky.dispose()
    lighting.dispose()
    target.dispose()
  }
  return { lighting, sky, target, dispose }
}

it('tracks fractional UTC across midnight, rewind, site changes and a large seek', () => {
  const { sky, dispose } = setup()
  const { geometry, material } = sky.planets
  expect(geometry.hasAttribute('response')).toBe(false)
  const position = geometry.getAttribute('position')
  if (!(position instanceof BufferAttribute)) throw new Error('Missing position buffer')
  expect(position.count).toBe(5)
  for (const site of [chile, chicago, chile]) {
    const observation = { site, epochUtcMs }
    for (const t of [-0.875, -0.125, 0, 0.75, 124050.321, 0.75, -0.125]) {
      sky.setOrientation(observeAt(observation, Math.floor(t)))
      const update = () => sky.sample(epochUtcMs + t * 1000, 1, false, true, 92000, true, true)
      update()
      const rotation = material.uniforms.celestialToWorld!.value
      planetsAt(observeAt(observation, t)).forEach((p, i) => {
        const { x, y, z } = horizontalToEnu(p)
        const local = new Vector3(
          position.getX(i),
          position.getY(i),
          position.getZ(i),
        ).applyMatrix3(rotation)
        expect(local.distanceTo(new Vector3(x, z, -y)) * 92000).toBeLessThan(0.01)
        expect(geometry.getAttribute('photometry').getX(i)).toBeCloseTo(p.magnitude, 5)
        expect(geometry.getAttribute('angularDiameter').getX(i)).toBeCloseTo(p.diameterDeg * DEG, 9)
      })
      const version = position.version
      update()
      expect(position.version).toBe(version)
    }
  }
  dispose()
})

it('routes planets through exactly one layer during a flash and Recovery while leaving HIP margins alone', () => {
  const { lighting, sky, target, dispose } = setup()
  let planetPasses = 0
  const renderer = {
    properties: { has: () => true },
    setRenderTarget() {},
    render(scene: Scene) {
      for (const p of scene.children)
        if (p instanceof Points && p.geometry === sky.planets.geometry && p.visible) planetPasses++
    },
  } as unknown as WebGLRenderer
  sky.setOrientation(observeAt({ site: chile, epochUtcMs }, 0))
  const sample = (show: boolean) => sky.sample(epochUtcMs, 1, false, true, 600, true, show)
  sample(true)
  sky.render(renderer, viewport, target)
  expect(sky.planets.visible).toBe(true)
  expect(planetPasses).toBe(0)
  lighting.uniforms.flashScale.value = 1
  sky.render(renderer, viewport, target)
  expect(sky.planets.visible).toBe(false)
  expect(planetPasses).toBe(1)
  const empty = new Float32Array(0)
  const preview = { margins: empty, baselineMargins: empty, diagnostic: true, deficitMag: 2 }
  sky.render(renderer, viewport, target, preview)
  expect(planetPasses).toBe(2)
  expect(sky.planets.material.uniforms.planetDeficit!.value).toBe(6)
  expect(sky.points.geometry.getAttribute('response').count).toBe(0)
  sample(false)
  sky.render(renderer, viewport, target, preview)
  expect(planetPasses).toBe(2)
  lighting.uniforms.flashScale.value = 0
  sky.render(renderer, viewport, target)
  expect(sky.planets.visible).toBe(false)
  expect(sky.planets.material.uniforms.planetDeficit!.value).toBe(0)
  sky.setOrientation(null)
  sample(true)
  sky.render(renderer, viewport, target)
  expect(sky.planets.visible).toBe(false)
  expect(planetPasses).toBe(2)
  dispose()
})
