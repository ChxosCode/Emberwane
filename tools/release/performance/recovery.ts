import { observationTitle, setupTab } from '../../../e2e/setupRoutes.ts'
import { strict as assert } from 'node:assert'
import { expect, type Browser } from '@playwright/test'
import { visit } from './capture.ts'
import { summarized, validateReading, type Reading } from './metrics.ts'
import type { Device } from './probe.ts'

interface RecoveryRun {
  device: Device
  playback: Reading
  pausedUtc: string
  seekMs: number[]
  restoreMs: number
}

export async function recovery(browser: Browser, url: string) {
  let result: RecoveryRun | undefined
  await visit(browser, url, 2, async (page, device, read) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const clock = page.getByLabel('Simulation UTC', { exact: true })
    const canvas = page.locator('canvas[aria-label="Night sky"]')
    const interrupted = page.locator('dialog[data-interruption]')
    const ready = async () => {
      // A transport change precedes the scheduled frame that requests coverage.
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      )
      await page
        .locator('canvas[aria-busy="false"][data-milky-way="ready"]')
        .waitFor({ timeout: 30000 })
      await expect(page.getByText(/calculation interrupted|calculation limit/i)).toHaveCount(0)
      await expect(button('Play')).toBeVisible()
    }
    await button('Pause').click()
    await ready()
    await observationTitle(page).click()
    const dialog = page.getByRole('dialog', { name: 'Observation settings' })
    const field = (name: string) => dialog.getByLabel(name, { exact: true })
    await field('Start time (UTC)').fill('08:00:00')
    await setupTab(page, 'Meteors')
    await field('Show Geminid flights').check()
    await field('Sky model').selectOption('thermal')
    await field('Breakup').selectOption('erosion')
    await button('Restart observation').click()
    await expect(clock).toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
    await ready()
    await expect(page.getByLabel('Playback speed')).toHaveValue('1')

    await button('Play').click()
    await read('setup')
    await page.waitForTimeout(60000)
    const playback = await read('Thermal erosion playback')
    validateReading(playback)
    assert(playback.raw.catalog.length && playback.raw.replies.some((r) => r.kind === 'exposure'))
    assert(Number(summarized(playback).utcMs) > 0, 'No numerical playback progress')
    await button('Pause').click()
    await ready()

    const view = () =>
      Promise.all([
        page.getByTestId('azimuth').innerText(),
        page.getByTestId('altitude').innerText(),
        page.getByLabel('Field of view', { exact: true }).inputValue(),
      ])
    const crop = () => page.screenshot({ clip: { x: 570, y: 295, width: 140, height: 130 } })
    const pausedUtc = await clock.getAttribute('datetime')
    assert(pausedUtc)
    const camera = await view()
    const pixels = await crop()
    const checkReturn = async () => {
      await expect(clock).toHaveAttribute('datetime', pausedUtc)
      assert.deepEqual(await view(), camera)
      assert((await crop()).equals(pixels), 'Paused sky changed')
    }

    // Measure input to the last submitted sky frame at the covered destination.
    const seekMs: number[] = []
    for (const [index, offset] of [10, 20, 10, 0].entries()) {
      await read('setup')
      await page.evaluate(() =>
        window.addEventListener('click', () => performance.mark('seek'), {
          once: true,
          capture: true,
        }),
      )
      await button(index < 2 ? 'Forward 10 seconds' : 'Rewind 10 seconds').click()
      await expect(clock).toHaveAttribute(
        'datetime',
        new Date(Date.parse(pausedUtc) + offset * 1000).toISOString(),
      )
      await ready()
      const step = await read('Paused seek')
      validateReading(step)
      const start = await page.evaluate(
        () => performance.getEntriesByName('seek').at(-1)!.startTime,
      )
      const draw = step.raw.catalog.at(-1)
      assert(draw !== undefined && draw >= start, 'No sky drawn after seek')
      seekMs.push(draw - start)
    }
    await checkReturn()

    // Drain only the expected loss here. Never combine post-loss texture counters
    // with measurements from the original context.
    await read('setup')
    await canvas.evaluate((element: HTMLCanvasElement) => {
      const ext = element.getContext('webgl2')?.getExtension('WEBGL_lose_context')
      if (!ext) throw Error('WEBGL_lose_context unavailable')
      window.addEventListener('restore-test', () => ext.restoreContext(), { once: true })
      ext.loseContext()
    })
    await expect(interrupted).toContainText('Graphics interrupted')
    assert((await read('Expected interruption')).raw.contextLost)
    const resume = await page.evaluate(() => {
      const start = performance.now()
      window.dispatchEvent(new Event('restore-test'))
      return start
    })
    await expect(interrupted).toBeHidden({ timeout: 30000 })
    await ready()
    const restored = await read('Restored sky')
    validateReading(restored)
    const first = restored.raw.catalog.find((t) => t >= resume)
    assert(first !== undefined, 'No sky drawn after graphics restoration')
    await checkReturn()
    await observationTitle(page).click()
    await expect(field('Sky model')).toHaveValue('thermal')
    await expect(field('Breakup')).toHaveValue('erosion')
    result = { device, playback, pausedUtc, seekMs, restoreMs: first - resume }
  })
  assert(result)
  return result
}
