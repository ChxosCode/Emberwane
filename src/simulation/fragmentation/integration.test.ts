import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { createNumericalRegion } from '../flights/numericalRegion'
import { flightObserver } from '../flights/observer'
import { createNumericalSky } from '../flights/numericalSky'
import { motionSolution, numericalSolution, solveMotion, solveTrace } from '../solutions'
import { referenceLimits } from '../physics/propagate'
import { observedGeminids } from '../physics/observed-data'
import { anchorAtFirstHeight, assessVideo, observationCases, spatialReadings } from './observations'
import { structuralSettings } from './settings'
import { previousUtc } from '../solutions/interpolation'

const seed = 837294
const example = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(seed).between(t, t + 1, entryRegion(example, 150))[0]!
function drain<T>(job: Generator<number, T>) {
  let next = job.next()
  while (!next.done) next = job.next()
  return next.value
}

describe('Whole-sky fragmentation', () => {
  it('uses one reproducible structural assignment for every root, unaffected by traversal order', () => {
    const entries = createArrivals(seed).between(t, t + 1000)
    const draws = entries.map((e) => structuralSettings(e, 'mixed', 'mixture'))
    expect(
      entries
        .slice()
        .reverse()
        .map((e) => structuralSettings(e, 'mixed', 'mixture'))
        .reverse(),
    ).toEqual(draws)
    expect(new Set(draws.map((d) => d?.mode)).size).toBe(5)
    expect(entries.map((e) => structuralSettings(e, 'mixed', 'mixture', 1))).not.toEqual(draws)
    expect(structuralSettings(entry, 'intact')).toBeUndefined()
  })
  it('recovers visible descendants and their root peaks from independently solved whole-Earth crossings', () => {
    const from = Date.UTC(2026, 11, 4)
    const entries = createArrivals(seed).between(
      from - referenceLimits.maxTimeS * 1000,
      from + 1_000_001,
    )
    const sites = [
      { latitudeDeg: 38, longitudeDeg: 96, elevationM: -400 },
      { latitudeDeg: -35, longitudeDeg: -17, elevationM: 0 },
      { latitudeDeg: 12, longitudeDeg: 0, elevationM: 10000 },
      { latitudeDeg: 63, longitudeDeg: 117, elevationM: 200 },
      { latitudeDeg: 90, longitudeDeg: -180, elevationM: 0 },
      { latitudeDeg: -50, longitudeDeg: -150, elevationM: 0 },
    ]
    const regions = sites.map((site) => ({
      observer: flightObserver(site),
      query: createNumericalRegion(site, seed, 'mixture', 0, 'combined'),
    }))
    let found = 0
    for (const e of entries) {
      const f = motionSolution(
        solveMotion(e, 'thermal', 'mixture', 0, structuralSettings(e, 'combined', 'mixture')),
      )
      for (const { query, observer } of regions) {
        for (const c of f.system!.branches) {
          if (c.kind === 'parent') continue
          for (const at of [c.startMs, c.peakMs, previousUtc(c.endMs)]) {
            const p = c.sampleMotion(at)
            if (!p || observer.direction(p.position).occluded) continue
            found++
            expect(query(at, at, true)).toContainEqual(e)
            expect(query(f.peakMs, f.peakMs)).toContainEqual(e)
          }
        }
      }
    }
    expect(found).toBeGreaterThan(10)
  }, 20000)
  it('recovers one root population and its final wake with no cached motion', () => {
    const sky = createNumericalSky(example, seed, 'thermal', 1, 'reference', 0, 'combined')
    const original = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: structuralSettings(entry, 'combined')! }),
    )
    const bounds = { startMs: original.endMs + 120, endMs: original.endMs + 120, minimumMg: 100 }
    const all = drain(sky.exposure(bounds))
    const hit = all.traces.find((t) => t.entry.id === entry.id)!
    expect(hit.layout!.branches.length).toBeGreaterThan(4)
    expect(sky.stats().bytes).toBe(0)
    expect(motionSolution(hit).sampleMotion(original.peakMs)).toEqual(
      original.sampleMotion(original.peakMs),
    )
    const ids: string[] = []
    drain(
      sky.peaks({ startMs: original.peakMs, endMs: original.peakMs + 1, minimumMg: 100 }, (s) =>
        ids.push(s.entry.id),
      ),
    )
    expect(ids.filter((id) => id === entry.id)).toHaveLength(1)
    expect(drain(sky.exposure(bounds)).ids).toEqual(all.ids)
  })
})
describe('Fragment optics against video data', () => {
  it('keeps station ordinals, exact frame times and a common anchor for Geminid 22', () => {
    for (const event of observedGeminids) {
      expect(event.lightStation?.length).toBe(event.light.length)
      expect(event.trackStation?.length).toBe(event.track.length)
    }
    const video = observedGeminids.find((e) => e.code === '22c13127')!
    const anchor = anchorAtFirstHeight(video)
    const a = assessVideo(video, observationCases.intact, anchor)
    const b = assessVideo(video, observationCases.dust, anchor)
    const c = assessVideo(video, observationCases.dust, anchor, 16.3)
    expect(a.widthMs).toBeCloseTo(668.66, 1)
    expect(a.leadRms).toBeCloseTo(a.centroidRms!, 8)
    expect(b.widthMs).toBeCloseTo(7.28, 1)
    expect(b.delayMs).toBeCloseTo(-9.65, 1)
    expect(b.stationRms).toHaveLength(3)
    expect(c.lightRms).not.toBe(b.lightRms)
    expect(b.centroidRms).not.toBe(b.leadRms)
    expect(c.joules).toBeCloseTo(b.joules, 6)
    expect(a.lightMatches).toBe(video.light.length)
    expect(b.lightMatches).toBe(video.light.length)
  })
  it('separates leader, brightest point and centroid and rejects remote light', () => {
    expect(spatialReadings([], 40)).toBeNull()
    const r = spatialReadings(
      [
        { distanceM: 3000, opticalW: 1 },
        { distanceM: 2600, opticalW: 3 },
        { distanceM: 0, opticalW: 100 },
      ],
      40,
    )!
    expect(r).toEqual({ leader: 3000, brightest: 2600, centroid: 2700, flux: 4 })
  })
})
