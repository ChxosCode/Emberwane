import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const strip = (p: Page) => p.getByRole('region', { name: 'Flyout summary' })
const cells = (p: Page) => strip(p).locator('button[data-measurement]')
const lead = (p: Page) => strip(p).locator('button.lead')
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function visit(p: Page, example = 'Inspect a Geminid') {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', example)
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
}
async function expectOrder(p: Page, keys: string[]) {
  await expect
    .poll(() =>
      cells(p).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-measurement'))),
    )
    .toEqual(keys)
}
async function layout(p: Page, pair = false) {
  await expect(cells(p)).toHaveCount(pair ? 2 : 3)
  const boxes = await cells(p).evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  )
  expect(boxes).toHaveLength(pair ? 2 : 3)
  const [first, second, third] = boxes
  expect(first!.right).toBeLessThanOrEqual(second!.left + 1)
  expect(Math.abs(first!.top - second!.top)).toBeLessThan(2)
  if (pair) expect(Math.abs(first!.bottom - second!.bottom)).toBeLessThan(2)
  else {
    expect(second!.bottom).toBeLessThanOrEqual(third!.top + 1)
    expect(Math.abs(first!.bottom - third!.bottom)).toBeLessThan(2)
  }
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

test('M swaps independent Flight values without applying edits, scrubbing or selecting a graph', async ({
  page: p,
}) => {
  await visit(p)
  await openTool(p, 'Emission')
  await click(p, 'Composition')
  await expectOrder(p, ['power', 'mag', 'height'])
  await layout(p)
  const time = p.getByLabel('Flight time', { exact: true })
  const utc = await time.getAttribute('aria-valuetext')
  const graph = p.getByLabel('Graph quantity', { exact: true })
  const original = await graph.inputValue()
  const summary = cells(p)
  const third = summary.nth(2)
  await third.press('Enter')
  const picker = p.getByRole('dialog', { name: 'Altitude' })
  await expect(picker).toBeVisible()
  await scanAccessibility(p, 'Flyout measurement picker')
  await p.keyboard.press('Escape')
  await expect(third).toBeFocused()
  await expectOrder(p, ['power', 'mag', 'height'])
  await third.click()
  await button(p, 'Received magnitude').click()
  await expectOrder(p, ['power', 'height', 'mag'])
  await summary.nth(1).click()
  await button(p, 'Na · relative').click()
  const sodium = await summary.nth(1).innerText()
  await button(p, 'Na 4×').click()
  await expect(summary.nth(1)).not.toHaveText(sodium)
  await expect(graph).toHaveValue(original)
  await expect(time).toHaveAttribute('aria-valuetext', utc!)
  await p.keyboard.press('k')
  await summary.nth(1).click()
  await p.getByRole('button', { name: /^Make primary/ }).click()
  await expectOrder(p, ['sodium', 'power', 'mag'])
  await expect(p.getByTestId('summary-reopen')).toBeVisible()
  await p.keyboard.press('g')
  await expect(time).toBeHidden()
  await lead(p).click()
  await button(p, 'Restore default strip').click()
  await expectOrder(p, ['power', 'mag', 'height'])
  await expect(time).toBeHidden()
  await expect(time).toHaveAttribute('aria-valuetext', utc!)
  await p.keyboard.press('k')
  await click(p, 'Illumination')
  await expect(time).toBeHidden()
  await expect(graph).toHaveValue(original)
})

test('Train and Recovery remember separate arrangements and return to the same Flight', async ({
  page: p,
}) => {
  test.slow()
  await visit(p)
  await click(p, 'Edit experiment', '316')
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  await openTool(p, 'After flight')
  const utc = await p.getByLabel('Flight time', { exact: true }).getAttribute('aria-valuetext')
  await cells(p).nth(2).click()
  await button(p, 'Air-relative speed').click()
  await click(p, 'Close graph', 'Simulate persistent train')
  await expectOrder(p, ['rec', 'src', 'drift'])
  await layout(p)
  await expect(lead(p)).toContainText('Received')
  const train = p.getByRole('slider', { name: 'Time after flight', exact: true })
  await p.getByLabel('Train camera').selectOption('fixed')
  await p.getByLabel('Train speed').selectOption('30')
  await click(p, 'Original path', '+2m', 'Detach graph', 'Expand timeline')
  await p.keyboard.press('k')
  await cells(p).nth(2).click()
  await p.getByRole('button', { name: /^Make primary/ }).click()
  await expectOrder(p, ['drift', 'src', 'rec'])
  await p.keyboard.press('g')
  await expect(train).toBeHidden()
  await click(p, 'Back to flight')
  await expect(button(p, 'Graph')).toHaveAttribute('aria-pressed', 'false')
  await openTool(p, 'After flight')
  await expectOrder(p, ['power', 'mag', 'speed'])
  await click(p, 'Study recovery')
  await layout(p, true)
  const eye = p.getByRole('slider', { name: 'Recovery time', exact: true })
  await expect(p.getByLabel('Recovery graph')).toHaveValue('margin')
  await click(p, '+5s', 'HIP 760')
  await p.keyboard.press('k')
  await p.keyboard.press('g')
  await expect(eye).toBeHidden()
  await click(p, 'Observer B')
  await cells(p).nth(1).click()
  await button(p, 'Exposure').click()
  await expectOrder(p, ['margin', 'exposure'])
  await expect(strip(p)).toContainText('HIP 760')
  await click(p, 'Back to flight')
  await openTool(p, 'After flight')
  await click(p, 'Resume train')
  await expectOrder(p, ['drift', 'src', 'rec'])
  await expect(p.getByTestId('summary-reopen')).toBeVisible()
  await expect(button(p, 'Graph')).toHaveAttribute('aria-pressed', 'false')
  await expect(p.getByLabel('Train camera')).toHaveValue('fixed')
  await expect(p.getByLabel('Train speed')).toHaveValue('30')
  await expect(button(p, 'Original path')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Play train')).toBeVisible()
  await p.keyboard.press('g')
  await expect(train).toHaveValue('120000')
  await expect(button(p, 'Restore graph size')).toBeVisible()
  await expect(button(p, 'Attach graph')).toBeVisible()
  await click(p, 'Back to flight')
  await openTool(p, 'After flight')
  await click(p, 'Study recovery')
  await expectOrder(p, ['margin', 'exposure'])
  await expect(eye).toBeHidden()
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('summary-reopen')).toBeVisible()
  await p.keyboard.press('g')
  await expect(eye).toHaveAttribute('aria-valuetext', '5 seconds after flight end')
  await click(p, 'Back to flight')
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute('aria-valuetext', utc!)
})

test.describe('short landscape', () => {
  test.use({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true })
  test('specialist controls fit beside the summary and retain a usable plot', async ({ page }) => {
    await visit(page)
    await openTool(page, 'Emission')
    const row = page.getByRole('navigation', { name: 'Flight tools' })
    for (const name of ['Emission', 'Appearance', 'Illumination']) {
      const control = row.getByRole('button', { name, exact: true })
      if (name !== 'Emission') await control.tap()
      await expect(control).toHaveAttribute('aria-pressed', 'true')
      const text = control.locator('span')
      await expect(text).toBeVisible()
      expect(
        await text.evaluate((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return range.getClientRects().length
        }),
      ).toBe(1)
      await expect(cells(page).first()).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole('slider', { name: 'Flight time' })).toBeInViewport({
        ratio: 0.95,
      })
    }
  })
})
