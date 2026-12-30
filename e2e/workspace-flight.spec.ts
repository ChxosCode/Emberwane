import { openObservationSettings } from './setupRoutes'
import { showModels, expectFlightModel } from './tools'
import { expect, test, type Page } from '../tools/release/browser'
import type { WorkingSnapshot } from '../src/persistence/workspace'
import { interceptFlightEdits } from './fixtures/experiment'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const time = (p: Page) => p.getByLabel('Flight time', { exact: true })
const mass = (p: Page) => p.getByRole('spinbutton', { name: 'Mass', exact: true })
const speed = (p: Page) => p.getByLabel('Playback speed', { exact: true })
const graph = (p: Page) => p.getByLabel('Graph quantity', { exact: true })

async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}

async function editMass(p: Page, value: string) {
  await mass(p).fill(value)
  await mass(p).press('Enter')
}

async function openTrial(p: Page) {
  await p.goto('/e2e/fixtures/scenario.html')
  await click(p, 'Pause')
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:01:26')
  await click(p, 'Restart observation', 'Geminids activity', 'Inspect flight')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await showModels(p)
  await expect(button(p, 'Jump to thermal emission peak')).toBeEnabled()
  await button(p, 'Watch').click()
  await click(p, 'Edit experiment')
  await editMass(p, '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
}

async function capture(p: Page) {
  const result = await p.evaluate(() => window.scenarios.captureWorkspace())
  if (!result.ok) throw Error(result.message)
  if (result.snapshot.kind !== 'flight') throw Error('Expected the Flight inspector.')
  return result.snapshot
}

async function reopen(p: Page, snapshot: WorkingSnapshot) {
  await p.reload()
  await click(p, 'Pause')
  const result = await p.evaluate((input) => window.scenarios.restoreWorkspace(input), snapshot)
  expect(result).toMatchObject({ ok: true })
  await expect(button(p, 'Play')).toBeVisible()
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('a fresh Flight restores the graph window and can swap both edited meteors', async ({
  page: p,
}) => {
  await openTrial(p)
  await click(p, 'Close panel', 'Next entry', 'Edit experiment')
  await editMass(p, '710')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Close panel')
  await graph(p).selectOption('mass')
  await speed(p).selectOption('0.05')
  const span = async () =>
    Number(await time(p).getAttribute('max')) - Number(await time(p).getAttribute('min'))
  const full = await span()
  await time(p).press('=')
  await expect.poll(span).toBeLessThan(full)
  const zoom = await span()
  const saved = await capture(p)
  expect(saved.investigation.flight.graphRange).not.toBeNull()
  expect(saved.investigation.flight.trial?.massMg).toBe(710)
  expect(saved.previous?.flight.trial?.massMg).toBe(316)

  await reopen(p, saved)
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:29.840 UTC')
  await expect(graph(p)).toHaveValue('mass')
  await expect(speed(p)).toHaveValue('0.05')
  expect(await span()).toBe(zoom)
  expect(await capture(p)).toEqual(saved)

  for (const [now, other] of [
    [saved.previous!.flight, saved.investigation.flight],
    [saved.investigation.flight, saved.previous!.flight],
  ] as const) {
    await click(p, 'Edit experiment', 'Restore last experiment')
    await expectFlightModel(p, 'experiment')
    await expect(button(p, 'Play')).toBeEnabled()
    await expect
      .poll(() =>
        p.evaluate(async () => {
          const result = await window.scenarios.captureWorkspace()
          return result.ok ? result.snapshot.investigation?.flight.entry : undefined
        }),
      )
      .toEqual(now.entry)
    const work = await capture(p)
    expect(work.investigation.flight.utcMs).toBe(now.utcMs)
    expect(work.investigation.flight.trial).toEqual(now.trial)
    expect(work.previous?.flight.entry).toEqual(other.entry)
    expect(work.previous?.flight.trial).toEqual(other.trial)
  }
})

test('a failed 322 mg edit reopens once and retains 316 mg for Revert after Retry', async ({
  page: p,
}) => {
  // The browser resets the intercepted request count on each reload.
  await interceptFlightEdits(p, '322 mg', ['reject', 'reject'])
  await openTrial(p)
  await editMass(p, '322')
  const status = p.locator('.experiment-status')
  await expect(status).toContainText('Interrupted 322 mg request 1')
  const saved = await capture(p)
  expect(saved.investigation.flight.previous.trial?.experiment.massMg).toBe(316)
  await reopen(p, saved)
  await expect(status).toContainText('Interrupted 322 mg request 1')
  await expect(mass(p)).toHaveValue('322')
  await expect(button(p, 'Loop experiment')).toBeDisabled()
  await expect(button(p, 'Play')).toBeDisabled()
  expect((await capture(p)).investigation).toEqual(saved.investigation)
  await click(p, 'Retry')
  await expect(status).toContainText('Interrupted 322 mg request 2')
  await click(p, 'Restore previous settings')
  await expect(mass(p)).toHaveValue('316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await expect(button(p, 'Play')).toBeEnabled()
  await expectFlightModel(p, 'experiment')
})
