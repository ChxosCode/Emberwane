import { createSkyTasks } from './skyTasks'
import { referenceMeteor } from '../scenarios/meteors/fixture'
import { assert, describe, expect, it } from 'vitest'
import { createSightings } from '../simulation/visibility/sightings'
import { defaultConditions } from '../simulation/visibility/environment'
import { geodeticToEcef } from '../astronomy/earth'
import { magnitude, subtract } from '../astronomy/vector'
import { neighbor, neighborStart, summarize } from './skyReport'
import { clearHorizon, terrainBlocks } from './terrain'

const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const query = createSightings(site, 837294)
const peaks = query(start, start + 60000, defaultConditions)
const report = summarize(start, peaks)

describe('All-sky minute and reference observer', () => {
  it('reaches a bright meteor beyond the local entry inspector', () => {
    const best = report.brightest!
    expect(best.receivedMag).toBeCloseTo(1.73, 2)
    expect(best.receivedMs - start).toBeCloseTo(51964, -1)
    const origin = geodeticToEcef({ ...site, elevationM: 120000 })
    expect(magnitude(subtract(origin, best.flight.entry.positionEcefKm))).toBeGreaterThan(150)
    expect(best.inField).toBe(false)
    expect(best.seen).toBe(false)
  })
  it('counts the reference field only and selects nonzero candidates', () => {
    expect(report.candidates.length).toBeLessThan(peaks.length)
    expect(report.candidates.every((s) => s.probability > 0)).toBe(true)
    expect(report.expected).toBeCloseTo(
      peaks.filter((s) => s.inField).reduce((n, s) => n + s.referenceProbability, 0),
    )
    expect(report.seen).toBe(report.candidates.filter((s) => s.seen).length)
    expect(report.easiest?.probability).toEqual(Math.max(...peaks.map((s) => s.probability)))
    const hidden = summarize(start, [])
    expect(hidden.brightest).toBeNull()
    expect(hidden.easiest).toBeNull()
    expect(neighbor(hidden, 'next', start)).toBeUndefined()
  })
  it('uses stable IDs when multiple peaks share a timestamp', () => {
    const [a, b, c] = report.candidates
    const twin = { ...b!, flight: { ...b!.flight, peakMs: a!.flight.peakMs }, seen: false }
    const third = { ...c!, seen: true }
    const pair = summarize(start, [a!, twin, third])
    expect(neighbor(pair, 'next', a!.flight.peakMs, a!.flight.entry.id)).toBe(twin)
    expect(neighbor(pair, 'previous', twin.flight.peakMs, twin.flight.entry.id)).toBe(a)
    expect(neighbor(pair, 'sighting', a!.flight.peakMs, a!.flight.entry.id)).toBe(third)
    expect(neighborStart(start, 'sighting')).toBe(start + 60000)
    expect(neighborStart(start, 'previous')).toBe(start - 60000)
  })
  it('separates no peaks, wholly obscured light and received light below threshold', () => {
    const blocked = createSightings(site, 837294, () => true)
    const hidden = summarize(start, blocked(start, start + 60000, defaultConditions))
    expect(hidden).toMatchObject({ candidates: [], brightest: null, obscured: true })
    expect(summarize(start, [])).toMatchObject({ candidates: [], brightest: null, obscured: false })
    const dim = summarize(
      start,
      query(start, start + 60000, { ...defaultConditions, limit: -5 }, 0.2),
    )
    expect(dim).toMatchObject({ candidates: [], easiest: null, obscured: false })
    expect(dim.brightest?.receivedMag).toBeCloseTo(1.73, 2)
  })
})
it('samples the foreground alpha in local azimuth and elevation independently of the viewport', () => {
  const mask = {
    height: 3,
    width: 4,
    alpha: Uint8Array.from([0, 0, 0, 0, 127, 0, 128, 255, 255, 255, 255, 255]),
  }
  for (const azimuthDeg of [0, 120, 240, 360, -120]) {
    expect(terrainBlocks(mask, { altitudeDeg: 0, azimuthDeg })).toBe(true)
    expect(terrainBlocks(mask, { altitudeDeg: 30, azimuthDeg })).toBe(false)
    expect(terrainBlocks(mask, { altitudeDeg: 1, azimuthDeg: azimuthDeg + 60 })).toBe(false)
    expect(terrainBlocks(mask, { altitudeDeg: -1, azimuthDeg: azimuthDeg + 60 })).toBe(true)
  }
})

it('removes a replaced reference from the generated report before choosing winners', () => {
  const { values, epoch, site } = referenceMeteor()
  const config = {
    seed: values.source.seed,
    profile: 'reference',
    model: 'empirical',
    structure: 'intact',
    site,
    terrain: clearHorizon,
  } as const
  function report(excluded: string[]) {
    const run = createSkyTasks({ ...config, excluded })
    const data = run({
      kind: 'report',
      request: { ...config, startMs: epoch, minimumMg: 0.2, conditions: defaultConditions },
    }).next()
    assert(data.done && data.value.kind === 'report')
    return data.value.report
  }
  const before = report([])
  const after = report([values.source.id])
  const found = before.candidates.find((e) => e.flight.entry.id === values.source.id)!
  expect(after.candidates).toEqual(before.candidates.filter((e) => e !== found))
  expect(after.expected).toBeCloseTo(before.expected - found.referenceProbability, 10)
  expect(after.brightest?.flight.entry.id).not.toBe(values.source.id)
})

it('selects an upcoming crossing by contrast without requiring a fixed-field sighting', () => {
  const first = {
    ...report.brightest!,
    receivedMag: 1,
    probability: 0.72,
    seen: false,
    inField: false,
    bestMs: start + 550,
  }
  const later = { ...first, probability: 0.98, bestMs: start + 950 }
  const faint = { ...first, probability: 0.1, seen: true, bestMs: start + 1200 }
  const hidden = { ...first, probability: 1, cloudObscured: true as const, bestMs: start + 1500 }
  const group = summarize(start, [first, later, faint, hidden])
  expect(neighbor(group, 'crossing', start)).toBe(later)
  expect(neighbor(group, 'crossing', later.bestMs)).toBeUndefined()
  expect(neighbor(summarize(start, [first]), 'crossing', start)).toBe(first)
})
