import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'
import { seekUtc } from '../e2e/observationRoutes'
import { browserDiagnostics } from '../tools/release/browser'

export { expect, type Page }

const desktop = { width: 1280, height: 800 }
interface Profile {
  launch(viewport?: typeof desktop, origin?: string): Promise<Page>
  close(): Promise<void>
  tab(): Promise<Page>
}

// A new process reuses this test's isolated profile. Only the origin-isolation
// journey intentionally changes the default origin between launches.
export const test = base.extend<{ profile: Profile }>({
  profile: async ({ playwright, browserName, baseURL }, use, info) => {
    if (!baseURL) throw Error('Missing packaged app origin')
    const path = await mkdtemp(join(tmpdir(), 'emberwane-workspace-'))
    const diagnostics = browserDiagnostics(info, baseURL)
    const launches: (typeof desktop)[] = []
    let context: BrowserContext | undefined
    let origin = baseURL
    async function close() {
      await context?.close()
      context = undefined
    }
    async function prepare(page: Page) {
      page.setDefaultTimeout(15_000)
      await diagnostics.observe(page, origin)
      return page
    }
    try {
      await use({
        close,
        async launch(viewport = desktop, target = baseURL) {
          await close()
          origin = target
          context = await playwright[browserName].launchPersistentContext(path, {
            baseURL: origin,
            viewport,
            reducedMotion: 'reduce',
            args: browserName === 'chromium' ? ['--enable-unsafe-swiftshader'] : [],
          })
          launches.push(viewport)
          return prepare(context.pages()[0] ?? (await context.newPage()))
        },
        async tab() {
          if (!context) throw Error('Launch a browser before opening another tab')
          return prepare(await context.newPage())
        },
      })
    } finally {
      try {
        if (info.status !== 'passed') {
          for (const page of context?.pages() ?? []) {
            const body = await page.screenshot({ timeout: 2000 }).catch(() => null)
            if (body) await info.attach('Workspace at failure', { contentType: 'image/png', body })
          }
        }
      } finally {
        try {
          await close()
        } finally {
          await rm(path, { recursive: true, force: true, maxRetries: 3 })
        }
      }
      info.annotations.push({ type: 'browser-launches', description: JSON.stringify(launches) })
      await diagnostics.verify()
    }
  },
})

export function evidence(data: Record<string, unknown>) {
  test.info().annotations.push({ type: 'workspace-evidence', description: JSON.stringify(data) })
}
export async function click(p: Page, ...labels: string[]) {
  for (const name of labels) await p.getByRole('button', { name, exact: true }).click()
}
export async function start(p: Page) {
  await p.goto('/')
  await click(p, 'Pause')
  // Upgrade verification also opens the archived 9B.4 build, whose
  // rewind command clamped to the configured start.
  if (await p.getByRole('button', { name: 'Change time', exact: true }).count())
    await seekUtc(p, '2026-12-14T08:01:20.000Z')
  else await click(p, 'Rewind 10 seconds')
  await expect(p.getByRole('region', { name: 'Observation', exact: true })).toBeVisible()
}
export async function resume(p: Page, kind: string, name = 'Unnamed sky') {
  await click(p, 'Explore', 'My scenarios', 'Resume ' + kind + ' · ' + name)
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute('aria-busy', 'false')
}
export async function readings(p: Page) {
  await p.keyboard.press('s')
  const snapshot = p.getByRole('region', { name: 'Current view', exact: true })
  await expect(snapshot).toBeVisible()
  const stamp = await snapshot.locator('.snapshot-head .ui-number').innerText()
  const values = await snapshot.locator('dt').evaluateAll((terms) => {
    const data: Record<string, string> = {}
    for (const term of terms) {
      const value = term.nextElementSibling!
      data[term.textContent!.trim()] = (
        value.querySelector('[aria-hidden="true"]') ?? value
      ).textContent!.trim()
    }
    return data
  })
  await p.keyboard.press('Escape')
  await expect(snapshot).toHaveCount(0)
  values['Captured UTC'] = stamp
  return values
}
