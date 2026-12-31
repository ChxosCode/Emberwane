import { it, expect } from 'vitest'
import { terrainFromAlpha } from '../../../src/landscapes/obstruction'
import { maskFixture } from '../../../src/landscapes/maskFixture'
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
  }
})
