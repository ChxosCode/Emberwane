import { describe, expect, it } from 'vitest'
import { earthOccludes, geodeticToEcef, type ObserverSite } from '../../astronomy/earth'
import { createArrivals } from '../arrivals'
import { createFlight, positionAt, type Flight } from './model'
import { createFlightQuery } from './region'

const start = Date.UTC(2026, 11, 14, 8)
const seed = 837294
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const limb = { latitudeDeg: 0, longitudeDeg: 7, elevationM: 10 }

describe('whole-sky flight retrieval', () => {
  it('matches a global scan after geometric occlusion for steep, shallow, polar and hidden cases', () => {
    const from = start - 180.25
    const to = start + 820.625
    const arrivals = createArrivals(seed)
    const global: Flight[] = []
    // Independent of the regional lookback. At this date all speeds exceed
    // 30 km/s and even a grazer travels less than 1,800 km inside the model.
    for (const entry of arrivals.between(start - 61_000, start + 1000)) {
      const flight = createFlight(entry)
      if (flight && flight.onsetMs <= to && flight.endMs >= from) global.push(flight)
    }
    expect(global.length).toBeGreaterThan(500)

    function visible(site: ObserverSite) {
      const observer = geodeticToEcef(site)
      return (flight: Flight) => {
        const a = Math.max(flight.onsetMs, from)
        const b = Math.min(flight.endMs, to)
        return [a, (a + b) / 2, b].some((t) => !earthOccludes(observer, positionAt(flight, t)))
      }
    }
    for (const site of [
      chicago,
      limb,
      { ...limb, longitudeDeg: -35 },
      { ...limb, longitudeDeg: 60 },
      { ...limb, latitudeDeg: 90, longitudeDeg: 180, elevationM: 10_000 },
    ]) {
      const expected = global.filter(visible(site))
      const nearby = createFlightQuery(site, seed)(from, to)
      expect(nearby.filter(visible(site))).toEqual(expected)
      expect(new Set(nearby.map((flight) => flight.entry.id)).size).toBe(nearby.length)
    }
  })

  it('recovers a grazer whose entry was below the observer horizon more than 20 s earlier', () => {
    const observer = geodeticToEcef(limb)
    const flights = createFlightQuery(limb, seed)(start, start)
    expect(
      flights.some(
        (flight) =>
          flight.grazing &&
          flight.entry.utcMs < start - 20_000 &&
          earthOccludes(observer, flight.entry.positionEcefKm) &&
          !earthOccludes(observer, positionAt(flight, start)),
      ),
    ).toBe(true)
  })

  it('preserves fractional-time endpoints, existing IDs and replay across cache eviction', () => {
    const query = createFlightQuery(chicago, seed)
    const window = query(start - 20.75, start + 3000.25)
    const local = window.find((flight) => flight.entry.utcMs === start + 1812)!
    const includes = (t: number) => query(t, t).some((f) => f.entry.id === local.entry.id)
    expect(includes(local.onsetMs - 0.01)).toBe(false)
    expect(includes(local.onsetMs)).toBe(true)
    expect(includes(local.endMs)).toBe(true)
    expect(includes(local.endMs + 0.01)).toBe(false)
    expect(query(local.endMs, local.endMs + 180)).toContainEqual(local)
    const june = Date.UTC(2026, 5, 14)
    expect(query(june, june + 60000)).toEqual([])
    expect(query(start - 20.75, start + 3000.25)).toEqual(window)
    expect(createFlightQuery(chicago, seed + 1)(start, start + 3000)).not.toEqual(window)
  })

  it('rejects reversed, non-finite and invalid queries', () => {
    const query = createFlightQuery(chicago, seed)
    expect(() => query(start, start - 0.01)).toThrow(RangeError)
    expect(() => query(NaN, start)).toThrow(RangeError)
    expect(() => query(start, Infinity)).toThrow(RangeError)
    expect(() => createFlightQuery({ ...chicago, latitudeDeg: 91 }, seed)).toThrow(RangeError)
  })
})
