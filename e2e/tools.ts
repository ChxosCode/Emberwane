import type { PreviewRect } from '../src/observer/view'
import type { Model } from '../src/simulation/solutions'
import { expect, type Locator, type Page } from '@playwright/test'

// Compare astronomical pixels only after the optional survey's final frame.
export async function waitForSurvey(page: Page) {
  await expect(page.getByLabel('Night sky', { exact: true })).toHaveAttribute(
    'data-milky-way',
    'ready',
  )
}

// Sample the same sky coordinates used for framing even in clean preview,
// where the ring and paths are intentionally absent.
export async function flightPreview(page: Page) {
  const rect = JSON.parse(
    (await page.locator('.workspace').getAttribute('data-preview'))!,
  ) as PreviewRect
  return {
    ...rect,
    x: Math.round(rect.left + rect.width / 2),
    y: Math.round(rect.top + rect.height / 2),
  }
}

export type ToolName =
  | 'Overview'
  | 'Models'
  | 'Edit experiment'
  | 'Emission'
  | 'Appearance'
  | 'Illumination'
  | 'After flight'

// The compact summary retains the editor when folded. Reopen it before
// navigating, so a hidden tool cannot accidentally be toggled closed.
async function revealFlightTools(page: Page) {
  const reopen = page.getByTestId('summary-reopen')
  if (await reopen.isVisible()) await reopen.click()
}

export async function openTool(page: Page, name: ToolName) {
  await revealFlightTools(page)
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Flight tools' })
    .getByRole('button', { name, exact: true })
    .click()
}

// Watch starts with the graph stowed. Keep reading the single mounted
// Flight clock via its label, and explicitly reveal the graph to interact.
export async function showFlightGraph(page: Page) {
  const graph = page.getByRole('button', { name: 'Graph', exact: true })
  if ((await graph.getAttribute('aria-pressed')) !== 'true') await graph.click()
  await expect(page.getByRole('slider', { name: 'Flight time', exact: true })).toBeVisible()
}

export async function expectFlightModel(page: Page, model: Model, options?: { timeout: number }) {
  await expect(page.locator('.flight-identity')).toHaveAttribute('data-model', model, options)
}

export async function showModels(page: Page) {
  const panel = page.getByRole('region', { name: 'Models', exact: true })
  await revealFlightTools(page)
  if (!(await panel.isVisible())) {
    // In a specialist editor the primary tabs switch between lighting tools.
    const models = page.getByRole('button', { name: 'Models', exact: true })
    if (await models.isVisible()) await models.click()
    else await openTool(page, 'Models')
  }
  await expect(panel).toBeVisible()
}

// Only the first matching Thermal reply is held. Retry runs the real solver.
export async function delayOneReply(
  page: Page,
  replacement: 'initial' | 'camo' | 'shell' = 'camo',
) {
  await page.addInitScript((replacement) => {
    let waiting = true
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]
        if (
          waiting &&
          job?.model === 'thermal' &&
          (replacement === 'initial' ? !job.camo && !job.shell : job[replacement])
        ) {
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

async function hitTarget(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 0.99 })
  expect(
    await control.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }),
  ).toBe(true)
}

// Check successive paints after a calculation transition. Measuring only
// after retry would miss a jump during the pending or failed state.
async function settledFlight(page: Page) {
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  const [first, second] = await play.evaluate(async (button) => {
    const drawer = document.querySelector('.workspace .ui-drawer')!
    const bounds = (el: Element) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return [x, y, width, height].map(Math.round)
    }
    const sample = () => ({ drawer: bounds(drawer), play: bounds(button) })
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    await frame()
    await frame()
    const first = sample()
    await frame()
    return [first, sample()] as const
  })
  expect(second).toEqual(first)
  await hitTarget(play)
  return second
}

async function inspectGeminid(page: Page) {
  await page.goto('/')
  for (const name of ['Pause', 'Explore', 'Inspect a Geminid'])
    await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
}

export async function verifyThermalLayout(page: Page, layout: 'portrait' | 'landscape') {
  if (layout === 'landscape') await page.setViewportSize({ width: 568, height: 320 })
  const shell = layout === 'landscape'
  const requested = shell ? 'GMN · two-zone' : 'CAMO · uniform'
  await delayOneReply(page, shell ? 'shell' : 'camo')
  await inspectGeminid(page)
  await openTool(page, 'Models')
  const before = await settledFlight(page)
  const head = page.locator('.head-ring')
  await expect(head).toBeVisible()
  const position = await head.boundingBox()
  const option = page.getByLabel(shell ? 'Two-zone thermal model' : 'CAMO photometry')
  const feedback = page.getByRole('region', { name: 'Flight calculations' })
  const retry = page.getByRole('button', { name: 'Retry Thermal' })
  async function checkFeedback() {
    await expect(option).toBeFocused()
    await hitTarget(option)
    await hitTarget(page.getByRole('button', { name: 'Revert settings' }))
    expect(await settledFlight(page)).toEqual(before)
    expect(await head.boundingBox()).toEqual(position)
  }
  await option.check()
  await expect(feedback).toContainText('Unapplied change · ' + requested)
  await checkFeedback()
  await page.evaluate(() => window.dispatchEvent(new Event('reject-thermal')))
  await expect(feedback).toContainText('Thermal solver interrupted.')
  await checkFeedback()
  await hitTarget(retry)
  await retry.press('Enter')
  await expect(page.getByTestId('flight-notice')).toHaveText(
    'Thermal results available. ' + requested,
  )
  await expect(feedback).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Models', exact: true })).toBeFocused()
  await expect(option).toBeChecked()
  expect(await settledFlight(page)).toEqual(before)
  // The new physical solution may shift the projected head by a fraction
  // of a pixel. The pending and failed checks above use the identical flight.
  await expect
    .poll(async () => {
      const box = await head.boundingBox()
      return box && position ? Math.hypot(box.x - position.x, box.y - position.y) : Infinity
    })
    .toBeLessThan(0.5)
}

// Keep the public production and development checks on the same physical inputs.
export async function verifyFragmentLimit(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const edit = async (name: string, value: string) => {
    const input = page.getByRole('spinbutton', { name, exact: true })
    await input.fill(value)
    await input.press('Enter')
  }
  await inspectGeminid(page)
  await openTool(page, 'Edit experiment')
  await edit('Air-relative speed at entry', '11')
  await expect(button('Loop experiment')).toBeEnabled()
  await button('Breakup').click()
  await page.getByLabel('Breakup mechanism').selectOption('erosion')
  await page.getByLabel('Breakup trigger').selectOption('time')
  await edit('Threshold (s)', '0')
  await edit('Erosion (kg/MJ)', '100')
  await edit('Release batches', '8')
  await edit('Mass bins', '16')
  const status = page.locator('.experiment-status')
  const announcement = page.getByTestId('flight-notice')
  const remedy = /try fewer mass bins or release batches/i
  await expect(status).toContainText(remedy, { timeout: 15000 })
  await expect(status).toBeVisible()
  await expect(announcement).toContainText(remedy)
  await expect(announcement).not.toContainText('Retry')
  await expect(button('Retry')).toHaveCount(0)
  await expect(button('Restore previous settings')).toBeEnabled()
  await expect(button('Loop trial')).toBeDisabled()
  const bins = page.getByRole('spinbutton', { name: 'Mass bins' })
  const failed = await settledFlight(page)
  await expect(bins).toBeFocused()
  await hitTarget(bins)
  await edit('Mass bins', '8')
  await expect(button('Loop trial')).toBeEnabled({ timeout: 15000 })
  await expect(status).toHaveText('Trial ready · fixed efficiency')
  await expect(status).toBeVisible()
  await expect(announcement).toHaveText('Experiment results available.')
  expect(await settledFlight(page)).toEqual(failed)
  await expect(bins).toBeFocused()
  await expect(bins).toHaveValue('8')
  await hitTarget(bins)
  expect(await page.pageErrors()).toEqual([])
}
