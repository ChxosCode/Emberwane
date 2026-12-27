import { test, expect, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const view = (page: Page) => page.getByRole('region', { name: 'Current view', exact: true })
const shelf = (page: Page) => page.getByRole('navigation', { name: 'Utilities' })
async function choose(p: Page, name: string) {
  await shelf(p).getByRole('button', { name, exact: true }).click()
}
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('a single reading survives Help, the camera hold, rotation and the shared shelf', async ({
  page: p,
}) => {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(+epoch + 1000))
  await p.goto('/')
  const utc = p.getByLabel('Simulation UTC')
  await button(p, 'Pause').waitFor()
  await p.keyboard.press('s')
  const captured = view(p)
  await expect(captured).toContainText('08:01:20.000 UTC')
  await button(p, 'Reading guide').click()
  await expect(shelf(p)).toBeVisible()
  await button(p, 'Keyboard shortcuts').click()
  await expect(captured).toBeVisible()
  await expect(p.getByRole('heading', { name: 'Scenario and opening editors' })).toBeVisible()
  await expect(p.getByRole('heading', { name: 'Live sky', exact: true })).toBeVisible()
  await p.clock.fastForward(3000)
  await expect(utc).toHaveAttribute('datetime', /08:01:23.000Z/)
  await choose(p, 'Camera')
  await expect(button(p, 'Decrease azimuth')).toBeFocused()
  await p.clock.fastForward(3000)
  await expect(utc).toHaveAttribute('datetime', /08:01:23.000Z/)
  await button(p, 'Increase altitude').click()
  await expect(captured).toContainText('45°')
  await choose(p, 'More')
  await p.clock.fastForward(2000)
  await expect(utc).toHaveAttribute('datetime', /08:01:25.000Z/)
  await p.setViewportSize({ width: 390, height: 844 })
  await expect(captured).toBeHidden()
  await choose(p, 'Help')
  await expect(button(p, 'Keyboard shortcuts')).toHaveAttribute('aria-pressed', 'true')
  await choose(p, 'Current view')
  await expect(captured).toContainText('08:01:20.000 UTC')
  await expect(button(p, 'Close current view')).toBeFocused()
  await button(p, 'Refresh').press('Enter')
  await expect(captured).toContainText('08:01:25.000 UTC')
  await expect(captured).toContainText('50°')
  await p.keyboard.press('Escape')
  await expect(captured).toHaveCount(0)
  await expect(button(p, 'Pause')).toBeVisible()
})

test('the snapshot remains available without shortcuts and nested actions do not duplicate it', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  await button(p, 'Help').click()
  await button(p, 'Keyboard shortcuts').click()
  await p.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
  await choose(p, 'Current view')
  await expect(view(p)).toHaveCount(1)
  await button(p, 'Reading guide').click()
  await expect(view(p)).toHaveCount(1)
  await scanAccessibility(p, 'Reading and guide')
  await choose(p, 'Camera')
  const field = p.getByRole('spinbutton', { name: 'Altitude', exact: true })
  await field.fill('98')
  await field.press('Enter')
  await button(p, 'Restore value').waitFor()
  await choose(p, 'Help')
  await choose(p, 'Camera')
  await expect(field).toHaveValue('98')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await button(p, 'Restore value').click()
  await expect(field).toHaveValue('45')
  await choose(p, 'More')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Close current view')).toBeFocused()
  await p.keyboard.press('Escape')
  await p.keyboard.press('s')
  await expect(view(p)).toHaveCount(0)
  await expect(button(p, 'Help')).toBeFocused()
})

test('reading scroll keys leave the live sky alone and a camera correction survives a reading detour', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  await button(p, 'Camera').click()
  const altitude = p.getByRole('spinbutton', { name: 'Altitude', exact: true })
  await altitude.fill('98')
  await altitude.press('Enter')
  await choose(p, 'Current view')
  const reading = view(p)
  const scroll = reading.getByRole('group', { name: 'Captured measurements' })
  await scroll.focus()
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('Space')
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.getByTestId('altitude')).toHaveText('45°')
  await button(p, 'Camera').click()
  await expect(altitude).toHaveValue('98')
  await expect(altitude).toHaveAttribute('aria-invalid', 'true')
  await button(p, 'Restore value').click()
  await button(p, 'Close camera').click()
  await button(p, 'Play').click()
  await button(p, 'Camera').click()
  await reading.getByRole('button', { name: 'Refresh' }).click()
  await reading.locator('summary').click()
  await expect(
    reading
      .locator('dt')
      .filter({ hasText: /^Playback$/ })
      .locator('+ dd'),
  ).toContainText('Time held')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Pause')).toBeVisible()
  await expect(reading).toContainText('Time held')
  await button(p, 'Close current view').click()
  await expect(button(p, 'Capture current view')).toBeVisible()
})

test('compact readings keep playback and More reachable and return to the same camera direction', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  const clock = p.getByLabel('Simulation UTC')
  const time = await clock.getAttribute('datetime')
  await p.setViewportSize({ width: 390, height: 844 })
  await button(p, 'More').click()
  await choose(p, 'Current view')
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const item of ['More', 'Play', 'Refresh', 'Close current view']) {
      await expect
        .poll(
          () =>
            button(p, item).evaluate((el) => {
              const r = el.getBoundingClientRect()
              return el.contains(
                document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
              )
            }),
          { message: item + ' at ' + width },
        )
        .toBe(true)
    }
  }
  await button(p, 'Close current view').click()
  await expect(button(p, 'More')).toBeFocused()
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
  await expect(clock).toHaveAttribute('datetime', time!)
})

test('the shelf resets the camera without advancing the clock or keeping invalid text', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  const time = p.getByLabel('Simulation UTC')
  const held = await time.getAttribute('datetime')
  await button(p, 'Camera').click()
  const panel = p.getByRole('dialog', { name: 'Camera', exact: true })
  const az = panel.getByRole('spinbutton', { name: 'Azimuth', exact: true })
  const alt = panel.getByRole('spinbutton', { name: 'Altitude', exact: true })
  await button(p, 'Increase azimuth').click()
  await alt.fill('98')
  await alt.press('Enter')
  await expect(alt).toHaveAttribute('aria-invalid', 'true')
  await panel.getByRole('button', { name: 'Reset view' }).click()
  await expect(az).toHaveValue('349')
  await expect(alt).toHaveValue('45')
  await expect(alt).toHaveAttribute('aria-invalid', 'false')
  await expect(time).toHaveAttribute('datetime', held!)
})
