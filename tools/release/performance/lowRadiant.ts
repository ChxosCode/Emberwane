import { observationTitle, setupTab, chooseShower } from '../../../e2e/setupRoutes.ts'
import { expect, type Page } from '@playwright/test'
import type { Action } from './capture.ts'

// Match the Chicago 02 case in bench:flights. Use the real clock, full HUD
// and flight layer. The guided Perseid starts over six hours later.
export async function lowRadiant(page: Page, sample: Action): Promise<void> {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const setup = page.getByRole('dialog', { name: 'Observation settings' })
  const field = (name: string) => setup.getByLabel(name, { exact: true })
  const speed = page.getByLabel('Playback speed', { exact: true })
  const clock = page.getByLabel('Simulation UTC', { exact: true })
  const stamp = () =>
    clock.evaluate((el: HTMLTimeElement) => ({
      wall: performance.now(),
      utc: Date.parse(el.dateTime),
    }))

  await button('Pause').click()
  await observationTitle(page).click()
  await chooseShower(page, 'PER')
  await button('Use Chicago preset').click()
  await field('Start time (UTC)').fill('02:00:00')
  await setupTab(page, 'Meteors')
  await expect(field('Show Perseid flights')).toBeChecked()
  await expect(field('Sky model')).toHaveValue('empirical')
  await expect(field('Min. mass')).toHaveValue('0.022')
  await expect(field('Simulation seed')).toHaveValue('837294')
  await button('Restart observation').click()
  await expect(clock).toHaveAttribute('datetime', '2026-08-13T02:00:00.000Z')
  await expect(speed).toHaveValue('1')
  await button('Play').click()

  // Allow two animation callbacks after each change. Keep the old rate’s
  // last frame out of the subsequent steady window.
  const settle = () =>
    page.evaluate(async () => {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    })
  async function steady(name: string, rate: number) {
    const start = await stamp()
    await sample(name, () => page.waitForTimeout(rate === 1 ? 2000 : 1000))
    const end = await stamp()
    const advance = end.utc - start.utc
    expect(advance).toBeGreaterThan(0)
    // UTC is displayed in whole seconds. Allow both rounding and the time
    // between reading the DOM and presenting a frame on a busy device.
    if (rate === 1) expect(Math.abs(advance - (end.wall - start.wall))).toBeLessThan(1500)
    else {
      // A real rate change must advance roughly one hour per wall second.
      // The rendered UTC can trail the controller by one expensive frame.
      const observedRate = advance / (end.wall - start.wall)
      expect(observedRate).toBeGreaterThan(0.75 * rate)
      expect(observedRate).toBeLessThan(1.25 * rate)
    }
  }

  await settle()
  await steady('P05 Chicago 02 · 1×', 1)
  await sample('P05 Chicago 02 · select 3600×', async () => {
    await speed.selectOption('3600')
    await expect(speed).toHaveValue('3600')
    await settle()
  })
  await steady('P05 Chicago 02 · 3600×', 3600)
  await sample('P05 Chicago 02 · select 1×', async () => {
    await speed.selectOption('1')
    await expect(speed).toHaveValue('1')
    await settle()
  })
  await steady('P05 Chicago 02 · resumed 1×', 1)
  await button('Pause').focus()
  await sample('P16 Chicago 02 · pause', async () => {
    await page.keyboard.press('Enter')
    await expect(button('Play')).toBeVisible()
    await settle()
  })
  const held = await stamp()
  await sample('P16 Chicago 02 · paused', () => page.waitForTimeout(1000))
  expect((await stamp()).utc).toBe(held.utc)
}
