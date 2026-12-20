import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { observationWorkspace, type WorkingSnapshot } from '../persistence/workspace'
import { createCheckpointScheduler } from './checkpointScheduler'
import type { WorkspaceCapture } from './workspaceCapture'

const scenario = guideScenario()
const sky = (ms: number) =>
  observationWorkspace(scenario, scenario.sky.epochUtcMs + ms, scenario.opening.view, 1)

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

function setup(saved?: WorkingSnapshot) {
  let ms = 0
  const capture = vi.fn<() => Promise<WorkspaceCapture>>(async () => ({
    ok: true,
    snapshot: sky(ms),
  }))
  const write = vi.fn<(snapshot: WorkingSnapshot, signal: AbortSignal) => Promise<boolean>>(
    async () => true,
  )
  const onFailure = vi.fn()
  const scheduler = createCheckpointScheduler({
    capture,
    write,
    onFailure,
    ...(saved && { saved }),
  })
  return { scheduler, capture, write, onFailure, seek: (at: number) => (ms = at) }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('runs no idle timer and captures a burst only after 700 ms of quiet', async () => {
  const { scheduler, capture, write, seek } = setup()
  expect(scheduler.dirty || scheduler.pending).toBe(false)
  await vi.advanceTimersByTimeAsync(60000)
  for (let t = 0; t < 1000; t += 10) {
    scheduler.mark()
    seek(t)
    vi.advanceTimersByTime(10)
  }
  expect(scheduler.dirty && scheduler.pending).toBe(true)
  expect(vi.getTimerCount()).toBe(1)
  await vi.advanceTimersByTimeAsync(689)
  expect(capture).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(scheduler.dirty || scheduler.pending).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(60000)
  expect(capture).toHaveBeenCalledOnce()
  expect(write).toHaveBeenCalledExactlyOnceWith(sky(990), expect.any(AbortSignal))
})

it('bounds continuous input at five seconds, then captures the final edit', async () => {
  const { scheduler, capture, write, seek } = setup()
  for (let t = 0; t <= 10000; t += 100) {
    seek(t)
    scheduler.mark()
    expect(capture).toHaveBeenCalledTimes(Math.floor(t / 5000))
    await vi.advanceTimersByTimeAsync(100)
  }
  await vi.advanceTimersByTimeAsync(600)
  expect(write.mock.calls.map(([snapshot]) => snapshot)).toEqual([sky(4900), sky(9900), sky(10000)])
  expect(vi.getTimerCount()).toBe(0)
})

it('takes the visible instant immediately and omits unchanged snapshots even after a transfer', async () => {
  const { scheduler, capture, write, seek } = setup(sky(0))
  scheduler.mark()
  expect(await scheduler.flush()).toBe(true)
  expect(write).not.toHaveBeenCalled()
  seek(110.25)
  scheduler.mark()
  const hidden = scheduler.flush()
  seek(120)
  expect(capture).toHaveBeenCalledTimes(2)
  expect(await hidden).toBe(true)
  seek(110.25)
  expect(await scheduler.flush()).toBe(true)
  expect(write).toHaveBeenCalledExactlyOnceWith(sky(110.25), expect.any(AbortSignal))
  expect(vi.getTimerCount()).toBe(0)
})

it('waits for the prior revision and drains only the most recent queued flush', async () => {
  const { scheduler, capture, write, seek } = setup()
  const first = deferred<boolean>()
  const last = deferred<boolean>()
  write.mockReturnValueOnce(first.promise).mockReturnValueOnce(last.promise)
  const start = scheduler.flush()
  await vi.advanceTimersByTimeAsync(0)
  seek(50)
  const queued = scheduler.flush()
  seek(75)
  const newest = scheduler.flush()
  seek(100)
  expect(capture).toHaveBeenCalledTimes(3)
  expect(write).toHaveBeenCalledOnce()
  const idle = vi.fn()
  const drained = scheduler.drain().then(idle)
  first.resolve(true)
  await vi.advanceTimersByTimeAsync(0)
  expect(write.mock.calls.map(([snapshot]) => snapshot)).toEqual([sky(0), sky(75)])
  expect(scheduler.dirty && scheduler.pending).toBe(true)
  expect(idle).not.toHaveBeenCalled()
  last.resolve(true)
  expect(await Promise.all([start, queued, newest])).toEqual([true, true, true])
  await drained
  expect(idle).toHaveBeenCalledExactlyOnceWith(true)
  expect(scheduler.dirty || scheduler.pending).toBe(false)
})

it('never lets a late validation replace the newest persisted input', async () => {
  const { scheduler, capture, write, seek } = setup()
  const slow = deferred<WorkspaceCapture>()
  capture.mockReturnValueOnce(slow.promise)
  const first = scheduler.flush()
  seek(2)
  const second = scheduler.flush()
  await vi.advanceTimersByTimeAsync(0)
  slow.resolve({ ok: true, snapshot: sky(1) })
  await Promise.all([first, second])
  expect(write.mock.calls.at(-1)?.[0]).toEqual(sky(2))
  expect(scheduler.dirty).toBe(false)
})

it('does not mark a later edit clean when a slow write succeeds', async () => {
  const { scheduler, write, seek } = setup()
  const waiting = deferred<boolean>()
  write.mockReturnValueOnce(waiting.promise)
  const request = scheduler.flush()
  await vi.advanceTimersByTimeAsync(0)
  seek(2)
  scheduler.mark()
  waiting.resolve(true)
  expect(await request).toBe(true)
  expect(scheduler.dirty && scheduler.pending).toBe(true)
  await vi.advanceTimersByTimeAsync(700)
  expect(write.mock.calls.at(-1)?.[0]).toEqual(sky(2))
  expect(scheduler.dirty || scheduler.pending).toBe(false)
})

it('does not loop, drop an edit or deduplicate a failed write', async () => {
  const { scheduler, capture, write, onFailure } = setup()
  const incomplete = { ok: false, reason: 'transition', message: 'Study still loading' } as const
  capture.mockResolvedValueOnce(incomplete)
  scheduler.mark()
  await vi.advanceTimersByTimeAsync(60000)
  expect(capture).toHaveBeenCalledOnce()
  expect(onFailure).toHaveBeenCalledWith(incomplete)
  expect(write).not.toHaveBeenCalled()
  expect(scheduler.dirty).toBe(true)
  expect(scheduler.pending).toBe(false)
  capture.mockRejectedValueOnce(new Error('Module missing'))
  expect(await scheduler.flush()).toBe(false)
  expect(onFailure).toHaveBeenLastCalledWith(new Error('Module missing'))
  write.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('Storage offline'))
  expect(await scheduler.flush()).toBe(false)
  scheduler.mark()
  await vi.advanceTimersByTimeAsync(60000)
  expect(write).toHaveBeenCalledTimes(2)
  expect(onFailure).toHaveBeenLastCalledWith(new Error('Storage offline'))
  expect(scheduler.dirty).toBe(true)
  expect(await scheduler.flush()).toBe(true)
  expect(write).toHaveBeenCalledTimes(3)
  expect(scheduler.dirty).toBe(false)
})

it('can cancel a scheduled edit for an explicit transfer and drain without another capture', async () => {
  const { scheduler, capture } = setup()
  scheduler.mark()
  scheduler.cancelPending()
  await scheduler.drain()
  await vi.advanceTimersByTimeAsync(60000)
  expect(capture).not.toHaveBeenCalled()
  expect(scheduler.pending).toBe(false)
  expect(scheduler.dirty).toBe(true)
  expect(await scheduler.flush()).toBe(true)
  expect(capture).toHaveBeenCalledOnce()
})

it('retires an unfinished capture before the captured visit can acquire a slot', async () => {
  const { scheduler, capture, write, onFailure } = setup()
  const delayed = deferred<WorkspaceCapture>()
  capture.mockReturnValueOnce(delayed.promise)
  const pending = scheduler.flush()
  scheduler.retire()
  delayed.resolve({ ok: true, snapshot: sky(1) })
  expect(await pending).toBe(false)
  expect(write).not.toHaveBeenCalled()
  expect(onFailure).not.toHaveBeenCalled()
})

it('aborts the visit signal, drops a waiting write and ignores later edits on retirement', async () => {
  const { scheduler, capture, write, seek } = setup()
  const writing = deferred<boolean>()
  write.mockReturnValueOnce(writing.promise)
  const pending = scheduler.flush()
  await vi.advanceTimersByTimeAsync(0)
  seek(100)
  const queued = scheduler.flush()
  scheduler.mark()
  scheduler.retire()
  expect(write.mock.calls[0]?.[1].aborted).toBe(true)
  writing.resolve(true)
  expect(await pending).toBe(false)
  expect(await queued).toBe(false)
  scheduler.mark()
  expect(await scheduler.flush()).toBe(false)
  expect(scheduler.dirty || scheduler.pending).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  expect(capture).toHaveBeenCalledTimes(2)
  expect(write).toHaveBeenCalledOnce()
})
