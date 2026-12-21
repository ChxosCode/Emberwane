import { skyStamp } from './skyProtocol'
import { it, expect, vi, afterEach } from 'vitest'
import { createSkyBuffer } from './skyBuffer'
import { createSkyService, type SkyService } from './skyService'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { solveMotion } from '../simulation/solutions'
import type { Command, Reply, Response } from './skyProtocol'
import { createSkyTasks } from './skyTasks'
import { defaultConditions } from '../simulation/visibility/environment'
import { band } from '../landscapes/projection'
import { geminidShower, showerKey } from '../simulation/showers'
import { numericalOnlyShower, testEpoch, testShower, testSite } from '../simulation/showers/fixture'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const terrain = { width: 1, height: 1, alpha: Uint8Array.of(0) }
const config = {
  site,
  terrain,
  profile: 'reference' as const,
  structure: 'intact' as const,
  seed: 837294,
  model: 'thermal' as const,
}
const start = Date.UTC(2026, 11, 14, 8)
const entries = createArrivals(837294).between(start, start + 60000, entryRegion(site, 150))
const samples = entries.slice(0, 3).map((entry) => solveMotion(entry, 'thermal'))

it.each(['empirical', 'thermal'] as const)(
  'bounds %s reports without reusing another pre-start range',
  (model) => {
    const run = createSkyTasks({ ...config, model })
    function report(earliestUtcMs: number) {
      const task = run({
        kind: 'report',
        request: {
          ...config,
          model,
          startMs: start,
          earliestUtcMs,
          minimumMg: 10,
          conditions: defaultConditions,
        },
      })
      let step = task.next()
      while (!step.done) step = task.next()
      if (step.value.kind !== 'report') throw new Error('Expected a report')
      return step.value.report
    }
    const full = report(start)
    expect(full.candidates.length).toBeGreaterThan(1)
    const from = full.candidates.at(-1)!.flight.peakMs
    const partial = report(from)
    expect(partial.startMs).toBe(start)
    expect(partial.candidates).toEqual(full.candidates.slice(-1))
    expect(partial.brightest?.flight.peakMs).toBeGreaterThanOrEqual(from)
    expect(report(start)).toEqual(full)
  },
)

function setup(limit?: number) {
  const calls: {
    start: number
    send: (response: Response) => void
    fail: () => void
    cancel: ReturnType<typeof vi.fn>
  }[] = []
  const request: SkyService['request'] = (job, send, fail) => {
    if (job.kind !== 'exposure') throw new Error()
    const cancel = vi.fn()
    calls.push({ start: job.startMs, send, fail: () => fail('interrupted'), cancel })
    return cancel
  }
  function complete(index: number) {
    const call = calls.at(-1)!
    // Budget-only fixtures need a distinct trace overlapping each requested
    // second. Preserve the actual timestamp in the direct seek case.
    const sample = samples[index]!
    const trace =
      Math.floor(sample.entry.utcMs / 1000) * 1000 === call.start
        ? sample
        : { ...sample, entry: { ...sample.entry, utcMs: call.start } }
    call.send({
      kind: 'exposure',
      window: {
        startMs: call.start,
        endMs: call.start + 1000,
        traces: [trace],
        ids: [trace.entry.id],
      },
    })
  }
  const budget = samples[0]!.knots.byteLength + samples[1]!.knots.byteLength + 1
  return {
    calls,
    complete,
    buffer: createSkyBuffer({ request, generation: 0 }, () => {}, limit ?? budget),
  }
}
it('cancels stale windows and distinguishes incomplete, interrupted and ready sky', () => {
  const { buffer, calls, complete } = setup()
  expect(buffer.read(start, 0.2, false)).toBeNull()
  const t = samples[0]!.entry.utcMs + 12
  expect(buffer.read(t, 0.2, false)).toBeNull()
  expect(calls[0]!.cancel).toHaveBeenCalledOnce()
  calls[1]!.fail()
  expect(buffer.failed()).toBe(true)
  expect(buffer.read(t, 0.2, true)).toBeNull()
  expect(calls).toHaveLength(2)
  buffer.reset()
  buffer.read(t, 0.2, false)
  complete(0)
  expect(buffer.read(t, 0.2, false)?.[0]?.entry.id).toBe(samples[0]!.entry.id)
  expect(buffer.failed()).toBe(false)
})
it('holds off speculative requests that would repeatedly evict their own traces', () => {
  const { buffer, calls, complete } = setup()
  for (let i = 0; i < 3; i++) {
    buffer.read(start, 0.2, true)
    complete(i)
  }
  for (let i = 0; i < 100; i++) buffer.read(start + i, 0.2, true)
  expect(calls).toHaveLength(3)
  expect(buffer.stats().windows).toBe(2)
  buffer.read(start + 1000, 0.2, true)
  expect(calls).toHaveLength(4)
})

class WorkerStub {
  static latest: WorkerStub
  commands: Command[] = []
  constructor() {
    WorkerStub.latest = this
  }
  onmessage?: (msg: { data: Reply }) => void
  postMessage(command: Command) {
    this.commands.push(command)
  }
  stamp(id: number) {
    const init = this.commands[0]
    const cmd = this.commands.find((c) => 'id' in c && c.id === id)
    if (!init || !('init' in init) || !cmd || !('job' in cmd)) throw Error('unknown job')
    return skyStamp(init.init, cmd.job, init.generation, init.revision)
  }
  terminate = vi.fn()
}
afterEach(() => vi.unstubAllGlobals())
it('drops cached pages, pending replies and known IDs across calibration and shower changes', () => {
  vi.stubGlobal('Worker', WorkerStub)
  const service = createSkyService()
  const buffer = createSkyBuffer(service, () => {})
  service.configure(config)
  const t = samples[0]!.entry.utcMs + 12
  expect(buffer.read(t, 0.2, true)).toBeNull()
  const owner = WorkerStub.latest
  const startMs = Math.floor(t / 1000) * 1000
  const window = {
    startMs,
    endMs: startMs + 1000,
    traces: [samples[0]!],
    ids: [samples[0]!.entry.id],
  }
  owner.onmessage!({ data: { id: 1, stamp: owner.stamp(1), kind: 'exposure', window } })
  expect(buffer.read(t, 0.2, true)?.[0]?.entry.id).toBe(samples[0]!.entry.id)
  const newCalibration = {
    ...geminidShower,
    calibrationVersion: geminidShower.calibrationVersion + 1,
  }
  service.configure({ ...config, shower: newCalibration })
  expect(owner.terminate).toHaveBeenCalledOnce()
  expect(buffer.read(t, 0.2, false)).toBeNull()
  const next = WorkerStub.latest
  expect(next.commands[1]).toMatchObject({ job: { kind: 'exposure', known: [] } })
  service.configure({ ...config, shower: testShower })
  expect(next.terminate).toHaveBeenCalledOnce()
  expect(buffer.read(t, 0.2, false)).toBeNull()
  // Even a valid response for the exact same page must stay retired.
  next.onmessage!({ data: { id: 3, stamp: next.stamp(3), kind: 'exposure', window } })
  expect(buffer.read(t, 0.2, false)).toBeNull()
  expect(WorkerStub.latest.commands[0]).toMatchObject({ init: { shower: testShower } })
  WorkerStub.latest.onmessage!({
    data: {
      id: 4,
      stamp: WorkerStub.latest.stamp(4),
      kind: 'exposure',
      window: { ...window, traces: [], ids: [] },
    },
  })
  expect(buffer.read(t, 0.2, false)).toEqual([])
  service.configure({ ...config, shower: testShower, terrain: { ...terrain } })
  expect(buffer.read(t, 0.2, false)).toEqual([])
  service.close()
})
it('requires a matching shower and calibration for reports and rejects foreign ranking entries', () => {
  const run = createSkyTasks(structuredClone({ ...config, shower: testShower }))
  const request = { ...config, startMs: start, minimumMg: 100, conditions: defaultConditions }
  for (const key of [
    showerKey(geminidShower),
    showerKey({ ...testShower, calibrationVersion: testShower.calibrationVersion + 1 }),
  ]) {
    expect(() => run({ kind: 'report', request: { ...request, showerKey: key } }).next()).toThrow(
      'configurations differ',
    )
  }
  expect(() => run({ kind: 'local', entries }).next()).toThrow(/shower/)
})
it('keeps the selected stream across terrain changes, including a numerical-only sky', () => {
  const settings = {
    site: testSite,
    seed: config.seed,
    profile: 'population',
    structure: 'population',
  } as const
  expect(() =>
    createSkyTasks({ ...settings, terrain, model: 'empirical', shower: numericalOnlyShower }),
  ).toThrow(/empirical calibration/)
  for (const shower of [testShower, numericalOnlyShower]) {
    const model = shower.defaults.model
    const run = createSkyTasks(structuredClone({ ...settings, terrain, model, shower }))
    function report() {
      const task = run({
        kind: 'report',
        request: {
          ...settings,
          model,
          showerKey: showerKey(shower),
          conditions: defaultConditions,
          startMs: testEpoch,
          minimumMg: 50,
        },
      })
      let step = task.next()
      while (!step.done) step = task.next()
      if (step.value.kind !== 'report') throw new Error('Expected a report')
      return step.value.report.candidates.map((event) => event.flight.entry)
    }
    const before = report()
    expect(before.length).toBeGreaterThan(0)
    expect(before.every((e) => e.showerId === shower.id)).toBe(true)
    run.replaceTerrain({ ...terrain, alpha: Uint8Array.of(255), projection: band(-40, 90) })
    expect(report()).toEqual([])
    run.replaceTerrain(terrain)
    expect(report()).toEqual(before)
  }
})
it('drops old worker replies and canceled progress across a model switch', () => {
  vi.stubGlobal('Worker', WorkerStub)
  const service = createSkyService()
  service.configure(config)
  const request = {
    kind: 'report' as const,
    request: { ...config, conditions: defaultConditions, startMs: start, minimumMg: 0.2 },
  }
  const receive = vi.fn()
  const fail = vi.fn()
  const progress = vi.fn()
  const abort = service.request(request, receive, fail, progress)
  const old = WorkerStub.latest
  old.onmessage!({ data: { id: 1, stamp: old.stamp(1), progress: 0.3 } })
  abort()
  old.onmessage!({ data: { id: 1, stamp: old.stamp(1), progress: 0.9 } })
  expect(progress).toHaveBeenCalledTimes(1)
  service.request(request, receive, fail)
  service.configure({ ...config, model: 'classical' })
  service.request({ kind: 'local', entries }, receive, fail)
  old.onmessage!({ data: { id: 2, stamp: old.stamp(2), issue: 'superseded', error: 'superseded' } })
  expect(old.terminate).toHaveBeenCalledOnce()
  expect(fail).not.toHaveBeenCalled()
  WorkerStub.latest.onmessage!({
    data: { id: 3, stamp: WorkerStub.latest.stamp(3), kind: 'local', entryId: null },
  })
  expect(receive).toHaveBeenCalledOnce()
  service.close()
})
it('retires pending exposure and ranking work when only the material changes', () => {
  vi.stubGlobal('Worker', WorkerStub)
  const service = createSkyService()
  const done = vi.fn()
  const failed = vi.fn()
  const job = { kind: 'local' as const, entries }
  service.configure(config)
  service.request(job, done, failed)
  const first = WorkerStub.latest
  service.configure({ ...config, profile: 'mixture' })
  service.request(job, done, failed)
  expect(first.terminate).toHaveBeenCalledOnce()
  first.onmessage!({
    data: { id: 1, stamp: first.stamp(1), kind: 'local', entryId: entries[0]!.id, intensity: 1 },
  })
  expect(done).not.toHaveBeenCalled()
  expect(WorkerStub.latest.commands[0]).toMatchObject({ init: { profile: 'mixture' } })
  service.close()
})
it('replaces a pending worker on a structure-only change and rejects an inconsistent report', () => {
  vi.stubGlobal('Worker', WorkerStub)
  const service = createSkyService()
  service.configure(config)
  const finish = vi.fn()
  service.request({ kind: 'local', entries }, finish, vi.fn())
  const retired = WorkerStub.latest
  const changed = { ...config, structure: 'mixed' as const }
  service.configure(changed)
  retired.onmessage!({ data: { id: 1, stamp: retired.stamp(1), kind: 'local', entryId: null } })
  expect(finish).not.toHaveBeenCalled()
  expect(retired.terminate).toHaveBeenCalledOnce()
  const task = createSkyTasks(changed)({
    kind: 'report',
    request: { ...config, conditions: defaultConditions, minimumMg: 100, startMs: start },
  })
  expect(() => task.next()).toThrow('configurations differ')
  service.close()
})
it('reuses complete reports, returns cloneable peaks and isolates conditions and observer seed', () => {
  const run = createSkyTasks(config)
  function report(observerSeed: number, limit: number) {
    const job = run({
      kind: 'report',
      request: {
        ...config,
        startMs: start + 60000,
        minimumMg: 100,
        conditions: { ...defaultConditions, observerSeed, limit },
      },
    })
    let result = job.next()
    while (!result.done) result = job.next()
    if (result.value.kind !== 'report') throw new Error()
    return result.value.report
  }
  const a = report(1, 6.5)
  expect(a.candidates.length).toBeGreaterThan(0)
  expect(report(1, 6.5)).toBe(a)
  expect(structuredClone(a)).toEqual(a)
  expect(report(99, 6.5).expected).toBe(a.expected)
  expect(report(1, 3).expected).toBeLessThan(a.expected)
})

it('evicts oversized history on a paused step to the next cached second', () => {
  const { buffer, complete, calls } = setup(1)
  buffer.read(start, 0.2, true)
  complete(0)
  buffer.read(start, 0.2, true)
  complete(1)
  expect(buffer.stats().windows).toBe(2)
  buffer.read(start + 1000, 0.2, false)
  expect(buffer.stats().windows).toBe(1)
  expect(buffer.stats().bytes).toBe(buffer.stats().workingBytes)
  expect(calls).toHaveLength(2)
  buffer.reset()
})
