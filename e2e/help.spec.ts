import { test, expect, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const help = (p: Page) => p.getByRole('dialog', { name: 'Help', exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}

test('Help reopens at the first relevant task, even after scrolling and changing tools', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause')
  await p.keyboard.press('?')
  const dialog = help(p)
  const body = dialog.getByRole('region', { name: 'Using this view' })
  await expect(dialog).toContainText('Playback paused')
  await expect(body.getByText(/Geminids activity → Watch again/)).toBeInViewport()
  const snapshot = dialog.getByRole('button', { name: 'Current view', exact: true })
  await snapshot.click()
  await click(p, 'Reading guide')
  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await click(p, 'Close help', 'Close current view', 'Explore', 'Inspect a Geminid')
  await button(p, 'Watch').waitFor()
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await click(p, 'Edit experiment', 'Help')
  await expect(body.getByRole('heading', { name: 'Experiment' })).toBeInViewport()
  await expect(body).toContainText('one previous edited meteor')
  await expect(button(p, 'Refresh')).toBeHidden()
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0)
  await snapshot.click()
  await click(p, 'Reading guide')
  const original = await body.evaluate((el) => el.scrollTop)
  await click(p, 'Refresh')
  expect(await body.evaluate((el) => el.scrollTop)).toBe(original)
  await click(p, 'Keyboard shortcuts')
  await expect(dialog).toContainText('When the Flight graph has focus')
  await expect(dialog).toContainText('Shift + arrows')
  await expect(dialog).toContainText('Page Up / Down')
  await expect(dialog).toContainText('Alt + J / L')
  await expect(dialog).toContainText('Shift + J / L')
  await expect(dialog).toContainText('Open Help')
  await click(p, 'Using this view')
  await expect(button(p, 'Refresh')).toBeVisible()
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Help')).toBeFocused()
})

test('an edited meteor remains identifiable in Help even with both simulation layers off', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(
    p,
    'Pause',
    'Observation settings',
    'Restart observation',
    'Geminids activity',
    'Inspect flight',
    'Edit experiment',
  )
  const mass = p.getByLabel('Mass', { exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Back to observation')
  await expect(button(p, 'Restore last experiment')).toBeVisible()
  await p.keyboard.press('v')
  await expect(button(p, 'Geminids activity')).toBeHidden()
  await click(p, 'Help')
  await help(p).getByRole('button', { name: 'Current view', exact: true }).click()
  const snapshot = p.getByRole('region', { name: 'Current view' })
  await expect(snapshot).toContainText(
    /Restorable in this tab.*Geminid experiment.*UTC.*Turn on Geminid flights.*Restore last experiment/,
  )
  await click(p, 'Close current view')
  await p.keyboard.press('v')
  if (!(await button(p, 'Restore last experiment').isVisible())) await click(p, 'Geminids activity')
  await click(p, 'Restore last experiment', 'Edit experiment')
  await expect(mass).toHaveValue('316')
})

test('the demo offers the observation guide and stays quiet for unsupported inspection', async ({
  page: p,
}) => {
  await p.goto('/?demo')
  await click(p, 'Pause')
  await p.keyboard.press('i')
  await expect(p.getByText(/Enable Geminid flights|No recent meteor/)).toHaveCount(0)
  await p.keyboard.press('?')
  await expect(button(p, 'Download Observation guide (.md)')).toBeVisible()
  await click(p, 'Keyboard shortcuts')
  await expect(help(p)).not.toContainText('Inspect last meteor')
  await expect(help(p)).toContainText('Open Help')
  await click(p, 'Close help', 'Explore', 'Watch Perseids')
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await click(p, 'Pause', 'Help')
  await expect(help(p).getByRole('heading', { name: 'Observing the Perseids' })).toBeVisible()
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    click(p, 'Download Observation guide (.md)'),
  ])
  expect(dl.suggestedFilename()).toBe('Emberwane-Observation.md')
  const bytes = await (await dl.createReadStream()).toArray()
  expect(Buffer.concat(bytes).toString('utf8')).toMatch(/^# Observing the sky[\s\S]*Watch Perseids/)
})

test.describe('Touch Help', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('keeps the primary task first, including when a short screen scrolls', async ({
    page: p,
  }) => {
    await p.goto('/')
    await button(p, 'Pause').tap()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [568, 320],
    ] as const) {
      await p.setViewportSize({ width, height })
      await button(p, 'More').tap()
      await button(p, 'Help').tap()
      const body = help(p).getByRole('region', { name: 'Using this view' })
      await expect(body.getByText(/Geminids activity → Watch again/)).toBeInViewport({ ratio: 1 })
      await expect(button(p, 'Download Observation guide (.md)')).toBeInViewport({ ratio: 1 })
      await expect(button(p, 'Close help')).toBeInViewport({ ratio: 1 })
      await button(p, 'All guides').tap()
      await expect(body.getByRole('button', { name: /^Download .* guide/ })).toHaveCount(4)
      for (const tab of ['Using this view', 'Keyboard shortcuts', 'How the model works']) {
        await button(p, tab).tap()
        const region = help(p).getByRole('region', { name: tab, exact: true })
        expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
          1,
        )
      }
      await button(p, 'Close help').tap()
    }
    expect(await p.pageErrors()).toEqual([])
  })
})
