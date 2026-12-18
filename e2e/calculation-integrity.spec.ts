import { test, expect, type Page } from '../tools/release/browser'
import { openTool } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const time = (page: Page) => page.getByRole('slider', { name: 'Flight time' })
const status = (page: Page) => page.getByRole('region', { name: 'Flight calculations' })
const notice = (page: Page) => page.getByTestId('flight-notice')
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}
async function delayOneReply(page: Page, replacement = true) {
  await page.addInitScript((replacement) => {
    let waiting = true
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]
        if (waiting && job?.model === 'thermal' && job.camo === replacement) {
          waiting = false
          window.addEventListener(
            'reject-thermal',
            () => {
              worker.dispatchEvent(
                new MessageEvent('message', {
                  data: { serial: job.serial, error: 'Thermal solver interrupted.' },
                }),
              )
            },
            { once: true },
          )
          return
        }
        return Reflect.apply(send, worker, args)
      },
    })
  }, replacement)
}
async function launch(page: Page) {
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(time(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await openTool(page, 'Models')
  await page.getByLabel('CAMO photometry').check()
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('Thermal replacement keeps the previous result labeled and locks only dependent actions', async ({
  page,
}) => {
  await delayOneReply(page)
  await launch(page)
  await expect(status(page)).toContainText('Last Thermal result · GMN · uniform')
  await expect(status(page)).toContainText('Unapplied change · CAMO · uniform')
  await expect(status(page).getByRole('status')).toHaveCount(0)
  await expect(notice(page)).toHaveAttribute('aria-live', 'polite')
  await expect(notice(page)).toHaveText(/in progress.*Last Thermal result.*Unapplied change/)
  await expect(time(page)).toHaveAccessibleDescription(/Last Thermal result.*1,480 watts/)
  await expect(button(page, 'Thermal')).toHaveAccessibleDescription(
    /Last Thermal result.*GMN.*Unapplied change/,
  )
  await click(page, 'Help')
  await page
    .getByRole('dialog', { name: 'Help' })
    .getByText('Current view', { exact: true })
    .click()
  const current = page.getByLabel('Current view', { exact: true })
  await expect(current).toContainText('Last Thermal result · GMN · uniform')
  const captured = await current.innerText()
  await page.evaluate(() => window.dispatchEvent(new Event('reject-thermal')))
  await expect(status(page)).toContainText('Thermal solver interrupted.')
  await expect(current).toHaveText(captured, { useInnerText: true })
  await button(page, 'Refresh').click()
  await expect(current).toContainText(/Thermal calculation failed.*Last Thermal result/)
  await click(page, 'Close help')
  await expect(button(page, 'Jump to thermal emission peak')).toBeDisabled()
  await expect(button(page, 'Play')).toBeDisabled()
  await expect(button(page, 'Replay')).toBeDisabled()
  await expect(button(page, 'Classical')).toBeEnabled()
  await expect(notice(page)).toHaveText(/interrupted.*Last Thermal result.*Retry Thermal/)
  await click(page, 'After flight')
  await expect(button(page, 'Study recovery')).toBeDisabled()
  await expect(button(page, 'Simulate persistent train')).toBeDisabled()
  await click(page, 'Edit experiment')
  await expect(page.getByLabel('Mass', { exact: true })).toBeDisabled()
  await click(page, 'Models', 'Retry Thermal')
  await expect(page.getByText(/CAMO efficiency is extrapolated/)).toBeVisible()
  await expect(status(page)).toBeHidden()
  await expect(notice(page)).toHaveText('Thermal results available. CAMO · uniform')
  await expect(time(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled()
  await expect(button(page, 'Replay')).toBeEnabled()
  await click(page, 'After flight')
  await expect(button(page, 'Study recovery')).toBeEnabled()
})
test('revert on compact screens keeps the same time and ignores the retired worker', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await delayOneReply(page)
  await launch(page)
  await expect(button(page, 'Revert settings')).toBeInViewport()
  // The compact editor hides most of the deck. Its announcement must remain
  // accessible, including while the old result is shown.
  await expect(notice(page)).toBeVisible()
  await expect(notice(page)).toContainText('Last Thermal result')
  await expect(
    notice(page).locator('xpath=ancestor::*[@inert or @aria-hidden="true"]'),
  ).toHaveCount(0)
  await click(page, 'Revert settings')
  await page.evaluate(() => window.dispatchEvent(new Event('reject-thermal')))
  await expect(page.getByLabel('CAMO photometry')).not.toBeChecked()
  await expect(notice(page)).toHaveText('Thermal results available. GMN · uniform')
  await expect(status(page)).toHaveCount(0)
  await click(page, 'Close panel')
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled()
  await expect(time(page)).toHaveAccessibleDescription(/Thermal.*1,480 watts/)
  await expect(time(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
})
test('a missing initial solution reports failure and can be retried from the same meteor', async ({
  page,
}) => {
  await delayOneReply(page, false)
  await page.goto('/')
  await click(page, 'Pause', 'Observation settings')
  await page.getByLabel('Start time (UTC)').fill('08:01:26')
  await page.getByLabel('Show Geminid flights').check()
  await page.getByRole('dialog').getByLabel('Sky model').selectOption('thermal')
  await click(page, 'Restart observation', 'Inspect flight')
  await expect(status(page)).toContainText('Thermal calculation in progress')
  await page.evaluate(() => window.dispatchEvent(new Event('reject-thermal')))
  await expect(page.getByTestId('phase')).toHaveText('Calculation failed')
  await expect(page.locator('.flight-plot .empty')).toHaveText('Thermal calculation failed')
  await expect(button(page, 'Revert settings')).toHaveCount(0)
  await click(page, 'Retry Thermal')
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled()
  await expect(button(page, 'Play')).toBeEnabled()
  await expect(status(page)).toHaveCount(0)
})
test('stalled replacement waits for an explicit restart while preserving the UTC', async ({
  page,
}) => {
  await page.clock.install()
  await delayOneReply(page)
  await launch(page)
  await expect(status(page)).toContainText('calculation in progress')
  await page.clock.fastForward(8100)
  await expect(status(page)).toContainText('taking longer than usual')
  await expect(notice(page)).toContainText('taking longer than usual')
  await page.clock.fastForward(22100)
  await expect(status(page)).toContainText('No progress for 30 seconds')
  await expect(notice(page)).toHaveText(/No progress for 30 seconds.*Retry calculation/)
  await expect(button(page, 'Revert settings')).toBeEnabled()
  await click(page, 'Retry calculation')
  await expect(page.getByText(/CAMO efficiency is extrapolated/)).toBeVisible()
  await expect(time(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await page.evaluate(() => window.dispatchEvent(new Event('reject-thermal')))
  await expect(status(page)).toHaveCount(0)
  await expect(notice(page)).toHaveText('Thermal results available. CAMO · uniform')
})

test('a late successful trial stays quiet while a newer mass is incomplete', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    let waiting = true
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker, args) {
        if (waiting && args[0]?.model === 'experiment') {
          waiting = false
          window.addEventListener('finish-trial', () => Reflect.apply(send, worker, args), {
            once: true,
          })
          return
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await openTool(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('275')
  await mass.press('Enter')
  await expect(notice(page)).toContainText('Experiment calculation in progress')
  await mass.fill('-1')
  await page.evaluate(() => window.dispatchEvent(new Event('finish-trial')))
  await expect(button(page, 'Experiment')).toHaveAttribute('aria-pressed', 'true')
  await page.clock.fastForward(300)
  await expect(notice(page)).toBeEmpty()
  await expect(button(page, 'Loop experiment')).toBeDisabled()
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await expect(notice(page)).toHaveText('Experiment results available.')
})
