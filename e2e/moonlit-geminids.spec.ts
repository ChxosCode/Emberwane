import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const utc = (p: Page) => p.getByLabel('Simulation UTC')

for (const [width, height, touch] of [
  [1280, 800, false],
  [390, 844, true],
] as const) {
  test.describe('Moonlit Geminids at ' + width + ' px', () => {
    test.use({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
    test('rewinds to the same meteor and compares moonlight without changing its received light', async ({
      page: p,
    }) => {
      const epoch = new Date('2026-01-01T00:00:00Z')
      await p.clock.install({ time: epoch })
      await p.clock.pauseAt(new Date(epoch.getTime() + 1000))
      await p.goto('/')
      const choose = async (name: string) =>
        touch ? button(p, name).tap() : button(p, name).click()
      await choose('Pause')
      const parked = await utc(p).getAttribute('datetime')
      await choose('Explore')
      const launch = button(p, 'Moonlit Geminids')
      await expect(launch).toHaveAccessibleDescription(/below the Moon.*Moonlight off/)
      await expect(launch).toBeInViewport({ ratio: 1 })
      await choose('Moonlit Geminids')
      // Draw the first frame so the loading dialog closes before the crossing.
      await p.clock.fastForward(16)
      await expect(utc(p)).toHaveAttribute('datetime', '2024-12-14T08:06:00.000Z')
      await expect(p.getByLabel('Playback speed')).toHaveValue('1')
      await expect(p.getByTestId('azimuth')).toHaveText('261°')
      await expect(p.getByTestId('altitude')).toHaveText('40°')
      await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue('42')
      await p.clock.fastForward(7975)
      // Azimuth 256.15°, altitude 34° in this 42° vertical field.
      const x = Math.round(width / 2 - height * 0.09195),
        y = Math.round(height * 0.63465)
      const crossing = () => p.screenshot({ clip: { x: x - 24, y: y - 36, width: 48, height: 60 } })
      const first = await crossing()
      await choose('Rewind 10 seconds')
      await p.clock.fastForward(16)
      await expect(utc(p)).toHaveAttribute('datetime', '2024-12-14T08:06:00.000Z')
      expect((await crossing()).equals(first)).toBe(false)
      await p.clock.fastForward(7975)
      expect((await crossing()).equals(first)).toBe(true)
      if (touch) await p.touchscreen.tap(x, y)
      else await p.mouse.click(x, y)
      await p.clock.resume()
      const flightTime = p.getByLabel('Flight time', { exact: true })
      await expect(flightTime).toHaveAttribute('aria-valuetext', '08:06:07.991 UTC')
      await expect(p.getByTestId('received-mag')).toHaveText('+1.72')
      await expect(p.getByTestId(touch ? 'field-chance' : 'detect')).toHaveText(
        touch ? '35%' : '34.54%',
      )
      await expect(p.getByTestId('reference')).toHaveText('Missed')
      await choose('Observing conditions')
      const moonlight = p.getByRole('checkbox', { name: 'Moonlight', exact: true })
      await expect(moonlight).toBeChecked()
      await moonlight.uncheck()
      await p.keyboard.press('Escape')
      if (touch) {
        await expect(button(p, 'Reopen Observing conditions')).toBeVisible()
        await p.keyboard.press('Escape')
      }
      await expect(p.getByTestId('received-mag')).toHaveText('+1.72')
      await expect(p.getByTestId(touch ? 'field-chance' : 'detect')).toHaveText(
        touch ? '71%' : '71.43%',
      )
      await expect(p.getByTestId('reference')).toHaveText('Seen')
      await expect(flightTime).toHaveAttribute('aria-valuetext', '08:06:07.991 UTC')
      await choose(touch ? 'More' : 'Other exits')
      await choose('Leave example')
      await expect(utc(p)).toHaveAttribute('datetime', parked!)
      await expect(button(p, 'Play')).toBeVisible()
      await expect(p.getByTestId('azimuth')).toHaveText('349°')
      expect(await p.pageErrors()).toEqual([])
    })
  })
}
