import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'
import { browserDiagnostics } from '../tools/release/browser'

export { expect, type Page }

const desktop = { width: 1280, height: 800 }
interface Profile {
  launch(viewport?: typeof desktop): Promise<Page>
  tab(): Promise<Page>
}

// A new process gets the same browser profile and origin. No export, record
// injection or in-memory observer instance bridges the restart.
export const test = base.extend<{ profile: Profile }>({
  profile: async ({ playwright, baseURL }, use, info) => {
    if (!baseURL) throw Error('Missing packaged app origin')
    const path = await mkdtemp(join(tmpdir(), 'emberwane-workspace-'))
    const diagnostics = browserDiagnostics(info, baseURL)
    const launches: (typeof desktop)[] = []
    let context: BrowserContext | undefined
    async function prepare(page: Page) {
      page.setDefaultTimeout(15_000)
      await diagnostics.observe(page)
      return page
    }
    try {
      await use({
        async launch(viewport = desktop) {
          await context?.close()
          context = await playwright.chromium.launchPersistentContext(path, {
            baseURL,
            viewport,
            reducedMotion: 'reduce',
            args: ['--enable-unsafe-swiftshader'],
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
          await context?.close()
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
  await click(p, 'Pause', 'Rewind 10 seconds')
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
