import { expect, it } from 'vitest'
import { earthOccludes, geodeticToEcef } from '../../astronomy/earth'
import { createArrivals, entryRegion } from '../arrivals'
import { perseidDefinition as per } from '../showers/perseidDefinition'
import { defaultConditions } from '../visibility/environment'
import { createSightings } from '../visibility/sightings'
import { createFlight, positionAt, type Flight } from './model'
import { createFlightQuery } from './region'

const start = Date.UTC(2026, 7, 13, 8)
const seed = 837294
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const limb = { latitudeDeg: -42, longitudeDeg: -23, elevationM: 0 }
const sky = createArrivals(seed, per)

it('recovers all unobscured Perseid flights from a whole-Earth scan', () => {
  const from = start - 0.125,
    to = start + 3020.75
  // Independent of the fitted path bound: even a full Earth-tangent chord
  // inside the 120 km shell is under 2,500 km, at over 53 km/s.
  const global: Flight[] = []
  for (const entry of sky.between(Math.floor(from) - 48_000, Math.ceil(to))) {
    const f = createFlight(entry, per)
    if (f && f.onsetMs <= to && f.endMs >= from) global.push(f)
  }
  expect(global.length).toBeGreaterThan(3000)
  for (const site of [
    chicago,
    limb,
    { latitudeDeg: 0, longitudeDeg: -123, elevationM: 0 },
    { latitudeDeg: 90, longitudeDeg: 180, elevationM: 10000 },
    { latitudeDeg: -90, longitudeDeg: 0, elevationM: 0 },
  ]) {
    const origin = geodeticToEcef(site)
    // Earth's shadow from the observer is convex. If it covers both ends
    // of the clipped straight segment, it covers the entire segment.
    const visible = (f: Flight) =>
      !earthOccludes(origin, positionAt(f, Math.max(from, f.onsetMs))) ||
      !earthOccludes(origin, positionAt(f, Math.min(to, f.endMs)))
    const expected = global.filter(visible)
    expect(expected.length > 0).toBe(site.latitudeDeg !== -90)
    const nearby = createFlightQuery(site, seed, per)(from, to)
    expect(nearby.filter(visible)).toEqual(expected)
    expect(new Set(nearby.map((f) => f.entry.id)).size).toBe(nearby.length)
  }
})

it('keeps the outbound branch of an earlier grazer whose entry and peak were hidden', () => {
  const origin = geodeticToEcef(limb)
  const f = createFlightQuery(
    limb,
    seed,
    per,
  )(start, start).find((f) => f.entry.id === 'PER.1.v1.837294.stream.2ydbjy.10.-64.0')!
  expect(f.entry.utcMs).toBe(start - 11_284)
  expect(f.grazing).toBe(true)
  expect(earthOccludes(origin, f.entry.positionEcefKm)).toBe(true)
  expect(earthOccludes(origin, positionAt(f, f.peakMs))).toBe(true)
  expect(earthOccludes(origin, positionAt(f, start))).toBe(false)
})

it('distinguishes exposure endpoints from peak windows and replays after cache eviction', () => {
  const entry = sky.between(start, start + 3000, entryRegion(chicago, 150))[0]!
  const flight = createFlight(entry, per)!
  const query = createFlightQuery(chicago, seed, per)
  const includes = (t: number) => query(t, t).some((f) => f.entry.id === entry.id)
  expect(includes(flight.onsetMs - 0.01)).toBe(false)
  expect(includes(flight.onsetMs)).toBe(true)
  expect(includes(flight.endMs)).toBe(true)
  expect(includes(flight.endMs + 0.01)).toBe(false)
  const before = query(flight.peakMs, flight.peakMs)
  const winter = Date.UTC(2026, 11, 14)
  expect(query(winter, winter + 120_000)).toEqual([])
  expect(query(flight.peakMs, flight.peakMs)).toEqual(before)

  const sightings = createSightings(chicago, seed, undefined, per)
  const reports = (a: number, b: number, minimumMg = 0) =>
    sightings(a, b, defaultConditions, minimumMg)
  const to = start + 3000
  const whole = reports(start, to)
  const left = reports(start, flight.peakMs)
  const right = reports(flight.peakMs, to)
  expect(right[0]?.flight).toEqual(flight)
  expect([...left, ...right]).toEqual(whole)
  expect(reports(start, to, 0.2)).toEqual(whole.filter((s) => s.flight.entry.massMg >= 0.2))
})
