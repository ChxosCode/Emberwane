import { effectScope } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { useCalculationTiming } from './calculationTiming'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('waits for 250 ms, pauses all thresholds in the background and recovers after progress', () => {
  vi.useFakeTimers()
  const page = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', page)
  const scope = effectScope()
  const wait = scope.run(useCalculationTiming)!
  wait.begin()
  vi.advanceTimersByTime(249)
  expect(wait.phase.value).toBe('pending')
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(50_000)
  expect(wait.phase.value).toBe('pending')
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(1)
  expect(wait.phase.value).toBe('working')
  vi.advanceTimersByTime(7750)
  expect(wait.phase.value).toBe('slow')
  wait.progress()
  vi.advanceTimersByTime(29999)
  expect(wait.phase.value).toBe('slow')
  vi.advanceTimersByTime(1)
  expect(wait.phase.value).toBe('stalled')
  wait.progress()
  expect(wait.phase.value).toBe('slow')
  scope.stop()
  expect(wait.phase.value).toBe('idle')
  expect(vi.getTimerCount()).toBe(0)
})

it('forgets stale timers when a visible calculation ends or restarts', () => {
  vi.useFakeTimers()
  const wait = useCalculationTiming()
  wait.begin()
  vi.advanceTimersByTime(29999)
  wait.begin()
  vi.advanceTimersByTime(1)
  expect(wait.phase.value).toBe('pending')
  wait.end()
  wait.progress()
  vi.advanceTimersByTime(30000)
  expect(wait.phase.value).toBe('idle')
})
