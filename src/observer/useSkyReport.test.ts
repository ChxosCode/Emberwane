import { effectScope } from 'vue'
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
function search() {
  vi.useFakeTimers()
  const calls: Parameters<SkyService['request']>[] = []
  const inspect = vi.fn(),
    restart = vi.fn()
  injected.mockReturnValue({
    terrainRevision: { value: 0 },
    restart,
    request: (...args: Parameters<SkyService['request']>) => {
      calls.push(args)
      return vi.fn()
    },
  })
  const scope = effectScope()
  const ui = scope.run(() => useSkyReport(() => options, inspect, 'on-demand'))!
  ui.find('sighting', options.startMs, options.startMs)
  const tasks = createSkyTasks({ ...options, terrain: clearHorizon })
  function complete() {
    const [job, done] = calls.at(-1)!
    const it = tasks(job)
    let r = it.next()
    while (!r.done) r = it.next()
    done(r.value)
  }
  return { ui, calls, complete, inspect, restart, scope }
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
