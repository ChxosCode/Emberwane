import { effectScope, ref, shallowRef } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { defaultConditions } from '../simulation/visibility/environment'
import { useSkyReport } from './useSkyReport'
import type { SkyService } from './skyService'
import { createSkyTasks } from './skyTasks'
import { clearHorizon } from './terrain'

const injected = vi.hoisted(() => vi.fn())
vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  inject: injected,
  onBeforeUnmount: vi.fn(),
}))
const options = {
  model: 'empirical',
  profile: 'reference',
  structure: 'intact',
  seed: 837294,
  minimumMg: 0.2,
  site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  conditions: defaultConditions,
  startMs: Date.UTC(2026, 11, 14, 8),
} as const
function search(mode: 'on-demand' | 'live' = 'on-demand', epoch = options.startMs) {
  vi.useFakeTimers()
  const calls: Parameters<SkyService['request']>[] = []
  const inspect = vi.fn(),
    restart = vi.fn()
  const composition = shallowRef<import('./authoredReports').AuthoredReports | null>(null)
  injected.mockReturnValue({
    terrainRevision: ref(0),
    composition,
    restart,
    request: (...args: Parameters<SkyService['request']>) => {
      calls.push(args)
      return vi.fn()
    },
  })
  const scope = effectScope()
  const ui = scope.run(() => useSkyReport(() => options, inspect, mode))!
  if (mode === 'on-demand') ui.find('sighting', options.startMs, epoch)
  const tasks = createSkyTasks({ ...options, terrain: clearHorizon })
  function complete() {
    const [job, done] = calls.at(-1)!
    const it = tasks(job)
    let r = it.next()
    while (!r.done) r = it.next()
    done(r.value)
  }
  return { ui, calls, complete, inspect, restart, scope, composition }
}
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('preserves the search continuation through an exception while opening a sighting', () => {
  const { ui, calls, inspect, complete, scope } = search()
  complete()
  expect(ui.minute.value).toBe(1)
  inspect.mockImplementationOnce(() => {
    throw Error('Interrupted navigation')
  })
  expect(() => complete()).not.toThrow()
  expect(ui.failed.value).toBe(true)
  expect(ui.searching.value).toBe(false)
  expect(ui.phase.value).toBe('idle')
  ui.retry()
  expect(calls[2]![0]).toEqual(calls[1]![0])
  complete()
  expect(inspect).toHaveBeenCalledTimes(2)
  expect(inspect.mock.calls[1]).toEqual(inspect.mock.calls[0])
  expect(ui.phase.value).toBe('idle')
  expect(ui.failed.value).toBe(false)
  scope.stop()
})

it('offers retry for interruptions and no observing advice for calculation limits', () => {
  const { ui, calls, inspect, scope } = search()
  calls[0]![2]('interrupted')
  expect(ui.failed.value).toBe(true)
  expect(ui.empty.value).toBe(false)
  ui.retry()
  expect(calls[1]![0]).toEqual(calls[0]![0])
  calls[1]![2]('time-limit')
  expect(ui.failed.value).toBe(false)
  expect(ui.notice.value).toMatch(/calculation limit/)
  expect(ui.empty.value).toBe(false)
  ui.retry()
  expect(calls).toHaveLength(2)
  expect(inspect).not.toHaveBeenCalled()
  scope.stop()
})

it('keeps the failed minute explanation when navigation retires only search feedback', () => {
  const { ui, calls, scope } = search('live')
  calls[0]![2]('step-limit')
  ui.cancelSearch()
  expect(ui.report.value).toBeNull()
  expect(ui.notice.value).toMatch(/calculation limit/)
  expect(ui.empty.value).toBe(false)
  scope.stop()
})

it('gives cancellation feedback only for a user action and retires it on new work', () => {
  vi.stubGlobal('window', { setTimeout })
  const { ui, calls, scope } = search()
  ui.cancelByUser()
  expect(ui.notice.value).toBe('Search canceled.')
  expect(ui.empty.value).toBe(false)
  expect(ui.searching.value).toBe(false)
  calls[0]![2]('time-limit')
  expect(ui.notice.value).toBe('Search canceled.')
  ui.find('sighting', options.startMs, options.startMs)
  expect(ui.notice.value).toBe('')
  ui.cancelSearch()
  expect(ui.notice.value).toBe('')
  expect(vi.getTimerCount()).toBe(0)
  scope.stop()
})

it('restarts the visible stall clock and progress for a surviving request', () => {
  const page = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', page)
  const { ui, calls, scope } = search()
  const [, , , progress, restart] = calls[0]!
  progress!(0.8)
  vi.advanceTimersByTime(29500)
  restart!()
  vi.advanceTimersByTime(500)
  expect(ui.phase.value).toBe('working')
  expect(ui.progress.value).toBe(0)
  progress!(0.03)
  expect(ui.progress.value).toBe(3)
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(50000)
  expect(ui.phase.value).toBe('working')
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(30000)
  expect(ui.phase.value).toBe('stalled')
  ui.cancel()
  expect(vi.getTimerCount()).toBe(0)
  scope.stop()
})

it('retires a partially assessed minute on an authored edit even when replacement claims stay identical', async () => {
  const { ui, complete, calls, composition, scope } = search('live')
  const { emptyAuthored } = await import('./authoredSky')
  const { createAuthoredReports } = await import('./authoredReports')
  const { nextTick } = await import('vue')
  const current = createAuthoredReports(emptyAuthored, options.site, clearHorizon)
  const stale = vi.fn()
  composition.value = {
    ...current,
    *compose(request, generated) {
      yield
      stale()
      return yield* current.compose(request, generated)
    },
  }
  await nextTick()
  const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValueOnce(8)
  complete()
  clock.mockRestore()
  expect(ui.report.value).toBeNull()
  composition.value = current
  await nextTick()
  expect(calls).toHaveLength(3)
  vi.advanceTimersByTime(25)
  expect(stale).not.toHaveBeenCalled()
  expect(ui.report.value).toBeNull()
  complete()
  expect(ui.report.value?.sources?.authored.candidates).toBe(0)
  scope.stop()
})

it('can search forward from an explicit visit more than a minute before the configured start', () => {
  const { ui, calls, complete, inspect, scope } = search('on-demand', options.startMs + 180000)
  complete()
  expect(ui.minute.value).toBe(1)
  expect(calls[1]?.[0]).toMatchObject({
    kind: 'report',
    request: { startMs: options.startMs + 60000 },
  })
  complete()
  expect(inspect).toHaveBeenCalledOnce()
  scope.stop()
})
