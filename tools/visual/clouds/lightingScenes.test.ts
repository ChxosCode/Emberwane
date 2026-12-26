import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import {
  cloudFrame,
  cloudTransmission,
  densityAt,
  opticalDepth,
} from '../../../src/simulation/clouds/field'
import { altitude } from '../../../src/simulation/clouds/weather'
import { compareCrossing, rayAt } from './measurements'
import { stillViews } from './lightingSequence'
import { resolveField } from './morphology'
import { skyRay } from './weather'

let study: typeof import('./scenes')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=c53' })
  vi.resetModules()
  study = await import('./scenes')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function scene(id: string) {
  const shot = study.scenes.find((s) => s.id === id)!
  const weather = resolveField(study.initialSettings(shot), 'left')
  const sky = (seconds: number) =>
    observeAt({ epochUtcMs: shot.startUtcMs, site: study.site(shot) }, seconds)
  const frame = (seconds: number) => cloudFrame(weather, shot.startUtcMs + seconds * 1000)
  return { shot, weather, sky, frame }
}

it('adds eight study skies with a shared Specialized field and keeps weather out of scenarios', () => {
  expect(study.scenes).toHaveLength(30)
  for (const s of study.scenes.slice(22)) {
    expect(study.scenario(s).sky).not.toHaveProperty('weather')
    expect(study.initialSettings(s)).toMatchObject({
      left: 'specialized',
      split: true,
      axis: 'sampling',
    })
  }
})

it('places the Sun and Moon at moving cloud edges at the key instants', () => {
  for (const id of ['CL23', 'CL27']) {
    const { shot, sky, frame } = scene(id)
    const transmission = (seconds: number) => {
      const snapshot = sky(seconds)
      const source = id === 'CL23' ? snapshot.sun : lunarAt(snapshot)
      return cloudTransmission(frame(seconds), rayAt(source))
    }
    const edge = transmission(shot.peakMs / 1000)
    expect(transmission(0)).toBeGreaterThan(0.98)
    expect(edge).toBeGreaterThan(0.2)
    expect(edge).toBeLessThan(0.65)
    expect(transmission(id === 'CL23' ? 28 : 13)).toBeLessThan(0.05)
    if (id === 'CL27') expect(transmission(18)).toBeGreaterThan(0.98)
  }
})

it('retains the unrounded C.5.2 received peaks across all comparison pairs', () => {
  for (const [id, shift, magnitude] of [
    ['CL06', -3.25, 1.722767918843443],
    ['CL22', -78.15625, 2.103058560438755],
  ] as const) {
    const { shot, weather } = scene(id)
    const result = compareCrossing(weather)
    expect(result.clear!.magnitude).toBeCloseTo(1.71569518580742, 9)
    expect(result.cloudy!.magnitude).toBeCloseTo(magnitude, 9)
    expect(result.cloudy!.utc - result.clear!.utc).toBe(shift)
    const settings = study.initialSettings(shot)
    for (const lightingLeft of stillViews) {
      settings.lightingLeft = lightingLeft
      expect(resolveField(settings, 'left')).toEqual(weather)
    }
  }
})

it('looks through a real low clearing into high ice in CL26', () => {
  const { shot, frame, weather } = scene('CL26')
  const ray = skyRay(shot.view)
  const both = frame(shot.peakMs / 1000)
  const uncut = cloudFrame({ ...weather, regions: [] }, shot.startUtcMs + shot.peakMs)
  expect(opticalDepth(uncut.low, ray)).toBeGreaterThan(1)
  expect(opticalDepth(both.low, ray)).toBe(0)
  expect(opticalDepth(both.high, ray)).toBeGreaterThan(0.3)
})

it('isolates sunset from wind and evolution, and keeps CL29 moonless', () => {
  const sunset = scene('CL28')
  expect(sunset.sky(0).sun.altitudeDeg).toBeGreaterThan(0)
  expect(sunset.sky(1800).sun.altitudeDeg).toBeLessThan(-3)
  expect(sunset.frame(0)).toEqual(sunset.frame(1800))
  const night = scene('CL29').sky(8)
  expect(night.sun.altitudeDeg).toBeLessThan(-18)
  expect(lunarAt(night).altitudeDeg).toBeLessThan(0)
})

it('places cloud 2 in the light path of cloud 1 in CL30', () => {
  const { frame, sky } = scene('CL30')
  const both = frame(8).low
  const first = { ...both, regions: both.regions.slice(0, 1) }
  const ray = skyRay({ azimuth: 128, altitude: 24, fov: 46 })
  const sun = rayAt(sky(8).sun)
  // Start 4.35 km along the sightline to the left cloud and look toward the Sun.
  function sample(deck: typeof both, km: number) {
    const x = 4.35 * ray.x + km * sun.x
    const y = 4.35 * ray.y + km * sun.y
    const z = 4.35 * ray.z + km * sun.z
    const d = Math.hypot(x, y, z)
    const height = altitude(deck.radius, y / d, d)
    return densityAt(deck, x, z, (height - deck.layer.base) / deck.layer.thickness)
  }
  expect(sample(first, 0)).toBeGreaterThan(0.2)
  expect(sample(first, 1.1)).toBe(0)
  expect(sample(both, 1.1)).toBeGreaterThan(1)
})
