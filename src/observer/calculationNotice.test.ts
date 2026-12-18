import { effectScope, watch } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { useCalculationNotice } from './calculationNotice'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('publishes one settled result per burst and retires success on failure, invalidation or exit', () => {
  vi.useFakeTimers()
  const page = { hidden: false }
  vi.stubGlobal('document', page)
  const scope = effectScope()
  const { notice, announce, clear } = scope.run(useCalculationNotice)!
  const messages: string[] = []
  scope.run(() =>
    watch(
      notice,
      (text) => {
        if (text) messages.push(text)
      },
      { flush: 'sync' },
    ),
  )

  announce('First', 'settled')
  vi.advanceTimersByTime(249)
  announce('Latest', 'settled')
  vi.advanceTimersByTime(249)
  expect(messages).toEqual([])
  vi.advanceTimersByTime(1)
  expect(messages).toEqual(['Latest'])

  announce('Superseded', 'settled')
  announce('Interrupted', 'now')
  expect(notice.value).toBe('Interrupted')
  vi.advanceTimersByTime(250)
  expect(notice.value).toBe('Interrupted')
  announce('Before a new draft', 'settled')
  clear()
  vi.advanceTimersByTime(250)
  expect(notice.value).toBe('')

  announce('Background', 'settled')
  page.hidden = true
  vi.advanceTimersByTime(250)
  page.hidden = false
  announce('Previous workspace', 'settled')
  scope.stop()
  expect(vi.getTimerCount()).toBe(0)
  expect(messages).toEqual(['Latest', 'Interrupted'])
})
