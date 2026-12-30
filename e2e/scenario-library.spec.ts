import { openObservationSettings } from './setupRoutes'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '../tools/release/browser'
import { rows } from './fixtures/workspaceRows'
import { listenForResizeErrors, type ResizeDiagnostic } from '../tools/release/resizeDiagnostics'
import { showFlightGraph, openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })
const row = (p: Page, name: string) =>
  dialog(p, 'My scenarios').getByRole('group', { name, exact: true })
const nameField = (p: Page) => p.getByRole('textbox', { name: 'Name', exact: true })
const utc = (p: Page) => p.getByLabel('Simulation UTC')
const viewport = { width: 1280, height: 800 }
test.use({ viewport, reducedMotion: 'reduce' })

async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}

async function save(p: Page, name: string) {
  await nameField(p).fill(name)
  await click(p, 'Save')
  await expect(p.getByRole('dialog')).toHaveCount(0)
}

async function start(p: Page) {
  await p.goto('/')
  await click(p, 'Pause')
}

async function open(p: Page, name: string) {
  await row(p, name).getByRole('button', { name: 'Open', exact: true }).click()
  // A paused numerical sky must compute the opening second before it can
  // replace the observation. Use the same readiness budget as numerical.spec.
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute('aria-busy', 'false')
}

async function freeze(p: Page) {
  const time = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time })
  await p.clock.pauseAt(new Date(+time + 1000))
  await p.goto('/')
  await expect(button(p, 'Pause')).toBeVisible()
}

test.describe('persistent profile', () => {
  test.use({
    context: async ({ playwright, baseURL }, use) => {
      if (!baseURL) throw Error('Expected a local development server')
      const profile = await mkdtemp(join(tmpdir(), 'emberwane-restart-'))
      const launch = () =>
        playwright.chromium.launchPersistentContext(profile, {
          baseURL,
          viewport,
          reducedMotion: 'reduce',
          args: ['--enable-unsafe-swiftshader'],
        })
      try {
        // The second browser receives only the first browser's profile.
        // No storageState export, copied IndexedDB records or fixture hooks.
        const first = await launch()
        try {
          const p = first.pages()[0]!
          const resize: ResizeDiagnostic[] = []
          await p.exposeFunction('reportResizeError', (issue: ResizeDiagnostic) =>
            resize.push(issue),
          )
          await p.addInitScript(listenForResizeErrors)
          await freeze(p)
          await p.clock.fastForward(4000)
          await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:24.000Z')
          await click(p, 'Explore', 'Save current sky')
          await p.clock.fastForward(9000)
          await save(p, 'Winter crossing')
          await expect(button(p, 'Pause')).toBeVisible()
          expect(await p.pageErrors()).toEqual([])
          expect(resize).toEqual([])
        } finally {
          await first.close()
        }
        const restarted = await launch()
        try {
          await use(restarted)
        } finally {
          await restarted.close()
        }
      } finally {
        await rm(profile, { recursive: true, force: true, maxRetries: 3 })
      }
    },
  })
  test('a saved Geminid replays at its original peak after a browser restart', async ({
    page: p,
  }) => {
    await freeze(p)
    await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
    await click(p, 'Explore', 'My scenarios')
    await open(p, 'Winter crossing')
    await expect(button(p, 'Play')).toBeVisible()
    await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:24.000Z')
    await expect(p.getByRole('group', { name: 'Featured meteor' })).toHaveCount(0)
    await click(p, 'Play')
    await p.clock.fastForward(3462)
    await p.mouse.click(640, 384)
    await p.clock.resume()
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.462 UTC',
    )
    await expect(p.getByTestId('received-mag')).toHaveText('+0.82')
  })
})

test('save changes preserves the opening, while a variation can take the current framing', async ({
  page: p,
}) => {
  await start(p)
  const original = await utc(p).getAttribute('datetime')
  const azimuth = await p.getByTestId('azimuth').textContent()
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'First')
  await click(p, 'Forward 10 seconds')
  await p.keyboard.press('ArrowLeft')
  const later = await utc(p).getAttribute('datetime')
  const turned = await p.getByTestId('azimuth').textContent()
  expect(turned).not.toBe(azimuth)
  await click(p, 'Explore')
  await expect(button(p, 'Save changes')).toHaveCount(0)
  await click(p, 'Close Explore')
  await p.keyboard.press('t')
  await click(p, 'Explore')
  await expect(button(p, 'Save changes')).toBeVisible()
  await click(p, 'Close Explore')
  await p.keyboard.press('t')
  await click(p, 'Explore')
  await expect(button(p, 'Save changes')).toHaveCount(0)
  await click(p, 'Close Explore')
  await p.keyboard.press('t')
  await click(p, 'Explore', 'Save changes')
  await expect(utc(p)).toHaveAttribute('datetime', later!)
  await click(p, 'Explore', 'Save a copy')
  const useCurrent = p.getByLabel('Use current time and view')
  await expect(useCurrent).not.toBeChecked()
  await useCurrent.check()
  await nameField(p).fill('Second')
  await nameField(p).press('Enter')
  await click(p, 'Explore', 'My scenarios')
  await open(p, 'First')
  await expect(utc(p)).toHaveAttribute('datetime', original!)
  await expect(p.getByTestId('azimuth')).toHaveText(azimuth!)
  await click(p, 'Explore', 'My scenarios')
  await open(p, 'Second')
  await expect(utc(p)).toHaveAttribute('datetime', later!)
  await expect(p.getByTestId('azimuth')).toHaveText(turned!)
  await p.keyboard.press('ArrowRight')
  await click(p, 'Reset view')
  await expect(p.getByTestId('azimuth')).toHaveText(turned!)
})

test('a guided save stays with the example and its original sky keeps its unsaved changes', async ({
  page: p,
}) => {
  await start(p)
  const original = await utc(p).getAttribute('datetime')
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Winter')
  await p.keyboard.press('t')
  await click(p, 'Explore', 'Watch Perseids', 'Pause')
  const summer = await utc(p).getAttribute('datetime')
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Summer')
  await expect(button(p, 'Explore')).toContainText('Example')
  await p.keyboard.press('t')
  await click(p, 'Explore', 'Save changes')
  await click(p, 'Leave example')
  await expect(utc(p)).toHaveAttribute('datetime', original!)
  await click(p, 'Explore')
  await expect(dialog(p, 'Explore the sky')).toContainText('Winter')
  await expect(button(p, 'Save changes')).toBeVisible()
  await click(p, 'My scenarios')
  await row(p, 'Summer').getByRole('button', { name: 'Open', exact: true }).click()
  await expect(dialog(p, 'Unsaved sky')).toBeVisible()
  await click(p, 'Save and continue')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(utc(p)).toHaveAttribute('datetime', summer!)
  await expect(button(p, 'Leave example')).toHaveCount(0)
  await click(p, 'Explore', 'My scenarios')
  await open(p, 'Winter')
  await click(p, 'Explore')
  await expect(button(p, 'Save changes')).toHaveCount(0)
})

test('rename retains unsaved edits, duplicate starts from disk and deleting the active sky detaches it', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'One')
  await p.keyboard.press('t')
  await click(p, 'Explore', 'My scenarios', 'More actions for One', 'Rename')
  await nameField(p).fill('Renamed')
  await nameField(p).press('Enter')
  await click(p, 'More actions for Renamed', 'Duplicate')
  await nameField(p).fill('Other')
  await click(p, 'Duplicate')
  await expect(row(p, 'Renamed').getByRole('button', { name: 'Reopen' })).toBeVisible()
  await click(p, 'Back to Explore')
  await expect(button(p, 'Save changes')).toBeVisible()
  await click(p, 'My scenarios', 'More actions for Renamed', 'Delete', 'Cancel')
  await expect(row(p, 'Renamed')).toBeVisible()
  await click(p, 'More actions for Renamed', 'Delete', 'Delete')
  await expect(row(p, 'Renamed')).toHaveCount(0)
  await expect(row(p, 'Other')).toBeVisible()
  await click(p, 'Close library')
  await expect(button(p, 'Play')).toBeVisible()
  await click(p, 'Explore')
  await expect(button(p, 'Save current sky')).toBeVisible()
  await click(p, 'My scenarios', 'Open', 'Discard and continue')
  await expect(button(p, 'Play')).toBeVisible()
})

test('canceled and failed saves protect a configured observation and the replacement draft', async ({
  page: p,
}) => {
  await start(p)
  await openObservationSettings(p)
  const time = p.getByLabel('Start time (UTC)')
  await time.fill('07:45:09')
  await click(p, 'Restart observation')
  await expect(utc(p)).toHaveAttribute('datetime', /07:45:09/)
  await openObservationSettings(p)
  await time.fill('09:54:03')
  await click(p, 'Restart observation')
  await expect(dialog(p, 'Unsaved sky')).toBeVisible()
  await click(p, 'Cancel')
  await expect(time).toHaveValue('09:54:03')
  await click(p, 'Restart observation', 'Save and continue')
  await nameField(p).fill('Early morning')
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function () {
      IDBObjectStore.prototype.add = add
      throw new DOMException('No space left', 'QuotaExceededError')
    }
  })
  await click(p, 'Save')
  await expect(p.getByRole('alert')).toContainText(/space|storage|quota/i)
  await expect(nameField(p)).toHaveValue('Early morning')
  await click(p, 'Retry')
  await expect(utc(p)).toHaveAttribute('datetime', /09:54:03/)
  await click(p, 'Explore', 'My scenarios')
  await expect(row(p, 'Early morning')).toContainText(/07:45:09/)
  await click(p, 'Open', 'Discard and continue')
  await expect(utc(p)).toHaveAttribute('datetime', /07:45:09/)
})

test('the library retries unavailable storage without moving the held observation', async ({
  page: p,
}) => {
  await start(p)
  const original = await utc(p).getAttribute('datetime')
  await p.evaluate(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function () {
      IDBFactory.prototype.open = open
      throw new DOMException('Denied', 'SecurityError')
    }
  })
  await click(p, 'Explore', 'My scenarios')
  await expect(p.getByRole('alert')).toContainText(/unavailable|storage/i)
  await click(p, 'Retry')
  await expect(dialog(p, 'My scenarios')).toContainText('No saved scenarios yet')
  await p.keyboard.press('Escape')
  await expect(button(p, 'My scenarios')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(button(p, 'Explore')).toBeFocused()
  await expect(utc(p)).toHaveAttribute('datetime', original!)
  await expect(button(p, 'Play')).toBeVisible()
})

test('a second tab can keep a conflicting variation without replacing the newer sky', async ({
  page: p,
  context,
}) => {
  await start(p)
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Original')
  const other = await context.newPage()
  try {
    await start(other)
    await click(other, 'Explore', 'My scenarios')
    await open(other, 'Original')
    await other.keyboard.press('t')
    await p.keyboard.press('g')
    await click(p, 'Explore', 'Save changes')
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await click(other, 'Explore', 'Save changes')
    await expect(button(other, 'Reload')).toBeVisible()
    await click(other, 'Save a copy')
    await nameField(other).fill('Independent')
    await nameField(other).press('Enter')
    await expect(other.getByRole('dialog')).toHaveCount(0)
    await click(p, 'Explore', 'My scenarios')
    await expect(row(p, 'Original').getByRole('button', { name: 'Reopen' })).toBeVisible()
    await open(p, 'Independent')
    await expect(p.getByRole('img', { name: 'Projected luminous paths' })).toBeVisible()
    await click(
      other,
      'Explore',
      'My scenarios',
      'More actions for Independent',
      'Delete',
      'Delete',
    )
    await expect(row(other, 'Independent')).toHaveCount(0)
    await click(p, 'Explore', 'My scenarios')
    await expect(row(p, 'Independent')).toHaveCount(0)
    await click(p, 'Back to Explore')
    await expect(button(p, 'Save current sky')).toBeVisible()
    expect(await other.pageErrors()).toEqual([])
  } finally {
    await other.close()
  }
})

test('opening can be canceled while preparing the terrain without abandoning the current sky', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Prairie')
  await click(p, 'Sky map 14 Dec 2026', 'Atmosphere', 'Sky conditions')
  const landscape = p.getByRole('combobox', { name: 'Landscape', exact: true })
  await landscape.selectOption('mountain-valley')
  await expect(landscape).toHaveAttribute('aria-busy', 'false')
  await click(p, 'Done')
  await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
  await click(p, 'Explore', 'Save a copy')
  await nameField(p).fill('Valley')
  await nameField(p).press('Enter')
  const image = /open-prairie-(?:4096|8192)\.webp/
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  await p.route(image, async (route) => {
    await gate
    await route.continue()
  })
  try {
    const pending = p.waitForRequest(image)
    await click(p, 'Explore', 'My scenarios', 'Open')
    await pending
    await p.keyboard.press('Escape')
    await expect(row(p, 'Valley').getByRole('button', { name: 'Reopen' })).toBeVisible()
    await click(p, 'Close library')
  } finally {
    release()
    await p.unrouteAll({ behavior: 'wait' })
  }
  await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
  await expect(button(p, 'Play')).toBeVisible()
})

for (const [guide, slider] of [
  ['Inspect a Geminid', 'Flight time'],
  ['Follow a persistent train', 'Time after flight'],
  ['Explore a fireball', 'Recovery time'],
] as const) {
  test(
    'saving the underlying sky preserves ' + slider + ' and the private editor',
    async ({ page: p }) => {
      test.slow()
      await start(p)
      await click(p, 'Explore', guide)
      const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
      if (slider === 'Flight time') {
        await openTool(p, 'Edit experiment')
        await mass.fill('316')
        await mass.press('Enter')
        await expect(button(p, 'Loop experiment')).toBeEnabled()
      } else if (slider === 'Recovery time') {
        await openTool(p, 'After flight')
        await click(p, 'Study recovery')
      }
      const time = p.getByRole('slider', { name: slider, exact: true })
      await expect(time).toBeVisible()
      const value = await time.getAttribute('aria-valuetext')
      await click(p, 'Save underlying sky')
      // Library storage outlives this tab. Flight and the fireball guide both
      // have an unapplied trial, while the guided Train has only study settings.
      const review = dialog(p, 'Save scenario')
      await expect(review).toContainText('Stored in this browser.')
      await expect(review).toContainText(
        slider === 'Time after flight'
          ? 'Save includes the sky only. Studies stay private.'
          : 'Save includes the sky only. Use Apply to sky in Experiment first to include this trial.',
      )
      await save(p, guide)
      await expect(time).toHaveAttribute('aria-valuetext', value!)
      if (slider === 'Flight time') await expect(mass).toHaveValue('316')
      await p.reload()
      await click(p, 'Pause', 'Explore', 'My scenarios')
      await open(p, guide)
      await expect(button(p, 'Leave example')).toHaveCount(0)
      const activity = button(p, 'Geminids activity')
      if ((await activity.getAttribute('aria-expanded')) === 'false') await activity.click()
      await expect(button(p, 'Restore last experiment')).toHaveCount(0)
      await expect(time).toHaveCount(0)
      await expect(button(p, 'Play')).toBeVisible()
      await expect(p.getByRole('combobox', { name: 'Sky model' })).toHaveValue('thermal')
      if (slider === 'Time after flight')
        await expect(p.getByRole('combobox', { name: 'Breakup', exact: true })).toHaveValue(
          'erosion',
        )
    },
  )
}

test.describe('compact library', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('name validation, rotation, list navigation and inspection access remain reachable', async ({
    page: p,
  }) => {
    await start(p)
    const tap = async (...names: string[]) => {
      for (const name of names) await button(p, name).tap()
    }
    await tap('Explore', 'My scenarios')
    await expect(dialog(p, 'My scenarios')).toContainText(/browser/i)
    await tap('Save current sky')
    await nameField(p).fill('   ')
    await nameField(p).press('Enter')
    await expect(nameField(p)).toHaveAttribute('aria-invalid', 'true')
    const name = 'A very long name for the night sky '.repeat(3).trim()
    await nameField(p).fill(name)
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(nameField(p)).toHaveValue(name)
    await tap('Save')
    await expect(button(p, 'Explore')).toBeVisible()
    await tap('Explore', 'My scenarios')
    const item = row(p, name)
    await expect(item).toBeVisible()
    for (const [width, height] of [
      [568, 320],
      [320, 568],
    ] as const) {
      await p.setViewportSize({ width, height })
      await expect
        .poll(() => item.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1)
      await expect(item.getByRole('button', { name: 'Reopen' })).toBeInViewport({ ratio: 1 })
    }
    await tap('Back to Explore', 'Inspect a Geminid', 'More', 'Save underlying sky')
    await expect(dialog(p, 'Save scenario')).toBeVisible()
    await tap('Cancel')
    await showFlightGraph(p)
    await expect(p.getByLabel('Flight time', { exact: true })).toBeVisible()
  })
})

test('library folds independently and Share returns to the exact saved row', async ({
  page: p,
}) => {
  await start(p)
  const instant = await utc(p).getAttribute('datetime')
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Winter library')
  await click(p, 'Explore', 'Go to Library')
  const current = row(p, 'Winter library')
  await expect(current).toBeVisible()
  await click(p, 'Fold panel')
  await expect(current).toBeHidden()
  await expect(button(p, 'Reopen panel')).toBeFocused()
  await p.keyboard.press('k')
  const share = current.getByRole('button', { name: 'Share', exact: true })
  await expect(share).toBeEnabled()
  await share.click()
  const title = p.getByRole('textbox', { name: 'Scenario title' })
  await title.fill('Working file name')
  await click(p, 'Fold panel')
  await expect(title).toBeHidden()
  await click(p, 'Reopen panel')
  await expect(title).toHaveValue('Working file name')
  await click(p, 'Cancel')
  await expect(share).toBeFocused()
  await click(p, 'Save a copy', 'Cancel')
  await expect(current).toBeVisible()
  await click(p, 'Close library')
  await expect(utc(p)).toHaveAttribute('datetime', instant!)
})

test('same-name saves retain distinct labels through Share, Cancel and Delete', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Winter')
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, 'Explore', 'My scenarios')
  const copies = row(p, 'Winter')
  for (let i = 1; i <= 3; ++i) {
    await copies.last().getByRole('button', { name: 'More actions for Winter' }).click()
    await expect(button(p, 'Export saved sky')).toHaveCount(0)
    await click(p, 'Duplicate')
    await nameField(p).fill('Winter')
    await nameField(p).press('Enter')
    await expect(copies).toHaveCount(i + 1)
  }
  const labels = await copies.locator('.saved-identity').allTextContents()
  expect(new Set(labels).size).toBe(4)
  await p.setViewportSize({ width: 844, height: 390 })
  // Reopen after the duplication notice so the list has its normal height.
  await click(p, 'Back to Explore', 'My scenarios')
  const copy = copies.nth(2)
  const more = copy.getByRole('button', { name: 'More actions for Winter' })
  const share = copy.getByRole('button', { name: 'Share', exact: true })
  const list = dialog(p, 'My scenarios').locator('.list')
  await share.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const offset = await list.evaluate((el) => el.scrollTop)
  expect(offset).toBeGreaterThan(0)
  for (const leave of ['Go back', 'Cancel']) {
    await share.click()
    await click(p, leave)
    await expect(share).toBeFocused()
    expect(await list.evaluate((el) => el.scrollTop)).toBe(offset)
  }
  await more.click()
  await click(p, 'Delete')
  const confirmation = dialog(p, 'Delete scenario?')
  await expect(confirmation).toContainText(labels[2]!)
  await click(p, 'Cancel')
  await expect(more).toBeFocused()
  await expect(copies).toHaveCount(4)
  await more.click()
  await click(p, 'Delete')
  await expect(confirmation).toContainText(labels[2]!)
  await click(p, 'Delete')
  await expect(copies).toHaveCount(3)
  await expect(copies.locator('.saved-identity')).toHaveText(labels.filter((_, i) => i !== 2))
})

test('discarding private work from the rail returns to the same saved sky in the list', async ({
  page: p,
}) => {
  await start(p)
  await click(p, 'Explore', 'Save current sky')
  await save(p, 'Rail sky')
  await p.keyboard.press('t')
  await expect.poll(async () => (await rows(p)).named.length, { timeout: 15000 }).toBe(1)
  const held = await utc(p).getAttribute('datetime')
  await click(p, 'Explore', 'Go to Library', 'More actions for Rail sky', 'Discard work', 'Cancel')
  await expect(button(p, 'More actions for Rail sky')).toBeFocused()
  await click(p, 'More actions for Rail sky', 'Discard work', 'Discard work')
  await expect(button(p, 'Reopen')).toBeEnabled()
  await expect(row(p, 'Rail sky')).toBeVisible()
  await expect(p.getByText('Unfinished work discarded.')).toBeVisible()
  expect((await rows(p)).named).toEqual([])
  await click(p, 'Close library')
  await expect(utc(p)).toHaveAttribute('datetime', held!)
  await expect(button(p, 'Play')).toBeVisible()
})
