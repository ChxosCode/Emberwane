import { observationTitle, setupTab } from '../../../e2e/setupRoutes.ts'
import { expect, type Page } from '@playwright/test'
import { openTool } from '../../../e2e/tools.ts'

/** Exercise the same production page throughout, including returns to the parked sky.
 * Keep the setup outside each timed action so entering numbers isn't counted as solving. */
export async function workspaces(
  page: Page,
  cycles: number,
  sample: (name: string, action: () => Promise<void>) => Promise<void>,
): Promise<void> {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const field = (name: string) => page.getByRole('spinbutton', { name, exact: true })
  const sky = button('Sky map 14 Dec 2026')
  const terrain = page.getByRole('combobox', { name: 'Landscape', exact: true })
  const gaze = page.getByRole('slider', { name: 'Gaze azimuth' })
  // Keep completion checks on animation frames. Locator auto-retries can add
  // several hundred milliseconds of polling delay to a slower calculation.
  const visible = async (selector: string, text = '') => {
    await page.waitForFunction(
      ({ selector, text }) => {
        const node = document.querySelector(selector)
        return (
          !document.querySelector('dialog[open]') &&
          !!node?.getClientRects().length &&
          !!node.textContent?.includes(text)
        )
      },
      { selector, text },
    )
  }
  const recoveryReady = () => visible('[aria-label="Recovery timeline"][aria-busy="false"]')
  const commit = async (name: string, value: string) => {
    await field(name).fill(value)
    await field(name).press('Enter')
  }
  const afterFlight = async () => {
    if (await button('Close panel').isVisible()) await button('Close panel').click()
    await openTool(page, 'After flight')
  }

  await button('Pause').click()
  await button('Rewind 10 seconds').click()
  await page.locator('canvas[data-milky-way="ready"]').waitFor()
  for (let cycle = 0; cycle < cycles; cycle++) {
    if ((await sky.getAttribute('aria-expanded')) === 'false') await sky.click()
    await button('Atmosphere').click()
    await button('Sky conditions').click()
    for (const [id, name] of [
      ['mountain-valley', 'Mountain Valley'],
      ['open-prairie', 'Open Prairie'],
    ] as const) {
      await sample('P09 Switch to ' + name, async () => {
        await terrain.selectOption(id)
        await visible('[aria-label="Landscape"][aria-busy="false"]')
        await expect(terrain).toHaveValue(id)
      })
    }
    await button('Done').click()
    await sky.click()

    await button('Explore').click()
    await sample('P10 Open Flight', async () => {
      await button('Inspect a Geminid').click()
      await visible(
        '.workspace:has([aria-label="Flight time"][aria-valuetext="08:01:27.711 UTC"]) .edit-stamp',
      )
    })
    await openTool(page, 'Edit experiment')
    const speed = field('Air-relative speed at entry')
    await speed.fill('20')
    await sample('P10 Apply Thermal trial', async () => {
      await speed.press('Enter')
      await visible('.experiment-status', 'Experiment ready')
    })

    // Match the 137-track, 20 km/s stress case in bench:perception and recovery-updates.
    await button('Breakup').click()
    await page.getByLabel('Breakup mechanism').selectOption('erosion')
    await page.getByLabel('Breakup trigger').selectOption('time')
    await commit('Threshold (s)', '0')
    await commit('Erosion (kg/MJ)', '100')
    await commit('Release batches', '8')
    const bins = field('Mass bins')
    await bins.fill('16')
    await sample('P11 Solve erosion trial', async () => {
      await bins.press('Enter')
      await visible('.experiment-status', 'Trial ready')
    })
    await button('Inspect trial emission peak').click()
    await expect(page.getByText('137 tracks', { exact: true })).toBeVisible()
    await afterFlight()
    await sample('P12 Open Train', async () => {
      await button('Simulate persistent train').click()
      await visible('[data-testid="train-age"]', '+1:00')
    })
    await sample('P12 Step Train', async () => {
      await button('Forward 10 seconds').click()
      await visible('[data-testid="train-age"]', '+1:10')
    })
    await button('Back to flight').click()
    await afterFlight()
    await sample('P13 Open Recovery', async () => {
      await button('Study recovery').click()
      await recoveryReady()
      await expect(button('Play recovery')).toBeVisible()
    })
    await page.getByLabel('Recovery graph').selectOption('margin')
    await recoveryReady()
    if (await button('Observer A settings').isVisible()) await button('Observer A settings').click()
    await button('Gaze').click()
    await gaze.scrollIntoViewIfNeeded()
    await sample('P13 Gaze feedback', async () => {
      await gaze.evaluate((input: HTMLInputElement) => {
        input.value = '43'
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await visible('.recovery-update', 'Previous readings shown')
    })
    await sample('P13 Apply gaze', async () => {
      await gaze.evaluate((input: HTMLInputElement) => {
        input.value = '17'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await recoveryReady()
      await expect(gaze).toHaveValue('17')
      await expect(button('Retry recovery')).toHaveCount(0)
    })
    await sample('P14 Return to Flight', async () => {
      await button('Back to flight').click()
      await visible('.workspace:has([aria-label="Flight time"]) .edit-stamp')
    })
    await button((await button('More').isVisible()) ? 'More' : 'Other exits').click()
    await button('Leave example').click()
    await sample('P14 Restore observation', async () => {
      await button('Discard edits and leave').click()
      await visible('[aria-label="Simulation UTC"][datetime="2026-12-14T08:01:20.000Z"]')
      await expect(button('Play')).toBeVisible()
    })
  }

  // Use a real numerical sky in addition to the individual flight trial.
  // Keep the first cold page separate from the buffered playback window.
  await observationTitle(page).click()
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  await setupTab(page, 'Meteors')
  await page.getByRole('dialog').getByLabel('Sky model').selectOption('thermal')
  const clock = page.getByLabel('Simulation UTC')
  await sample('P10 Prepare Thermal sky', async () => {
    await button('Restart observation').click()
    await visible('time[datetime="2026-12-14T08:00:00.000Z"]')
    await page.locator('canvas[aria-busy="false"]').waitFor()
    await expect(button('Play')).toBeVisible()
  })
  await button('Play').click()
  await sample('P10 Thermal playback', () => page.waitForTimeout(10000))
  await button('Pause').click()
  await expect(clock).not.toHaveAttribute('datetime', '2026-12-14T08:00:00.000Z')
  await expect(page.getByText(/calculation interrupted|calculation limit/i)).toHaveCount(0)
}
