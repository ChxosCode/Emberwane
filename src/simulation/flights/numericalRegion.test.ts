import { describe, expect, it } from 'vitest'
import type { ObserverSite } from '../../astronomy/earth'
import { createArrivals } from '../arrivals'
import { resolveMaterial } from '../materials'
import { referenceLimits } from '../physics/propagate'
import { numericalSolution, solveTrace } from '../solutions'
import { createFlight } from './model'
import { createNumericalRegion } from './numericalRegion'
import { flightObserver } from './observer'

const seed = 837294
const start = Date.UTC(2026, 11, 14, 8)
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const limb = { latitudeDeg: 0, longitudeDeg: 7, elevationM: 10 }

describe('Numerical sky discovery', () => {
  it.each(['reference', 'variable', 'mixture'] as const)(
    'recovers both %s models from an independent whole-Earth scan, including their endpoints',
    (profile) => {
      // At the beginning of the flux season it is practical to integrate
      // absolutely every event in the requested interval AND its full history.
      const from = Date.UTC(2026, 11, 4)
      const through = from + 1_000_000
      const entries = createArrivals(seed).between(
        from - referenceLimits.maxTimeS * 1000,
        through + 1,
      )
      expect(entries.length).toBeGreaterThan(20)
      const flights = entries.flatMap((e) =>
        (['thermal', 'classical'] as const).map((m) =>
          numericalSolution(solveTrace(e, m, undefined, { profile })),
        ),
      )
      const sites: ObserverSite[] = [
        { latitudeDeg: -35, longitudeDeg: -17, elevationM: 0 },
        { latitudeDeg: 38, longitudeDeg: 96, elevationM: -400 },
        { latitudeDeg: 12, longitudeDeg: 0, elevationM: 10_000 },
        { latitudeDeg: 63, longitudeDeg: 117, elevationM: 200 },
        { latitudeDeg: 90, longitudeDeg: -180, elevationM: 0 },
        { latitudeDeg: -50, longitudeDeg: -150, elevationM: 0 },
      ]
      let visible = 0
      for (const site of sites) {
        const observer = flightObserver(site)
        const nearby = createNumericalRegion(site, seed, profile)
        for (const flight of flights) {
          const { entry, peakMs, endMs } = flight
          const instants = [
            entry.utcMs,
            (entry.utcMs + peakMs) / 2,
            peakMs,
            (peakMs + endMs) / 2,
            endMs,
          ]
          const clear = instants.filter((t) => !observer.measureSolution(flight, t)!.occluded)
          if (!clear.length) continue
          visible++
          expect(nearby(peakMs, peakMs)).toContainEqual(entry)
          for (const t of clear) {
            expect(nearby(t, t, true)).toContainEqual(entry)
            // A shutter ending later still includes this light.
            expect(nearby(t, t + 180, true)).toContainEqual(entry)
          }
        }
      }
      expect(visible).toBeGreaterThanOrEqual(8)
    },
    15000,
  )

  it('covers both ends of each density range for independent realizations', () => {
    // Fixed pairs from an unpruned global second, within 10 kg/m³ of
    // the support extremes. Exercise the same ID in exposure and report.
    const all = createArrivals(seed).between(start, start + 1000)
    const observer = flightObserver(chicago)
    for (const [profile, suffix, realization, target] of [
      ['variable', '2z03k0.-3.12.0', 110, 1400],
      ['variable', '2z03k0.10.17.0', 275, 2600],
      ['mixture', '2z03k0.8.8.0', 566, 800],
      ['mixture', '2z03k0.-6.1.0', 394, 3000],
    ] as const) {
      const entry = all.find((e) => e.id.endsWith(suffix))!
      const body = resolveMaterial(entry, profile, realization)
      expect(Math.abs(body.thermal.bulkDensityKgM3 - target)).toBeLessThan(10)
      const nearby = createNumericalRegion(chicago, seed, profile, realization)
      for (const model of ['thermal', 'classical'] as const) {
        const f = numericalSolution(solveTrace(entry, model, undefined, { profile, realization }))
        expect(nearby(f.peakMs, f.peakMs)).toContainEqual(entry)
        for (const t of [entry.utcMs, f.peakMs, f.endMs]) {
          if (!observer.measureSolution(f, t)!.occluded)
            expect(nearby(t, t, true)).toContainEqual(entry)
        }
      }
    }
  })

  it('extends the discovery deadline for a compact assignment before the first solve', () => {
    const crossing = start - 4174
    const entry = createArrivals(seed)
      .between(crossing, crossing + 1)
      .find((e) => e.id.endsWith('.6.5.0'))!
    expect(resolveMaterial(entry, 'mixture', 2).thermal.bulkDensityKgM3).toBeGreaterThan(2300)
    expect(createNumericalRegion(chicago, seed)(start, start, true)).not.toContainEqual(entry)
    expect(createNumericalRegion(chicago, seed, 'mixture', 2)(start, start, true)).toContainEqual(
      entry,
    )
  })

  it('recovers a trajectory originating below the horizon before the requested UTC block', () => {
    const crossing = start - 4351
    const entry = createArrivals(seed)
      .between(crossing, crossing + 1)
      .find((e) => e.id.endsWith('.64.4.0'))!
    const observer = flightObserver(limb)
    const f = numericalSolution(solveTrace(entry, 'thermal'))
    expect(observer.direction(entry.positionEcefKm).occluded).toBe(true)
    expect(observer.measureSolution(f, start)?.altitudeDeg).toBeGreaterThan(0)
    expect(createNumericalRegion(limb, seed)(start - 180, start, true)).toContainEqual(entry)
  })

  it('retains a numerical grazer with no empirical pulse and a hidden intrinsic peak', () => {
    const site = { ...limb, longitudeDeg: -2 }
    const observer = flightObserver(site)
    const nearby = createNumericalRegion(site, seed)
    const entry = createArrivals(seed)
      .between(start + 5742, start + 5743)
      .find((e) => e.id.endsWith('.63.-14.0'))!
    expect(createFlight(entry)).toBeNull()
    const flight = numericalSolution(solveTrace(entry, 'thermal'))
    expect(flight.termination).toBe('exit')
    expect(flight.endMs - entry.utcMs).toBeGreaterThan(27000)
    expect(observer.measureSolution(flight, entry.utcMs)!.altitudeDeg).toBeGreaterThan(0)
    expect(observer.measureSolution(flight, flight.peakMs)!.occluded).toBe(true)
    expect(nearby(flight.peakMs, flight.peakMs)).toContainEqual(entry)
    expect(nearby(entry.utcMs, entry.utcMs, true)).toContainEqual(entry)
    expect(nearby(flight.endMs, flight.endMs, true)).not.toContainEqual(entry)
  })

  it('bounds history without losing any new above-horizon entry and reproduces results after eviction', () => {
    const nearby = createNumericalRegion(chicago, seed)
    const observer = flightObserver(chicago)
    const through = start + 999.125
    const required = createArrivals(seed)
      .between(start, start + 1000)
      .filter((e) => observer.direction(e.positionEcefKm).enu.z >= 0)
    const original = nearby(start - 180.25, through, true)
    expect(required.length).toBeGreaterThan(15)
    expect(
      original.filter((e) => e.utcMs >= start && observer.direction(e.positionEcefKm).enu.z >= 0),
    ).toEqual(required)
    expect(new Set(original.map((e) => e.id)).size).toBe(original.length)
    expect(original.length).toBeLessThan(300)
    const split = start + 722.625
    const combined = new Set(
      [...nearby(start - 180.25, split, true), ...nearby(split, through, true)].map((e) => e.id),
    )
    expect(combined).toEqual(new Set(original.map((e) => e.id)))
    nearby(start + 70_000, start + 80_000)
    expect(nearby(start - 180.25, through, true)).toEqual(original)
    const june = Date.UTC(2026, 5, 14)
    expect(nearby(june, june + 180_000)).toEqual([])
    expect(nearby(start - 180.25, through, true)).toEqual(original)
    expect(createNumericalRegion(chicago, seed + 1)(start - 180.25, through, true)).not.toEqual(
      original,
    )
  })

  it('rejects unbounded or reversed requests and invalid observer sites', () => {
    const nearby = createNumericalRegion(chicago, seed)
    expect(() => nearby(NaN, start)).toThrow(RangeError)
    expect(() => nearby(start, Infinity)).toThrow(RangeError)
    expect(() => nearby(start + 1, start)).toThrow(RangeError)
    expect(() => createNumericalRegion({ ...limb, latitudeDeg: -91 }, seed)).toThrow(RangeError)
  })
})
