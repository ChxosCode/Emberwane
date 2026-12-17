import { describe, expect, it } from 'vitest'
import { DEG, horizontalToEnu } from '../../astronomy/frames'
import { dot } from '../../astronomy/vector'
import { createArrivals, entryRegion } from '../arrivals'
import { createFlight, intensityFromMagnitude, type Flight } from '../flights/model'
import { flightObserver } from '../flights/observer'
import { extinctionMag } from './atmosphere'
import { defaultConditions } from './environment'
import { perceptionProbability } from './perception'
import { assessFlight, createSightings, environmentAtPeak, FIELD_RADIUS_DEG } from './sightings'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const start = Date.UTC(2026, 11, 14, 8)
const seed = 837294
const dark = { ...defaultConditions, limit: 6.5, azimuthDeg: 290 }
const entries = createArrivals(seed).between(start, start + 60_000, entryRegion(site, 150))
const first = createFlight(entries[0]!)!
const bright: Flight = { ...first, peakMagnitude: 2, peakIntensity: intensityFromMagnitude(2) }
const env = environmentAtPeak(first, site, dark)

describe('flight detection', () => {
  it('searches the entire pulse and uses only differential loss against stellar LM', () => {
    const reading = assessFlight(first, observer, env)
    const peak = observer.measure(first, first.peakMs)
    const best = observer.measure(first, reading.receivedMs)
    const loss = extinctionMag(best.altitudeDeg, dark.extinction)
    expect(reading.receivedMag).toBeCloseTo(best.apparentMag + loss, 9)
    expect(reading.receivedMag).toBeLessThan(
      peak.apparentMag + extinctionMag(peak.altitudeDeg, dark.extinction),
    )
    expect(reading.probability).toBeCloseTo(
      perceptionProbability(dark.limit + dark.extinction - reading.receivedMag),
      9,
    )
    expect(reading.probability).toBeGreaterThan(0)
    expect(reading.referenceProbability).toBe(reading.probability)
    expect(reading.bestMs).toBe(reading.receivedMs)
    expect(env.sky.utcMs).toBe(start + 2000)
  })

  it('clips the bright portion against a skyline and keeps the remaining trajectory', () => {
    const boundary = observer.measure(bright, (bright.onsetMs + bright.peakMs) / 2).altitudeDeg
    const clipped = assessFlight(bright, observer, env, (d) => d.altitudeDeg < boundary)
    expect(clipped.receivedMs).toBeLessThan(bright.peakMs)
    expect(clipped.receivedMs).toBeGreaterThan(bright.onsetMs)
    expect(observer.measure(bright, clipped.receivedMs).altitudeDeg).toBeGreaterThanOrEqual(
      boundary,
    )
    expect(clipped.receivedMag).toBeGreaterThan(assessFlight(bright, observer, env).receivedMag)
    const hidden = assessFlight(bright, observer, env, () => true)
    expect(hidden).toMatchObject({
      probability: 0,
      referenceProbability: 0,
      seen: false,
      receivedMag: Infinity,
      inField: false,
    })
  })

  it('never lets the field of attention change the all-sky assessment', () => {
    const a = assessFlight(bright, observer, env)
    const b = assessFlight(
      bright,
      observer,
      environmentAtPeak(bright, site, { ...dark, azimuthDeg: 110 }),
    )
    expect(a.referenceProbability).toBeGreaterThan(0)
    expect(b).toMatchObject({
      probability: a.probability,
      bestMs: a.bestMs,
      receivedMs: a.receivedMs,
      receivedMag: a.receivedMag,
      referenceProbability: 0,
      seen: false,
      inField: false,
    })
  })

  it('handles a flight leaving the reference field before its unrestricted optimum', () => {
    const azimuthDeg = 212.75
    const center = horizontalToEnu({ azimuthDeg, altitudeDeg: 50 })
    const inside = (t: number) =>
      dot(center, horizontalToEnu(observer.measure(bright, t))) > Math.cos(FIELD_RADIUS_DEG * DEG)
    const sighting = assessFlight(
      bright,
      observer,
      environmentAtPeak(bright, site, { ...dark, azimuthDeg }),
    )
    expect(sighting.inField).toBe(true)
    expect(sighting.referenceMs).toBeLessThan(bright.peakMs)
    expect(inside(sighting.referenceMs)).toBe(true)
    expect(inside(sighting.bestMs)).toBe(false)
    expect(sighting.referenceProbability).toBeGreaterThan(0)
    expect(sighting.referenceProbability).toBeLessThan(sighting.probability)
  })

  it('reuses a single observer draw as sky conditions change and separates observer seeds', () => {
    const count = 256
    let seen = 0
    const p = assessFlight(bright, observer, env).probability
    for (let observerSeed = 1; observerSeed <= count; observerSeed++) {
      const assess = (limit: number) =>
        assessFlight(
          bright,
          observer,
          environmentAtPeak(bright, site, { ...dark, limit, observerSeed }),
        )
      const clear = assess(6.5)
      expect(clear.probability).toBe(p)
      if (clear.seen) seen++
      else expect(assess(5.5).seen).toBe(false)
    }
    expect(Math.abs(seen / count - p)).toBeLessThan(0.1)
    const invalid = environmentAtPeak(first, site, { ...dark, observerSeed: 1.5 })
    expect(() => assessFlight(first, observer, invalid)).toThrow(RangeError)
  })
})

describe('whole-horizon observation intervals', () => {
  it('recovers a visible shoulder even when the intrinsic peak has set', () => {
    const query = createSightings(site, seed)
    const events = query(start + 3000, start + 4000, dark)
    const event = events.find((s) => s.flight.entry.id === 'GEM.1.v1.837294.stream.2z03k0.6.19.0')!
    const { flight, receivedMs, receivedMag } = event
    expect(observer.measure(flight, flight.peakMs).altitudeDeg).toBeLessThan(0)
    expect(observer.measure(flight, receivedMs).altitudeDeg).toBeGreaterThanOrEqual(0)
    expect(receivedMs).toBeLessThan(flight.peakMs)
    expect(receivedMag).toBeCloseTo(9.22, 2)
  })

  it('reproduces a minute of the Chicago comparison without drawing the sky', () => {
    const query = createSightings(site, seed)
    const events = query(start, start + 60_000, { ...defaultConditions, limit: 6.5 })
    const candidates = events.filter((s) => s.probability > 0)
    const brightest = candidates.reduce((a, b) => (a.receivedMag < b.receivedMag ? a : b))
    expect(candidates.length).toBe(79)
    expect(brightest.flight.peakMs - start).toBeCloseTo(51968, 0)
    expect(brightest.receivedMag).toBeCloseTo(1.726, 3)
    expect(candidates.reduce((sum, s) => sum + s.referenceProbability, 0)).toBeCloseTo(1.602, 3)
    expect(candidates.filter((s) => s.seen)).toHaveLength(0)
  })

  it('covers nonlocal flights and partitions by intrinsic peak even after cache eviction', () => {
    const query = createSightings(site, seed)
    const end = start + 5000
    const all = query(start, end, dark)
    const cut = first.peakMs
    const left = query(start, cut, dark)
    query(start + 180_000, start + 181_000, dark)
    const right = query(cut, end, dark)
    expect(right[0]!.flight.entry.id).toBe(first.entry.id)
    expect([...left, ...right]).toEqual(all)
    expect(
      all.some((s) => s.probability > 0 && !entries.some((e) => e.id === s.flight.entry.id)),
    ).toBe(true)
    expect(query(start, end, dark, 1)).toEqual(all.filter((s) => s.flight.entry.massMg >= 1))
    expect(query(cut, cut, dark)).toEqual([])
    expect(() => query(cut, start, dark)).toThrow(RangeError)
    expect(() => query(start, end, dark, NaN)).toThrow(RangeError)
  })

  it('preserves physical peaks and reduces expected counts in brighter skies', () => {
    const query = createSightings(site, seed)
    const natural = query(start, start + 10_000, defaultConditions)
    const urban = query(start, start + 10_000, { ...defaultConditions, skyMag: 17 })
    expect(urban.map((s) => s.flight)).toEqual(natural.map((s) => s.flight))
    const expected = (list: typeof natural) =>
      list.reduce((sum, s) => sum + s.referenceProbability, 0)
    expect(expected(urban)).toBeLessThan(expected(natural))
    for (const [i, s] of urban.entries()) {
      expect(s.probability).toBeLessThanOrEqual(natural[i]!.probability)
      expect(s.receivedMag).toBe(natural[i]!.receivedMag)
      if (s.seen) expect(natural[i]!.seen).toBe(true)
    }
  })
})
