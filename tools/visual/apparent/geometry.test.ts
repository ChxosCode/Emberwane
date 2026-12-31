import { it, expect } from 'vitest'
import { terrainFromAlpha } from '../../../src/landscapes/obstruction'
import { maskFixture } from '../../../src/landscapes/maskFixture'
import { separation } from '../../../src/observer/celestialGeometry'
import { band } from '../../../src/landscapes/projection'
import { defaults, pixelDensity, suggestProfile } from './calibration'
import { guardedScale, measure, sightlines, skylineDistance, treatment } from './geometry'
import { angularFactor, physicalDiameter, scaleFactor } from './scale'
import { scenes } from './scenes'

it('uses CSS screen dimensions for the diagonal and the canvas for projection, with a ruler override', () => {
  const settings = defaults(suggestProfile(390, 844))
  const rho = pixelDensity(settings, 390, 844)
  expect(settings.profile).toBe('phone')
  expect(rho).toBeCloseTo(6, 2)
  expect(pixelDensity(settings, 844, 390)).toBe(rho)
  expect(scaleFactor('adaptive', 72, 844, rho, 600)).toBeCloseTo(6.2, 2)
  expect(scaleFactor('adaptive', 72, 390, rho, 600)).toBe(8)
  settings.rulerPx = 100
  expect(pixelDensity(settings, 1440, 900)).toBe(5)
  expect(defaults(settings.profile).rulerPx).toBeNull()
  expect(() => pixelDensity({ ...settings, rulerPx: 0 }, 390, 844)).toThrow()
})

it('protects the limb at the horizon and from adjoining terrain across the panorama seam', () => {
  const alpha = new Uint8Array(360)
  alpha[0] = 255
  const mask = terrainFromAlpha(360, 1, alpha, band(-10, 10))
  expect(skylineDistance(mask, { altitudeDeg: 3, azimuthDeg: 179.5 })).toBeCloseTo(0.5, 2)
  expect(skylineDistance(mask, { altitudeDeg: 3, azimuthDeg: 180.5 })).toBeCloseTo(0, 4)
  expect(skylineDistance(mask, { altitudeDeg: 3, azimuthDeg: 160 })).toBe(3)
  expect(skylineDistance(null, { altitudeDeg: -3, azimuthDeg: 160 })).toBe(0)
})

it('returns continuously to true size before real contact without creating an earlier contact', () => {
  for (const requested of [1, 1.01, 3, 6, 8]) {
    let prior = 1
    for (let i = 0; i <= 400; i++) {
      const room = i / 100
      const result = guardedScale(0.52, requested, room)
      expect(result).toBeGreaterThanOrEqual(prior - 1e-10)
      expect(result - prior).toBeLessThan(0.036)
      expect(0.26 * angularFactor(0.52, result)).toBeLessThanOrEqual(Math.max(0.26, room))
      prior = result
    }
    expect(prior).toBe(requested)
  }
})

it('reports the apparent ellipse separately from the centered measurement and offscreen state', () => {
  const scene = scenes[0]!
  const { moon } = sightlines(scene.site, scene.openingUtcMs, null)
  const view = { azimuth: moon.azimuthDeg, altitude: moon.altitudeDeg, fov: 72 }
  const rho = pixelDensity(defaults('phone'), 390, 844)
  const { scale, limited } = treatment(moon, scaleFactor('adaptive', 72, 844, rho, 600))
  expect(limited).toBe(false)
  const size = measure(view, 390, 844, moon, scale)
  expect(size.centered / rho).toBeCloseTo(physicalDiameter(moon.diameterDeg, 600), 9)
  expect(size.major).toBeCloseTo(size.centered, 8)
  const offset = measure({ ...view, altitude: view.altitude + 30 }, 390, 844, moon, scale)
  expect(offset.visible).toBe(true)
  expect(offset.major).toBeGreaterThan(offset.minor)
  expect(offset.minor).toBeGreaterThan(size.centered)
  expect(measure({ ...view, azimuth: view.azimuth + 180 }, 390, 844, moon, scale).visible).toBe(
    false,
  )
})

it('uses actual size for every recorded skyline crossing', () => {
  for (const s of scenes) {
    if (s.contactUtcMs === undefined) continue
    const line = sightlines(s.site, s.contactUtcMs, maskFixture(s.landscapeId))[s.subject]
    expect(treatment(line, 8).scale).toBe(1)
    expect(treatment(line, 6, true).scale).toBe(1)
  }
})

it('fades Enhanced smoothly at either end and keeps more than half of a free gap', () => {
  const s = scenes[0]!
  const { moon } = sightlines(s.site, s.openingUtcMs, null)
  const radius = moon.diameterDeg / 2
  const gain = (gap: number) => treatment({ ...moon, clearance: radius + gap }, 6, true)
  expect(gain(-radius).scale).toBe(1)
  expect(gain(0).scale).toBe(1)
  expect(gain(0.001).scale - 1).toBeLessThan(0.00001)
  expect(6 - gain(12 * radius - 0.001).scale).toBeLessThan(0.00001)
  expect(gain(12 * radius).scale).toBeCloseTo(6, 10)
  for (let i = 1; i <= 128; i++) {
    const gap = (i * radius) / 8
    expect((gain(gap).angular - 1) * radius).toBeLessThan(gap / 2)
  }
})

it('does not reverse zoom in the transition, even with a constant requested screen width', () => {
  const s = scenes[0]!
  const { moon } = sightlines(s.site, s.openingUtcMs, null)
  for (const clearance of [0, 0.4, 1, 2, 3]) {
    let previous = 0
    for (const wanted of [6, 5, 4, 3, 2, 1]) {
      // With wanted proportional to tan(FOV/2), the visible width is proportional to scale/wanted.
      const width = treatment({ ...moon, clearance }, wanted, true).scale / wanted
      expect(width).toBeGreaterThan(previous)
      previous = width
    }
  }
})

it('keeps the crescent visibly separate from Venus', () => {
  const s = scenes.find((shot) => shot.id === 'crescent')!
  for (const utc of [s.startUtcMs, s.openingUtcMs, s.endUtcMs]) {
    const { moon } = sightlines(s.site, utc, null)
    expect(moon.limit).toBe('Venus')
    const result = treatment(moon, 6, true)
    const real = moon.diameterDeg / 2
    expect(result.scale).toBeGreaterThan(1)
    expect(moon.clearance - result.angular * real).toBeGreaterThan((moon.clearance - real) / 2)
  }
})

it('shares close-approach clearance between both disks and disables enlargement during overlap', () => {
  const site = scenes[0]!.site
  const start = Date.parse('2024-04-08T16:00:00Z')
  let sawOverlap = false
  let sawGap = false
  for (let minutes = 0; minutes <= 360; minutes += 10) {
    const { sun, moon } = sightlines(site, start + minutes * 60000, null)
    const a = treatment(sun, 6, true)
    const b = treatment(moon, 6, true)
    const distance = separation(sun, moon)
    const gap = distance - (sun.diameterDeg + moon.diameterDeg) / 2
    if (gap > 0) {
      const drawn = (a.angular * sun.diameterDeg + b.angular * moon.diameterDeg) / 2
      expect(distance - drawn).toBeGreaterThan(gap / 2)
      sawGap = true
    } else {
      expect([a.scale, b.scale]).toEqual([1, 1])
      sawOverlap = true
    }
  }
  expect(sawOverlap && sawGap).toBe(true)
})

it('keeps an accelerated crossing gradual in each skyline scene', () => {
  for (const s of scenes) {
    if (s.contactUtcMs === undefined) continue
    const terrain = maskFixture(s.landscapeId)
    let previous = 0,
      previousReference = 0
    let largest = 0,
      largestReference = 0
    // Sample one frame per simulated second, equivalent to 60× at 60 fps.
    for (let utc = s.startUtcMs; utc <= s.endUtcMs; utc += 1000) {
      const line = sightlines(s.site, utc, terrain)[s.subject]
      const result = treatment(line, 6, true)
      const reference = treatment(line, 6)
      if (previous) {
        largest = Math.max(largest, Math.abs(result.scale - previous))
        largestReference = Math.max(largestReference, Math.abs(reference.scale - previousReference))
      }
      previous = result.scale
      previousReference = reference.scale
    }
    expect(largest).toBeGreaterThan(0)
    expect(largest).toBeLessThan(0.009)
    expect(largest).toBeLessThan(largestReference * 0.75)
  }
})
