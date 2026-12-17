import { KM_PER_AU } from 'astronomy-engine'
import { expect, it } from 'vitest'
import { DEG, horizontalToEnu } from './frames'
import { observeAt } from './observation'
import { planetsAt } from './planets'
import { magnitude, subtract } from './vector'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chile = { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 }
const opening = '2026-12-14T08:01:20Z'
const moonlit = '2024-12-14T08:06:07.991Z'
const south = '2026-07-14T00:00:00Z'
const dawn = '2026-11-22T12:10:00Z'

// JPL Horizons observer tables, AIRLESS. Reproduction in docs/planets.md.
// Site, UTC, planet, az, alt, V, illuminated %, diameter (arcsec), phase (deg).
it.each([
  [chicago, opening, 'Mars', 115.739994342, 41.713629741, 0.192, 90.76836, 8.825181, 35.378],
  [chicago, opening, 'Jupiter', 124.21496341, 49.081644155, -2.286, 99.29793, 40.77796, 9.6154],
  [chicago, moonlit, 'Mars', 150.424250411, 67.752971754, -0.77, 95.34009, 12.88528, 24.9372],
  [chicago, moonlit, 'Jupiter', 254.788132406, 48.877688153, -2.803, 99.9841, 48.09316, 1.4392],
  [chile, south, 'Venus', 292.766834005, 15.480366747, -4.147, 63.92365, 17.69569, 73.835],
  [chile, south, 'Saturn', 130.239605368, -52.885627064, 0.718, 99.71455, 17.90661, 6.1259],
  [chicago, dawn, 'Mercury', 118.158402725, 10.574906496, -0.546, 65.46395, 6.481574, 71.9789],
  [chicago, dawn, 'Venus', 129.045829771, 23.665441522, -4.886, 20.33479, 44.85064, 126.3873],
  [
    chicago,
    '2026-12-14T00:30:00Z',
    'Saturn',
    171.332615938,
    48.621668133,
    0.666,
    99.74655,
    18.27375,
    5.7698,
  ],
  [
    chicago,
    '2026-12-14T13:15:00Z',
    'Mercury',
    128.822261843,
    7.112038197,
    -0.723,
    96.29435,
    4.844398,
    22.1918,
  ],
] as const)(
  'matches the airless Horizons observation from %j at %s for %s',
  (site, t, name, azimuthDeg, altitudeDeg, mag, pct, size, phase) => {
    const sky = observeAt({ site, epochUtcMs: Date.parse(t) }, 0)
    const planet = planetsAt(sky).find((p) => p.name === name)!
    const reference = horizontalToEnu({ azimuthDeg, altitudeDeg })
    const chord = magnitude(subtract(reference, horizontalToEnu(planet)))
    expect((2 * Math.asin(chord / 2) * 3600) / DEG).toBeLessThan(60)
    const tolerance = { Mercury: 0.1, Venus: 0.05, Mars: 0.1, Jupiter: 0.05, Saturn: 0.15 }
    expect(Math.abs(planet.magnitude - mag)).toBeLessThan(tolerance[name])
    expect(Math.abs(planet.phaseDeg - phase)).toBeLessThan(0.05)
    expect(Math.abs(planet.fraction * 100 - pct)).toBeLessThan(0.1)
    expect(Math.abs(planet.diameterDeg * 3600 - size)).toBeLessThan(0.02)
  },
)

it('uses observer parallax for directions, and recovers the same values after a seek', () => {
  const epochUtcMs = Date.parse(dawn)
  const local = planetsAt(observeAt({ site: chicago, epochUtcMs }, 0))
  const remote = planetsAt(observeAt({ site: chile, epochUtcMs }, 0))
  expect(local.map((p) => p.name)).toEqual(['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'])
  const venus = local[1]!
  expect(venus.distanceKm / KM_PER_AU).toBeCloseTo(0.372088, 3)
  expect(venus.heliocentricKm / KM_PER_AU).toBeGreaterThan(0.7)
  expect(venus.heliocentricKm / KM_PER_AU).toBeLessThan(0.74)
  expect(venus.raDeg).not.toBe(remote[1]!.raDeg)
  expect(venus.distanceKm).not.toBe(remote[1]!.distanceKm)
  expect(venus.magnitude).toBe(remote[1]!.magnitude)
  expect(planetsAt(observeAt({ site: chicago, epochUtcMs: epochUtcMs - 86400000 }, 86400))).toEqual(
    local,
  )
})
