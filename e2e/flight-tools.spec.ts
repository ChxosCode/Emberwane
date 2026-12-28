import { expect, test, type Page } from '../tools/release/browser'
import { delayOneReply, expectFlightModel } from './tools'
import { nameSky, rows } from './fixtures/workspaceRows'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const tools = (page: Page) => page.getByRole('dialog', { name: 'Flight tools' })

async function openFlight(page: Page, disableShortcuts = false) {
  await page.goto('/')
  await button(page, 'Pause').click()
  if (disableShortcuts) {
    await button(page, 'Help').click()
    await button(page, 'Keyboard shortcuts').click()
    await page.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
    await page.keyboard.press('Escape')
  }
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await expect(region(page, 'Flight inspection')).toBeFocused()
}

test.use({ viewport: { width: 1280, height: 800 }, hasTouch: true, reducedMotion: 'reduce' })

test('Flight offers an early keyboard route with shortcuts off and More puts utilities next to Close', async ({
  page,
}) => {
  await openFlight(page, true)
  // Option+Tab includes buttons on macOS WebKit.
  const tab =
    page.context().browser()?.browserType().name() === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab'
  async function next(name: string) {
    await page.keyboard.press(tab)
    const item = button(page, name)
    await expect(item).toBeFocused()
    expect(
      await item.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }),
    ).toBe(true)
  }
  await next('Skip to flight tools')
  await page.keyboard.press('Enter')
  await expect(button(page, 'Watch')).toBeFocused()
  await next('Models')
  await next('Edit experiment')
  await next('Tools')
  await page.keyboard.press('Enter')
  await expect(button(page, 'Close tools')).toBeFocused()
  await next('After flight')
  await next('Train')
  await next('Observer recovery')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Tools')).toBeFocused()
  await page.keyboard.press('s')
  await expect(region(page, 'Current view')).toHaveCount(0)
  for (const [width, height] of [
    [568, 320],
    [375, 667],
  ] as const) {
    await page.setViewportSize({ width, height })
    await button(page, 'More').press('Enter')
    await expect(button(page, 'Close more actions')).toBeFocused()
    await next('Current view')
    await next('Camera')
    await next('Help')
    await page.keyboard.press('Escape')
    await expect(button(page, 'More')).toBeFocused()
  }
})

test('both direct studies are visible on a phone and return to the initiating editor', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await openFlight(page)
  await button(page, 'Models').tap()
  const skip = button(page, 'Skip to flight tools')
  await button(page, 'Visit graph').tap()
  await expect(skip).toHaveCount(0)
  await button(page, 'Back to editor').tap()
  await expect(skip).toHaveCount(1)
  await button(page, 'Collapse Models').press('Enter')
  await expect(skip).toHaveCount(0)
  await button(page, 'Reopen Models').press('Enter')
  for (const [action, workspace] of [
    ['Train', 'Persistent train'],
    ['Observer recovery', 'Observer recovery'],
  ] as const) {
    await button(page, 'Tools').tap()
    await expect(tools(page).getByRole('heading', { name: 'After flight' })).toBeVisible()
    const destination = button(page, action)
    await expect(destination).toBeEnabled()
    await expect(destination).toBeInViewport({ ratio: 0.99 })
    await destination.tap()
    // The HUD switches names before the lazy inspector is ready. A loading
    // dialog can offer its own Back to flight action to cancel the transition.
    const study = region(page, workspace)
    const play = action === 'Train' ? 'Play train' : 'Play recovery'
    await expect(study.getByRole('button', { name: play, exact: true })).toBeVisible()
    await expect(study).toBeFocused()
    await expect(button(page, 'Back to flight')).toHaveCount(1)
    await study.getByRole('button', { name: 'Back to flight', exact: true }).tap()
    await expect(region(page, 'Models')).toBeVisible()
    await expectFlightModel(page, 'thermal')
  }
})

test('direct studies explain eligibility and never change the model implicitly', async ({
  page,
}) => {
  await delayOneReply(page)
  await openFlight(page)
  await button(page, 'Models').click()
  await button(page, 'Classical').click()
  await button(page, 'Tools').click()
  async function disabled(reason: RegExp) {
    for (const name of ['Train', 'Observer recovery']) {
      await expect(button(page, name)).toBeDisabled()
      await expect(button(page, name)).toHaveAccessibleDescription(reason)
    }
  }
  await disabled(/Both studies need Thermal/)
  await button(page, 'After flight').click()
  await expectFlightModel(page, 'classical')
  await button(page, 'Use Thermal').click()
  await button(page, 'Models').click()
  await page.getByLabel('CAMO photometry').check()
  await button(page, 'Tools').click()
  await disabled(/Waiting for the Thermal result/)
  await page.evaluate(() => window.dispatchEvent(new Event('reject-thermal')))
  await disabled(/Thermal failed/)
  await button(page, 'Close tools').click()
  await button(page, 'Retry Thermal').click()
  await button(page, 'Tools').click()
  await expect(button(page, 'Train')).toBeEnabled()
  await expect(button(page, 'Observer recovery')).toBeEnabled()
})

test('a private autosave and a saved sky identify the trial that each includes', async ({
  page,
}) => {
  await openFlight(page)
  await button(page, 'Edit experiment').click()
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  const save = button(page, 'Save underlying sky')
  await expect(save).toHaveAccessibleDescription(/^Autosaved private work .*Use Apply to sky/, {
    timeout: 10000,
  })
  await expect(save).not.toContainText('✓')
  await save.click()
  await expect(page.getByRole('dialog')).toContainText('Use Apply to sky')
  await nameSky(page, 'Separate study')
  const original = await rows(page)
  expect(original.skies[0]?.scenario.meteors ?? []).toHaveLength(0)
  expect(original.named[0]?.snapshot.investigation?.flight.trial?.massMg).toBe(316)
  await button(page, 'Apply to sky').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply to sky', exact: true }).click()
  await expect(save).toHaveAccessibleDescription(/Save includes the applied meteor/)
  await save.click()
  await expect(page.getByRole('dialog')).toContainText('Save includes the applied meteor')
  await button(page, 'Save changes').click()
  await expect
    .poll(async () => (await rows(page)).skies[0]?.scenario.meteors?.[0]?.experiment.massMg)
    .toBe(316)
  await mass.fill('710')
  await mass.press('Enter')
  await page.setViewportSize({ width: 375, height: 667 })
  await button(page, 'More').tap()
  await expect(save).toHaveAccessibleDescription(/^Autosaved private work .*Use Update meteor/, {
    timeout: 10000,
  })
  await expect(page.getByRole('dialog')).toContainText('Use Update meteor')
  const modified = await rows(page)
  expect(modified.named[0]?.snapshot.investigation?.flight.trial?.massMg).toBe(710)
  expect(modified.skies[0]?.scenario.meteors?.[0]?.experiment.massMg).toBe(316)
})
