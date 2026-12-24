import { it, expect } from 'vitest'
import { airProfile } from '../../../src/simulation/optics/profile'
import { weather, placeRegion } from '../../../src/simulation/clouds/weather'
import { compareCrossing, measureCrossing, moonlitKey, rayAt, skyReading } from './measurements'

// Independent flat slab fixture from the original 0.1 ms Chicago sweep.
// The edge moves east at 10 m/s. Vertical depth rises to one over 120 m.
it('resolves the earlier received peak of the synthetic moving edge', () => {
  const edge = measureCrossing((ray, utc) => {
    const east = (1500 * ray.x) / ray.y
    const u = Math.max(0, Math.min(1, 0.5 - (east + 2159 - 0.01 * (utc - moonlitKey)) / 120))
    return Math.exp((-u * u * (3 - 2 * u)) / ray.y)
  })
  expect(edge.clear!.magnitude).toBeCloseTo(1.715695, 4)
  expect(edge.cloudy!.magnitude).toBeCloseTo(1.957408, 4)
  expect(Math.abs(edge.cloudy!.utc - edge.clear!.utc + 58.4)).toBeLessThan(1)
  expect(edge.clear!.fraction).toBeCloseTo(0.409, 2)
  expect(edge.cloudy!.fraction).toBeCloseTo(0.96, 2)
})
it('finds a window of light between two opaque ends and reports a blocked peak', () => {
  const narrow = measureCrossing((_, t) => (Math.abs(t - moonlitKey + 48) < 1 ? 1 : 0))
  expect(Math.abs(narrow.cloudy!.utc - moonlitKey + 48)).toBeLessThan(1)
  expect(measureCrossing(() => 0).cloudy).toBeNull()
})
it('checks the actual crossing against a finer sweep without changing emission', () => {
  const air = airProfile(0.2, 180)
  const w = weather('broken', 126, moonlitKey - 7991, air)
  const a = compareCrossing(w),
    b = compareCrossing(w, null, 0.2, 640)
  expect(a.clear).toEqual(expect.objectContaining({ magnitude: expect.closeTo(1.715695, 4) }))
  expect(a.emittedMs).toBe(b.emittedMs)
  expect(a.cloudy).not.toBeNull()
  expect(a.cloudy!.magnitude).toBeCloseTo(b.cloudy!.magnitude, 1)
  expect(Math.abs(a.cloudy!.utc - b.cloudy!.utc)).toBeLessThan(2)
  const p = { altitudeDeg: 34, azimuthDeg: 256.15 }
  const one = placeRegion(
    weather('clear', 2, moonlitKey, air),
    'low',
    'cloud',
    rayAt(p),
    moonlitKey,
  )
  const sky = skyReading(one, moonlitKey, p, null)
  expect(sky.direct).toBeLessThan(0.1)
  expect(sky.coverage).toBeGreaterThan(0)
  expect(compareCrossing(one).cloudy!.magnitude).toBeGreaterThan(2)
})
