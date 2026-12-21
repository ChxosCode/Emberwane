import { test as base, expect, type Page, type TestInfo } from '@playwright/test'
import { listenForResizeErrors, type ResizeDiagnostic } from './resizeDiagnostics'

export { expect, type Page }
export type { Locator, BrowserContext, Request, Response, Route } from '@playwright/test'

const intentional = new WeakMap<Page, Set<string>>()
/** Mark the exact resource only when the test injects a failure. */
export function allowFault(page: Page, url: string) {
  intentional.get(page)?.add(url)
}

// Explicitly launched persistent contexts and additional tabs can report to the
// same test without losing errors when a process is closed.
export function browserDiagnostics(info: TestInfo, baseURL?: string, javaScriptEnabled = true) {
  const errors: string[] = []
  const notes = new Set<string>()
  // The browser dispatches a Window error, which need not reach pageerror
  // or the console. Store reports outside the page to survive navigation.
  const resize: ResizeDiagnostic[] = []
  async function observe(page: Page, expectedBase = baseURL) {
    const faults = new Set<string>()
    intentional.set(page, faults)
    await page.exposeFunction('reportResizeError', (issue: ResizeDiagnostic) => {
      resize.push(issue)
    })
    await page.addInitScript(listenForResizeErrors)
    const base = expectedBase && new URL(expectedBase)
    const note = (kind: string, detail: string) => notes.add(kind + ' ' + detail.slice(0, 500))
    const report = (message: string, url = '') => {
      const expected = [...faults].some((f) => f === url || message.includes(f))
      if (expected) note('Injected failure', message + ' ' + url)
      else errors.push((message + ' ' + url).trim())
    }
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('crash', () => report('Page crashed'))
    page.on('console', (m) => {
      if (m.type() === 'error') {
        if (
          /Failed to load resource|valid digest|integrity|Failed to fetch dynamically imported module|Loading module|Failed to load module script/i.test(
            m.text(),
          )
        )
          report(m.text(), m.location().url)
        else errors.push(m.text())
      } else if (m.type() === 'warning') note('Warning', m.text())
    })
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (['data:', 'blob:', 'about:'].includes(url.protocol)) return
      if (base ? url.origin !== base.origin : url.hostname !== '127.0.0.1')
        errors.push('Unexpected request to ' + url.origin)
      else if (base && !url.pathname.startsWith(base.pathname))
        errors.push('Request outside the configured base: ' + url.pathname)
    })
    page.on('response', (response) => {
      if (response.status() >= 400) report('HTTP ' + response.status(), response.url())
    })
    page.on('requestfailed', (request) => {
      const detail = request.failure()?.errorText ?? 'Request failed'
      // Chromium blocks modulepreloads when the test explicitly disables scripting.
      if (
        javaScriptEnabled === false &&
        detail === 'csp' &&
        new URL(request.url()).pathname.endsWith('.js')
      )
        note('Scripting disabled', request.url())
      else if (detail === 'net::ERR_ABORTED') note('Canceled', request.url())
      else report(detail, request.url())
    })
  }
  async function verify() {
    info.annotations.push({ type: 'resize-events', description: String(resize.length) })
    if (errors.length || notes.size || resize.length)
      await info.attach('Browser diagnostics', {
        contentType: 'application/json',
        body: Buffer.from(JSON.stringify({ errors, notes: [...notes], resize }, null, 2)),
      })
    expect(resize, 'Unexpected ResizeObserver events').toEqual([])
    expect(errors, 'Unexpected browser or resource errors').toEqual([])
  }
  return { observe, verify }
}
export const test = base.extend({
  page: async ({ page, baseURL, javaScriptEnabled }, use, info) => {
    const diagnostics = browserDiagnostics(info, baseURL, javaScriptEnabled)
    await diagnostics.observe(page)
    await use(page)
    await diagnostics.verify()
  },
})
