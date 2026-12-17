import { expect, it } from 'vitest'
import { horizontalToEnu } from './frames'
import { lunarAt } from './lunar'
import { observeAt } from './observation'
import { dot, magnitude } from './vector'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }

// JPL Horizons DE441, Moon, Chicago, airless, quantities 4,10,13,20,24.
// Reference query and tolerances in docs/optics.md.
it.each([
  [2024, 265.062316199, 46.139695422, 98.26105, 1975.846, 362746.77508, 15.1499],
  [2025, 103.382788752, -2.031770623, 26.34675, 1781.079, 402413.99148, 118.2307],
  [2026, 311.19100463, -55.170010359, 22.83224, 1758.376, 407609.62173, 122.9156],
])(
  'matches the topocentric JPL Moon in %i',
  (year, az, alt, percent, diameter, distance, phase) => {
    const sky = observeAt({ epochUtcMs: Date.UTC(year, 11, 14, 8), site }, 0)
    const moon = lunarAt(sky)
    expect(Math.abs(moon.azimuthDeg - az)).toBeLessThan(0.003)
    expect(Math.abs(moon.altitudeDeg - alt)).toBeLessThan(0.003)
    expect(Math.abs(100 * moon.fraction - percent)).toBeLessThan(0.02)
    expect(Math.abs(3600 * moon.diameterDeg - diameter)).toBeLessThan(0.5)
    expect(Math.abs(moon.distanceKm - distance)).toBeLessThan(100)
    expect(Math.abs(moon.phaseDeg - phase)).toBeLessThan(0.02)
    expect(magnitude(moon.sunDirectionEnu)).toBeCloseTo(1, 12)
    expect(dot(moon.sunDirectionEnu, horizontalToEnu(sky.sun))).toBeGreaterThan(0.99999)
  },
)

it('recovers the same phase and orientation on seek', () => {
  const epochUtcMs = Date.UTC(2024, 11, 14, 8)
  const original = observeAt({ epochUtcMs, site }, 0)
  const moon = lunarAt(original)
  const opposite = lunarAt(observeAt({ epochUtcMs, site: { ...site, longitudeDeg: 92.3702 } }, 0))
  expect(opposite.distanceKm).toBeGreaterThan(moon.distanceKm)
  expect(lunarAt(observeAt({ epochUtcMs: epochUtcMs - 3600_000, site }, 3600))).toEqual(moon)
})
