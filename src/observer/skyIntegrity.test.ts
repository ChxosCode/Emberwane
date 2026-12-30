import { afterEach, expect, it, vi } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { withMeteorControls, naturalMeteors } from '../simulation/arrivals/controls'
import { geminidShower, showerKey } from '../simulation/showers'
import { validateSkyResponse } from './skyValidation'
import { solveMotion } from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { createSkyService } from './skyService'
import { createSkyBuffer } from './skyBuffer'
import { createSkyTasks } from './skyTasks'
import { clearHorizon } from './terrain'
import { skyStamp, type Command, type Job, type Reply, type Response } from './skyProtocol'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const config = {
  site,
  seed: 837294,
  terrain: clearHorizon,
  profile: 'reference',
  model: 'thermal',
  structure: 'intact',
} as const
const startMs = Date.UTC(2026, 11, 14, 8, 1, 26)
const entries = createArrivals(config.seed).between(
  startMs,
  startMs + 60000,
  entryRegion(site, 150),
)
const first = solveMotion(entries[0]!, 'thermal')
const second = solveMotion(entries[1]!, 'thermal')
function fixture() {
  let send!: (data: Reply) => void
  const posted: Command[] = []
  class Stub {
    onmessage?: (message: { data: Reply }) => void
    constructor() {
      send = (data) => this.onmessage?.({ data })
    }
    postMessage(message: Command) {
      posted.push(message)
    }
    terminate() {}
  }
  vi.stubGlobal('Worker', Stub)
  const service = createSkyService()
  service.configure(config)
  const buffer = createSkyBuffer(service, () => {})
  function reply(id: number, result: object) {
    const cmd = posted.find((c) => 'id' in c && c.id === id)
    if (!cmd || !('job' in cmd)) throw Error('No such request')
    const init = [...posted].reverse().find((c) => 'init' in c)
    if (!init || !('init' in init)) throw Error('missing init')
    send({
      id,
      stamp: skyStamp(init.init, cmd.job, init.generation, init.revision),
      ...result,
    } as Reply)
  }
  return { posted, service, buffer, reply }
}
afterEach(() => vi.unstubAllGlobals())
function valid() {
  return structuredClone({ startMs, endMs: startMs + 1000, traces: [first], ids: [first.entry.id] })
}

it.each([
  ['missing reference', (w) => w.ids.push('missing')],
  [
    'damaged second trajectory',
    (w) => {
      w.ids.push(second.entry.id)
      w.traces.push({ ...second, knots: new Float64Array(1) })
    },
  ],
  ['duplicate meteor', (w) => w.ids.push(first.entry.id)],
  ['duplicate trace', (w) => w.traces.push(first)],
  ['unreferenced data', (w) => w.traces.push(second)],
  ['nonfinite position', (w) => (w.traces[0]!.knots[1] = NaN)],
  ['incomplete flight', (w) => (w.traces[0] = { ...first, termination: 'step-limit' })],
  ['wrong material', (w) => (w.traces[0] = solveMotion(first.entry, 'thermal', 'mixture'))],
  ['wrong model', (w) => (w.traces[0] = { ...first, model: 'classical' })],
  ['wrong mass', (w) => (w.traces[0] = { ...first, entry: { ...first.entry, massMg: 300 } })],
  [
    'unverified draw keys',
    (w) =>
      (w.traces[0] = {
        ...first,
        entry: { ...first.entry, draws: { physical: 'other', observer: 'other' } },
      }),
  ],
  ['wrong interval', (w) => w.endMs++],
] as [string, (w: ReturnType<typeof valid>) => unknown][])(
  'rejects %s without partial publication',
  (_, damage) => {
    const { buffer, reply, service } = fixture()
    buffer.read(startMs, 0.2, false)
    const window = valid()
    damage(window)
    expect(() => reply(1, { kind: 'exposure', window })).not.toThrow()
    expect(buffer.failed()).toBe(true)
    expect(buffer.timing.value).toBe('idle')
    expect(buffer.stats()).toMatchObject({ entries: 0, windows: 0, bytes: 0 })
    buffer.reset()
    buffer.read(startMs, 0.2, false)
    reply(2, { kind: 'exposure', window: valid() })
    expect(buffer.read(first.entry.utcMs, 0.2, false)?.map((m) => m.entry.id)).toEqual([
      first.entry.id,
    ])
    buffer.reset()
    service.close()
  },
)

function finish(gen: Generator<number, Response>) {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}
const request = {
  ...config,
  model: 'empirical',
  startMs,
  minimumMg: 0.2,
  conditions: defaultConditions,
} as const
const expected = finish(createSkyTasks(request)({ kind: 'report', request }))
if (expected.kind !== 'report') throw Error('Expected report')
const reference = expected.report
it.each([
  ['missing totals', () => ({ startMs, candidates: [] })],
  ['invalid candidate', () => ({ ...reference, candidates: [null] })],
  [
    'invalid sighting time',
    () => {
      const altered = structuredClone(reference)
      const c = altered.candidates[0]!
      altered.candidates[0] = { ...c, referenceMs: c.flight.entry.utcMs + 900000 }
      return altered
    },
  ],
  ['wrong total', () => ({ ...reference, seen: reference.seen + 1 })],
  ['contradictory obstruction', () => ({ ...reference, obscured: true })],
  ['missing obstruction', () => ({ ...reference, obscured: undefined })],
  [
    'invalid probability',
    () => ({
      ...reference,
      candidates: reference.candidates.map((c) => ({ ...c, probability: NaN })),
    }),
  ],
  [
    'other conditions',
    () => {
      const other = { ...request, conditions: { ...defaultConditions, limit: 3 } }
      const value = finish(createSkyTasks(other)({ kind: 'report', request: other }))
      return value.kind === 'report' && value.report
    },
  ],
  [
    'different seed',
    () => {
      const other = { ...request, seed: 999 }
      const value = finish(createSkyTasks(other)({ kind: 'report', request: other }))
      return value.kind === 'report' && value.report
    },
  ],
] as const)('rejects a report with %s while retaining a valid unrelated request', (_, make) => {
  const { service, reply } = fixture()
  service.configure(request)
  const job: Job = { kind: 'report', request }
  const completed = vi.fn(),
    failed = vi.fn()
  service.request(job, completed, failed)
  service.request(job, completed, failed)
  reply(1, { kind: 'report', report: make() })
  reply(2, { kind: 'report', report: reference })
  expect(failed).toHaveBeenCalledOnce()
  expect(completed).toHaveBeenCalledOnce()
  expect(completed.mock.calls[0]![0].report).toEqual(reference)
  service.close()
})

it('promotes a pending page and retries a bad neighbor without evicting the current sky', () => {
  const { posted, buffer, reply, service } = fixture()
  buffer.read(startMs, 0.2, true)
  reply(1, { kind: 'exposure', window: valid() })
  const result = buffer.read(first.entry.utcMs, 0.2, true)
  const prior = buffer.stats()
  expect(posted.at(-1)).toMatchObject({ id: 2, job: { priority: 'next', known: [first.entry.id] } })
  const next = startMs + 1000
  expect(buffer.read(next, 0.2, true)).toBeNull()
  expect(posted.at(-1)).toEqual({ promote: 2, priority: 'current' })
  const nextPage = { startMs: next, endMs: next + 1000, traces: [], ids: ['missing-id'] }
  reply(2, { kind: 'exposure', window: nextPage })
  expect(buffer.failed()).toBe(true)
  expect(buffer.read(first.entry.utcMs, 0.2, false)).toEqual(result)
  expect(buffer.stats()).toEqual(prior)
  buffer.retry()
  buffer.read(next, 0.2, false)
  expect(posted.at(-1)).toMatchObject({
    id: 3,
    job: { priority: 'current', known: [first.entry.id] },
  })
  reply(3, { kind: 'exposure', window: { ...nextPage, ids: [] } })
  expect(buffer.read(next, 0.2, false)).toEqual([])
  expect(buffer.stats().bytes).toBe(prior.bytes)
  buffer.reset()
  service.close()
})

it('retires a corrupted ranking and accepts only the ID of a requested entry', () => {
  const { service, reply } = fixture()
  const job = { kind: 'local' as const, entries: [first.entry] }
  const done = vi.fn(),
    fail = vi.fn()
  for (let i = 0; i < 7; i++) service.request(job, done, fail)
  reply(1, { kind: 'local', entry: { id: first.entry.id, massMg: -1 } })
  reply(2, { kind: 'local', entryId: second.entry.id, intensity: 1 })
  reply(3, { kind: 'local', entryId: first.entry.id, intensity: 1 })
  reply(4, { kind: 'local', entryId: first.entry.id })
  reply(5, { kind: 'local', entryId: first.entry.id, intensity: Infinity })
  reply(6, { kind: 'local', entryId: first.entry.id, intensity: 0 })
  reply(7, { kind: 'local', entryId: null, intensity: 42 })
  expect(done).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ entryId: first.entry.id }))
  expect(fail).toHaveBeenCalledTimes(6)
  service.close()
})

it('rejects a valid-looking result stamped for a different configuration', () => {
  const { service, reply } = fixture()
  service.configure(request)
  const job = { kind: 'report' as const, request }
  const done = vi.fn(),
    fail = vi.fn()
  const changed = { ...request, conditions: { ...request.conditions, observerSeed: 39 } }
  const stamp = skyStamp(request, { kind: 'report', request: changed }, service.generation, 0)
  service.request(job, done, fail)
  reply(1, { kind: 'report', report: reference, stamp })
  expect(fail).toHaveBeenCalledExactlyOnceWith('invalid')
  expect(done).not.toHaveBeenCalled()
  service.close()
})

it('counts forward progress only and resets surviving jobs on a new worker', () => {
  const { service, reply, posted } = fixture()
  service.configure({ ...config, terrain: { ...clearHorizon } })
  const progress = vi.fn(),
    restart = vi.fn(),
    fail = vi.fn(),
    done = vi.fn()
  service.request({ kind: 'local', entries }, done, fail, progress, restart)
  for (const fraction of [0, 0.8, 0.8, 0.31, 0.8]) reply(1, { progress: fraction })
  expect(progress).toHaveBeenCalledExactlyOnceWith(0.8)
  service.restart()
  expect(restart).toHaveBeenCalledOnce()
  expect(posted.at(-2)).toMatchObject({ revision: 1, generation: service.generation })
  reply(1, { progress: 0.03 })
  expect(progress).toHaveBeenNthCalledWith(2, 0.03)
  reply(1, { kind: 'local', entryId: first.entry.id, progress: 1 })
  expect(fail).toHaveBeenCalledExactlyOnceWith('invalid')
  expect(done).not.toHaveBeenCalled()
  service.close()
})

it('does not leave a consumer stuck when a visit throws', () => {
  const { service, reply } = fixture()
  const fail = vi.fn()
  service.request(
    { kind: 'local', entries },
    () => {
      throw Error('Example navigation failure')
    },
    fail,
  )
  expect(() => reply(1, { kind: 'local', entryId: first.entry.id, intensity: 1 })).not.toThrow()
  expect(fail).toHaveBeenCalledExactlyOnceWith('invalid')
  service.close()
})

it('accepts exact adjusted cells and retires worker data only on physical changes', () => {
  const { service } = fixture()
  const initial = service.generation
  const display = withMeteorControls(geminidShower, { ...naturalMeteors, brightness: 12 })
  service.configure({ ...config, shower: display })
  expect(service.generation).toBe(initial)
  const shower = withMeteorControls(geminidShower, {
    ...naturalMeteors,
    activity: 200,
    fireballs: 2,
  })
  service.configure({ ...config, shower })
  expect(service.generation).toBeGreaterThan(initial)
  const physical = service.generation
  service.configure({
    ...config,
    shower: withMeteorControls(shower, { ...shower.meteorControls!, brightness: 5 }),
  })
  expect(service.generation).toBe(physical)
  service.close()
  const adjusted = { ...request, shower, showerKey: showerKey(shower) }
  const job: Job = { kind: 'report', request: adjusted }
  const response = finish(createSkyTasks(structuredClone(adjusted))(job))
  if (response.kind !== 'report') throw Error('Expected report')
  const observed = response.report.candidates.map((c) => c.flight.entry.id)
  expect(observed.some((id) => id.includes('.activity1.'))).toBe(true)
  expect(observed.some((id) => id.includes('.heavy1.'))).toBe(true)
  expect(() => validateSkyResponse(adjusted, job, response)).not.toThrow()
  expect(() => validateSkyResponse(request, job, response)).toThrow()
})
