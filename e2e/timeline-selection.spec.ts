import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const clock = (page: Page) => page.getByLabel('Simulation UTC')
const flight = (page: Page) => page.getByLabel('Flight time', { exact: true })
const local = 'Inspect nearest timeline entry'
const sky = 'Inspect nearest candidate'

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

for (const [name, expected] of [
  [local, '08:01:52.331 UTC'],
  [sky, '08:01:50.301 UTC'],
] as const) {
  test(
    name + ' uses the displayed cursor for keyboard and assistive activation',
    async ({ page }) => {
      await page.goto('/')
      await button(page, 'Pause').click()
      await button(page, 'Rewind 10 seconds').click()
      for (let i = 0; i < 3; i++) await button(page, 'Forward 10 seconds').click()
      await button(page, 'Geminids activity').click()
      if (name === sky) await button(page, 'All sky').click()

      // At halfway through this minute the nearest local crossing is
      // 08:01:51.582. All sky picks an emission peak and opens at best contrast.
      const plot = button(page, name)
      for (const action of ['Enter', 'Space', 'assistive', 'pointer']) {
        await expect(clock(page)).toHaveAttribute('datetime', '2026-12-14T08:01:50.000Z')
        await expect(plot).toBeEnabled()
        if (action === 'assistive') await plot.dispatchEvent('click', { detail: 0 })
        else if (action === 'pointer') await plot.click()
        else await plot.press(action)
        await expect(flight(page)).toHaveAttribute('aria-valuetext', expected)
        await button(page, 'Back to observation').click()
      }
    },
  )
}

test('a focused all-sky plot survives minute changes without selecting an old peak or stealing focus', async ({
  page,
}) => {
  // Hold the second minute until the keyboard has tried to activate it.
  await page.addInitScript(() => {
    const secondMinute = Date.UTC(2026, 11, 14, 8, 2, 20)
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]?.job
        if (job?.kind === 'report' && job.request.startMs === secondMinute) {
          window.addEventListener('release-report', () => Reflect.apply(send, worker, args), {
            once: true,
          })
          return
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.goto('/')
  await expect(clock(page)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  await button(page, 'Geminids activity').click()
  await button(page, 'All sky').click()
  const plot = button(page, sky)
  await expect(plot).toBeEnabled()
  await plot.focus()
  await page.clock.fastForward(59_000)
  await expect(clock(page)).toHaveAttribute('datetime', '2026-12-14T08:02:19.000Z')
  await page.clock.fastForward(1000)
  await expect(clock(page)).toHaveAttribute('datetime', '2026-12-14T08:02:20.000Z')
  await expect(plot).toBeFocused()
  await expect(plot).toBeDisabled()
  await page.keyboard.press('Enter')
  await expect(flight(page)).toHaveCount(0)
  await expect(button(page, 'Pause')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('release-report')))
  await expect(plot).toBeEnabled()
  await expect(plot).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  const next = button(page, 'Next minute')
  await expect(next).toBeFocused()
  await page.clock.fastForward(60_000)
  await expect(plot).toBeEnabled()
  await expect(next).toBeFocused()
})
