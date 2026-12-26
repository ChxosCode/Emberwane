import { it, expect } from 'vitest'
import { directScenes, directFixture } from './directFixtures'
import { examples } from '../../../src/observer/examples'
import { createCloudOptics } from '../../../src/simulation/clouds/direct'
import { defaultStructure } from '../../../src/simulation/clouds/morphology'
import { weather } from '../../../src/simulation/clouds/weather'
import { airProfile } from '../../../src/simulation/optics/profile'
import { integrateFrame, type FlightExposure } from '../../../src/simulation/flights/exposure'
import { defaultAppearance } from '../../../src/simulation/appearance'
import { flightObserver } from '../../../src/simulation/flights/observer'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { passingWindow } from './morphology'
import { moonlitKey } from './measurements'
import { createDisplayBeam } from './displayBeam'
import { createIllumination } from '../../../src/renderer/illumination'
import { flightLayer } from '../../../src/renderer/flights'
import { PerspectiveCamera, PlaneGeometry, Vector2, Scene, Color, type WebGLRenderer } from 'three'

const [head, train] = directScenes
const site = examples.erosion.observation.site,
  air = airProfile(0.2, site.elevationM)
const morphology = {
  version: 1 as const,
  generator: 'specialized' as const,
  low: defaultStructure(),
  high: defaultStructure(),
}
function sky(s: (typeof directScenes)[number]) {
  const at = s.startUtcMs + s.peakMs
  const base = weather(s.pattern, s.seed, s.startUtcMs, air)
  return { at, ...createCloudOptics({ ...s.arrange(base, at), morphology }) }
}
function flux(frame: FlightExposure) {
  let sum = 0
  integrateFrame(frame, (_, h, w) => (sum += h + w), 0.2)
  return sum
}
it('isolates a luminous remnant and the trailing groups across two openings', () => {
  const { at, beam } = sky(head)
  const f = directFixture('CL37', at, beam)!.frame!
  const bands = f
    .selected!.sample(at)!
    .components!.map((c) => beam(f.observer.direction(c.position).enu, at))
  expect(bands).toHaveLength(6)
  expect(bands.filter((x) => x === 1)).toHaveLength(5)
  expect(Math.min(...bands)).toBeLessThan(0.002)
  const through = flux(f)
  const blocked = directFixture('CL37', at, () => 0)!.frame!
  expect(flux(blocked)).toBe(0)
  expect(flux({ ...f, blocked: () => true })).toBe(0)
  expect(through).toBeGreaterThan(0)
  expect(through).toBeLessThan(0.25 * flux({ ...f, directBeam: undefined }))
  expect(flux(directFixture('CL37', at + 45, beam)!.frame!)).toBeGreaterThan(through)
  expect(flux(directFixture('CL37', at, beam)!.frame!)).toBe(through)
  expect(directFixture('CL22', at, beam)).toBeNull()
})
it('receives a changing fraction of the same physically drifting train', () => {
  const { at, beam } = sky(train)
  const clear = directFixture('CL38', at)!.train!
  const partial = directFixture('CL38', at, beam)!.train!
  const hidden = directFixture('CL38', at, () => 0)!.train!
  expect(hidden.flux).toBe(0)
  expect(hidden.segments).toHaveLength(0)
  expect(hidden.intrinsic).toBe(clear.intrinsic)
  expect(hidden.activeMg).toEqual(clear.activeMg)
  expect(partial.intrinsic).toBe(clear.intrinsic)
  expect(partial.activeMg).toEqual(clear.activeMg)
  expect(partial.flux / clear.flux).toBeCloseTo(0.5487, 4)
  expect(partial.centroid).not.toEqual(clear.centroid)
  const later = at + 60000
  expect(
    directFixture('CL38', later, beam)!.train!.flux / directFixture('CL38', later)!.train!.flux,
  ).toBeLessThan(0.002)
  expect(directFixture('CL38', at, beam)!.train!.flux).toBe(partial.flux)
})

const {
  seed,
  observation: { epochUtcMs },
  target,
} = examples.moonlit
const flight = createFlightQuery(site, seed)(moonlitKey - 180, moonlitKey).find(
  (f) => f.entry.id === target.id,
)!
const frame = {
  flights: [flight],
  observer: flightObserver(site),
  utcMs: moonlitKey,
  appearance: defaultAppearance,
  enhanced: false,
}
it('keeps CL06 and CL22 close to the denser trace over the head and wake', () => {
  const broken = weather('broken', 126, epochUtcMs, air)
  const gap = passingWindow(weather('overcast', 126, epochUtcMs, air), moonlitKey)
  for (const field of [broken, gap]) {
    const model = { ...field, morphology }
    const display = createDisplayBeam(model)
    const exact = createCloudOptics(model)
    for (const utcMs of [moonlitKey - 77.6763, moonlitKey, moonlitKey + 12.125]) {
      const expected = flux({ ...frame, utcMs, directBeam: exact.beam })
      const actual = flux({ ...frame, utcMs, directBeam: display })
      expect(Math.abs(actual / expected - 1)).toBeLessThan(0.01)
      expect(flux({ ...frame, utcMs, directBeam: display })).toBe(actual)
    }
  }
})
it('checks both sample time and finite physical coordinates even after cache eviction', () => {
  const field = { ...weather('overcast', 126, epochUtcMs, air), morphology }
  const display = createDisplayBeam(field)
  const high = { x: 0, y: 0, z: 100 }
  const baseline = display(high, moonlitKey)
  const edited = createDisplayBeam({ ...field, low: { ...field.low, depth: 0 } })
  expect(edited(high, moonlitKey)).toBe(1)
  expect(display(high, moonlitKey)).toBe(baseline)
  expect(baseline).toBeLessThan(0.1)
  const reference = createCloudOptics(field, 32)
  for (const delta of [0, 0.125, 1024, 0]) {
    for (const z of [100, 0.1, 100]) {
      const point = { x: 0, y: 0, z },
        at = moonlitKey + delta
      expect(display(point, at)).toBe(reference.beam(point, at))
    }
  }
})
it('skips only complete histories outside the camera and preserves their return', () => {
  const camera = new PerspectiveCamera(42, 1.6)
  const renderer = {
    extensions: { has: () => true },
    getPixelRatio: () => 1,
    getClearColor: () => new Color(0),
    getClearAlpha: () => 1,
    setClearColor() {},
    properties: { has: () => true },
    setRenderTarget() {},
    render() {},
  } as unknown as WebGLRenderer
  const plane = new PlaneGeometry()
  const illumination = createIllumination()
  const layer = flightLayer(
    renderer,
    new Scene(),
    plane,
    new Vector2(1280, 800),
    { value: 1 },
    illumination.uniforms,
  )
  let calls = 0
  const count = () => {
    calls++
    return 1
  }
  function render(azimuth: number) {
    calls = 0
    camera.rotation.set((40 * Math.PI) / 180, (-azimuth * Math.PI) / 180, 0, 'YXZ')
    layer.update(camera, { ...frame, directBeam: count }, 0.2)
    return calls
  }
  const visible = render(261)
  expect(visible).toBeGreaterThan(0)
  expect(render(81)).toBe(0)
  expect(render(261)).toBe(visible)
  layer.dispose()
  plane.dispose()
  illumination.dispose()
})

it('reports source fractions independently of camera gain and handles inactive times', async () => {
  const { fixtureReading } = await import('./directFixtures')
  for (const [id, s] of [
    ['CL37', head],
    ['CL38', train],
  ] as const) {
    const t = s.startUtcMs + s.peakMs
    const w = { ...s.arrange(weather(s.pattern, s.seed, s.startUtcMs, air), t), morphology }
    const r = fixtureReading(id, t, w, 0.2)!
    if (id === 'CL38') expect(r.fraction).toBeCloseTo(0.5487, 4)
    else {
      expect(r.count).toBe(6)
      expect(r.range?.[0]).toBeLessThan(0.002)
      expect(r.range?.[1]).toBe(1)
    }
    expect(fixtureReading(id, s.startUtcMs, w, 0.2)?.fraction).toBeNull()
    expect(fixtureReading(id, t, w, 0.2, () => true)?.fraction).toBeNull()
  }
})
