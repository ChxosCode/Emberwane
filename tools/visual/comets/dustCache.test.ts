import { expect, it, vi } from 'vitest'
import { createDustCache } from '../../../src/astronomy/comets/dustCache'
import {
  dustSize,
  type DustJob,
  type DustReply,
  type DustRequest,
} from '../../../src/astronomy/comets/dustProtocol'

const hour = 3_600_000
const start = Date.parse('2007-01-15T03:00Z')
const request = (hours = 0): DustRequest => ({
  id: 'mcnaught',
  site: { latitudeDeg: -34, longitudeDeg: 18, elevationM: 100 },
  utcMs: start + hours * hour,
})

function setup() {
  const invalidate = vi.fn()
  const pending: DustJob[] = []
  const workers: Worker[] = []
  const cache = createDustCache(invalidate, () => {
    const worker = {
      postMessage(job: DustJob) {
        pending.push(structuredClone(job))
      },
      terminate: vi.fn(),
    } as unknown as Worker
    workers.push(worker)
    return worker
  })
  function reply(error = '', owner = workers.at(-1)!) {
    const { serial, request } = pending.shift()!
    const data: DustReply = error
      ? { serial, error }
      : {
          serial,
          ms: 9,
          frame: {
            ...request,
            data: new Uint8Array(dustSize * dustSize * 4),
            particles: 100,
            clippedFraction: 0,
            coverageDeg: 20,
          },
        }
    owner.onmessage!({ data } as MessageEvent<DustReply>)
  }
  return { cache, pending, workers, reply, invalidate }
}

it('requires both knots, then fetches ahead and behind with at most four resident maps', () => {
  const { cache, pending, reply, invalidate } = setup()
  expect(cache.read(request())).toBeNull()
  reply()
  expect(cache.read(request(0.125))).toBeNull()
  expect(cache.stats.pending).toBe(true)
  reply()
  const pair = cache.read(request(0.25))!
  expect(pair.mix).toBe(0.25)
  expect(cache.stats).toMatchObject({
    pending: false,
    count: 2,
    bytes: 2_097_152,
    ms: 9,
    intervalHours: 1,
  })
  expect(pending[0]!.request.utcMs).toBe(start + 2 * hour)
  reply()
  expect(pending[0]!.request.utcMs).toBe(start - hour)
  reply()
  expect(invalidate.mock.calls).toEqual([
    [false, true], // first half of the pending pair
    [true, true], // the only change requiring a new sky draw
    [false, true],
    [false, true],
  ])
  expect(pending).toHaveLength(0)
  expect(cache.read(request(1))!.before).toBe(pair.after)
  reply()
  expect(cache.read(request(2))!.before.utcMs).toBe(start + 2 * hour)
  reply()
  expect(cache.stats).toMatchObject({ count: 4, bytes: 4_194_304 })
  expect(cache.read(request(1.25))?.mix).toBe(0.25)
  cache.dispose()
})

it('coalesces scrubs, rejects obsolete maps and isolates a changed observer', () => {
  const { cache, pending, reply, workers, invalidate } = setup()
  for (let i = 0; i <= 20; i++) expect(cache.read(request(i))).toBeNull()
  expect(pending).toHaveLength(1)
  reply()
  expect(cache.stats.count).toBe(0)
  expect(pending[0]!.request.utcMs).toBe(start + 20 * hour)
  reply()
  reply()
  expect(cache.read(request(20.5))!.after.utcMs).toBe(start + 21 * hour)
  const other = request(20.5)
  const moved = { ...other, site: { ...other.site, elevationM: 200 } }
  expect(cache.read(moved)).toBeNull()
  expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  invalidate.mockClear()
  reply('', workers[0]!)
  expect(invalidate).not.toHaveBeenCalled()
  expect(cache.stats.count).toBe(0)
  reply()
  reply()
  expect(cache.read(moved)?.before.site.elevationM).toBe(200)
  cache.dispose()
  reply()
  expect(cache.read(moved)).toBeNull()
  expect(cache.stats.count).toBe(0)
  expect(pending).toHaveLength(0)
})

it('allows retry after a visible failure and keeps a valid pair after failed prefetch', () => {
  const { cache, pending, reply } = setup()
  cache.read(request())
  reply()
  reply('Missing sample')
  expect(cache.stats).toMatchObject({ pending: false, error: 'Missing sample', count: 1 })
  expect(cache.read(request(0.1))).toBeNull()
  expect(pending).toHaveLength(0)
  cache.retry()
  expect(cache.stats.pending).toBe(true)
  expect(pending[0]!.request.utcMs).toBe(start + hour)
  reply()
  reply('Speculative error')
  expect(cache.read(request(0.2))?.mix).toBe(0.2)
  expect(cache.stats.error).toBe('')
  expect(pending).toHaveLength(0)
  expect(cache.read(request(1))).toBeNull()
  expect(pending[0]!.request.utcMs).toBe(start + 2 * hour)
  cache.clear()
  expect(cache.stats).toMatchObject({ pending: false, error: '', bytes: 0 })
})

it('reports an unavailable worker and times out a stalled worker', () => {
  const failed = createDustCache(vi.fn(), () => {
    throw Error('Unavailable')
  })
  expect(failed.read(request())).toBeNull()
  expect(failed.stats.error).toMatch(/worker unavailable/i)
  vi.useFakeTimers()
  try {
    const { cache, workers } = setup()
    cache.read(request())
    vi.advanceTimersByTime(30_000)
    expect(cache.stats.error).toMatch(/timed out/)
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
    cache.retry()
    expect(workers).toHaveLength(2)
    cache.dispose()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})
