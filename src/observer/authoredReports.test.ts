import { expect, it } from 'vitest'
import { maskFixture } from '../landscapes/maskFixture'
import { referenceMeteor, valid } from '../scenarios/meteors/fixture'
import { createMeteor, type MeteorValues } from '../scenarios/meteors'
import { destination } from '../scenarios/meteors/placement'
import { numericalSolution, solveTrace } from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { createSightings } from '../simulation/visibility/sightings'
import { entryOrder } from '../simulation/flights/discovery'
import type { AppliedMeteor, AuthoredSky } from './authoredSky'
import { combineReports, createAuthoredReports } from './authoredReports'
import { entryRegion } from '../simulation/arrivals'
import { createEntryView, inLocalRegion, REGION_KM } from './entries'
import { brightestEntry } from './flights'
import { summarize, neighbor, type SkyRequest } from './skyReport'
import { createSkyTasks } from './skyTasks'
import { obstructionFor } from './terrain'

const { values, site, epoch, shower, entry } = referenceMeteor()
const terrain = maskFixture('open-prairie')
const request: SkyRequest = {
  startMs: epoch,
  site,
  seed: values.source.seed,
  model: 'empirical',
  structure: 'intact',
  minimumMg: 0.2,
  profile: 'reference',
  conditions: defaultConditions,
}
function finish<T>(gen: Generator<unknown, T>) {
  let value = gen.next()
  while (!value.done) value = gen.next()
  return value.value
}
function apply(patch: Partial<MeteorValues> = {}): AppliedMeteor {
  const meteor = valid(
    createMeteor(
      {
        ...values,
        profile: 'reference',
        breakup: null,
        spectrum: null,
        appearance: null,
        ...patch,
      },
      epoch,
    ),
  )
  const { definition, incident } = meteor
  const trace = solveTrace(incident, 'experiment', definition.experiment, {
    profile: definition.profile,
    ...(definition.breakup ? { breakup: definition.breakup } : {}),
  })
  return { ...meteor, solution: numericalSolution(trace), emission: null, bytes: 0 }
}
function collection(...events: AppliedMeteor[]): AuthoredSky {
  events.sort((a, b) => entryOrder(a.entry, b.entry))
  return {
    events,
    definitions: events.map((e) => e.definition),
    excluded: events.filter((e) => e.definition.role === 'replacement').map((e) => e.original.id),
    find: (id) => events.find((e) => e.entry.id === id),
  }
}
const blank = summarize(epoch, [])
const applied = apply()
const originalSky = collection(applied)

it('matches the Chicago combined benchmark, keeping the generated model and mass cut independent', () => {
  const local = createEntryView(site, epoch, request.seed, true, shower, originalSky)
  const old = createEntryView(site, epoch, request.seed)(epoch, 262, 0.2)
  const now = local(epoch, 262, 0.2)
  expect(now.timeline).toHaveLength(24)
  expect(now.timeline).not.toContainEqual(entry)
  expect(now.brightest).toBe(applied.entry)
  expect(now).toMatchObject({ activity: old.activity, flux: old.flux, speed: old.speed })
  const task = createSkyTasks({ ...request, terrain, excluded: originalSky.excluded })
  const result = finish(task({ kind: 'report', request }))
  if (result.kind !== 'report') throw Error('Missing generated report')
  const authored = createAuthoredReports(originalSky, site, terrain)
  const report = finish(authored.compose(request, result.report))
  expect(report.candidates).toHaveLength(73)
  expect(report.brightest?.flight.entry.id).toBe(applied.entry.id)
  expect(report.brightest?.receivedMag).toBeCloseTo(-0.7668355, 6)
  expect(report.easiest?.flight.entry.id).toBe(applied.entry.id)
  expect(report.expected).toBeCloseTo(1.56918074, 7)
  expect(report.sources?.generated).toMatchObject({ candidates: 72, seen: 0 })
  expect(report.sources?.authored).toMatchObject({ candidates: 1, seen: 1 })
  expect(report.seen).toBe(1)
  expect(finish(authored.compose({ ...request, minimumMg: 1000 }, blank)).brightest).toBe(
    report.brightest,
  )
  const manual = finish(
    authored.compose({ ...request, conditions: { ...defaultConditions, limit: -5 } }, blank),
  )
  expect(manual.candidates).toHaveLength(0)
  expect(manual.brightest?.flight.entry.id).toBe(applied.entry.id)
  expect(manual.seen).toBe(0)
  expect(finish(authored.compose(request, result.report))).toEqual(report)
  expect(result.report.candidates).toHaveLength(72)
})

it('uses separate half-open entry, marker and emission windows with one root per system', () => {
  const when = epoch + 59500
  const m = apply({ time: { kind: 'relative', offsetMs: 59500 }, breakup: values.breakup })
  expect(m.solution.system!.branches.length).toBeGreaterThan(1)
  expect(m.solution.peakMs).toBeGreaterThan(epoch + 60000)
  const set = collection(m)
  const local = createEntryView(site, epoch, request.seed, false, shower, set)
  expect(local(epoch, 0, 1000).timeline).toEqual([m.entry])
  expect(local(when, 0, 1000).recent).toContain(m.entry)
  expect(local(epoch + 60000, 0, 1000).timeline).not.toContain(m.entry)
  expect(local(when + 11999, 0, 1000).recent).toContain(m.entry)
  expect(local(when + 12000, 0, 1000).recent).not.toContain(m.entry)
  const { compose } = createAuthoredReports(set, site, terrain)
  expect(finish(compose(request, blank)).brightest).toBeNull()
  const startMs = epoch + 60000
  const next = summarize(startMs, [])
  expect(
    finish(compose({ ...request, startMs, earliestUtcMs: m.solution.peakMs }, next)).candidates,
  ).toHaveLength(1)
  expect(
    finish(compose({ ...request, startMs, earliestUtcMs: m.solution.peakMs + 1 }, next)).brightest,
  ).toBeNull()
  expect(finish(compose({ ...request, startMs }, next)).candidates[0]!.flight.entry).toBe(m.entry)
})

it('retains dark and sub-threshold entries and keeps distant or hidden events out of the local region', () => {
  const dark = apply({
    id: 'authored:dark',
    role: 'addition',
    experiment: { ...values.experiment, massMg: 0.01, efficiencyPercent: 0 },
  })
  const distant = apply({ placement: destination(site, 0, 300) })
  const hidden = apply({
    id: 'authored:hidden',
    role: 'addition',
    placement: { latitudeDeg: 64, longitudeDeg: -22 },
  })
  const region = entryRegion(site, REGION_KM)
  expect(inLocalRegion(region, destinationEntry(147))).toBe(true)
  expect(inLocalRegion(region, destinationEntry(148))).toBe(false)
  function destinationEntry(km: number) {
    return apply({ placement: destination(site, 0, km) }).entry.positionEcefKm
  }
  const set = collection(dark, distant, hidden)
  const local = createEntryView(site, epoch, request.seed, true, shower, set)
  const bin = local(entry.utcMs, 0, 1000)
  expect(bin.timeline).toEqual([dark.entry])
  expect(bin.brightest).toBeUndefined()
  expect(bin.recent).toContain(dark.entry)
  const { compose } = createAuthoredReports(set, site, terrain)
  const all = finish(compose(request, blank))
  expect(all.candidates).toHaveLength(1)
  expect(all.brightest?.flight.entry.id).toBe(distant.entry.id)
  expect(all.expected).toBeCloseTo(0.6031811, 6)
  expect(all.seen).toBe(0)
  expect(
    finish(createAuthoredReports(collection(hidden), site, terrain).compose(request, blank))
      .obscured,
  ).toBe(true)
  expect(
    finish(createAuthoredReports(collection(dark), site, terrain).compose(request, blank)).obscured,
  ).toBe(false)
})

it('retains below-threshold generated winners and blocked-only reports through composition', () => {
  const query = createSightings(site, request.seed, obstructionFor(terrain))
  const all = query(epoch, epoch + 60000, { ...defaultConditions, limit: -5 }, 0.2)
  const dim = summarize(epoch, all)
  expect(dim.brightest).not.toBeNull()
  expect(dim.candidates.length).toBe(0)
  expect(combineReports(dim, [])).toMatchObject(dim)
  expect(combineReports({ ...blank, obscured: true }, []).obscured).toBe(true)
  const candidate = finish(
    createAuthoredReports(originalSky, site, terrain).compose(request, blank),
  )
  const winner = { ...dim.brightest!, receivedMag: -3 }
  const report = combineReports({ ...dim, brightest: winner }, candidate.candidates)
  expect(report.brightest).toBe(winner)
  expect(report.easiest).toBe(candidate.easiest)
  expect(report.candidates).toHaveLength(1)
})

it('ranks applied solutions against both numerical models and excludes the claimed source from worker jobs', () => {
  for (const model of ['thermal', 'classical'] as const) {
    const worker = createSkyTasks({ ...request, model, terrain, excluded: originalSky.excluded })
    const local = createEntryView(
      site,
      epoch,
      request.seed,
      false,
      shower,
      originalSky,
    )(epoch, 0, 10)
    const generated = local.timeline.filter((e) => !e.draws)
    const rank = finish(worker({ kind: 'local', entries: generated }))
    if (rank.kind !== 'local') throw Error('No ranking')
    expect(brightestEntry(local.timeline, site, shower, originalSky, rank)).toBe(applied.entry)
    expect(() => finish(worker({ kind: 'local', entries: [entry] }))).toThrow()
    expect(() => finish(worker({ kind: 'local', entries: [applied.entry] }))).toThrow()
    const exposure = finish(
      worker({
        kind: 'exposure',
        startMs: entry.utcMs,
        endMs: entry.utcMs + 2000,
        minimumMg: 100,
        known: [],
      }),
    )
    if (exposure.kind !== 'exposure') throw Error('No exposure')
    expect(exposure.window.ids).not.toContain(entry.id)
  }
})

it('keeps simultaneous Perseids independent of an inactive Geminid stream and navigable after reseeding', () => {
  const summer = referenceMeteor('PER')
  const a = apply({ ...summer.values, role: 'addition', id: 'authored:a', breakup: null })
  const b = apply({ ...summer.values, role: 'addition', id: 'authored:b', breakup: null })
  const set = collection(b, a)
  const startMs = summer.epoch
  const sample = createEntryView(
    site,
    epoch,
    1,
    true,
    shower,
    set,
  )(summer.entry.utcMs, 140, 1000, startMs)
  expect(sample.timeline).toEqual([a.entry, b.entry])
  expect(sample.brightest).toBe(a.entry)
  const { compose } = createAuthoredReports(set, site, terrain)
  const compute = (observerSeed: number) =>
    finish(
      compose(
        { ...request, startMs, conditions: { ...defaultConditions, observerSeed } },
        summarize(startMs, []),
      ),
    )
  const report = compute(1)
  expect(report.candidates).toHaveLength(2)
  expect(report.brightest?.flight.entry).toBe(a.entry)
  expect(neighbor(report, 'next', a.solution.peakMs, a.entry.id)?.flight.entry).toBe(b.entry)
  expect(neighbor(report, 'previous', a.solution.peakMs, b.entry.id)?.flight.entry).toBe(a.entry)
  expect(compute(2).expected).toBe(report.expected)
  expect(compute(1)).toEqual(report)
  expect(Array.from({ length: 64 }, (_, index) => compute(index).seen)).toContain(1)
})

it('uses a Perseid’s applied light in a December Geminid sky and keeps shower statistics intact', () => {
  const summer = referenceMeteor('PER')
  const meteor = apply({
    ...summer.values,
    role: 'addition',
    profile: 'reference',
    breakup: null,
    spectrum: null,
    appearance: null,
    time: { kind: 'absolute', utcMs: entry.utcMs },
  })
  const sky = collection(meteor)
  const view = createEntryView(site, epoch, request.seed, true, shower, sky)
  const bin = view(epoch, 262, 0.2)
  const natural = createEntryView(site, epoch, request.seed)(epoch, 262, 0.2)
  expect(bin.timeline).toHaveLength(natural.timeline.length + 1)
  expect(bin.brightest?.showerId).toBe('PER')
  expect(bin).toMatchObject({
    activity: natural.activity,
    flux: natural.flux,
    speed: natural.speed,
  })
  const generated = finish(createSkyTasks({ ...request, terrain })({ kind: 'report', request }))
  if (generated.kind !== 'report') throw Error('Missing generated report')
  const report = finish(
    createAuthoredReports(sky, site, terrain).compose(request, generated.report),
  )
  expect(report.candidates).toHaveLength(74)
  expect(report.brightest?.flight.entry).toBe(meteor.entry)
  expect(report.brightest?.receivedMag).toBeCloseTo(-2.92, 2)
  expect(report.brightest?.probability).toBe(1)
  expect(report.brightest?.referenceProbability).toBeCloseTo(0.0520969, 6)
  expect(report.sources?.generated.expected).toBe(generated.report.expected)
  expect(report.sources?.authored.candidates).toBe(1)
  expect(report.expected).toBeCloseTo(
    generated.report.expected + report.brightest!.referenceProbability,
    12,
  )
})
