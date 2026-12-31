import { seekUtc } from './observationRoutes'
import { allowFault, expect, test, type Page } from '../tools/release/browser'

test.use({ viewport: { width: 1280, height: 800 } })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

async function crop(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  return p.screenshot({ clip: { x: 510, y: 270, width: 260, height: 260 } })
}

for (const instant of ['2024-12-14T08:06:00.000Z', '2025-03-14T06:58:48.000Z'])
  test(
    'the lunar surface loads on demand, retries and survives a graphics interruption at 2° on ' +
      instant,
    async ({ page: p }) => {
      let downloads = 0
      await p.route(/\/lunar-surface[^/]*\.jpg(?:\?.*)?$/, (route) => {
        if (route.request().resourceType() !== 'fetch') return route.continue()
        downloads++
        if (downloads === 1) allowFault(p, route.request().url())
        return downloads === 1 ? route.abort() : route.continue()
      })
      // Start below the horizon so the on-demand check is independent of today's Moon.
      await p.clock.setFixedTime(new Date('2026-12-14T08:01:20Z'))
      await p.goto('/')
      const click = async (...names: string[]) => {
        for (const name of names) await button(p, name).click()
      }
      await click('Pause')
      expect(downloads).toBe(0)
      await seekUtc(p, instant)
      await click('Sky', 'Environment', 'Sky conditions')
      await click('Center Moon')
      await p.getByLabel('Field of view', { exact: true }).press('Home')
      await expect(p.getByText(/Lunar surface unavailable/)).toBeVisible()
      const before = await crop(p)
      expect(downloads).toBe(1)
      await click('Retry lunar surface')
      await expect(p.getByRole('checkbox', { name: 'Moonlight', exact: true })).toBeFocused()
      await expect.poll(() => downloads).toBe(2)
      await expect(p.getByText(/Loading lunar surface|Lunar surface unavailable/)).toHaveCount(0)
      const lunar = await crop(p)
      expect(before.equals(lunar)).toBe(false)
      await p.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const ext = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
        window.addEventListener('restore-lunar', () => ext.restoreContext(), { once: true })
        ext.loseContext()
      })
      await expect(p.getByText('Graphics interrupted')).toBeVisible()
      await p.evaluate(() => window.dispatchEvent(new Event('restore-lunar')))
      await expect(p.locator('dialog[data-interruption]')).toBeHidden()
      await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', instant)
      await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue('2')
      expect((await crop(p)).equals(lunar)).toBe(true)
      expect(downloads).toBe(2)
      expect(await p.pageErrors()).toEqual([])
    },
  )
