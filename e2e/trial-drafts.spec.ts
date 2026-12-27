import { expect, test, type Page } from '../tools/release/browser'
import { nameSky, rows } from './fixtures/workspaceRows'
import { expectFlightModel, openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByRole('spinbutton', { name, exact: true })
async function click(p: Page, ...actions: string[]) {
  for (const action of actions) await button(p, action).click()
}
const until = { timeout: 15000 }

async function inspect(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Inspect a Geminid', 'Edit experiment', '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled(until)
}

test.use({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })

test('unapplied Physical and Breakup edits follow the investigation and block authoring across tools', async ({
  page: p,
}) => {
  await inspect(p)
  const apply = button(p, 'Apply to sky')
  await expect(apply).toBeInViewport({ ratio: 1 })
  await apply.click({ trial: true })
  const efficiency = field(p, 'Efficiency')
  await efficiency.fill('6')
  await efficiency.press('Enter')
  await click(p, 'Models', 'Edit experiment')
  await expect(efficiency).toHaveValue('6')
  await expect(efficiency).toHaveAttribute('aria-invalid', 'true')
  await expect(apply).toBeDisabled()
  await click(p, 'Material')
  await expect(apply).toBeDisabled()
  await click(p, 'Physical', 'Restore value')
  await expect(efficiency).toHaveValue('0.7')
  await expect(apply).toBeEnabled()
  await click(p, 'Breakup', 'Try 8 fragments at +1.15 s')
  await expect(button(p, 'Loop trial')).toBeEnabled()
  const count = field(p, 'Equal fragments')
  await count.fill('65')
  await click(p, 'History', 'Physical')
  await expect(apply).toBeDisabled()
  await click(p, 'Breakup')
  await expect(count).toHaveValue('65')
  await expect(count).toHaveAttribute('aria-invalid', 'true')
  await count.press('Escape')
  await expect(count).toHaveValue('8')
  await expect(apply).toBeEnabled()
})

test('Material opens the element mixture without applying color, model or graph changes', async ({
  page: p,
}) => {
  await inspect(p)
  const time = p.getByLabel('Flight time', { exact: true })
  const cursor = await time.inputValue()
  const quantity = p.getByLabel('Graph quantity', { exact: true })
  await quantity.selectOption('velocity')
  await click(p, 'Material', 'Composition · Element mixture')
  await expect(button(p, 'Composition')).toHaveAttribute('aria-pressed', 'true')
  await expectFlightModel(p, 'experiment')
  await expect(quantity).toHaveValue('velocity')
  await expect(time).toHaveValue(cursor)
  await expect(p.getByText('Preview · Classic active')).toBeVisible()
  await click(p, 'Na 4×')
  await expect(p.getByText('Spectral color active')).toBeVisible()
  await expect(quantity).toHaveValue('velocity')
  await openTool(p, 'Models')
  await click(p, 'Classical', 'Edit experiment', 'Material', 'Composition · Element mixture')
  await expectFlightModel(p, 'classical')
  await expect(p.getByText(/Element inventories need a Thermal flight/)).toBeVisible()
  await expect(time).toHaveValue(cursor)
  await expect(quantity).toHaveValue('velocity')
})

test('an authored result compares to its applied baseline and keeps Review and Update with the peak', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await inspect(p)
  const impact = p.getByRole('region', { name: 'Experiment results' })
  const dialog = p.locator('dialog.meteor-dialog[open]')
  const review = impact.getByRole('button', { name: 'Review applied meteor' })
  const update = impact.getByRole('button', { name: 'Update meteor' })
  await click(p, 'Apply to sky')
  await dialog.getByRole('button', { name: 'Apply to sky', exact: true }).click()
  await expect(review).toBeInViewport({ ratio: 1 })
  await expect(button(p, 'Applied')).toHaveAttribute('aria-pressed', 'true')
  await click(p, '1,000')
  await expect(update).toBeEnabled()
  await expect(update).toBeInViewport({ ratio: 1 })
  await expect(impact).toContainText('Applied meteor → Trial')
  await expect(impact).toContainText('−0.77 → −2.02 mag')
  await click(p, 'Applied')
  await expect(field(p, 'Mass')).toHaveValue('316')
  await expect(review).toBeEnabled()
})

test('a single hidden mass draft resumes privately with the 316 mg trial and leaves the saved sky unchanged', async ({
  page: p,
}) => {
  test.slow()
  await inspect(p)
  await click(p, 'Save underlying sky')
  await nameSky(p, 'Winter')
  const before = (await rows(p)).skies
  const mass = field(p, 'Mass')
  await mass.fill('0.001')
  await mass.press('Enter')
  await click(p, 'Models')
  const saved = async () => (await rows(p)).named[0]?.snapshot.investigation
  const draft = { editor: 'experiment', field: 'massMg', text: '0.001' }
  await expect
    .poll(saved, until)
    .toMatchObject({ flight: { panel: 'info', trial: { massMg: 316 } }, drafts: [draft] })
  await p.reload()
  await click(p, 'Pause', 'Explore', 'My scenarios', 'Resume Flight · Winter')
  await expect(p.getByRole('dialog')).toHaveCount(0, until)
  await click(p, 'Edit experiment')
  await expect(mass).toHaveValue('0.001')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await expect(button(p, 'Apply to sky')).toBeDisabled()
  await click(p, 'Restore value')
  await expect(mass).toHaveValue('316')
  await expect(button(p, 'Apply to sky')).toBeEnabled()
  await expect.poll(saved, until).toMatchObject({ flight: { trial: { massMg: 316 } }, drafts: [] })
  expect((await rows(p)).skies).toEqual(before)
})

test('the mounted graph and editor capture one raw field, restore in either direction and submit one trial', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.addInitScript(() => {
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker, args) {
        if (args[0]?.model === 'experiment') {
          const target = document.documentElement
          target.dataset.trialJobs = String(1 + Number(target.dataset.trialJobs ?? 0))
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await p.goto('/e2e/fixtures/scenario.html')
  await click(p, 'Pause', 'Explore', 'Inspect a Geminid', 'Edit experiment', 'Visit graph')
  const adjust = p.locator('[data-adjust-graph]')
  await adjust.click()
  await expect(p.getByText(/Open Experiment to start a Thermal trial/)).toBeVisible()
  await expect(p.locator('html')).not.toHaveAttribute('data-trial-jobs')
  await click(p, 'Back to editor', '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  const mass = field(p, 'Mass')
  const capture = async () => {
    const result = await p.evaluate(() => window.scenarios.captureWorkspace())
    if (!result.ok) throw Error(result.message)
    return result.snapshot.investigation!
  }
  await mass.fill('0.001')
  await mass.press('Enter')
  await click(p, 'Visit graph')
  await expect(adjust).toHaveAttribute('aria-expanded', 'true')
  await expect(mass).toHaveValue('0.001')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  expect((await capture()).drafts).toEqual([
    { editor: 'experiment', field: 'massMg', text: '0.001' },
  ])
  await click(p, 'Restore value', 'Back to editor')
  await expect(mass).toHaveValue('316')
  await expect(mass).toHaveAttribute('aria-invalid', 'false')
  await expect(button(p, 'Apply to sky')).toBeEnabled()
  expect((await capture()).drafts).toEqual([])
  await click(p, 'Visit graph')
  await mass.fill('0.0001')
  await mass.press('Enter')
  await click(p, 'Back to editor')
  await expect(mass).toHaveValue('0.0001')
  await expect(button(p, 'Apply to sky')).toBeDisabled()
  await mass.press('Escape')
  await expect(mass).toHaveValue('316')
  await expect(p.locator('html')).toHaveAttribute('data-trial-jobs', '1')
  // Changing layout must not submit a *valid* raw value, even in WebKit
  // where clicking a button can send focus to its surrounding HUD.
  await mass.fill('531')
  await click(p, 'Visit graph')
  await expect(mass).toHaveValue('531')
  await mass.fill('541')
  await adjust.click()
  expect(await capture()).toMatchObject({
    drafts: [{ editor: 'experiment', field: 'massMg', text: '541' }],
    flight: { trial: { massMg: 316 } },
  })
  await adjust.click()
  await mass.press('Enter')
  await click(p, 'Back to editor')
  await expect(mass).toHaveValue('541')
  await expect(button(p, 'Apply to sky')).toBeEnabled()
  await expect(p.locator('html')).toHaveAttribute('data-trial-jobs', '2')
  expect(await capture()).toMatchObject({ drafts: [], flight: { trial: { massMg: 541 } } })
})
