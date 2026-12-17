import { describe, expect, it } from 'vitest'
import { geodeticToEcef } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { createArrivals, entryRegion } from '../arrivals'
import { createFlight, magnitudeFromIntensity } from './model'
import { angularSpeedDegS, flightObserver, receivedIntensity } from './observer'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8)
const entry = createArrivals(837294).between(epoch, epoch + 10_000, entryRegion(chicago, 150))[0]!
const flight = createFlight(entry)!

describe('observer-relative flight', () => {
  it('uses 100 km as the photometric reference and applies inverse-square falloff', () => {
    expect(receivedIntensity(8, 100)).toBe(8)
    expect(receivedIntensity(8, 200)).toBe(2)
    expect(receivedIntensity(8, 50)).toBe(32)
    expect(magnitudeFromIntensity(receivedIntensity(1, 1000))).toBeCloseTo(5)
    expect(receivedIntensity(0, 200)).toBe(0)
    expect(() => receivedIntensity(1, 0)).toThrow(RangeError)
  })

  it('measures transverse angular motion and suppresses the radial component', () => {
    const target = { x: 0, y: 0, z: 100 }
    expect(angularSpeedDegS(target, { x: 0, y: 0, z: -35 })).toBe(0)
    expect(angularSpeedDegS(target, { x: 3, y: -4, z: -35 })).toBeCloseTo(0.05 / DEG, 10)
    expect(angularSpeedDegS({ ...target, z: 200 }, { x: 0, y: -5, z: 20 })).toBeCloseTo(
      0.025 / DEG,
      10,
    )
  })

  it('retains one world position and intrinsic peak while the view and received light change', () => {
    const nearby = flightObserver(chicago).measure(flight, flight.peakMs)
    const distant = flightObserver({ ...chicago, longitudeDeg: -84 }).measure(flight, flight.peakMs)
    expect(distant.position).toEqual(nearby.position)
    expect(distant.intrinsic).toBe(nearby.intrinsic)
    expect(nearby.absoluteMag).toBeCloseTo(flight.peakMagnitude, 10)
    expect(nearby.heightKm).toBeCloseTo(flight.peakHeightKm, 3)
    expect(distant.azimuthDeg).not.toBeCloseTo(nearby.azimuthDeg)
    expect(distant.altitudeDeg).toBeLessThan(nearby.altitudeDeg)
    expect(distant.received).toBeLessThan(nearby.received)
    expect(distant.apparentMag - nearby.apparentMag).toBeCloseTo(
      5 * Math.log10(distant.rangeKm / nearby.rangeKm),
      10,
    )
    const farSide = flightObserver({ latitudeDeg: -42, longitudeDeg: 91, elevationM: 0 }).measure(
      flight,
      flight.peakMs,
    )
    expect(farSide.occluded).toBe(true)
    expect(farSide.intrinsic).toBe(nearby.intrinsic)
    expect(farSide.received).toBe(0)
    expect(farSide.apparentMag).toBe(Infinity)
  })

  it('allows an elevated observer to see past the tangent plane and a low site to see overhead', () => {
    const origin = { latitudeDeg: 0, longitudeDeg: 0, elevationM: 0 }
    const mountain = flightObserver({ ...origin, elevationM: 1000 })
    const low = flightObserver({ ...origin, elevationM: -400 })
    const above = geodeticToEcef({ ...origin, elevationM: 100000 })
    const beyond = geodeticToEcef({ ...origin, longitudeDeg: 10.5, elevationM: 100000 })
    expect(mountain.direction(beyond).enu.z).toBeLessThan(0)
    expect(mountain.direction(beyond).occluded).toBe(false)
    expect(flightObserver(origin).direction(beyond).occluded).toBe(true)
    expect(low.direction(beyond).occluded).toBe(true)
    expect(low.direction(above).occluded).toBe(false)
    expect(low.direction(above).enu.z).toBeCloseTo(100.4)
  })
})
