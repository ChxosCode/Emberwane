import { describe, expect, test } from 'vitest'
import { dot } from '../../../src/astronomy/vector'
import { ids, plate, sightline } from './geometry'
import { references } from './reference'

describe('Comet plate registration', () => {
  test.each(ids)('%s · apparent sky, atmosphere and anti-solar direction', (id) => {
    const view = plate(id, 32)
    const { azError, altError, elongationError, sunAxisError } = view.checks
    expect(azError).toBeLessThan(0.001)
    expect(altError).toBeLessThan(0.001)
    expect(elongationError).toBeLessThan(0.004)
    expect(sunAxisError).toBeLessThan(0.03)
    expect(view.sun.altitudeDeg).toBeLessThan(0)
    expect(view.center.u).toBeGreaterThan(0)
    expect(view.center.v).toBeGreaterThan(0)
    expect(view.center.u).toBeLessThan(1)
    expect(view.center.v).toBeLessThan(1)
  })

  test('the same reference axes and direction survive a change of field', () => {
    for (const id of ['N4', 'H1', 'M2'] as const) {
      const full = plate(id, 72)
      for (const fov of [32, 12] as const) {
        const close = plate(id, fov)
        expect(close.head).toEqual(full.head)
        expect(close.away).toBe(full.away)
        expect(dot(close.camera.axis, close.camera.up)).toBeCloseTo(0, 10)
        expect(dot(close.camera.axis, close.camera.right)).toBeCloseTo(0, 10)
        expect(close.tangent).toBeLessThan(full.tangent)
      }
    }
  })

  test('Paranal crosses the geometric horizon in one locked frame', () => {
    const first = sightline(plate('M3', 32))
    const last = sightline(plate('M4', 32))
    expect(first.camera).toEqual(last.camera)
    expect(first.comet.site).toEqual(last.comet.site)
    expect(Date.parse(last.comet.utc) - Date.parse(first.comet.utc)).toBe(1800000)
    expect(first.comet.alt).toBeCloseTo(3.8, 2)
    expect(last.comet.alt).toBeCloseTo(-1.63, 2)
    expect(last.head.axis.z).toBeLessThan(0)
    expect(last.cameraAlt).toBeGreaterThan(0)
    expect(last.center.v).toBeGreaterThan(first.center.v)
  })

  test('the Duluth follow-up compares two evenings at the same UTC and pointing', () => {
    expect(Date.parse(references.N4.utc) - Date.parse(references.N2.utc)).toBe(2 * 86400000)
    const earlier = plate('N2', 32)
    const later = plate('N4', 32)
    expect(later.camera).toEqual(earlier.camera)
    expect(later.center.u).toBeLessThan(earlier.center.u)
    expect(later.center.v).toBeLessThan(earlier.center.v)
    expect(plate('N3', 32).sun.altitudeDeg).toBeGreaterThan(later.sun.altitudeDeg)
  })
})
