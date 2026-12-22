import { expect, type Page } from '@playwright/test'

/** Use the running production sky and real inputs. Keep menu setup outside
 * playback windows and check the visible state after each interaction. */
export async function observation(
  page: Page,
  sample: (name: string, action: () => Promise<void>) => Promise<void>,
): Promise<void> {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const azimuth = page.getByTestId('azimuth')
  const fov = page.getByLabel('Field of view', { exact: true })
  const speed = page.getByLabel('Playback speed', { exact: true })
  const appearance = page.getByLabel('Sky appearance', { exact: true })
  const clock = page.getByLabel('Simulation UTC')
  const utc = () => clock.evaluate((time: HTMLTimeElement) => Date.parse(time.dateTime))
  async function visit(name: string) {
    await button('Explore').click()
    await button(name).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await expect(button('Pause')).toBeVisible()
    await expect(speed).toHaveValue('1')
  }
  async function openSky(date: string) {
    const toggle = button('Sky map ' + date)
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  }
  async function sweep() {
    const canvas = page.locator('canvas[aria-label="Night sky"]')
    const { width, height } = await canvas.evaluate((el) => ({
      width: el.clientWidth,
      height: el.clientHeight,
    }))
    const start = await azimuth.innerText()
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.down()
    try {
      await page.mouse.move(width * 0.75, height * 0.55, { steps: 60 })
      await page.mouse.move(width * 0.25, height * 0.45, { steps: 120 })
    } finally {
      await page.mouse.up()
    }
    await expect(azimuth).not.toHaveText(start)
  }

  // The guided Perseid peaks at 08:18:22 UTC. Include both sides of the
  // peak while keeping the seven-second lead-in out of the measured window.
  await visit('Watch Perseids')
  await expect(azimuth).toHaveText('180°')
  await expect(clock).toHaveAttribute('datetime', /^2026-08-13T08:18:1[5-9]/)
  await page.waitForFunction(() => {
    const time = document.querySelector<HTMLTimeElement>('time[aria-label="Simulation UTC"]')
    return time && Date.parse(time.dateTime) >= Date.UTC(2026, 7, 13, 8, 18, 20)
  })
  await sample('P05 Featured Perseid', async () => {
    await button('Inspect featured Perseid').waitFor()
    await expect(clock).toHaveAttribute('datetime', /^2026-08-13T08:18:2[4-9]/)
  })

  await sample('P06 Continuous camera drag', sweep)
  await sample('P06 Wheel zoom and keyboard turn', async () => {
    const start = await azimuth.innerText()
    const angle = await fov.inputValue()
    for (let i = 0; i < 16; i++) await page.mouse.wheel(0, -40)
    await expect(fov).not.toHaveValue(angle)
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight')
    await expect(azimuth).not.toHaveText(start)
  })
  await button('Reset view').click()
  await expect(fov).toHaveValue('72')
  await expect(azimuth).toHaveText('180°')

  const before = await utc()
  await speed.selectOption('3600')
  await sample('P05 Perseids at 3600×', async () => {
    await page.waitForTimeout(2000)
  })
  await speed.selectOption('1')
  await expect(speed).toHaveValue('1')
  // The displayed UTC is the last whole second drawn. A single stale
  // accelerated frame can skew the start of the next sample by a minute.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
  const after = await utc()
  expect(after - before).toBeGreaterThan(3_600_000)
  await sample('P05 Return to 1×', () => page.waitForTimeout(2000))
  const normal = (await utc()) - after
  expect(normal).toBeGreaterThan(0)
  expect(normal).toBeLessThanOrEqual(3000)

  await visit('View the Milky Way')
  await openSky('14 Jul 2026')
  await button('Atmosphere').click()
  await button('Sky conditions').click()
  await appearance.selectOption('detailed')
  await expect(appearance).toHaveValue('detailed')
  await button('Done').click()
  await button('Back to sky map').click()
  await button('Stars & planets').click()
  await button('Sky guides').click()
  const figures = page.getByRole('group', { name: 'Constellation figures' })
  await figures.getByRole('button', { name: 'All', exact: true }).click()
  for (const name of ['Constellation names', 'Bright star names', 'Planet names'])
    await page.getByRole('checkbox', { name, exact: true }).check()
  await button('Sky map 14 Jul 2026').click()
  await expect(page.getByTestId('celestial-label').first()).toBeVisible()
  await sample('P07 Detailed Milky Way with guides', () => page.waitForTimeout(2500))
  await sample('P07 Drag with guides', sweep)

  await visit('Moonlit Geminids')
  await openSky('14 Dec 2024')
  await button('Atmosphere').click()
  await button('Sky conditions').click()
  // Star appearance persists across examples. Restore the original preference.
  await appearance.selectOption('natural')
  await button('Center Moon').click()
  await fov.press('Home')
  await expect(fov).toHaveValue('2')
  await expect(page.getByText(/Loading lunar surface|Lunar surface unavailable/)).toHaveCount(0)
  await button('Done').click()
  await button('Sky map 14 Dec 2024').click()
  await sample('P08 Moon at 2°', () => page.waitForTimeout(2500))

  // Headless tabs can remain visible even after bringToFront on another
  // page. Exercise the application's lifecycle handlers explicitly instead.
  // The detailed Milky Way visit owns the sole unnamed checkpoint. Restoring
  // Natural in the second visit is a separate edit. Acknowledge its conflict
  // outside the timed interval, leaving the original checkpoint in place.
  await expect(
    page.getByRole('alert').filter({ hasText: 'Another version of this work exists' }),
  ).toBeVisible()
  await button('Leave example').click()
  const guard = page.getByRole('dialog', { name: 'Unsaved sky', exact: true })
  await expect(guard).toContainText('this unnamed sky')
  await guard.getByRole('button', { name: 'Discard and continue', exact: true }).click()
  await expect(guard).toBeHidden()
  await expect(button('Sky map 14 Dec 2026')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  const held = await utc()
  await sample('P16 Synthetic pagehide', () => page.waitForTimeout(2500))
  expect(await utc()).toBe(held)
  await sample('P16 Synthetic pageshow and resume', async () => {
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
    await page.waitForTimeout(1500)
  })
  const advanced = (await utc()) - held
  expect(advanced).toBeGreaterThan(0)
  expect(advanced).toBeLessThan(3000)
}
