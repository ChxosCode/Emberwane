import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { solveMotion, traceBytes } from '../simulation/solutions'
import { geminidShower } from '../simulation/showers'
import { prepareScenarioCoverage } from './scenarioCoverage'
import { createSkyBuffer } from './skyBuffer'
import { skyStamp, type Command, type Reply } from './skyProtocol'
import { createSkyService } from './skyService'
import { clearHorizon } from './terrain'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const config = {
  site,
  terrain: clearHorizon,
  seed: 837294,
  model: 'thermal',
  profile: 'reference',
  structure: 'intact',
} as const
const startMs = Date.UTC(2026, 11, 14, 8, 1, 26)
const endMs = startMs + 1000
const entry = createArrivals(config.seed).between(startMs, endMs, entryRegion(site, 150))[0]!
const trace = solveMotion(entry, 'thermal')
const withFlight = { startMs, endMs, traces: [trace], ids: [entry.id] }
const empty = { startMs, endMs, traces: [], ids: [] }
const workers: Stub[] = []

class Stub {
  posted: Command[] = []
  onmessage?: (message: { data: Reply }) => void
  terminate = vi.fn()
  constructor() {
    workers.push(this)
  }
  postMessage(command: Command) {
    this.posted.push(command)
  }
  reply(result: object) {
    const init = this.posted[0]
    const request = this.posted[1]
    if (!init || !('init' in init) || !request || !('job' in request)) throw Error('Missing job')
    const stamp = skyStamp(init.init, request.job, init.generation, init.revision)
    this.onmessage?.({ data: { id: request.id, stamp, ...result } as Reply })
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('Worker', Stub)
})
afterEach(() => {
  workers.length = 0
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('transfers the validated second including flights that start after the opening frame', async () => {
  const at = startMs + 0.125
  const request = prepareScenarioCoverage(config, at, 0.2, new AbortController().signal)
  const worker = workers[0]!
  expect(worker.posted[1]).toMatchObject({
    job: { kind: 'exposure', startMs, endMs, priority: 'current', known: [] },
  })
  worker.reply({ kind: 'exposure', window: withFlight })
  const result = await request
  expect(result.motions).toEqual([])
  expect(result.matches(config, at, 0.2)).toBe(true)
  expect(result.matches(config, at + 0.25, 0.2)).toBe(false)
  expect(result.matches(config, at, 1)).toBe(false)
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(worker.posted).toHaveLength(2)
  const active = createSkyService()
  active.configure(config)
  const buffer = createSkyBuffer(active, vi.fn())
  expect(buffer.install(result, config)).toBe(true)
  expect(buffer.read(at, 0.2, false)).toEqual([])
  expect(buffer.read(entry.utcMs, 0.2, false)?.[0]?.entry.id).toBe(entry.id)
  expect(buffer.stats()).toMatchObject({ windows: 1, entries: 1, bytes: traceBytes(trace) })
  expect(workers).toHaveLength(1)
  expect(buffer.install(result, config)).toBe(false)
  expect(result.matches(config, at, 0.2)).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  active.close()
})

it('leaves the old page intact until a matching opening is accepted', async () => {
  const active = createSkyService()
  const other = { ...config, seed: 720 }
  active.configure(other)
  const buffer = createSkyBuffer(active, vi.fn())
  expect(buffer.read(startMs, 0.2, false)).toBeNull()
  workers[0]!.reply({ kind: 'exposure', window: empty })
  expect(buffer.read(startMs, 0.2, false)).toEqual([])
  const task = prepareScenarioCoverage(config, entry.utcMs, 0.2, new AbortController().signal)
  workers[1]!.reply({ kind: 'exposure', window: withFlight })
  const ready = await task
  expect(ready.motions[0]?.entry.id).toBe(entry.id)
  expect(buffer.install(ready, other)).toBe(false)
  expect(buffer.read(startMs, 0.2, false)).toEqual([])
  expect(workers[0]!.terminate).not.toHaveBeenCalled()
  active.configure(config)
  expect(buffer.install(ready, config)).toBe(true)
  expect(buffer.read(entry.utcMs, 0.2, false)?.[0]).toBe(ready.motions[0])
  active.close()
})

it('pins the requested site and shower revision when the caller changes them during loading', async () => {
  const source = { ...config, site: { ...site }, shower: { ...geminidShower } }
  const task = prepareScenarioCoverage(source, startMs, 0.2, new AbortController().signal)
  source.shower.calibrationVersion++
  source.site.latitudeDeg++
  workers[0]!.reply({ kind: 'exposure', window: empty })
  const ready = await task
  expect(ready.matches(config, startMs, 0.2)).toBe(true)
  expect(ready.matches({ ...config, site: source.site }, startMs, 0.2)).toBe(false)
  expect(ready.matches({ ...config, shower: source.shower }, startMs, 0.2)).toBe(false)
})

it('distinguishes an empty interval from pending work and ignores a late reply after cancel', async () => {
  const controller = new AbortController()
  const first = prepareScenarioCoverage(config, startMs, 0.2, controller.signal)
  controller.abort()
  await expect(first).rejects.toMatchObject({ name: 'AbortError' })
  expect(workers[0]!.posted.at(-1)).toEqual({ cancel: 1 })
  expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  await expect(
    prepareScenarioCoverage(config, startMs, 0.2, controller.signal),
  ).rejects.toMatchObject({ name: 'AbortError' })
  expect(workers).toHaveLength(1)
  const next = prepareScenarioCoverage(config, entry.utcMs, 0.2, new AbortController().signal)
  workers[0]!.reply({ kind: 'exposure', window: withFlight })
  workers[1]!.reply({ kind: 'exposure', window: empty })
  expect((await next).motions).toEqual([])
  expect(workers[1]!.terminate).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it.each([
  {
    cause: 'stale stamp',
    issue: 'invalid',
    reply: { kind: 'exposure', window: empty, stamp: 'old' },
  },
  {
    cause: 'unreferenced ID',
    issue: 'invalid',
    reply: { kind: 'exposure', window: { ...empty, ids: ['absent'] } },
  },
  { cause: 'resource limit', issue: 'resources', reply: { error: 'memory', issue: 'resources' } },
])('rejects an invalid or failed opening ($cause)', async ({ issue, reply }) => {
  const task = prepareScenarioCoverage(config, startMs, 0.2, new AbortController().signal)
  workers[0]!.reply(reply)
  await expect(task).rejects.toMatchObject({ issue })
  expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('uses the existing progress-aware stall clock while preparing', async () => {
  const task = prepareScenarioCoverage(config, startMs, 0.2, new AbortController().signal)
  vi.advanceTimersByTime(29000)
  workers[0]!.reply({ progress: 0.7 })
  vi.advanceTimersByTime(29999)
  await Promise.resolve()
  expect(workers[0]!.terminate).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  await expect(task).rejects.toMatchObject({ issue: 'interrupted' })
  expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})
