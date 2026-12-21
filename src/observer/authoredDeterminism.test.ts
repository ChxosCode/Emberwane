import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest'
import { caseIds, pins, contracts } from '../../tools/release/authoredCases'
import {
  references,
  primary,
  companion,
  winter,
  startUtc,
  overBudget,
  revised,
} from '../../e2e/fixtures/authored'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { observeAt } from '../astronomy/observation'
import { maskFixture } from '../landscapes/maskFixture'
import { encodeScenarioFile, readScenarioFile } from '../scenarios/file'
import { resolveScenario, type Scenario } from '../scenarios'
import { showerKey } from '../simulation/showers'
import { solveTrace, traceTransfers } from '../simulation/solutions'
import { flightObserver } from '../simulation/flights/observer'
import { createFlight } from '../simulation/flights/model'
import { integrateFrame, LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { observerDraw } from '../simulation/visibility/perception'
import { obstructionFor } from './terrain'
import type { Calculation, CalculationResult } from './flightCalculation'
import { composeFlights, prepareAuthored, type AuthoredSky } from './authoredSky'
import { createAuthoredReports } from './authoredReports'
import { createSkyTasks } from './skyTasks'
import { createEntryView, MARKER_MS } from './entries'
import { ObservationTime, skyStart } from './observationTime'
import { Playback } from './playback'

// Exercise the production preparation/decoder with a deterministic worker
// boundary. The packaged browser journeys separately run the actual workers.
const live = new Set<LocalWorker>()
class LocalWorker {
  onmessage!: (message: { data: CalculationResult }) => void
  constructor() {
    live.add(this)
  }
  terminate() {
    live.delete(this)
  }
  postMessage({ serial, entry, model, experiment, profile, breakup, showerKey }: Calculation) {
    const trace = solveTrace(entry, model, experiment, { profile, ...(breakup && { breakup }) })
    const data = structuredClone(
      { trace, serial, profile, showerKey },
      { transfer: traceTransfers(trace) },
    )
    queueMicrotask(() => this.onmessage({ data }))
  }
}
beforeEach(() => {
  vi.stubGlobal('Worker', LocalWorker)
})
afterEach(() => {
  vi.unstubAllGlobals()
  expect(live.size).toBe(0)
})
const prairie = maskFixture('open-prairie')
const valley = maskFixture('mountain-valley')
const observer = flightObserver(winter.site)
const mask = (s: Scenario) => (s.sky.landscapeId === 'open-prairie' ? prairie : valley)
const prepare = (s: Scenario, previous?: AuthoredSky) =>
  prepareAuthored(s.meteors, s.sky.epochUtcMs, new AbortController().signal, previous)
const bytes = (sky: AuthoredSky) => sky.events.reduce((sum, m) => sum + m.bytes, 0)
const evidence = process.env.EMBER_AUTHORED_DIR
function record(name: string, data: unknown) {
  if (evidence)
    writeFileSync(join(evidence, name + '.json'), JSON.stringify(data, null, 2) + '\n', {
      flag: 'wx',
    })
}
function finish<T>(job: Generator<unknown, T>) {
  let state = job.next()
  while (!state.done) state = job.next()
  return state.value
}
function reports(s: Scenario, active: AuthoredSky, at = s.sky.epochUtcMs) {
  const parsed = resolveScenario(s)
  assert(parsed.ok)
  const { shower } = parsed.resolved
  const { seed, site, model, structure, profile, minimumMg, conditions } = s.sky
  const terrain = mask(s)
  const request = {
    seed,
    site,
    model,
    structure,
    profile,
    minimumMg,
    conditions,
    startMs: at,
    showerKey: showerKey(shower),
  }
  const answer = finish(
    createSkyTasks({ ...request, shower, terrain, excluded: active.excluded })({
      kind: 'report',
      request,
    }),
  )
  assert(answer.kind === 'report')
  const report = finish(
    createAuthoredReports(active, site, terrain).compose(request, answer.report),
  )
  const longitude = observeAt(s.sky, (at - s.sky.epochUtcMs) / 1000, shower).solarLongitudeJ2000Deg
  const local = createEntryView(
    site,
    s.sky.epochUtcMs,
    seed,
    model === 'empirical',
    shower,
    active,
  )(at, longitude, minimumMg)
  const ids = report.candidates.map((c) => c.flight.entry.id)
  const entries = local.timeline.map((e) => e.id)
  for (const group of [ids, entries]) {
    expect(new Set(group).size).toBe(group.length)
    expect(group.filter((id) => active.excluded.includes(id))).toEqual([])
  }
  return {
    entries,
    ids,
    seen: report.candidates.filter((c) => c.seen).map((c) => c.flight.entry.id),
    brightest: report.brightest?.flight.entry.id ?? null,
    easiest: report.easiest?.flight.entry.id ?? null,
    sources: report.sources,
    expected: report.expected,
  }
}
function direct(sky: AuthoredSky, at: number, selected?: string) {
  const background = createFlight(winter.entry, winter.shower)!
  const flights = composeFlights(sky, [background], at)
  const samples: number[] = []
  integrateFrame(
    {
      observer,
      flights,
      utcMs: at,
      selected: selected ? (sky.find(selected)?.solution ?? null) : null,
      eventEmission: (id) => sky.find(id)?.emission,
      selectedEmission: selected ? (sky.find(selected)?.emission ?? null) : null,
      blocked: obstructionFor(prairie),
    },
    (_point, head, wake, _source, color) => {
      samples.push(head, wake, ...(color ?? []))
    },
    0.2,
  )
  return { ids: flights.map((f) => f.entry.id), samples }
}
const fixture = (id: keyof typeof references) => references[id]()
for (const id of caseIds) {
  const pin = pins[id]
  it(
    id + ' ' + pin.title,
    async () => {
      const s = fixture(id)
      const original = await prepare(s)
      const file = encodeScenarioFile(pin.title, { ...s, meteors: [...s.meteors!].reverse() })
      assert(file.ok)
      const review = await readScenarioFile(file.blob)
      assert(review.ok)
      expect(review.value.scenario).toStrictEqual(s)
      const t = performance.now()
      const recovered = await prepare(review.value.scenario)
      const elapsed = performance.now() - t
      expect(recovered.excluded).toEqual(original.excluded)
      expect(recovered.definitions).toEqual(original.definitions)
      const events = recovered.events.map(
        ({ entry, solution, incident, shower, original: source }) => {
          const first = original.find(entry.id)!
          expect(incident).toEqual(first.incident)
          expect(source).toEqual(first.original)
          const { onsetMs, peakMs, endMs, termination, system } = solution
          expect([onsetMs, peakMs, endMs, termination]).toEqual([
            first.solution.onsetMs,
            first.solution.peakMs,
            first.solution.endMs,
            first.solution.termination,
          ])
          const times = [
            onsetMs,
            (onsetMs + peakMs) / 2,
            peakMs,
            (peakMs + endMs) / 2,
            endMs - 0.25,
            endMs,
          ]
          for (const at of times) expect(solution.sample(at)).toEqual(first.solution.sample(at))
          expect(system?.events).toEqual(first.solution.system?.events)
          expect(
            system?.branches.map((b) => [b.id, b.startMs, b.peakMs, b.endMs, b.termination]),
          ).toEqual(
            first.solution.system?.branches.map((b) => [
              b.id,
              b.startMs,
              b.peakMs,
              b.endMs,
              b.termination,
            ]),
          )
          const sight = assessSolution(
            solution,
            observer,
            environmentAtPeak(solution, winter.site, s.sky.conditions, shower),
            obstructionFor(mask(s)),
          )
          const peak = solution.sample(peakMs)
          if (entry.id === pin.id) {
            expect(peakMs).toBe(pin.peak)
            expect(Math.abs(peak!.opticalW - pin.watts)).toBeLessThanOrEqual(pin.watts * 1e-7)
            if (pin.received === null) expect(sight.receivedMag).toBe(Infinity)
            else expect(Math.abs(sight.receivedMag - pin.received)).toBeLessThanOrEqual(1e-8)
          }
          return {
            id: entry.id,
            entry: entry.utcMs,
            source: source.id,
            onsetMs,
            peakMs,
            endMs,
            termination,
            peak,
            branches: system?.branches.map((b) => b.id) ?? [],
            breakup: system?.events ?? [],
            received: Number.isFinite(sight.receivedMag) ? sight.receivedMag : null,
            chance: sight.referenceProbability,
            seen: sight.seen,
          }
        },
      )
      expect(events.some((e) => e.id === pin.id)).toBe(true)
      const replay = reports(s, recovered)
      expect(replay).toEqual(reports(s, original))
      record(id + '.emberwane', review.value)
      record(id, {
        id,
        events,
        replay,
        prepareMs: elapsed,
        trajectoryBytes: bytes(recovered),
        fileBytes: file.blob.size,
      })
    },
    20000,
  )
}

it(
  contracts.cadence,
  async () => {
    const transport = [[1000 / 30], [1000 / 60], [1000 / 120], [8, 41, 17, 26, 430]]
    for (const id of ['A01', 'A03', 'A04', 'A05', 'A09'] as const) {
      const s = fixture(id)
      const sky = await prepare(s)
      const { solution: f } = sky.find(primary)!
      const instants = [
        f.entry.utcMs - 1,
        f.entry.utcMs,
        f.light.intervals[0]!.startS * 1000 + f.entry.utcMs,
        ...(f.system?.events.flatMap((e) =>
          [-0.25, 0, 0.25].map((d) => f.entry.utcMs + e.elapsedS * 1000 + d),
        ) ?? []),
        f.peakMs,
        f.endMs - 0.25,
        f.endMs,
        f.endMs + 40,
        f.endMs + LIGHT_HISTORY_MS + 1,
      ].sort((a, b) => a - b)
      const baseline = instants.map((at) => direct(sky, at))
      for (const cadence of transport) {
        const clock = new Playback(0)
        const time = new ObservationTime(clock, skyStart(s.sky), 0)
        let wall = 0,
          step = 0
        for (const [i, at] of instants.entries()) {
          const end = at - startUtc
          while (wall < end) {
            wall = Math.min(end, wall + cadence[step++ % cadence.length]!)
            clock.present(clock.seconds(wall))
            const frame = composeFlights(sky, [], time.bookmark().utcMs)
            for (const event of frame)
              if ('sampleMotion' in event) event.sampleMotion(time.bookmark().utcMs)
          }
          expect(time.bookmark().utcMs).toBe(at)
          expect(direct(sky, time.bookmark().utcMs)).toEqual(baseline[i])
        }
        for (const [i, at] of [...instants.entries()].reverse()) {
          time.seek(startUtc + 120000, wall)
          expect(direct(sky, time.bookmark().utcMs).ids).toEqual([])
          time.seek(at, wall)
          expect(direct(sky, time.bookmark().utcMs)).toEqual(baseline[i])
        }
      }
      expect(baseline[0]!.samples).toEqual([])
      expect(direct(sky, f.endMs + 40).samples.some((x) => x > 0)).toBe(true)
      if (id !== 'A09') expect(baseline.at(-1)!.ids).toEqual([])
      else {
        const second = sky.find(companion)!.solution
        expect(direct(sky, f.endMs + 40).ids).toEqual([primary, companion])
        expect(direct(sky, f.endMs + LIGHT_HISTORY_MS + 1).ids).toEqual([companion])
        expect(direct(sky, second.endMs + LIGHT_HISTORY_MS + 1).samples).toEqual([])
      }
    }
  },
  20000,
)

it(contracts.branches, async () => {
  const sky = await prepare(fixture('A01'))
  const f = sky.find(primary)!.solution
  for (const [ms, watts, temp, mass, loss, dec] of [
    [
      f.entry.utcMs + 800,
      24.355130230725095,
      720.5975342429585,
      315.9999999964651,
      4.838558336231549e-7,
      0.31307402528072503,
    ],
    [
      f.peakMs,
      4161.574698985956,
      1910.2300854989235,
      137.6362847377858,
      961.9164180898736,
      4.999132713163204,
    ],
    [
      f.endMs - 42,
      170.76857077016362,
      2020.4074796978912,
      0.5654154738200678,
      50.36602861778277,
      70.81692474019853,
    ],
  ] as const) {
    const v = f.sample(ms)!
    expect(Math.abs(v.opticalW - watts)).toBeLessThanOrEqual(watts * 1e-7)
    expect(v.temperatureK).toBeCloseTo(temp, 7)
    expect(v.massMg).toBeCloseTo(mass, 7)
    expect(v.massLossMgS).toBeCloseTo(loss, 8)
    expect(v.decelerationKmS2).toBeCloseTo(dec, 8)
  }
  const cascade = await prepare(fixture('A04'))
  const fragmented = cascade.find(primary)!.solution
  const system = fragmented.system!
  expect(system.branches).toHaveLength(15)
  expect(new Set(system.branches.map((b) => b.id)).size).toBe(15)
  expect(system.events.map((e) => e.kind)).toEqual(['split', ...Array(5).fill('erosion')])
  expect(system.events.map((e) => Math.round(e.elapsedS * 1e6))).toEqual([
    894615, 894615, 921907, 947511, 972178, 996877,
  ])
  expect(fragmented.sample(fragmented.peakMs)!.components).toHaveLength(10)
  expect(reports(fixture('A04'), cascade).sources?.authored.candidates).toBe(1)
  const spectrum = await prepare(fixture('A05'))
  const e = spectrum.find(primary)!.emission!
  assert('signals' in e)
  expect(e.signals(f.peakMs).sodium).toBeCloseTo(1391.631707994673, 7)
  const rgb = e.colorAt(f.peakMs)
  ;[0.739530014327491, 1.1425709153630037, 0.3548319634109776].forEach((channel, i) =>
    expect(rgb[i]).toBeCloseTo(channel, 9),
  )
  expect(spectrum.find(primary)!.solution.sample(f.peakMs)).toEqual(f.sample(f.peakMs))
  expect(direct(spectrum, f.peakMs).samples).not.toEqual(direct(sky, f.peakMs).samples)
})

it(contracts.identity, async () => {
  const s = fixture('A03')
  const twins = await prepare(s)
  const first = twins.find(primary)!,
    other = twins.find(companion)!
  expect(first.solution.sample(first.solution.peakMs)).toEqual(
    other.solution.sample(other.solution.peakMs),
  )
  expect(observerDraw(first.entry, 7)).toBeCloseTo(0.9761291994946077, 12)
  expect(observerDraw(other.entry, 7)).toBeCloseTo(0.03818155580665916, 12)
  const initial = reports(s, twins)
  expect(initial.entries).toHaveLength(25)
  expect(initial.sources?.authored).toMatchObject({ candidates: 2, seen: 1 })
  expect(initial.sources!.authored.expected).toBeCloseTo(1.952202132383917, 12)
  expect(initial.seen).toEqual([companion])
  expect(initial.expected).toBeCloseTo(2.5452818, 6)
  const twinExposure = direct(twins, first.solution.peakMs)
  expect(twinExposure.ids).toEqual([companion, primary])
  const single = await prepare(fixture('A01'))
  const solo = direct(single, first.solution.peakMs)
  expect(solo.samples.length).toBeGreaterThan(0)
  expect(twinExposure.samples).toEqual([...solo.samples, ...solo.samples])
  expect(direct(twins, first.solution.peakMs, primary)).toEqual(twinExposure)
  const one = revised(s, {
    sky: { ...s.sky, conditions: { ...s.sky.conditions, observerSeed: 1 } },
  })
  const both = reports(one, twins)
  expect(both.seen).toEqual([companion, primary])
  expect(both.expected).toBe(initial.expected)
  const otherShower = guideScenario('watchPerseids').sky
  for (let cycle = 0; cycle < 3; cycle++) {
    let live = twins
    for (const change of [
      { seed: 37 },
      { minimumMg: 1000 },
      { shower: otherShower.shower, minimumMg: otherShower.minimumMg },
      { site: { latitudeDeg: 64, longitudeDeg: -22, elevationM: 0 } },
      { conditions: { ...s.sky.conditions, limit: -5 } },
      { landscapeId: 'mountain-valley' as const },
      {},
    ]) {
      const edited = revised(s, { sky: { ...s.sky, ...change } })
      live = await prepare(edited, live)
      expect(live.find(primary)).toBe(first)
      expect(live.find(companion)).toBe(other)
      const measured = reports(edited, live)
      if (change.site || change.conditions) expect(measured.sources!.authored.candidates).toBe(0)
      else expect(measured.sources?.authored).toEqual(initial.sources?.authored)
      if (change.seed) expect(measured.expected).not.toBe(initial.expected)
    }
    expect(reports(s, live)).toEqual(initial)
  }
  const mixed = fixture('A08')
  const active = await prepare(mixed)
  expect(active.find('authored:summer')!.shower.id).toBe('PER')
  expect(reports(mixed, active).sources!.authored.candidates).toBe(2)
})

it(contracts.time, async () => {
  const original = fixture('A09'),
    sky = await prepare(original)
  const fixed = sky.find(primary)!,
    relative = sky.find(companion)!
  let current = sky
  for (const offset of [60000, -60000, 86400000, 0, 60000, 0]) {
    const changed = revised(original, { sky: { ...original.sky, epochUtcMs: startUtc + offset } })
    current = await prepare(changed, current)
    expect(current.find(primary)).toBe(fixed)
    expect(current.find(companion)!.entry.utcMs).toBe(relative.entry.utcMs + offset)
    expect(current.find(companion)!.solution.sample(relative.solution.peakMs + offset)).toEqual(
      relative.solution.sample(relative.solution.peakMs),
    )
  }
  const entries = createEntryView(
    winter.site,
    startUtc,
    winter.values.source.seed,
    false,
    winter.shower,
    current,
  )
  const early = current.find('authored:early')!.entry.utcMs
  expect(entries(early, 262, 1000, early).timeline.map((e) => e.id)).toContain('authored:early')
  expect(entries(startUtc, 262, 1000).timeline.map((e) => e.id)).not.toContain('authored:early')
  const mark = fixed.entry.utcMs + MARKER_MS
  expect(entries(mark - 1, 262, 1000).recent.map((e) => e.id)).toContain(primary)
  expect(entries(mark, 262, 1000).recent.map((e) => e.id)).not.toContain(primary)
  const distant = fixture('A06'),
    moved = await prepare(distant)
  const minute = reports(distant, moved)
  expect(minute.entries).not.toContain(primary)
  expect(minute.ids).not.toContain(primary)
  expect(reports(distant, moved, startUtc + 60000).ids).toContain(primary)
  expect(reports(distant, moved, startUtc + 120000).ids).toContain('authored:horizon')
  const hidden = fixture('A07'),
    dark = await prepare(hidden)
  const report = reports(hidden, dark)
  expect(report.entries).toContain(primary)
  expect(report.ids).not.toContain(primary)
  expect(report.sources!.authored.candidates).toBe(0)
  expect(direct(dark, pins.A01.peak).ids).toEqual([])
  const ridge = dark.find('authored:ridge')!.solution
  const env = environmentAtPeak(ridge, winter.site, hidden.sky.conditions, winter.shower)
  expect(assessSolution(ridge, observer, env, obstructionFor(prairie)).receivedMag).toBeCloseTo(
    4.643044622594054,
    7,
  )
  expect(assessSolution(ridge, observer, env, obstructionFor(valley)).receivedMag).toBe(Infinity)
  const earth = dark.find('authored:earth')!.solution
  expect(
    assessSolution(
      earth,
      observer,
      environmentAtPeak(earth, winter.site, hidden.sky.conditions, winter.shower),
    ).receivedMag,
  ).toBe(Infinity)
})

it(
  contracts.resources,
  async () => {
    const full = fixture('A10')
    const active = await prepare(full)
    expect(active.events).toHaveLength(32)
    expect(bytes(active)).toBeLessThan(32 * 1024 * 1024)
    const stop = new AbortController()
    const progress: number[] = []
    await expect(
      prepareAuthored(full.meteors, startUtc, stop.signal, undefined, (n) => {
        progress.push(n)
        if (n === 3) stop.abort()
      }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(progress).toEqual([1, 2, 3])
    const excessive = overBudget()
    record('budget.emberwane', {
      type: 'emberwane-scenario',
      fileVersion: 2,
      title: 'Five heavy flights',
      scenario: excessive,
    })
    const base = await prepare(revised(excessive, { meteors: excessive.meteors!.slice(0, 4) }))
    const first = base.events[0]!
    expect(bytes(base)).toBeLessThan(32 * 1024 * 1024)
    expect(bytes(base) + first.bytes).toBeGreaterThan(32 * 1024 * 1024)
    await expect(prepare(excessive, base)).rejects.toThrow('32 MiB')
    expect(base.events).toHaveLength(4)
    expect(base.find(first.entry.id)).toBe(first)
    const empty = await prepare(guideScenario(), active)
    expect(bytes(empty)).toBe(0)
    expect(empty.excluded).toEqual([])
    expect(direct(empty, pins.A01.peak).ids).toEqual([winter.entry.id])
    record('limits', {
      count: active.events.length,
      bytes: bytes(active),
      progress,
      four: bytes(base),
      five: bytes(base) + first.bytes,
      afterRelease: bytes(empty),
      workers: live.size,
    })
  },
  20000,
)
