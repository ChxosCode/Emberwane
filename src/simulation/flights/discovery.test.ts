import { expect, it } from 'vitest'
import { ephemerisAt } from '../../astronomy/ephemeris'
import type { ObserverSite } from '../../astronomy/earth'
import { createArrivals, type Entry } from '../arrivals'
import { referenceLimits } from '../physics/propagate'
import { prepareShower, resolveDefaults } from '../showers'
import { testShower } from '../showers/fixture'
import { structuralSettings } from '../fragmentation/settings'
import { motionSolution, numericalSolution, solveTrace } from '../solutions'
import { createFlight } from './model'
import { createNumericalRegion } from './numericalRegion'
import { createNumericalSky } from './numericalSky'
import { flightObserver } from './observer'
import { createFlightQuery } from './region'

// Place a short, low-flux pulse across the J2000 longitude wrap. Its
// leading block starts at zero flux. Integrate the entire unpruned Earth
// sample and all preceding history, including entries before the peak.
const peak = Date.UTC(2026, 2, 20, 23, 30, 30)
const seed = 319
const profile = {
  nodes: [
    [359.99985, 0],
    [360, 0.00012],
    [360.00015, 0],
  ],
} as const
const shower = prepareShower({
  ...testShower,
  id: 'PULSE',
  commonFlux: profile,
  populations: testShower.populations.map((p, i) => ({
    ...p,
    activity: i === 2 ? { profile } : { weight: 1 },
    motion: { ...p.motion, sunRelativeLongitudeDeg: i * 120 },
  })),
})
const arrivals = createArrivals(seed, shower)
const all = arrivals.between(peak - referenceLimits.maxTimeS * 1000, peak + 60000)
const populations = new Set(shower.populations.map((p) => p.id))
// Cover the three widely separated radiants, plus polar and below-sea-level sites.
const sites: ObserverSite[] = [
  ...shower.populations.map((p) => {
    const { latitudeDeg, longitudeDeg } = all.find((e) => e.populationId === p.id)!
    return { latitudeDeg, longitudeDeg, elevationM: 100 }
  }),
  { latitudeDeg: -90, longitudeDeg: 5, elevationM: 10000 },
  { latitudeDeg: 40, longitudeDeg: -40, elevationM: -400 },
]

function checkOrder(entries: readonly Entry[]) {
  const ids = entries.map((e) => e.id)
  expect(new Set(ids).size).toBe(entries.length)
  expect(ids).toEqual(
    [...entries].sort((a, b) => a.utcMs - b.utcMs || (a.id < b.id ? -1 : 1)).map((e) => e.id),
  )
}

it('skips inactive streams before extrapolating the seasonal fit', () => {
  // Extrapolating this fit six months past its tiny active window would
  // cross a pole and a nonpositive speed, both invalid in meanStream().
  const seasonal = prepareShower({
    ...shower,
    id: 'SEASONAL',
    populations: shower.populations.map((p) => ({
      ...p,
      motion: { ...p.motion, latitudeDrift: 2, speedDriftKmSPerDeg: 1 },
    })),
  })
  const inactive = Date.UTC(2026, 8, 10)
  const site = sites[0]!
  expect(createFlightQuery(site, seed, seasonal)(inactive, inactive)).toEqual([])
  const numerical = createNumericalRegion(site, seed, undefined, 0, undefined, seasonal)
  expect(numerical(inactive, inactive)).toEqual([])
})

it('recovers fast, slow and displaced empirical streams across both sides of the wrap', () => {
  expect(ephemerisAt(peak).solarLongitudeJ2000Deg).toBeGreaterThan(359)
  expect(ephemerisAt(peak + 10000).solarLongitudeJ2000Deg).toBeLessThan(1)
  expect(all.some((e) => e.utcMs < peak)).toBe(true)
  expect(all.some((e) => e.utcMs > peak)).toBe(true)
  const visible = new Set<string>()
  const flights = all.map((e) => createFlight(e, shower)).filter((f) => f !== null)
  for (const site of sites) {
    const observer = flightObserver(site)
    const query = createFlightQuery(site, seed, shower)
    const interval = query(peak - 60000, peak + 60000)
    checkOrder(interval.map((f) => f.entry))
    for (const f of flights) {
      for (const t of [f.onsetMs, f.peakMs, f.endMs]) {
        if (observer.measure(f, t).occluded) continue
        visible.add(f.entry.populationId)
        expect(query(t, t)).toContainEqual(f)
      }
    }
    expect(query(peak + 86400000, peak + 86400000)).toEqual([])
    expect(query(peak - 60000, peak + 60000)).toEqual(interval)
  }
  expect(visible).toEqual(populations)
})

it.each(['classical', 'thermal'] as const)(
  'covers every sampled %s flight at exposure and peak UTC',
  (model) => {
    const policy = model === 'classical' ? 'intact' : 'population'
    const flights = all.map((entry) => {
      const { profile, structure } = resolveDefaults(
        shower,
        entry.populationId,
        'population',
        policy,
      )
      const breakup = structuralSettings(entry, structure, profile)
      return numericalSolution(
        solveTrace(entry, model, undefined, { profile, ...(breakup ? { breakup } : {}) }),
      )
    })
    const visible = new Set<string>()
    for (const site of sites) {
      const observer = flightObserver(site)
      const nearby = createNumericalRegion(site, seed, undefined, 0, policy, shower)
      checkOrder(nearby(peak - 60000, peak + 60000))
      const sky = createNumericalSky(site, seed, model, undefined, undefined, 0, policy, shower)
      for (const f of flights) {
        for (const t of [f.entry.utcMs, f.peakMs, f.endMs]) {
          if (observer.measureSolution(f, t)!.occluded) continue
          visible.add(f.entry.populationId)
          expect(nearby(t, t, true)).toContainEqual(f.entry)
          expect(nearby(f.peakMs, f.peakMs)).toContainEqual(f.entry)
          const task = sky.exposure({ startMs: t, endMs: t, minimumMg: 0 })
          let step = task.next()
          while (!step.done) step = task.next()
          const trace = step.value.traces.find((s) => s.entry.id === f.entry.id)
          expect(trace).toBeDefined()
          expect(motionSolution(trace!).endMs).toBe(f.endMs)
        }
      }
    }
    expect(visible).toEqual(populations)
  },
  15000,
)
