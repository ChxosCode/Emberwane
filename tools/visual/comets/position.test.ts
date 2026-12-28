import { KM_PER_AU } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import { cometCatalog, cometsAt, cometPosition, covers } from '../../../src/astronomy/comets'
import { trajectoryAt } from '../../../src/astronomy/comets/trajectory'
import { observeAt } from '../../../src/astronomy/observation'
import { eciToEcef } from '../../../src/astronomy/ephemeris'
import { DEG, equatorialToEci, horizontalToEnu, wrapDegrees } from '../../../src/astronomy/frames'
import { dot, magnitude, subtract, type Vec3 } from '../../../src/astronomy/vector'
import { observers } from './fixtures/observers'
import { references } from './reference'
import { ids } from './geometry'

const site = references.H1.site
const sep = (a: Vec3, b: Vec3) => (2 * Math.asin(magnitude(subtract(a, b)) / 2)) / DEG
const gap = (a: number, b: number) => Math.abs(wrapDegrees(a - b + 180) - 180)

describe('Airless, observer-relative historical comet catalog', () => {
  it('keeps distinct, reproducible apparition identities and bracketed encounter times', () => {
    expect(new Set(cometCatalog.map((a) => a.apparitionId)).size).toBe(cometCatalog.length)
    for (const a of cometCatalog) {
      for (const time of [a.perihelionUtcMs, a.closestUtcMs]) {
        const range = (utcMs: number) => {
          const t = trajectoryAt(a, utcMs)!
          return time === a.perihelionUtcMs ? t.heliocentricAu : magnitude(t.eciKm)
        }
        // The event is geometric and the observation is light-time delayed.
        // Check the day's minimum against the neighboring days.
        expect(range(time)).toBeLessThan(range(time - 86400000))
        expect(range(time)).toBeLessThan(range(time + 86400000))
      }
    }
  })
  it('keeps head and tail direction continuous across an overhead transit', () => {
    const time = Date.parse(references.N4.utc)
    const sky = observeAt({ site, epochUtcMs: time }, 0)
    const geo = eciToEcef(
      trajectoryAt(
        cometCatalog.find((a) => a.id === 'neowise')!,
        time,
      )!.eciKm,
      sky,
    )
    const overhead = {
      latitudeDeg: Math.atan2(geo.z, Math.hypot(geo.x, geo.y)) / DEG,
      longitudeDeg: Math.atan2(geo.y, geo.x) / DEG,
      elevationM: 0,
    }
    const at = (s: number) => cometsAt(observeAt({ site: overhead, epochUtcMs: time }, s))[0]!
    expect(at(0).altitudeDeg).toBeGreaterThan(89.999)
    expect(gap(at(-1).azimuthDeg, at(1).azimuthDeg)).toBeGreaterThan(175)
    expect(sep(at(-1).axisEnu, at(1).axisEnu)).toBeLessThan(0.01)
    expect(sep(at(-1).antiSunEnu!, at(1).antiSunEnu!)).toBeLessThan(0.01)
  })
  it('agrees with withheld topocentric Horizons tables in both hemispheres', () => {
    const differences = observers.map((row) => {
      const sky = observeAt({ site: row.site, epochUtcMs: row.utcMs }, 0)
      const [p] = cometsAt(sky)
      if (!p) throw Error('Missing ' + row.id)
      expect(p.id).toBe(row.id)
      expect(p.antiSunEnu).not.toBeNull()
      expect(dot(p.axisEnu, p.antiSunEnu!)).toBeCloseTo(0, 10)
      expect(magnitude(p.antiSunEnu!)).toBeCloseTo(1, 10)
      return {
        local: sep(p.axisEnu, horizontalToEnu({ altitudeDeg: row.alt, azimuthDeg: row.az })),
        equatorial: sep(equatorialToEci(p), equatorialToEci({ raDeg: row.ra, decDeg: row.dec })),
        r: Math.abs(row.r - p.heliocentricKm / KM_PER_AU),
        delta: Math.abs(row.delta - p.distanceKm / KM_PER_AU),
        elongation: Math.abs(row.elongation - p.elongationDeg),
        phase: Math.abs(row.phaseDeg - p.phaseDeg),
        radiusPA: gap(p.antiSunPositionAngleDeg!, row.antiSunPA),
        velocityPA: gap(p.negativeVelocityGeocentricDeg, row.negativeVelocityPA),
      }
    })
    const tolerance = {
      local: 1 / 60,
      equatorial: 0.01,
      r: 0.00001,
      delta: 0.00001,
      elongation: 0.02,
      phase: 0.02,
      radiusPA: 0.1,
      velocityPA: 0.1,
    }
    const max = Object.fromEntries(
      Object.keys(tolerance).map((k) => [
        k,
        Math.max(...differences.map((row) => row[k as keyof typeof row])),
      ]),
    )
    console.log(
      'Maximum discrepancies across ' + differences.length + ' withheld observations',
      max,
    )
    for (const [key, bound] of Object.entries(tolerance)) expect(max[key], key).toBeLessThan(bound)
  })
  it.each(ids)('preserves original sightline %s independently of the short study', (id) => {
    const ref = references[id]
    const sky = observeAt({ site: ref.site, epochUtcMs: Date.parse(ref.utc) }, 0)
    const [body] = cometsAt(sky)
    expect(
      sep(body!.axisEnu, horizontalToEnu({ azimuthDeg: ref.az, altitudeDeg: ref.alt })),
    ).toBeLessThan(0.01)
    expect(gap(body!.antiSunPositionAngleDeg!, ref.antiSunPA)).toBeLessThan(0.1)
  })
  it.each(cometCatalog)('$name covers complete UTC days and never extrapolates', (a) => {
    for (const t of [NaN, Infinity, a.startUtcMs - 1, a.untilUtcMs])
      expect(trajectoryAt(a, t)).toBeNull()
    for (const t of [
      a.startUtcMs,
      a.startUtcMs + 0.125,
      a.closestUtcMs,
      a.perihelionUtcMs,
      a.untilUtcMs - 1,
      a.untilUtcMs - 0.125,
    ]) {
      expect(covers(a, t)).toBe(true)
      const sky = observeAt({ site, epochUtcMs: t }, 0)
      const reading = cometPosition(a, sky)!
      expect(reading.apparitionId).toBe(a.apparitionId)
      expect(reading.motionDegPerHour).toBeGreaterThan(0)
      expect(reading.motionDegPerHour).toBeLessThan(2)
      for (const value of Object.values(reading))
        if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true)
    }
    for (const t of [a.startUtcMs - 1, a.untilUtcMs])
      expect(cometsAt(observeAt({ site, epochUtcMs: t }, 0))).toEqual([])
  })
  it('retains exact time across unrelated samples, a site change, a rewind and date boundaries', () => {
    const utc = Date.parse(references.M4.utc) + 0.125
    const sample = (days: number) =>
      cometsAt(
        observeAt({ site: references.M4.site, epochUtcMs: utc - days * 86400000 }, days * 86400),
      )[0]!
    const initial = sample(0)
    expect(initial.altitudeDeg).toBeLessThan(0)
    expect(initial.utcMs).toBe(utc)
    const moved = cometsAt(observeAt({ site: references.M1.site, epochUtcMs: utc }, 0))[0]!
    expect(moved.azimuthDeg).not.toBe(initial.azimuthDeg)
    expect(moved.distanceKm).not.toBe(initial.distanceKm)
    expect(moved.heliocentricKm).toBe(initial.heliocentricKm)
    expect(moved.raDeg).not.toBe(initial.raDeg)
    expect(sample(-1)).toEqual(initial)
    expect(sample(32)).toEqual(initial)
  })
  it('crosses celestial north continuously and remains finite at extreme latitudes and longitudes', () => {
    const a = cometCatalog.find((v) => v.id === 'neowise')!
    let previous = 355
    for (let hour = 0; hour <= 24; hour++) {
      const utcMs = Date.parse('2020-07-14T03:30Z') + hour * 3600000
      const pa = trajectoryAt(a, utcMs)!.antiSunPA
      expect(gap(pa, previous)).toBeLessThan(1)
      previous = pa
    }
    expect(previous).toBeLessThan(4)
    for (const latitudeDeg of [-90, 0, 90]) {
      const at = (longitudeDeg: number) =>
        cometsAt(
          observeAt(
            { site: { latitudeDeg, longitudeDeg, elevationM: 10000 }, epochUtcMs: a.startUtcMs },
            0,
          ),
        )[0]!
      expect(sep(at(180).axisEnu, at(-180).axisEnu)).toBeLessThan(1e-9)
    }
  })
})
