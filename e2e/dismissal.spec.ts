import { expect, test, type Page } from '../tools/release/browser'
import { openTool } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const escape = (page: Page) => page.keyboard.press('Escape')

async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}

async function visit(page: Page, example = 'Inspect a Geminid') {
  await page.goto('/')
  await click(page, 'Pause', 'Explore', example)
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('Escape leaves a nested setting, then its own panel, before leaving the visit', async ({
  page,
}) => {
  await visit(page, 'Watch Perseids')
  const date = 'Sky map 13 Aug 2026'
  const activity = 'Perseids activity'
  await click(page, 'Pause', date, activity)
  await button(page, date).focus()
  await escape(page)
  await expect(button(page, date)).toHaveAttribute('aria-expanded', 'false')
  await expect(button(page, activity)).toHaveAttribute('aria-expanded', 'true')
  await click(page, date, 'Atmosphere', 'Sky conditions')
  await page.getByRole('slider', { name: 'Field azimuth' }).press('Escape')
  await expect(button(page, 'Sky conditions')).toBeFocused()
  await click(page, 'Back to sky map', 'Stars & planets', 'Sky guides')
  // Focus is now outside both panels, so close the one used most recently.
  await button(page, 'Play').focus()
  await page.keyboard.down('Escape')
  await expect(button(page, 'Sky guides')).toBeFocused()
  await page.keyboard.down('Escape')
  await page.keyboard.up('Escape')
  await expect(button(page, date)).toHaveAttribute('aria-expanded', 'true')
  await escape(page)
  await expect(button(page, 'Stars & planets')).toBeFocused()
  await escape(page)
  await expect(button(page, date)).toBeFocused()
  await expect(button(page, date)).toHaveAttribute('aria-expanded', 'false')
  await escape(page)
  await expect(button(page, activity)).toBeFocused()
  await expect(button(page, activity)).toHaveAttribute('aria-expanded', 'false')
  await escape(page)
  await expect(button(page, 'Geminids activity')).toBeVisible()
})

test('dismissing the previous view leaves the example and camera in place', async ({ page }) => {
  await visit(page, 'Watch Geminids')
  await click(page, 'Pause')
  await page.keyboard.press('n')
  await page.getByRole('searchbox').fill('Jupiter')
  await click(page, 'Center Jupiter')
  await expect(page.getByRole('region', { name: 'Selected object' })).toBeVisible()
  const bearing = await page.getByTestId('azimuth').innerText()
  await escape(page)
  await expect(button(page, 'Dismiss previous view')).toBeVisible()
  await escape(page)
  await expect(button(page, 'Back to view')).toHaveCount(0)
  await expect(page.getByTestId('azimuth')).toHaveText(bearing)
  await expect(button(page, 'Leave example')).toBeVisible()
  await expect(button(page, 'Sky map 14 Dec 2026')).toBeFocused()
})

test('entry details return to activity first, and parked panels never intercept Flight Escape', async ({
  page,
}) => {
  await page.goto('/')
  await click(
    page,
    'Pause',
    'Sky map 14 Dec 2026',
    'Meteors',
    'Entry markers',
    'Geminid flights',
    'Geminids activity',
    'Inspect entry',
  )
  await expect(button(page, 'Activity overview')).toBeFocused()
  await escape(page)
  await expect(button(page, 'Geminids activity')).toBeFocused()
  await expect(button(page, 'Inspect entry')).toBeVisible()
  // A slow import opens a native modal with the same exit as the
  // underlying header. Playwright locators alone can find both buttons.
  let release!: () => void
  const download = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/*FlightInspector*', async (route) => {
    if (route.request().resourceType() === 'script') await download
    await route.continue()
  })
  const opening = page.getByRole('dialog')
  try {
    await click(page, 'Geminid flights', 'Inspect featured Geminid')
    await expect(opening).toContainText('Opening Flight')
    await expect(opening.getByRole('button', { name: 'Back to observation' })).toBeFocused()
    const ax = await page.context().newCDPSession(page)
    const { nodes } = await ax.send('Accessibility.getFullAXTree')
    await ax.detach()
    const exits = nodes.filter(
      (n) => !n.ignored && n.role?.value === 'button' && n.name?.value === 'Back to observation',
    )
    expect(exits).toHaveLength(1)
    expect(exits[0]!.properties?.find((p) => p.name === 'focused')?.value.value).toBe(true)
  } finally {
    release()
  }
  await expect(page.getByLabel('Flight time', { exact: true })).toBeVisible()
  await expect(opening).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Flight inspection' })).toBeFocused()
  await expect(button(page, 'Back to observation')).toBeVisible()
  await escape(page)
  for (const name of ['Sky map 14 Dec 2026', 'Geminids activity'])
    await expect(button(page, name)).toHaveAttribute('aria-expanded', 'true')
})

test('the intermediate Tools chooser refocuses the same nested section while the full strip toggles', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await visit(page)
  await openTool(page, 'Edit experiment')
  await click(page, 'Breakup')
  await openTool(page, 'Edit experiment')
  await expect(button(page, 'Breakup')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Experiment', exact: true })).toBeFocused()
  await escape(page)
  await expect(button(page, 'Tools')).toBeFocused()
  await page.setViewportSize({ width: 1280, height: 800 })
  await click(page, 'Edit experiment', 'Edit experiment')
  await expect(button(page, 'Edit experiment')).toHaveAttribute('aria-pressed', 'false')
})

test.describe('Compact editors', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('reselecting a folded experiment retains invalid and valid unapplied drafts', async ({
    page,
  }) => {
    await visit(page)
    await openTool(page, 'Edit experiment')
    const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
    const panel = page.getByRole('region', { name: 'Experiment', exact: true })
    await mass.fill('0.009')
    await button(page, 'Collapse Experiment').tap()
    await openTool(page, 'Edit experiment')
    await expect(panel).toBeFocused()
    await expect(mass).toHaveValue('0.009')
    await expect(mass).toHaveAttribute('aria-invalid', 'true')
    await mass.press('Escape')
    await expect(mass).toHaveValue('110.7338')
    await expect(mass).toBeFocused()
    await escape(page)
    await expect(button(page, 'Reopen Experiment')).toBeFocused()
    await openTool(page, 'Edit experiment')
    await click(page, 'Expand editor')
    await mass.fill('254')
    await click(page, 'Collapse Experiment')
    await openTool(page, 'Edit experiment')
    await expect(button(page, 'Use half-height editor')).toBeVisible()
    await expect(mass).toHaveValue('254')
    await expect(panel.locator('.experiment-status')).toContainText('Unapplied edits')
    await escape(page)
    await expect(button(page, 'Reopen Experiment')).toBeFocused()
    await escape(page)
    await expect(button(page, 'Tools')).toBeFocused()
  })

  test('folding keeps a nested subsection, scroll offset and shortcut destination', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await visit(page)
    await openTool(page, 'Edit experiment')
    await click(page, 'Material')
    const panel = page.getByRole('region', { name: 'Experiment', exact: true })
    const top = await panel.evaluate((el) => {
      el.scrollTop = 90
      return el.scrollTop
    })
    expect(top).toBeGreaterThan(0)
    await escape(page)
    await expect(button(page, 'Reopen Experiment')).toBeFocused()
    await openTool(page, 'Edit experiment')
    await expect(button(page, 'Material')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBe(top)
    await page.keyboard.press('e')
    await escape(page)
    await expect(button(page, 'Reopen Emission')).toBeFocused()
    await page.keyboard.press('e')
    await expect(button(page, 'Collapse Emission')).toBeVisible()
  })

  for (const [study, panel] of [
    ['Simulate persistent train', 'Train settings'],
    ['Study recovery', 'Observer settings'],
  ] as const) {
    test(study + ' settings fold and close before returning to Flight', async ({ page }) => {
      await visit(page)
      await openTool(page, 'After flight')
      const opener = study === 'Study recovery' ? 'Observer A settings' : panel
      await click(page, study, opener)
      await escape(page)
      await expect(button(page, 'Reopen ' + panel)).toBeFocused()
      await escape(page)
      await expect(button(page, opener)).toBeFocused()
      await expect(button(page, 'Back to flight')).toBeVisible()
      await escape(page)
      await expect(
        page.getByRole('region', { name: 'Flight inspection', exact: true }),
      ).toBeFocused()
      await expect(button(page, 'View example sky')).toBeVisible()
    })
  }
})
