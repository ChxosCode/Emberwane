import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { DEG, eciToEquatorial, horizontalToEnu, unrotate } from './frames'
import { observeAt } from './observation'
import { lunarAt } from './lunar'
import { lunarFrame } from './lunarOrientation'
import { dot, magnitude } from './vector'
import { celestialMotion } from '../renderer/celestialMotion'
import { createIllumination } from '../renderer/illumination'
import { environment } from '../simulation/visibility/environment'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chile = { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 }
const full = Date.UTC(2024, 11, 14, 8, 6)
const crescent = Date.UTC(2026, 11, 14, 0, 30)
const quarter = Date.UTC(2026, 11, 17)
const newMoon = Date.UTC(2026, 6, 14)

// JPL Horizons DE441 MOON_ME sub-observer and sub-solar longitudes (east)
// and latitudes. The six decimal places reflect the fixture, not our accuracy.
it.each([
  [chicago, full, 2.371855, -5.684025, 16.932967, -1.52299],
  [chicago, crescent, 354.888997, 1.357388, 121.43448, -1.3857],
  [chicago, quarter, 352.182581, -2.716138, 85.18299, -1.340067],
  [chicago, newMoon, 1.083709, -3.98406, 187.423597, 0.964759],
  [chile, full, 2.297416, -6.679405, 16.932969, -1.52299],
  [chile, crescent, 354.957785, 0.288309, 121.434479, -1.3857],
  [chile, quarter, 352.354047, -3.829748, 85.18299, -1.340067],
  [chile, newMoon, 0.945471, -4.913814, 187.423599, 0.964759],
] as const)(
  'registers the visible face and terminator with JPL at %j, UTC %i',
  (site, epochUtcMs, lon, lat, sunLon, sunLat) => {
    const sky = observeAt({ site, epochUtcMs }, 0)
    const frame = lunarFrame(sky)
    const moon = lunarAt(sky)
    const { x, y, z } = horizontalToEnu(moon)
    for (const [i, axis] of frame.entries()) {
      expect(magnitude(axis)).toBeCloseTo(1, 12)
      expect(dot(axis, frame[(i + 1) % 3]!)).toBeCloseTo(0, 12)
    }
    for (const [vector, longitude, latitude] of [
      [{ x: -x, y: -y, z: -z }, lon, lat],
      [moon.sunDirectionEnu, sunLon, sunLat],
    ] as const) {
      const p = eciToEquatorial(unrotate(vector, frame))
      expect(Math.abs(p.raDeg - longitude)).toBeLessThan(0.02)
      expect(Math.abs(p.decDeg - latitude)).toBeLessThan(0.02)
    }
  },
)

it('uses the same rotation in the shader at a midnight seek and on reverse replay', () => {
  const base = { site: chile, epochUtcMs: quarter - 1000 }
  const lighting = createIllumination()
  const motion = celestialMotion(lighting.uniforms)
  const at = (t: number) => {
    const first = observeAt(base, Math.floor(t))
    lighting.setEnvironment(environment(first))
    motion.reset(first)
    motion.sample(base.epochUtcMs + t * 1000, 92000)
    const frame = lunarFrame(observeAt(base, t))
    const face = lighting.uniforms.worldToLunar.value.clone()
    for (const [i, { x, y, z }] of frame.entries()) {
      const actual = new Vector3(x, z, -y).applyMatrix3(face)
      const axis = new Vector3().setComponent(i, 1)
      expect(actual.angleTo(axis) / DEG).toBeLessThan(0.00015)
    }
    return face
  }
  const original = at(0.789)
  at(1.001)
  at(1799.808)
  expect(at(0.789).equals(original)).toBe(true)
  lighting.dispose()
})
