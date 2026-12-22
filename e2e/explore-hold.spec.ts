import { expectFlightModel } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const at = (p: Page, utc: string) =>
  expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', utc)
const chooser = (p: Page) => p.getByRole('dialog', { name: 'Explore the sky' })

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page: p }) => {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await p.goto('/')
  await expect(button(p, 'Pause')).toBeVisible()
  await p.clock.fastForward(4000)
  await at(p, '2026-12-14T08:01:24.000Z')
})

test('reading Explore for 15 seconds preserves the opening crossing on Escape', async ({
  page: p,
}) => {
  await button(p, 'Explore').click()
  await expect(chooser(p)).toBeVisible()
  await p.clock.fastForward(15_000)
  await p.keyboard.press('Escape')
  await expect(button(p, 'Explore')).toBeFocused()
  await at(p, '2026-12-14T08:01:24.000Z')
  await p.clock.fastForward(3462)
  await p.mouse.click(640, 384)
  await p.clock.resume()
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.462 UTC',
  )
  await expectFlightModel(p, 'empirical')
})

test('close and backdrop preserve pause, then a hidden tab retains its own hold', async ({
  page: p,
}) => {
  await button(p, 'Pause').click()
  await button(p, 'Explore').click()
  await button(p, 'Close Explore').click()
  await p.clock.fastForward(2000)
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Explore').click()
  await p.mouse.click(4, 4)
  await expect(chooser(p)).toBeHidden()
  await p.clock.fastForward(2000)
  await at(p, '2026-12-14T08:01:24.000Z')

  await button(p, 'Play').click()
  await button(p, 'Explore').click()
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await button(p, 'Close Explore').click()
  await p.clock.fastForward(5000)
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await p.clock.fastForward(1000)
  await at(p, '2026-12-14T08:01:25.000Z')
})

test('Explore hands off to settings and a guided visit while Help stays live', async ({
  page: p,
}) => {
  const speed = p.getByLabel('Playback speed', { exact: true })
  await speed.selectOption('10')
  await button(p, 'Explore').click()
  await p.clock.fastForward(1000)
  await button(p, 'Custom observation').click()
  await p.clock.fastForward(3000)
  await button(p, 'Close observation settings').click()
  await at(p, '2026-12-14T08:01:24.000Z')
  await button(p, 'Explore').click()
  await p.clock.fastForward(1000)
  await button(p, 'Watch Perseids').click()
  await p.clock.fastForward(1000)
  await at(p, '2026-08-13T08:18:16.000Z')
  await button(p, 'Explore').click()
  await chooser(p).getByRole('button', { name: 'Leave example' }).click()
  await expect(speed).toHaveValue('10')
  await at(p, '2026-12-14T08:01:24.000Z')
  await button(p, 'Help').click()
  await p.clock.fastForward(1000)
  await button(p, 'Close help').click()
  await at(p, '2026-12-14T08:01:34.000Z')
})
