import { observationTitle, openObservationSettings, setupTab } from './setupRoutes'
import { openSubject } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { showModels, expectFlightModel, openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const number = (p: Page, name: string) => p.getByRole('spinbutton', { name, exact: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })
async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await button(p, label).click()
}
async function enter(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
}
async function edit(p: Page, mass: string) {
  await openTool(p, 'Edit experiment')
  await number(p, 'Mass').fill(mass)
  await number(p, 'Mass').press('Enter')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})
test('restart cancellation preserves a saved meteor, the settings draft and the applied observation', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause')
  await openObservationSettings(p)
  const setup = dialog(p, 'Observation settings')
  await setup.getByLabel('Start time (UTC)').fill('08:01:26')
  await click(p, 'Restart observation', 'Geminids activity', 'Inspect flight')
  await edit(p, '412')
  await click(p, 'Back to observation')
  const restore = button(p, 'Restore last experiment')
  const identity = /Geminid experiment .*14 Dec 2026.*08:01:26\.533 UTC/
  await expect(restore).toBeVisible()
  await expect(restore).toHaveAccessibleDescription(identity)
  await openSubject(p, 'Meteors')
  await click(p, 'Geminid flights')
  await expect(restore).toHaveCount(0)
  await expect(p.getByText(/Restorable in this tab.*Turn on Geminid flights/)).toBeVisible()
  await click(p, 'Geminid flights')
  await expect(restore).toHaveAccessibleDescription(identity)
  await p.getByLabel('Min. mass', { exact: true }).selectOption('10')
  const prompt = dialog(p, 'Change the observation?')
  await expect(prompt).toContainText(identity)
  await expect(prompt.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(p.getByLabel('Min. mass', { exact: true })).toHaveValue('0.2')
  await p.getByLabel('Sky model', { exact: true }).selectOption('thermal')
  await click(p, 'Cancel')
  await expect(p.getByLabel('Sky model', { exact: true })).toHaveValue('empirical')
  await openObservationSettings(p)
  await setup.getByLabel('Start time (UTC)').fill('12:34:56')
  const viewport = p.viewportSize()!
  await p.setViewportSize({ width: 568, height: 320 })
  await expect(
    setup.getByText(/Clears saved experiments/).filter({ visible: true }),
  ).toBeInViewport({
    ratio: 1,
  })
  await expect(button(p, 'Restart observation')).toBeInViewport({ ratio: 1 })
  await click(p, 'Restart observation', 'Discard and continue')
  await expect(prompt).toBeVisible()
  await expect(prompt).toContainText(identity)
  await p.keyboard.press('Escape')
  await expect(setup.getByLabel('Start time (UTC)')).toHaveValue('12:34:56')
  await p.setViewportSize(viewport)
  await click(p, 'Cancel observation settings', 'Restore last experiment')
  await expectFlightModel(p, 'experiment')
  await expect(p.getByText('Experiment restored', { exact: true })).toBeVisible()
  await openTool(p, 'Edit experiment')
  await expect(number(p, 'Mass')).toHaveValue('412')
})
test('copy tools protect edited destinations and announce successful copies once', async ({
  page: p,
}) => {
  await enter(p)
  await openTool(p, 'Appearance')
  await click(p, 'Appearance B')
  await p.getByLabel('Shutter duration', { exact: true }).press('End')
  await click(p, 'Appearance A', 'To B · Copy appearance')
  const confirm = dialog(p, 'Replace appearance B?')
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(button(p, 'To B · Copy appearance')).toBeFocused()
  await click(p, 'Appearance B')
  await expect(p.getByLabel('Shutter duration', { exact: true })).toHaveValue('180')
  await click(p, 'Appearance A', 'To B · Copy appearance', 'Replace appearance B')
  await expect(p.getByText('Copied appearance A to B')).toBeInViewport({ ratio: 1 })
  await click(p, 'To B · Copy appearance')
  await expect(confirm).toBeHidden()
  await click(p, 'Close panel')
  await p.keyboard.press('o')
  await click(p, 'Observer B', 'Gaze', 'Look away', 'Observer A', 'Copy A to B')
  await expect(dialog(p, 'Replace observer B?')).toBeVisible()
  await click(p, 'Cancel', 'Copy A to B', 'Replace observer B')
  await expect(p.getByText('Copied observer A to B')).toBeInViewport({ ratio: 1 })
  await expect(p.getByText('Copied observer A to B')).toHaveCount(0, { timeout: 5000 })
})

test('a Train reset stays visible beside the graph after folding the editor', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Follow a persistent train')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(p, 'Still', 'Reset train')
  const notice = p
    .getByRole('region', { name: 'Train settings', exact: true })
    .getByRole('status')
    .filter({ hasText: 'Train settings reset' })
  await expect(notice).toBeInViewport({ ratio: 1 })
  await p.keyboard.press('k')
  await expect(p.getByTestId('summary-reopen')).toBeVisible()
  await expect(notice).toBeInViewport({ ratio: 1 })
  await expect(p.getByTestId('train-age')).toHaveText('+1:00')
  await expect(p.getByLabel('Time after flight', { exact: true })).toBeInViewport()
})
test('one-step restoration protects the earlier meteor and a reset clears only its own work', async ({
  page: p,
}) => {
  await enter(p)
  await edit(p, '316')
  await click(p, 'Close panel', 'Next entry')
  await edit(p, '710')
  await expect(button(p, 'Restore last experiment')).toHaveAccessibleDescription(
    /Geminid experiment .*08:01:26\.533 UTC/,
  )
  await click(p, 'View example sky')
  await expect(dialog(p, 'Replace the saved experiment?')).toBeVisible()
  await expect(dialog(p, 'Replace the saved experiment?')).toContainText(
    /08:01:26\.533 UTC.*08:01:29\.166 UTC/,
  )
  await click(p, 'Cancel')
  await expect(number(p, 'Mass')).toHaveValue('710')
  await click(p, 'Reset entire experiment', 'Reset experiment')
  await showModels(p)
  await expect(button(p, 'Experiment')).toHaveCount(0)
  await click(p, 'Edit experiment')
  await click(p, 'Restore last experiment', 'Edit experiment')
  await expect(number(p, 'Mass')).toHaveValue('316')
  await click(p, 'Other exits', 'Leave example')
  await expect(dialog(p, 'Leave this example?')).toBeVisible()
  await click(p, 'Discard edits and leave')
  await expect(button(p, 'Explore')).toContainText('Geminids')
  await expect(observationTitle(p)).toBeVisible()
})
test('browsing a generated trial does not ask for confirmation', async ({ page: p }) => {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Explore a fireball')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await click(
    p,
    'Tools',
    'Appearance',
    'Appearance B',
    'Close panel',
    'Entry',
    'Other exits',
    'Leave example',
  )
  await expect(button(p, 'Explore')).toContainText('Geminids')
  await expect(observationTitle(p)).toBeVisible()
})
test.describe('phone experiment protection', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('touch restores only the invalid field and leaves the experiment applied', async ({
    page: p,
  }) => {
    await enter(p)
    await openTool(p, 'Edit experiment')
    await expect(p.getByRole('region', { name: 'Experiment', exact: true })).toContainText(
      'This tab can restore one previous edited meteor',
    )
    const mass = number(p, 'Mass')
    await mass.fill('316')
    await number(p, 'Bulk density').tap()
    await expect(button(p, 'Loop experiment')).toBeEnabled()
    await mass.fill('-1')
    await expect(button(p, 'Loop experiment')).toBeDisabled()
    const restore = button(p, 'Restore value')
    await expect(restore).toHaveAccessibleDescription(/Mass/)
    await restore.tap()
    await expect(mass).toBeFocused()
    await expect(mass).toHaveValue('316')
    await expect(button(p, 'Loop experiment')).toBeEnabled()
    await button(p, 'Close panel').tap()
    await expectFlightModel(p, 'experiment')
  })
  test('restored brightness returns when the short-screen notice expires', async ({ page: p }) => {
    await enter(p)
    await edit(p, '316')
    await click(p, 'Close panel', 'Next entry')
    await openTool(p, 'Edit experiment')
    await p.setViewportSize({ width: 568, height: 320 })
    await click(p, 'Restore last experiment')
    const message = p.getByText('Experiment restored', { exact: true })
    await expect(message).toBeVisible()
    await expect(message).toBeHidden()
    await expect(p.getByTestId('received-mag')).toBeInViewport({ ratio: 1 })
    await expect(p.getByRole('group', { name: 'Whole flight visibility' })).toBeInViewport({
      ratio: 1,
    })
    await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.711 UTC',
    )
  })
  test('touch can revert invalid setup and seed edits without submitting the form', async ({
    page: p,
  }) => {
    await p.goto('/')
    await click(p, 'Pause')
    await openObservationSettings(p)
    const setup = dialog(p, 'Observation settings')
    const latitude = setup.getByLabel('Latitude (°)', { exact: true })
    await latitude.fill('42.5')
    await latitude.blur()
    await latitude.fill('95')
    await button(p, 'Restore value').tap()
    await expect(latitude).toHaveValue('42.5')
    await expect(latitude).toBeFocused()
    await setupTab(p, 'Meteors')
    await setup.getByText('Advanced shower settings', { exact: true }).tap()
    const seed = setup.getByLabel('Simulation seed', { exact: true })
    await seed.fill('-7')
    await button(p, 'Restore value').tap()
    await expect(seed).toHaveValue('837294')
    await expect(seed).toBeFocused()
    await expect(setup).toBeVisible()
    await expect(latitude).toHaveValue('42.5')
  })
  test('rejects invalid fragment counts, preserves the last solution and allows cancelling a reset', async ({
    page: p,
  }) => {
    await enter(p)
    await openTool(p, 'Edit experiment')
    await click(p, 'Breakup', 'Try 8 fragments at +1.15 s')
    await expect(button(p, 'Inspect trial emission peak')).toBeVisible()
    const fragments = number(p, 'Equal fragments')
    await fragments.fill('65')
    await fragments.press('Enter')
    await expect(fragments).toBeFocused()
    await expect(fragments).toHaveAccessibleDescription(/1 to 64.*Last applied 8/)
    await expect(button(p, 'Loop trial')).toBeDisabled()
    await fragments.press('Escape')
    await expect(fragments).toHaveValue('8')
    await fragments.fill('7')
    await fragments.press('Enter')
    await expect(button(p, 'Loop trial')).toBeEnabled()
    await button(p, 'Reset entire experiment').tap()
    await p.setViewportSize({ width: 568, height: 320 })
    const cancel = button(p, 'Cancel')
    await expect(cancel).toBeInViewport({ ratio: 1 })
    await cancel.tap()
    await expect(fragments).toHaveValue('7')
    await click(p, 'Reset entire experiment', 'Reset experiment')
    await expect(p.getByLabel('Breakup mechanism')).toHaveValue('intact')
  })
})
