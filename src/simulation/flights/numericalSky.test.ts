import { describe, it, expect } from 'vitest'
import { motionSolution, numericalSolution, solveTrace, type MotionSolution } from '../solutions'
import { createNumericalSky } from './numericalSky'
import { flightObserver, geometricIntensity } from './observer'
import { integrateFrame, LIGHT_HISTORY_MS } from './exposure'
import { createFlight } from './model'
import { createArrivals, entryRegion } from '../arrivals'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const seed = 837294
const arrivals = createArrivals(seed)
const entry = arrivals.between(start, start + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
function finish<T>(it: Generator<number, T>) {
  let item = it.next()
  while (!item.done) item = it.next()
  return item.value
}
describe('Numerical exposure and peak ownership', () => {
  it.each(['thermal', 'classical'] as const)(
    'reuses the %s sky between observation, local ranking and conditional reports',
    (model) => {
      const sky = createNumericalSky(site, seed, model)
      const inspector = numericalSolution(solveTrace(entry, model))
      const utc = inspector.peakMs
      expect(utc).toBeGreaterThan(createFlight(entry)!.endMs)
      const bounds = { startMs: utc, endMs: utc + 100, minimumMg: 100 }
      const page = finish(sky.exposure(bounds))
      expect(page.ids).toContain(entry.id)
      const flights = page.traces.map(motionSolution)
      const target = flights.find((f) => f.entry.id === entry.id)!
      expect(target.peakMs).toBe(utc)
      expect(target.sampleMotion(utc)).toEqual(inspector.sampleMotion(utc))
      const bytes = sky.stats().bytes
      expect(bytes).toBeGreaterThan(0)
      const shared = finish(sky.exposure(bounds, new Set(page.ids)))
      expect(shared.traces).toHaveLength(0)
      expect(shared.ids).toEqual(page.ids)
      const solves = sky.stats().solves
      expect(finish(sky.brightest([entry]))).toEqual({
        entry,
        intensity: geometricIntensity(observer, target, utc),
      })
      expect(sky.stats().solves).toBe(solves)
      const measure = (time: number, selected: boolean) => {
        let light = 0
        integrateFrame(
          { flights: [target], observer, utcMs: time, selected: selected ? inspector : null },
          (_, h, w) => (light += h + w),
          0.2,
        )
        return light
      }
      for (const time of [utc, target.endMs + 75]) {
        expect(measure(time, false)).toBeGreaterThan(0)
        expect(measure(time, true)).toBe(measure(time, false))
      }
      expect(measure(target.endMs + LIGHT_HISTORY_MS + 0.01, false)).toBe(0)
      const before: MotionSolution[] = [],
        after: MotionSolution[] = []
      finish(sky.peaks({ ...bounds, startMs: utc - 1, endMs: utc }, (s) => before.push(s)))
      finish(sky.peaks(bounds, (s) => after.push(s)))
      expect(before.some((s) => s.entry.id === entry.id)).toBe(false)
      expect(after.filter((s) => s.entry.id === entry.id)).toHaveLength(1)
      const all = sky.stats().solves
      finish(sky.peaks(bounds, () => {}))
      expect(sky.stats().solves).toBe(all)
    },
  )
  it.each(['reference', 'variable', 'mixture'] as const)(
    'recalculates evicted %s entries without changing the sky or dropping an earlier wake',
    (profile) => {
      const sky = createNumericalSky(site, seed, 'thermal', 1, profile, 3)
      const inspector = numericalSolution(
        solveTrace(entry, 'thermal', undefined, { profile, realization: 3 }),
      )
      const endMs = inspector.endMs
      const query = { startMs: endMs + 125, endMs: endMs + 125, minimumMg: 100 }
      const a = finish(sky.exposure(query))
      expect(a.ids).toContain(entry.id)
      const same = a.traces.find((t) => t.entry.id === entry.id)!
      expect(motionSolution(same).peakMs).toBe(inspector.peakMs)
      expect(sky.stats().evictions).toBeGreaterThan(0)
      expect(sky.stats().bytes).toBe(0)
      const b = finish(sky.exposure(query))
      expect(b.ids).toEqual(a.ids)
      expect(b.traces.map((t) => motionSolution(t).sampleMotion(endMs))).toEqual(
        a.traces.map((t) => motionSolution(t).sampleMotion(endMs)),
      )
      expect(finish(sky.exposure({ ...query, minimumMg: 1000 })).ids).not.toContain(entry.id)
    },
  )
  it('uses model-specific peak minutes even for a crossing in the previous minute', () => {
    const t = Date.UTC(2026, 11, 14, 8, 1)
    const source = arrivals.between(t - 889, t - 888).find((e) => e.id.endsWith('2z03k5.4.16.0'))!
    const thermal = numericalSolution(solveTrace(source, 'thermal'))
    expect(createFlight(source)!.peakMs).toBeLessThan(t)
    expect(thermal.peakMs).toBeGreaterThan(t)
    const sky = createNumericalSky(site, seed, 'thermal')
    const found: string[] = []
    finish(
      sky.peaks({ startMs: t, endMs: t + 100, minimumMg: source.massMg }, (s) =>
        found.push(s.entry.id),
      ),
    )
    expect(found).toContain(source.id)
    const mixture = createNumericalSky(site, seed, 'thermal', undefined, 'mixture')
    const earlier: string[] = []
    finish(
      mixture.peaks({ startMs: t - 100, endMs: t, minimumMg: source.massMg }, (s) =>
        earlier.push(s.entry.id),
      ),
    )
    expect(earlier).toContain(source.id)
    const later: string[] = []
    finish(
      mixture.peaks({ startMs: t, endMs: t + 100, minimumMg: source.massMg }, (s) =>
        later.push(s.entry.id),
      ),
    )
    expect(later).not.toContain(source.id)
  })
})
