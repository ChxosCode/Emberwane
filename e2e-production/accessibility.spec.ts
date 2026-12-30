import { openObservationSettings } from '../e2e/setupRoutes'
import { showModels, openTool } from '../e2e/tools'
import { openConditions } from '../e2e/observationRoutes'
import { allowFault, expect, test, type Page } from '../tools/release/browser'
import { makeUnavailable } from '../e2e/fixtures/unavailableWork'
import { rows, shareButton } from '../e2e/fixtures/workspaceRows'
import { scanAccessibility } from '../tools/release/accessibility'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const group = (page: Page, name: string) => page.getByRole('group', { name, exact: true })
const namedRoles = new Set([
  'button',
  'checkbox',
  'combobox',
  'dialog',
  'DisclosureTriangle',
  'image',
  'Canvas',
  'link',
  'radio',
  'searchbox',
  'slider',
  'spinbutton',
  'switch',
  'textbox',
])

// Check what the packaged page actually exposes after each lazy import.
// Scope DOM relationships to the active surface. Ignore stored, hidden
// templates and controls excluded from navigation by the native modal.
async function verifySurface(page: Page, state: string) {
  await test.step(state, async () => {
    const session = await page.context().newCDPSession(page)
    const tree = await session.send('Accessibility.getFullAXTree')
    await session.detach()
    const controls = tree.nodes.filter((node) => !node.ignored && namedRoles.has(node.role?.value))
    expect(controls.length, state + ' has no controls').toBeGreaterThan(0)
    expect(
      controls.filter((node) => !node.name?.value?.trim()),
      state + ' has unnamed controls',
    ).toEqual([])

    const issues = await page.evaluate(() => {
      const problems: string[] = []
      const ids = new Set<string>()
      for (const element of document.querySelectorAll('[id]')) {
        if (ids.has(element.id)) problems.push('Duplicate id ' + element.id)
        ids.add(element.id)
      }
      const active = document.querySelector('dialog[open]') ?? document.body
      const references = [
        'aria-describedby',
        'aria-labelledby',
        'aria-controls',
        'aria-owns',
        'aria-details',
        'popovertarget',
        'for',
      ]
      const descendants = active.querySelectorAll(
        references.map((attr) => '[' + attr + ']').join(','),
      )
      for (const el of [active, ...descendants]) {
        if (
          el.closest('[inert]') ||
          !el.checkVisibility({ visibilityProperty: true }) ||
          !el.getClientRects().length
        )
          continue
        for (const attr of references) {
          const value = el.getAttribute(attr)
          if (value == null) continue
          for (const id of value.trim().split(/\s+/))
            if (!ids.has(id)) problems.push(el.localName + ' ' + attr + ' → ' + id)
        }
      }
      return problems
    })
    expect(issues, state + ' label and control relationships').toEqual([])
    await scanAccessibility(page, state)
  })
}

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

test('packaged library forms, saved skies and compact actions have accessible names', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Explore').click()
  await button(page, 'My scenarios').click()
  await expect(button(page, 'Save current sky')).toBeVisible()
  await verifySurface(page, 'Empty scenario library')
  await button(page, 'Save current sky').click()
  const name = page.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Winter over the Valley')
  await verifySurface(page, 'Save scenario')
  await name.press('Enter')
  await expect(button(page, 'Explore')).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Explore').click()
  await button(page, 'My scenarios').click()
  await expect(button(page, 'Reopen')).toBeVisible()
  await verifySurface(page, 'Saved scenario')
  const more = button(page, 'More actions for Winter over the Valley')
  await more.click()
  await expect(button(page, 'Rename')).toBeVisible()
  await verifySurface(page, 'Scenario actions')
  await button(page, 'Delete').click()
  await expect(button(page, 'Cancel')).toBeVisible()
  await verifySurface(page, 'Delete scenario')
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
})

test('file reviews disclose the location and support keyboard opening and cancellation on compact screens', async ({
  page,
}) => {
  test.slow()
  await page.goto('/')
  const press = async (...labels: string[]) => {
    for (const label of labels) await button(page, label).press('Enter')
  }
  await press('Pause', 'Explore', 'Save current sky')
  const name = page.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Winter')
  await name.press('Enter')
  await expect(button(page, 'Explore')).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await press('Explore', 'My scenarios')
  const share = shareButton(page, 'Winter')
  await expect(share).toBeEnabled()
  await share.press('Enter')
  const title = page.getByRole('textbox', { name: 'Scenario title' })
  await expect(title).toBeFocused()
  const download = button(page, 'Download file')
  await title.fill('')
  await expect(title).toHaveAttribute('aria-invalid', 'true')
  await expect(download).toBeDisabled()
  await verifySurface(page, 'Invalid export title')
  await title.fill('A shared sky')
  await title.press('Enter')
  await expect(group(page, 'Included location')).toBeFocused()
  await expect(download).toHaveAccessibleDescription(/41\.8781.*87\.6298.*180 m.*Private/)
  await verifySurface(page, 'Review export')
  const saved = page.waitForEvent('download')
  await download.press('Enter')
  const path = await (await saved).path()
  await expect(share).toBeFocused()
  await page.setViewportSize({ width: 568, height: 320 })
  const opener = button(page, 'Open scenario file')
  const picker = page.waitForEvent('filechooser')
  await opener.press('Enter')
  await (await picker).setFiles(path)
  await expect(page.getByRole('heading', { name: 'A shared sky' })).toBeFocused()
  await verifySurface(page, 'Review import')
  await page.keyboard.press('Tab')
  await expect(page.getByText('Scenario details', { exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(button(page, 'Cancel')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Open sky')).toBeFocused()
  await expect(button(page, 'Open sky')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await page.locator('input[type=file]').setInputFiles(path)
  await press('Open sky')
  await expect(button(page, 'Explore')).toBeFocused()
  await press('Explore')
  await expect(button(page, 'Save a copy')).toBeEnabled()
  await verifySurface(page, 'File opened without saving')
})

test('Opening keeps its selected meteor directly under the editor heading', async ({ page }) => {
  await page.goto('/')
  for (const name of [
    'Explore',
    'Winter’s Last Light',
    'Scenario overview',
    'Edit opening',
    'Meteor',
  ])
    await button(page, name).click()
  await expect(button(page, 'Play preview')).toBeEnabled()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Edit opening', level: 2 })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Selected meteor', level: 3 })).toBeVisible()
  await verifySurface(page, 'Opening meteor editor')
})

test('packaged controls keep names and label references across observation, inspection and studies', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  await button(page, 'Pause').click()
  await verifySurface(page, 'Opening')
  await button(page, 'Geminids activity').click()
  await verifySurface(page, 'Local entries')
  await button(page, 'Collapse Geminids panel').click()
  await openConditions(page)
  await expect(group(page, 'Sky conditions')).toBeVisible()
  await verifySurface(page, 'Sky conditions')
  await openObservationSettings(page)
  await verifySurface(page, 'Observation settings')
  await button(page, 'Close observation settings').click()
  await button(page, 'Explore').click()
  await verifySurface(page, 'Explore')
  await button(page, 'Inspect a Geminid').click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await verifySurface(page, 'Flight')
  await showModels(page)
  await button(page, 'Compare').click()
  await expect(button(page, 'Show Thermal emission peak position · 1.178 s')).toBeVisible()
  await verifySurface(page, 'Model comparison')
  await button(page, 'Compare').click()
  for (const tool of [
    'Overview',
    'Models',
    'Edit experiment',
    'Emission',
    'Appearance',
    'Illumination',
    'After flight',
  ] as const) {
    await openTool(page, tool)
    await expect(button(page, 'Close panel')).toBeVisible()
    await verifySurface(page, tool)
    if (tool === 'Edit experiment') {
      const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
      await mass.fill('-1')
      await mass.press('Tab')
      await expect(button(page, 'Restore value')).toBeFocused()
      await verifySurface(page, 'Invalid mass')
      await page.keyboard.press('Enter')
      await expect(mass).toHaveValue('110.7338')
    }
    if (tool === 'Emission') {
      await expect(group(page, 'Normalized spectral colors')).toBeVisible()
      await button(page, 'Composition').click()
      await page.getByLabel('Graph quantity').selectOption('ratios')
      await expect(group(page, 'Element curves')).toBeVisible()
      await verifySurface(page, 'Composition and ratio curves')
    }
    if (tool !== 'After flight') await button(page, 'Close panel').click()
  }
  await button(page, 'Study recovery').click()
  await expect(button(page, 'Play recovery')).toBeVisible()
  await verifySurface(page, 'Recovery')
  await button(page, 'Back to flight').click()
  await openTool(page, 'After flight')
  await button(page, 'Simulate persistent train').click()
  await expect(page.getByRole('region', { name: 'Flyout summary' })).toBeVisible()
  await verifySurface(page, 'Train wind and summary')
  await button(page, 'Data').click()
  await expect(group(page, 'Train measurements')).toBeVisible()
  await verifySurface(page, 'Train')
  const readings = page.getByRole('region', { name: 'Atmospheric experiment' })
  await expect(readings).toHaveAttribute('tabindex', '0')
  await readings.press('ArrowDown')
  await expect.poll(() => readings.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
})

test('compact navigation keeps names and label references when controls move into More', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?demo')
  await button(page, 'Pause').click()
  await verifySurface(page, 'Fictional demo')
  await button(page, 'More').click()
  await expect(page.getByRole('dialog', { name: 'More actions' })).toBeVisible()
  const shelf = page.getByRole('navigation', { name: 'Utilities' })
  await expect(shelf).toBeVisible()
  await verifySurface(page, 'More actions')
  await shelf.getByRole('button', { name: 'Current view' }).press('Enter')
  const reading = page.getByRole('region', { name: 'Current view' })
  await expect(reading).toContainText('Fictional demo')
  await verifySurface(page, 'Current view')
  await button(page, 'Reading guide').press('Enter')
  await expect(page.getByRole('dialog', { name: 'Help' })).toBeVisible()
  await verifySurface(page, 'Reading guide')
  await page.keyboard.press('Escape')
  await expect(reading).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'More')).toBeFocused()
  await button(page, 'More').click()
  await shelf.getByRole('button', { name: 'Camera' }).click()
  const azimuth = page.getByRole('spinbutton', { name: 'Azimuth' })
  await azimuth.fill('400')
  await azimuth.press('Tab')
  await expect(button(page, 'Restore value')).toBeFocused()
  await verifySurface(page, 'Camera correction')
  await page.keyboard.press('Enter')
  await expect(azimuth).toHaveValue('0')
  await page.keyboard.press('Escape')
  await expect(button(page, 'More')).toBeFocused()
})

test('the packaged app can recover the sky using only the keyboard after a catalog failure', async ({
  page,
}) => {
  let blocked = true
  await page.route('**/assets/catalog-hyg41-*.csv', (route) => {
    if (!blocked) return route.continue()
    allowFault(page, route.request().url())
    return route.fulfill({ status: 404, body: 'Missing file' })
  })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Star catalog unavailable' })
  await expect(dialog.getByRole('alert')).toContainText('Check your connection')
  await verifySurface(page, 'Missing catalog')
  const retry = button(page, 'Retry')
  if (!(await retry.evaluate((el) => el === document.activeElement)))
    await page.keyboard.press('Tab')
  await expect(retry).toBeFocused()
  blocked = false
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Pause')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(button(page, 'Play')).toBeVisible()
  await verifySurface(page, 'Recovered observation')
})

test('autosave, Resume and deliberate discard remain accessible in the packaged library', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await page.keyboard.press('t')
  await button(page, 'Explore').click()
  await expect(page.getByRole('dialog')).toContainText(/Autosaved /, { timeout: 10000 })
  await page.reload()
  await button(page, 'Pause').click()
  await button(page, 'Explore').click()
  const resume = button(page, 'Resume work · Observation · Unnamed sky')
  await expect(resume).toBeVisible()
  await verifySurface(page, 'Recent autosave in Explore')
  await button(page, 'My scenarios').click()
  const row = button(page, 'Resume Observation · Unnamed sky')
  await expect(row).toBeVisible()
  await verifySurface(page, 'Unnamed sky with a resumable autosave')
  await button(page, 'More actions for Unnamed sky').click()
  await button(page, 'Discard work').click()
  await expect(button(page, 'Cancel')).toBeFocused()
  await verifySurface(page, 'Discard private work dialog')
  await page.keyboard.press('Escape')
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Play')).toBeVisible()
  await button(page, 'Explore').click()
  await expect(resume).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText(/Autosaved /)
})

test('unavailable autosave recovery keeps a keyboard-safe default and returns to a usable control', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await page.keyboard.press('t')
  await expect.poll(async () => (await rows(page)).unnamed.length, { timeout: 10000 }).toBe(1)
  await makeUnavailable(page)
  await page.reload()
  await button(page, 'Pause').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Explore').press('Enter')
  await button(page, 'My scenarios').press('Enter')
  const row = group(page, 'Unnamed sky')
  const review = row.getByRole('button', { name: 'Review work' })
  await expect(review).toBeEnabled()
  await expect(row).toContainText('Autosave unavailable')
  await verifySurface(page, 'Unavailable unnamed work')
  await review.press('Enter')
  const keep = button(page, 'Keep work')
  await expect(keep).toBeFocused()
  await verifySurface(page, 'Review unavailable autosave')
  await page.keyboard.press('Enter')
  await expect(review).toBeFocused()
  await review.press('Enter')
  await button(page, 'Discard unavailable autosave').press('Enter')
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(keep).toBeFocused()
  await expect(keep).toBeInViewport()
  await verifySurface(page, 'Confirm removal of unavailable autosave')
  await page.keyboard.press('Escape')
  await expect(keep).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Discard unavailable autosave')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(keep).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Discard autosave')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Unavailable autosave discarded.')).toBeVisible()
  await expect(button(page, 'Back to Explore')).toBeFocused()
  await expect(row).toHaveCount(0)
})
