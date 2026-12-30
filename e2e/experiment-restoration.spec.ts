import { openObservationSettings } from './setupRoutes'
import { showModels, expectFlightModel } from './tools'
import { expect, test, type Page } from '../tools/release/browser'
import { interceptFlightEdits } from './fixtures/experiment'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const time = (p: Page) => p.getByLabel('Flight time', { exact: true })
const mass = (p: Page) => p.getByRole('spinbutton', { name: 'Mass', exact: true })
const restored = (p: Page) => p.getByText('Experiment restored', { exact: true })
const calculations = (p: Page) => p.getByRole('region', { name: 'Flight calculations' })

async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}

async function open(p: Page) {
  await p.goto('/')
  await click(p, 'Pause')
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:01:26')
  await click(p, 'Restart observation', 'Geminids activity', 'Inspect flight')
  await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await showModels(p)
  await expect(button(p, 'Jump to thermal emission peak')).toBeEnabled()
  await button(p, 'Watch').click()
}

async function editMass(p: Page, value: string) {
  await mass(p).fill(value)
  await mass(p).press('Enter')
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

for (const state of ['pending', 'failed'] as const) {
  test(
    'a ' + state + ' Thermal edit survives confirmed replacement with Empirical selected',
    async ({ page: p }) => {
      await interceptFlightEdits(
        p,
        'CAMO',
        state === 'pending' ? ['hold', 'solve'] : ['reject', 'reject', 'solve'],
      )
      await open(p)
      await click(p, 'Edit experiment')
      await editMass(p, '316')
      await expect(button(p, 'Loop experiment')).toBeEnabled()
      await click(p, 'Close panel', 'Next entry')
      await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:29.840 UTC')
      await showModels(p)
      await expect(button(p, 'Jump to thermal emission peak')).toBeEnabled()

      const camo = p.getByLabel('CAMO photometry')
      await camo.check()
      await expect(calculations(p)).toContainText(
        state === 'pending' ? 'Unapplied change · CAMO' : 'Interrupted CAMO request 1',
      )
      await click(p, 'Back to observation', 'Cancel')
      await expect(camo).toBeChecked()
      await click(p, 'Back to observation', 'Replace saved experiment', 'Restore last experiment')
      if (state === 'failed') {
        await expect(calculations(p)).toContainText('Interrupted CAMO request 2')
        await expect(restored(p)).toHaveCount(0)
        await showModels(p)
        await expect(button(p, 'Jump to thermal emission peak')).toBeDisabled()
        await click(p, 'Retry Thermal')
      }
      await showModels(p)
      await expect(button(p, 'Thermal')).toContainText('CAMO')
      await expectFlightModel(p, 'empirical')
      await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:29.840 UTC')
      await expect(button(p, 'Play')).toBeVisible()
    },
  )
}

test('a failed trial restores the latest request and can still revert to the prior successful mass', async ({
  page: p,
}) => {
  await interceptFlightEdits(p, '322 mg', ['reject', 'reject', 'reject'])
  await open(p)
  await click(p, 'Edit experiment')
  await editMass(p, '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await editMass(p, '322')
  await expect(p.locator('.experiment-status')).toContainText('Interrupted 322 mg request 1')
  await expect(p.getByTestId('flight-notice')).toContainText('Interrupted 322 mg request 1')
  await click(p, 'Back to observation', 'Restore last experiment')
  await expect(p.locator('.experiment-status')).toContainText('Interrupted 322 mg request 2')
  await expect(p.getByTestId('flight-notice')).toContainText('Interrupted 322 mg request 2')
  await expect(mass(p)).toHaveValue('322')
  await expect(button(p, 'Loop experiment')).toBeDisabled()
  await expect(restored(p)).toHaveCount(0)
  await click(p, 'Retry')
  await expect(p.locator('.experiment-status')).toContainText('Interrupted 322 mg request 3')
  await expect(p.getByTestId('flight-notice')).toContainText('Interrupted 322 mg request 3')
  await click(p, 'Restore previous settings')
  await expect(mass(p)).toHaveValue('316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await expectFlightModel(p, 'experiment')
})

for (const route of ['Flight', 'Observation'] as const) {
  test(
    'restoring a shutter-only edit from ' + route + ' keeps it recoverable until undone',
    async ({ page: p }) => {
      await open(p)
      await click(p, 'Tools', 'Appearance', '16 ms', 'Close panel', 'Next entry')
      await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:29.840 UTC')
      await click(p, route === 'Flight' ? 'Edit experiment' : 'Back to observation')
      await click(p, 'Restore last experiment')
      await expect(time(p)).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
      await click(p, 'Tools', 'Appearance')
      await expect(button(p, '16 ms')).toHaveAttribute('aria-pressed', 'true')
      await click(p, 'Back to observation')
      await expect(button(p, 'Restore last experiment')).toBeVisible()
      await click(
        p,
        'Restore last experiment',
        'Tools',
        'Appearance',
        'Reset appearance',
        'Back to observation',
      )
      await expect(button(p, 'Inspect flight')).toBeVisible()
      await expect(button(p, 'Restore last experiment')).toHaveCount(0)
    },
  )
}

test('browsing the scattered-light graph never replaces saved work, while an explicit pin counts', async ({
  page: p,
}) => {
  await open(p)
  await click(p, 'Edit experiment')
  await editMass(p, '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Close panel', 'Next entry', 'Models', 'Jump to thermal emission peak')
  const graph = p.getByLabel('Graph quantity')
  await graph.selectOption('scattered')
  await expect(graph).toHaveValue('scattered')
  await graph.selectOption('power')
  await click(p, 'Back to observation')
  await expect(button(p, 'Restore last experiment')).toBeVisible()
  await click(p, 'Restore last experiment', 'Edit experiment')
  await expect(mass(p)).toHaveValue('316')
  await click(
    p,
    'Close panel',
    'Next entry',
    'Models',
    'Jump to thermal emission peak',
    'Tools',
    'Illumination',
    'Pin probe',
    'Back to observation',
  )
  await expect(p.getByRole('dialog', { name: 'Replace the saved experiment?' })).toBeVisible()
  await click(p, 'Cancel')
  await expect(button(p, 'Unpin')).toHaveAccessibleDescription('Probe pinned')
})

test('restoring from an edited meteor swaps both valid trials and leaves invalid text behind', async ({
  page: p,
}) => {
  await open(p)
  await click(p, 'Edit experiment')
  await editMass(p, '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await click(p, 'Close panel', 'Next entry', 'Edit experiment')
  await editMass(p, '710')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await editMass(p, '0')
  await expect(mass(p)).toHaveAttribute('aria-invalid', 'true')
  await expect(mass(p)).toHaveAccessibleDescription(/Last applied 710 milligrams/)

  for (const [utc, value] of [
    ['08:01:27.462 UTC', '316'],
    ['08:01:29.840 UTC', '710'],
  ] as const) {
    await click(p, 'Restore last experiment')
    await expect(time(p)).toHaveAttribute('aria-valuetext', utc)
    await expectFlightModel(p, 'experiment')
    await click(p, 'Edit experiment')
    await expect(mass(p)).toHaveValue(value)
    await expect(mass(p)).toHaveAttribute('aria-invalid', 'false')
    await expect(button(p, 'Loop experiment')).toBeEnabled()
  }
})
