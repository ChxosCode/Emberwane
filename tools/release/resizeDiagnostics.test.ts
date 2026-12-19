import { afterEach, expect, it, vi } from 'vitest'
import { listenForResizeErrors, type ResizeDiagnostic } from './resizeDiagnostics'

afterEach(() => vi.unstubAllGlobals())

it('records both browser loop messages individually without swallowing ordinary errors', () => {
  const events: ResizeDiagnostic[] = []
  const target = Object.assign(new EventTarget(), {
    reportResizeError: (event: ResizeDiagnostic) => events.push(event),
  })
  vi.stubGlobal('window', target)
  vi.stubGlobal('location', new URL('https://example.invalid/Emberwane/?demo'))
  vi.stubGlobal('innerWidth', 390)
  vi.stubGlobal('innerHeight', 844)
  vi.stubGlobal('document', {
    querySelector: (selector: string) =>
      selector === '.hud > header' ? { getAttribute: () => 'Flight inspection' } : null,
    activeElement: { getAttribute: () => 'Mass bins' },
  })
  listenForResizeErrors()
  const otherListener = vi.fn()
  target.addEventListener('error', otherListener)
  const standard = 'ResizeObserver loop completed with undelivered notifications.'
  const limit = 'ResizeObserver loop limit exceeded'
  for (const message of ['Unrelated error', standard, standard, limit]) {
    const event = Object.assign(new Event('error', { cancelable: true }), { message })
    expect(target.dispatchEvent(event)).toBe(true)
  }
  expect(otherListener).toHaveBeenCalledTimes(4)
  expect(events.map((e) => e.message)).toEqual([standard, standard, limit])
  expect(events[0]).toMatchObject({
    route: '/Emberwane/?demo',
    viewport: [390, 844],
    workspace: 'Flight inspection',
    focus: 'Mass bins',
  })
})
