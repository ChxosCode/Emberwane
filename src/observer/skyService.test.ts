import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createSkyService } from './skyService'
import type { Command, Job, Reply } from './skyProtocol'
import { defaultConditions } from '../simulation/visibility/environment'

const settings = {
  model: 'thermal' as const,
  profile: 'reference' as const,
  structure: 'intact' as const,
  site: { latitudeDeg: 41, longitudeDeg: -87, elevationM: 100 },
  seed: 123,
  terrain: { width: 1, height: 1, alpha: Uint8Array.of(0) },
}
const jobs: Job[] = [
  { kind: 'exposure', startMs: 1000, endMs: 2000, known: [], minimumMg: 1 },
  {
    kind: 'report',
    request: { ...settings, conditions: defaultConditions, startMs: 0, minimumMg: 1 },
  },
  { kind: 'local', entries: [] },
]
const local = jobs[2]!
class StubWorker {
  static latest: StubWorker
  static throws: 'init' | 'id' | 'cancel' | null = null
  constructor() {
    StubWorker.latest = this
  }
  onmessage?: (event: { data: Reply }) => void
  onerror?: (event: Event) => void
  onmessageerror?: (event: Event) => void
  commands: Command[] = []
  postMessage(cmd: Command) {
    if (StubWorker.throws && StubWorker.throws in cmd) throw new Error('Dispatch failed')
    this.commands.push(cmd)
  }
  terminate = vi.fn()
}
beforeEach(() => vi.stubGlobal('Worker', StubWorker))
afterEach(() => {
  StubWorker.throws = null
  vi.unstubAllGlobals()
})
it.each(['init', 'id'] as const)(
  'retires a worker after a synchronous %s dispatch failure',
  async (when) => {
    const service = createSkyService()
    service.configure(settings)
    StubWorker.throws = when
    const fail = vi.fn()
    service.request(local, vi.fn(), fail)
    const failed = StubWorker.latest
    expect(failed.terminate).toHaveBeenCalledOnce()
    expect(fail).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(fail).toHaveBeenCalledOnce()
    StubWorker.throws = null
    const done = vi.fn()
    service.request(local, done, fail)
    const retry = StubWorker.latest
    expect(retry).not.toBe(failed)
    expect(retry.commands[0]).toMatchObject({ init: settings })
    const reply = { id: 2, kind: 'local' as const, entry: null }
    failed.onmessage!({ data: reply })
    expect(done).not.toHaveBeenCalled()
    retry.onmessage!({ data: reply })
    retry.onmessage!({ data: reply })
    expect(done).toHaveBeenCalledOnce()
    service.close()
  },
)

it.each(['onerror', 'onmessageerror'] as const)(
  'settles simultaneous live requests once on %s',
  async (kind) => {
    const service = createSkyService()
    service.configure(settings)
    const failed = jobs.map(() => vi.fn())
    const done = vi.fn()
    const cancel = jobs.map((job, i) => service.request(job, done, failed[i]!))
    const owner = StubWorker.latest
    owner[kind]!(new Event('error'))
    owner[kind]!(new Event('error'))
    cancel[1]!()
    await Promise.resolve()
    expect(failed.map((f) => f.mock.calls.length)).toEqual([1, 0, 1])
    expect(owner.terminate).toHaveBeenCalledOnce()
    expect(done).not.toHaveBeenCalled()
  },
)

it('interrupts only the still-live work if cancellation cannot be posted', async () => {
  const service = createSkyService()
  service.configure(settings)
  const fail = vi.fn()
  const cancel = service.request(local, vi.fn(), fail)
  service.request(jobs[0]!, vi.fn(), fail)
  StubWorker.throws = 'cancel'
  expect(cancel).not.toThrow()
  await Promise.resolve()
  expect(fail).toHaveBeenCalledOnce()
  expect(StubWorker.latest.terminate).toHaveBeenCalledOnce()
})

it('replays surviving jobs on a fresh owner and ignores all replies of a stalled worker', () => {
  const service = createSkyService()
  service.configure(settings)
  const done = vi.fn(),
    fail = vi.fn()
  const cancel = jobs.map((job) => service.request(job, done, fail))
  const stalled = StubWorker.latest
  cancel[0]!()
  service.restart()
  const retry = StubWorker.latest
  expect(retry.commands).toEqual([
    { init: settings },
    { id: 2, job: jobs[1] },
    { id: 3, job: jobs[2] },
  ])
  const reply = { id: 3, kind: 'local' as const, entry: null }
  stalled.onmessage!({ data: reply })
  stalled.onerror!(new Event('error'))
  expect(done).not.toHaveBeenCalled()
  retry.onmessage!({ data: reply })
  expect(done).toHaveBeenCalledOnce()
  expect(fail).not.toHaveBeenCalled()
  service.close()
})

it('rejects a malformed report without installing a partial result', async () => {
  const service = createSkyService()
  service.configure(settings)
  const failed = vi.fn(),
    done = vi.fn()
  service.request(jobs[1]!, done, failed)
  StubWorker.latest.onmessage!({ data: { id: 1, kind: 'report' } as Reply })
  await Promise.resolve()
  expect(failed).toHaveBeenCalledOnce()
  expect(done).not.toHaveBeenCalled()
  expect(StubWorker.latest.terminate).toHaveBeenCalledOnce()
})

it('replaces only terrain-dependent reports without interrupting exposure or ranking', () => {
  const service = createSkyService()
  service.configure(settings)
  const report = vi.fn(),
    complete = vi.fn(),
    failed = vi.fn()
  service.request(jobs[1]!, report, failed)
  service.request(jobs[0]!, complete, failed)
  service.request(local, complete, failed)
  const owner = StubWorker.latest
  const terrain = { ...settings.terrain, alpha: Uint8Array.of(255) }
  service.configure({ ...settings, terrain })
  expect(service.terrainRevision.value).toBe(1)
  expect(owner.commands.at(-1)).toMatchObject({ terrain, revision: 1 })
  expect(owner.terminate).not.toHaveBeenCalled()
  owner.onmessage!({ data: { id: 1, error: 'retired' } })
  owner.onmessage!({
    data: { id: 2, kind: 'exposure', window: { startMs: 1000, endMs: 2000, ids: [], traces: [] } },
  })
  owner.onmessage!({ data: { id: 3, kind: 'local', entry: null } })
  expect(report).not.toHaveBeenCalled()
  expect(complete).toHaveBeenCalledTimes(2)
  expect(failed).not.toHaveBeenCalled()
  service.configure({ ...settings, terrain })
  expect(service.terrainRevision.value).toBe(1)
  service.close()
})
