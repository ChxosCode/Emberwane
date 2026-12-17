import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { structuralSettings } from '../fragmentation/settings'
import { referenceLimits } from '../physics'
import { showerKey, showerRegistry } from '../showers'
import { perseidDefinition as frozen } from '../showers/perseidDefinition'
import { perseidNumericalDefinition as per } from '../showers/perseidNumerical'
import {
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
  type MotionSolution,
} from '../solutions'
import { defaultConditions } from '../visibility/environment'
import { comparePopulation } from '../visibility/population'
import { createFlight } from './model'
import { createNumericalRegion } from './numericalRegion'
import { createNumericalSky } from './numericalSky'
import { flightObserver } from './observer'

const t = Date.UTC(2026, 7, 13, 8)
const seed = 837294
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const arrivals = createArrivals(seed, per)
function finish<T>(job: Generator<number, T>) {
  let r = job.next()
  while (!r.done) r = job.next()
  return r.value
}

describe('PER public numerical calibration', () => {
  it('preserves both the version 1 incident stream and its frozen empirical profiles', () => {
    expect(showerKey(frozen)).toBe('PER.1.1')
    expect(showerKey(per)).toBe('PER.1.2')
    expect(per.defaults).toEqual(frozen.defaults)
    expect(per.models.empirical).toEqual(frozen.models.empirical)
    expect(frozen.models.thermal).toBeNull()
    expect(frozen.models.classical).toBeNull()
    expect(showerRegistry.get('PER', 1)).toBe(per)
    expect(per.massThresholds).toEqual(frozen.massThresholds)
    const region = entryRegion(site, 150)
    const entries = arrivals.between(t, t + 60_000, region)
    expect(entries).toEqual(createArrivals(seed, frozen).between(t, t + 60_000, region))
    expect(entries.map((e) => createFlight(e, per))).toEqual(
      entries.map((e) => createFlight(e, frozen)),
    )
    const study = comparePopulation(
      site,
      t,
      t + 60_000,
      [defaultConditions],
      entries,
      [],
      'population',
      0,
      'population',
      per,
    )
    for (const result of Object.values(study.results)) expect(result.samples).toHaveLength(21)
    expect(() =>
      comparePopulation(
        site,
        t,
        t + 60_000,
        [],
        entries,
        [],
        'population',
        0,
        'population',
        frozen,
      ),
    ).toThrow(/unsupported/)
  })
  it.each([
    ['classical', 'intact'],
    ['thermal', 'intact'],
    ['thermal', 'mixed'],
  ] as const)(
    'covers a global low-flux scan including the full lookback for %s %s',
    (model, structure) => {
      const first = Date.UTC(2026, 6, 17)
      const history = referenceLimits.maxTimeS * 1000
      const entries = arrivals.between(first - history, first + history)
      expect(entries).toHaveLength(31)
      // Compute every incoming trajectory independent of site or empirical detectability.
      const flights = entries.map((e) =>
        motionSolution(
          solveMotion(e, model, 'mixture', 0, structuralSettings(e, structure, 'mixture')),
        ),
      )
      for (const [lat, lon] of [
        [51, 79],
        [-11, 142],
        [72, 14],
        [0, 131],
      ] as const) {
        const local = { latitudeDeg: lat, longitudeDeg: lon, elevationM: 0 }
        const observer = flightObserver(local)
        const query = createNumericalRegion(local, seed, 'mixture', 0, structure, per)
        let visible = 0
        for (const f of flights) {
          const times = [
            f.onsetMs,
            (f.onsetMs + f.peakMs) / 2,
            f.peakMs,
            (f.peakMs + f.endMs) / 2,
            f.endMs,
          ]
          const clear = times.filter(
            (ms) => !observer.direction(f.sampleMotion(ms)!.position).occluded,
          )
          if (!clear.length) continue
          visible++
          expect(query(f.peakMs, f.peakMs)).toContainEqual(f.entry)
          for (const ms of clear) expect(query(ms, ms + 180, true)).toContainEqual(f.entry)
        }
        expect(visible).toBeGreaterThan(0)
      }
    },
    30000,
  )
  it('includes a rising trajectory after its crossing and optical peak were hidden', () => {
    const limb = { latitudeDeg: -42, longitudeDeg: -23, elevationM: 0 }
    const entry = arrivals
      .between(t - 11284, t - 11283)
      .find((e) => e.id.endsWith('2ydbjy.10.-64.0'))!
    const ob = flightObserver(limb)
    const f = numericalSolution(solveTrace(entry, 'classical'))
    expect(ob.direction(entry.positionEcefKm).occluded).toBe(true)
    expect(ob.measureSolution(f, f.peakMs)?.occluded).toBe(true)
    expect(ob.measureSolution(f, t)?.altitudeDeg).toBeGreaterThan(0)
    const query = createNumericalRegion(limb, seed, 'population', 0, 'intact', per)
    expect(query(f.peakMs, f.peakMs)).toContainEqual(entry)
    expect(query(t, t + 180, true)).toContainEqual(entry)
  })
  it.each(['classical', 'thermal'] as const)(
    'owns the %s peak once and reconstructs a cached wake',
    (model) => {
      const end = t + 60_000
      const entry = arrivals
        .between(end - 486, end - 485)
        .find((e) => e.id.endsWith('2ydbk5.-37.-1.1'))!
      const f = numericalSolution(solveTrace(entry, model))
      expect(f.peakMs >= end).toBe(model === 'classical')
      const sky = createNumericalSky(site, seed, model, undefined, 'population', 0, 'intact', per)
      const peaks = (startMs: number, endMs: number) => {
        const found: MotionSolution[] = []
        finish(
          sky.peaks({ startMs, endMs, minimumMg: 0.2 }, (m) => {
            if (m.entry.id === entry.id) found.push(m)
          }),
        )
        return found.map((m) => m.peakMs)
      }
      expect(peaks(f.peakMs - 1, f.peakMs)).toEqual([])
      expect(peaks(f.peakMs, f.peakMs + 1)).toEqual([f.peakMs])
      const at = f.endMs + 125
      const window = { startMs: at, endMs: at, minimumMg: 0.2 }
      const first = finish(sky.exposure(window))
      expect(first.ids).toContain(entry.id)
      expect(finish(sky.exposure(window, new Set(first.ids))).traces).toEqual([])
      expect(finish(sky.exposure({ ...window, minimumMg: 1 })).ids).not.toContain(entry.id)
      const small = createNumericalSky(site, seed, model, 1, 'population', 0, 'intact', per)
      const replay = finish(small.exposure(window))
      expect(small.stats().evictions).toBeGreaterThan(0)
      expect(replay.ids).toEqual(first.ids)
      const restored = motionSolution(replay.traces.find((x) => x.entry.id === entry.id)!)
      expect(restored.sampleMotion(f.peakMs)).toEqual(f.sampleMotion(f.peakMs))
    },
    15000,
  )
})
