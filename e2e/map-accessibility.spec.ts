import { setupTab, chooseShower, selectedShower } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })

// Emulate a keyboard that shrinks the visual viewport without resizing the page.
async function raiseKeyboard(p: Page) {
  await p.evaluate(() => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, 'height', { value: 174 })
    viewport.dispatchEvent(new Event('resize'))
  })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Observation settings').click()
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the rail parks an unfinished form and never applies it to the live sky', async ({ page }) => {
  const selected = selectedShower(page)
  const current = page.getByLabel('Simulation UTC', { exact: true })
  const held = await current.getAttribute('datetime')
  await selected.press('ArrowRight')
  await expect(selected).toHaveValue('PER')
  await button(page, 'Use peak date').click()
  const latitude = field(page, 'Latitude (°)')
  await latitude.fill('94')
  await latitude.press('Enter')
  await setupTab(page, 'Meteors')
  const model = field(page, 'Sky model')
  await model.selectOption('thermal')
  await button(page, 'Fold panel').click()
  await expect(model).toBeHidden()
  await button(page, 'Go to Explore').click()
  const observation = button(page, 'Go to Observation')
  await expect(observation).toHaveAccessibleDescription('Resume draft')
  await observation.click()
  await expect(model).toHaveValue('thermal')
  await button(page, 'Restart observation').click()
  await expect(latitude).toBeFocused()
  await expect(latitude).toHaveValue('94')
  await expect(selected).toHaveValue('PER')
  await expect(field(page, 'Start date (UTC)')).toHaveValue('2026-08-13')
  await button(page, 'Cancel observation settings').click()
  await expect(current).toHaveAttribute('datetime', held!)
  await button(page, 'Observation settings').click()
  await expect(selected).toHaveValue('GEM')
  await expect(latitude).toHaveValue('41.8781')
})

test('all observation sections keep their controls named and reachable with a parked error', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Preview details').click()
  await scanAccessibility(page, 'Observation preview and site')
  await setupTab(page, 'Meteors')
  await field(page, 'Sky model').selectOption('thermal')
  await page.getByText('Advanced shower settings', { exact: true }).click()
  const seed = field(page, 'Simulation seed')
  await seed.fill('-1')
  await seed.press('Enter')
  await scanAccessibility(page, 'Meteor activity and invalid seed')
  await setupTab(page, 'Sky & display')
  await page.getByText('Sky conditions', { exact: true }).click()
  await scanAccessibility(page, 'Staged conditions')
  await button(page, 'Restart observation').click()
  await expect(seed).toBeFocused()
  await expect(seed).toHaveValue('-1')
})

test('numeric Enter edits only one field and Escape reverts to its last committed draft', async ({
  page: p,
}) => {
  const settings = p.getByRole('dialog', { name: 'Observation settings' })
  const preview = settings.getByRole('region', { name: 'Observation preview' })
  const latitude = field(p, 'Latitude (°)')
  await expect(latitude).toHaveAccessibleDescription(
    /degrees.*Use negative coordinates for south and west/,
  )
  await expect(field(p, 'Elevation (m)')).toHaveAccessibleDescription('meters')
  await latitude.fill('42.75')
  await latitude.press('Enter')
  await expect(settings).toBeVisible()
  await expect(latitude).toHaveValue('42.75')
  await latitude.fill('43')
  await latitude.press('Escape')
  await expect(latitude).toHaveValue('42.75')
  for (const [name, value, range] of [
    ['Latitude (°)', '-91', /negative 90 to 90 degrees/],
    ['Longitude (°)', '181', /negative 180 to 180 degrees/],
    ['Elevation (m)', '10001', /negative 500 to 10000 meters/],
  ] as const) {
    const input = field(p, name)
    await input.fill(value)
    await input.press('Enter')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAccessibleDescription(range)
    await expect(preview).not.toContainText('% of peak')
    await input.blur()
    await expect(input).toHaveValue(value)
    await button(p, 'Restart observation').click()
    await expect(input).toBeFocused()
    await input.press('Escape')
    await expect(input).not.toHaveAttribute('aria-invalid', 'true')
    await expect(preview).toContainText('% of peak')
  }
  await expect(latitude).toHaveValue('42.75')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Keep editing')).toBeFocused()
  await button(p, 'Discard edit').click()
  await expect(settings).toBeHidden()
})

test('an invalid coordinate announces once per draft across Enter, blur and form validation', async ({
  page: p,
}) => {
  const latitude = field(p, 'Latitude (°)')
  const row = p.locator('.field').filter({ has: latitude })
  const notice = row.locator('[aria-live="polite"]')
  const preview = p.getByRole('region', { name: 'Observation preview' })
  const changes = await notice.evaluateHandle((el) => {
    const messages: string[] = []
    const observer = new MutationObserver(() => {
      if (el.textContent) messages.push(el.textContent)
    })
    observer.observe(el, { childList: true, characterData: true, subtree: true })
    return { messages, observer }
  })
  await latitude.fill('91')
  await expect(row.locator('.validation-error')).toHaveText(
    'Latitude must be between −90° and 90°.',
  )
  await expect(latitude).toHaveAccessibleDescription(
    /Last committed 41.8781 degrees.*Use negative coordinates/,
  )
  await expect(preview.getByRole('status')).toHaveCount(0)
  await expect(notice).toBeEmpty()
  await latitude.press('Enter')
  const message =
    'Latitude (°). Enter a value from negative 90 to 90 degrees. Last committed 41.8781 degrees.'
  await expect(notice).toHaveText(message)
  await latitude.press('Enter')
  await latitude.press('Tab')
  await button(p, 'Restart observation').click()
  await expect(latitude).toBeFocused()
  expect(await changes.evaluate(({ messages }) => messages)).toEqual([message])
  await latitude.fill('92')
  await expect(notice).toBeEmpty()
  await latitude.blur()
  await expect(notice).toHaveText(message)
  expect(
    await changes.evaluate(({ messages, observer }) => {
      observer.disconnect()
      return messages
    }),
  ).toEqual([message, message])
  await button(p, 'Restore value').click()
  await expect(latitude).toBeFocused()
  await expect(latitude).toHaveValue('41.8781')
  await expect(notice).toBeEmpty()
})

test('an invalid site never discards the observer draft or displays stale sky calculations', async ({
  page: p,
}) => {
  const settings = p.getByRole('dialog', { name: 'Observation settings' })
  const conditions = settings.getByText('Sky conditions', { exact: true })
  const latitude = field(p, 'Latitude (°)')
  const observer = settings.getByLabel('Observer seed', { exact: true })
  await setupTab(p, 'Sky & display')
  await conditions.click()
  await observer.fill('-3')
  await observer.blur()
  await expect(observer).toHaveAttribute('aria-invalid', 'true')
  await setupTab(p, 'Start')
  await latitude.fill('')
  await setupTab(p, 'Sky & display')
  await expect(settings.getByTestId('zenith-sky')).not.toBeVisible()
  await setupTab(p, 'Start')
  await latitude.fill('41.8781')
  await setupTab(p, 'Sky & display')
  await expect(observer).toHaveValue('-3')
  await expect(observer).toHaveAccessibleDescription(
    /Last applied 1.*Determines which meteors the reference observer reports/,
  )
  await conditions.click()
  await expect(settings.locator('summary').filter({ hasText: 'Sky conditions' })).toContainText(
    'Check observer seed',
  )
  await button(p, 'Restart observation').click()
  await expect(observer).toBeFocused()
  await expect(observer).toHaveValue('-3')
  await observer.press('Escape')
  await expect(observer).toHaveValue('1')
  await expect(settings.getByTestId('zenith-sky')).toBeVisible()
})

test('correcting the calendar and time restores preview without resetting the location', async ({
  page: p,
}) => {
  const date = field(p, 'Start date (UTC)')
  const time = field(p, 'Start time (UTC)')
  const elevation = field(p, 'Elevation (m)')
  const peak = button(p, 'Use peak date')
  const preview = p.getByRole('region', { name: 'Observation preview' })
  await elevation.fill('328')
  await date.fill('1899-12-14')
  await date.blur()
  await expect(date).toHaveAccessibleDescription(
    /1900.*2100.*Last committed.*All dates and times are UTC/,
  )
  await expect(peak).toBeDisabled()
  await expect(preview).not.toContainText('% of peak')
  await date.fill('2026-12-14')
  await expect(peak).toBeEnabled()
  await time.fill('')
  await time.blur()
  await expect(time).toHaveAccessibleDescription(/valid UTC time/i)
  await expect(preview).not.toContainText('% of peak')
  await time.fill('07:39:11')
  await expect(preview).toContainText('% of peak')
  await expect(elevation).toHaveValue('328')
  await expect(button(p, 'Restart observation')).toHaveAccessibleDescription(/07:39:11 UTC/)
})

test('individual local crossings are keyboard accessible and survive switching map panels', async ({
  page: p,
}) => {
  await setupTab(p, 'Meteors')
  await field(p, 'Show Geminid flights').uncheck()
  const entries = field(p, 'Show entry markers')
  await expect(entries).toHaveAccessibleDescription('Geminid crossings at 120 kilometers altitude.')
  await entries.check()
  await button(p, 'Restart observation').click()
  await openActivity(p)
  const picker = field(p, 'Local entry by UTC')
  const inspect = button(p, 'Inspect chosen entry')
  await expect(inspect).toBeDisabled()
  await picker.focus()
  await picker.selectOption({ index: 5 })
  const id = await picker.inputValue()
  await expect(field(p, 'Simulation UTC')).toContainText('08:00:00')
  await p.setViewportSize({ width: 390, height: 844 })
  const date = p.getByRole('button', { name: /14 Dec 2026/ })
  const gem = button(p, 'Geminids activity')
  await expect(gem).toHaveAttribute('aria-expanded', 'true')
  await expect(date).toBeHidden()
  await button(p, 'Collapse Geminids panel').click()
  await expect(date).toHaveAttribute('aria-expanded', 'false')
  await date.click()
  await expect(gem).toHaveAttribute('aria-expanded', 'false')
  await button(p, 'Close sky controls').click()
  await gem.click()
  await expect(picker).toHaveValue(id)
  await picker.press('Tab')
  await expect(inspect).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(p.locator('.map-details code')).toHaveText(id)
  await expect(button(p, 'Activity overview')).toBeFocused()
  const point = p.locator('.entry-point.picked')
  await expect(point).toHaveJSProperty('inert', true)
  await gem.click()
  await expect(point).toHaveJSProperty('inert', false)
  await gem.click()
  await button(p, 'Activity overview').click()
  await button(p, 'Next minute').click()
  await expect(inspect).toBeDisabled()
  await expect(picker).toHaveValue('')
})

test.describe('landscape observation settings', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true })

  test('the landscape rail keeps the preview and action visible through form navigation', async ({
    page: p,
  }) => {
    await button(p, 'Cancel observation settings').tap()
    await button(p, 'Observation settings').tap()
    const dialog = p.getByRole('dialog', { name: 'Observation settings', exact: true })
    const shower = selectedShower(p)
    const date = field(p, 'Start date (UTC)')
    const preset = button(p, 'Use Chicago preset')
    const submit = button(p, 'Restart observation')
    const sections = dialog.getByRole('group', { name: 'Observation sections' })
    await expect(shower).toBeFocused()
    await expect(sections).toBeInViewport({ ratio: 1 })
    await expect(dialog.getByRole('heading', { name: 'Observing site' })).toBeVisible()
    await expect(date).toHaveAccessibleDescription('All dates and times are UTC.')
    for (const control of [
      shower,
      date,
      field(p, 'Start time (UTC)'),
      button(p, 'Use peak date'),
      preset,
      field(p, 'Latitude (°)'),
      field(p, 'Longitude (°)'),
      field(p, 'Elevation (m)'),
    ]) {
      await control.focus()
      await expect(control).toBeInViewport({ ratio: 1 })
      await expect(button(p, 'Preview details')).toBeInViewport({ ratio: 1 })
      await expect(submit).toBeInViewport({ ratio: 1 })
    }
    expect((await dialog.locator('.cw-stack').boundingBox())!.width).toBeLessThan(422)
    await button(p, 'Use peak date').press('Tab')
    await expect(preset).toBeFocused()
    await p.keyboard.press('Tab')
    await expect(field(p, 'Latitude (°)')).toBeFocused()
    await setupTab(p, 'Sky & display')
    await dialog.getByText('Display', { exact: true }).scrollIntoViewIfNeeded()
    await expect(sections).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
    await setupTab(p, 'Start')
    await expect(shower).toBeInViewport({ ratio: 1 })
  })

  test('reflow preserves the same draft and exposes the first invalid control', async ({
    page: p,
  }) => {
    const latitude = field(p, 'Latitude (°)')
    const details = button(p, 'Preview details')
    const submit = button(p, 'Restart observation')
    await latitude.fill('95')
    await expect(button(p, 'Restore value')).toBeInViewport({ ratio: 1 })
    await p.setViewportSize({ width: 390, height: 844 })
    await expect(latitude).toBeFocused()
    await expect(latitude).toHaveValue('95')
    await expect(details).toBeInViewport({ ratio: 1 })
    await p.setViewportSize({ width: 844, height: 390 })
    await details.tap()
    await expect(details).toHaveAttribute('aria-expanded', 'true')
    await expect(submit).toBeInViewport({ ratio: 1 })
    await submit.tap()
    await expect(latitude).toBeFocused()
    await expect(latitude).toHaveValue('95')
    await expect(details).toHaveAttribute('aria-expanded', 'false')
    await button(p, 'Restore value').tap()
    await expect(latitude).toHaveValue('41.8781')
    await expect(submit).toHaveAccessibleDescription(/08:00:00 UTC/)
  })

  test('a raised keyboard keeps the active field and label above the pinned action', async ({
    page: p,
  }) => {
    const elevation = field(p, 'Elevation (m)')
    await elevation.fill('328')
    await raiseKeyboard(p)
    const submit = button(p, 'Restart observation')
    await expect
      .poll(() => submit.evaluate((el) => el.getBoundingClientRect().bottom))
      .toBeLessThanOrEqual(174)
    await expect(elevation).toBeFocused()
    await expect(elevation).toHaveValue('328')
    await expect(elevation).toBeInViewport({ ratio: 1 })
    await expect(p.getByText('Elevation (m)', { exact: true })).toBeInViewport({ ratio: 1 })
    await expect(button(p, 'Preview details')).toBeInViewport({ ratio: 1 })
    await expect(p.getByRole('group', { name: 'Observation sections' })).toBeHidden()
  })
})

test.describe('touch observation', () => {
  test.use({ viewport: { width: 568, height: 320 }, hasTouch: true })
  test('a short screen keeps the primary issue and start visible with on-demand readings', async ({
    page: p,
  }) => {
    const settings = p.getByRole('dialog', { name: 'Observation settings' })
    const preview = settings.getByRole('region', { name: 'Observation preview' })
    const details = button(p, 'Preview details')
    const submit = button(p, 'Restart observation')
    await chooseShower(p, 'PER')
    await expect(preview.getByText(/Out of season/i)).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
    await expect(details).toBeInViewport({ ratio: 1 })
    await expect(details).toHaveAttribute('aria-expanded', 'false')
    await details.tap()
    await expect(details).toHaveAttribute('aria-expanded', 'true')
    await expect(
      settings.getByRole('group', { name: 'Preview details' }).getByText(/0\.0% of peak/),
    ).toBeVisible()
    await expect(submit).toBeInViewport({ ratio: 1 })
    await details.tap()
    await button(p, 'Use peak date').tap()
    await expect(submit).toHaveAccessibleDescription(/13 Aug 2026.*08:00:00 UTC/)
    await p.setViewportSize({ width: 390, height: 844 })
    await expect(details).toBeInViewport({ ratio: 1 })
    await expect(preview.locator('.values').getByText(/96\.1%/)).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
  })
  test('setup actions remain visible and invalid fields can be reached across rotation', async ({
    page: p,
  }) => {
    const settings = p.getByRole('dialog', { name: 'Observation settings' })
    await setupTab(p, 'Meteors')
    const advanced = settings.getByText('Advanced shower settings', { exact: true })
    const submit = button(p, 'Restart observation')
    const seed = field(p, 'Simulation seed')
    await advanced.tap()
    await expect(field(p, 'Min. mass')).toHaveAccessibleDescription(
      'Minimum entry mass in milligrams.',
    )
    await seed.fill('-1')
    await expect(settings.locator('.validation-error')).toBeInViewport({ ratio: 1 })
    await expect(seed).toHaveAccessibleDescription(
      /Last applied 837294.*simulation seed determines which meteors occur/,
    )
    await advanced.tap()
    await expect(
      settings.locator('summary').filter({ hasText: 'Advanced shower settings' }),
    ).toContainText('Check simulation seed')
    await expect(submit).toBeInViewport({ ratio: 1 })
    await submit.tap()
    await expect(seed).toBeFocused()
    await expect(seed).toHaveAttribute('aria-invalid', 'true')
    await p.setViewportSize({ width: 320, height: 568 })
    await expect.poll(() => settings.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
    await expect(button(p, 'Close observation settings')).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
    await expect(seed).toHaveValue('-1')
    await seed.press('Escape')
    await submit.tap()
    await button(p, 'Geminids activity').tap()
    await seed.fill('-2')
    await p.setViewportSize({ width: 844, height: 390 })
    await expect(seed).toHaveValue('-2')
    const date = p.getByRole('button', { name: /14 Dec 2026/ })
    await button(p, 'Collapse Geminids panel').tap()
    await date.tap()
    await expect(field(p, 'Simulation seed')).toHaveCount(0)
    await button(p, 'Geminids activity').tap()
    await expect(seed).toHaveValue('-2')
    await expect(seed).toHaveAttribute('aria-invalid', 'true')
    await seed.press('Escape')
    await expect(seed).toHaveValue('837294')
  })
  test('reopened setup keeps the edited field and confirmation above the keyboard', async ({
    page: p,
  }) => {
    await button(p, 'Restart observation').tap()
    await button(p, 'Observation settings').tap()
    const confirm = button(p, 'Restart observation')
    await expect(confirm).toHaveAccessibleDescription(/08:00:00 UTC/)
    await expect(confirm).not.toHaveAccessibleDescription(/Clears saved experiments/i)
    const field = p.getByLabel('Elevation (m)')
    await field.focus()
    await raiseKeyboard(p)
    await expect
      .poll(() => confirm.evaluate((el) => el.getBoundingClientRect().bottom))
      .toBeLessThanOrEqual(174)
    await expect(field).toBeFocused()
    await expect(field).toBeInViewport({ ratio: 1 })
  })
  test('returning to a field from an expanded sky-only preview still leaves space to edit', async ({
    page: p,
  }) => {
    const details = button(p, 'Preview details')
    await setupTab(p, 'Meteors')
    await field(p, 'Show Geminid flights').uncheck()
    await details.tap()
    await expect(details).toHaveAttribute('aria-expanded', 'true')
    await setupTab(p, 'Start')
    const elevation = field(p, 'Elevation (m)')
    await elevation.focus()
    await raiseKeyboard(p)
    const submit = button(p, 'Restart observation')
    await expect
      .poll(() => submit.evaluate((el) => el.getBoundingClientRect().bottom))
      .toBeLessThanOrEqual(174)
    await expect(details).toHaveAttribute('aria-expanded', 'false')
    await expect(elevation).toBeFocused()
    await expect(elevation).toBeInViewport({ ratio: 1 })
    await expect(p.getByRole('status').filter({ hasText: 'Meteor flights off' })).toBeInViewport({
      ratio: 1,
    })
    await expect(button(p, 'Enable flights')).toBeInViewport({ ratio: 1 })
    await expect(submit).toBeInViewport({ ratio: 1 })
  })
  test('all-sky picker opens a specific candidate at the displayed best contrast time', async ({
    page: p,
  }) => {
    await button(p, 'Restart observation').tap()
    await button(p, 'Geminids activity').tap()
    await button(p, 'All sky').tap()
    const picker = field(p, 'Candidate by best contrast UTC')
    await picker.selectOption({ index: 5 })
    const chosenId = await picker.inputValue()
    const utc = (await picker.locator('option:checked').innerText()).split(' · ')[0]
    await p.setViewportSize({ width: 390, height: 844 })
    await expect(field(p, 'Simulation UTC')).toContainText('08:00:00')
    await button(p, 'Inspect chosen candidate').tap()
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      utc + ' UTC',
    )
    await button(p, 'Back to observation').tap()
    await expect(picker).toHaveValue(chosenId)
  })
})
