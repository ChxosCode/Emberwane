import { showFlightGraph, showModels, openTool } from './tools'
import { expect, test, type Locator, type Page } from '../tools/release/browser'
import { applyTextSpacing } from './textSpacing'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const foreground = (target: Locator) => target.evaluate((el) => getComputedStyle(el).color)

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
})

async function open(page: Page, example: string) {
  await button(page, 'Explore').click()
  await button(page, example).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
}

// The plot and the readings should share a key even if every curve is
// rendered in the same ink. Deliberately ignore series order in the popover.
async function checkKey(page: Page, curves: Locator, count: number) {
  const ink = await foreground(page.locator('body'))
  const styles = (locator: Locator) =>
    locator.evaluateAll((paths) =>
      paths.map((path) => {
        const { stroke, strokeDasharray } = getComputedStyle(path)
        return { stroke, strokeDasharray }
      }),
    )
  await expect(curves).toHaveCount(count)
  const plotted = await styles(curves)
  const patterns = plotted.map((s) => s.strokeDasharray).sort()
  expect(new Set(patterns).size).toBe(count)
  expect(plotted.every((s) => s.stroke === ink)).toBe(true)
  await button(page, 'Chart readings').click()
  const key = page.getByRole('region', { name: 'Chart readings' }).locator('dt path')
  await expect(key).toHaveCount(count)
  const legend = await styles(key)
  expect(legend.every((s) => s.stroke === ink)).toBe(true)
  expect(legend.map((s) => s.strokeDasharray).sort()).toEqual(patterns)
  await button(page, 'Close chart readings').click()
}

test('forced colors retain local crossings, all-sky candidates, sighting diamonds and time markers', async ({
  page,
}) => {
  await button(page, 'Geminids activity').click()
  for (const [scope, name] of [
    ['Local entries', 'Inspect nearest timeline entry'],
    ['All sky', 'Inspect nearest candidate'],
  ] as const) {
    await button(page, scope).click()
    const plot = button(page, name)
    await expect(plot).toBeEnabled()
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ forcedColors: 'active', colorScheme })
      const ink = await foreground(plot)
      await expect(plot.locator('i').first()).toHaveCSS('background-color', ink)
      await expect(plot.locator('span, b')).toHaveCSS('background-color', ink)
      if (scope === 'All sky') {
        const diamond = plot.locator('i.seen')
        await expect(diamond).toHaveCount(1)
        expect(
          await diamond.evaluate((el) => getComputedStyle(el, '::before').backgroundColor),
        ).toBe(ink)
      }
    }
  }
})

test('Flight axes, model traces and spectrum follow light and dark system colors without moving the cursor', async ({
  page,
}) => {
  await open(page, 'Inspect a Geminid')
  await showModels(page)
  await button(page, 'Compare').click()
  const time = page.getByLabel('Flight time', { exact: true })
  const cursor = await time.inputValue()
  const graph = page.locator('.flight-plot .graph')
  const curves = graph.locator('[data-curve] path[stroke]')
  await expect(curves).toHaveCount(3)
  const palette = () => curves.evaluateAll((els) => els.map((el) => getComputedStyle(el).stroke))
  const original = await palette()
  expect(new Set(original).size).toBe(3)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ forcedColors: 'active', colorScheme })
    const ink = await foreground(page.locator('body'))
    await expect(graph.locator('text').first()).toHaveCSS('fill', ink)
    await expect(graph.locator('circle').first()).toHaveCSS('fill', ink)
    await checkKey(page, curves, 3)
    await openTool(page, 'Emission')
    await expect(page.locator('.spectrum svg g path').last()).toHaveCSS('stroke', ink)
    await expect(page.locator('.spectrum .cursor')).toHaveCSS('background-color', ink)
    await button(page, 'Close panel').click()
  }
  await page.emulateMedia({ forcedColors: 'none' })
  expect(await palette()).toEqual(original)
  await expect(time).toHaveValue(cursor)
})

test('Train and Recovery preserve the cursor and a distinct pattern per series in forced colors', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' })
  await open(page, 'Follow a persistent train')
  const ink = await foreground(page.locator('body'))
  await expect(page.locator('.train-deck .cursor')).toHaveCSS('background-color', ink)
  await checkKey(page, page.locator('.train-deck polyline'), 2)
  await button(page, 'Deposits').click()
  const response = page.locator('.histogram polyline')
  await expect(response.last()).toHaveCSS('stroke', ink)
  // The outline must remain visible across bars in the same foreground ink.
  await expect(response.first()).not.toHaveCSS('stroke', ink)
  await button(page, 'Back to flight').click()
  await page.keyboard.press('o')
  await expect(page.locator('.eye-deck .cursor')).toHaveCSS('background-color', ink)
  await checkKey(page, page.locator('.eye-deck path[stroke-dasharray]'), 3)
})

test('narrow charts keep quantities, units and controls together when text spacing increases', async ({
  page,
}) => {
  await open(page, 'Inspect a Geminid')
  await page.setViewportSize({ width: 320, height: 568 })
  await applyTextSpacing(page)
  await showFlightGraph(page)
  await page.getByLabel('Graph quantity').selectOption('density')
  const label = page.locator('.flight-plot .picker span')
  await expect(label).toHaveText('Density (mg/m³)')
  expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await expect(button(page, 'Zoom graph')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('o')
  const graph = page.getByLabel('Recovery graph')
  await graph.selectOption('light')
  // Leave enough width for the longest metric plus its unit and native arrow.
  expect((await graph.boundingBox())!.width).toBeGreaterThan(220)
  const ranges = page.getByRole('group', { name: 'Timeline range' })
  const range = (await ranges.boundingBox())!
  const field = (await graph.boundingBox())!
  expect(range.y).toBeGreaterThanOrEqual(field.y + field.height)
  expect(range.width).toBeGreaterThan(130)
  await expect(button(page, 'Flash')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('recovery-age')).toBeInViewport({ ratio: 1 })
  await button(page, '10 min').click()
  await expect(button(page, '10 min')).toHaveAttribute('aria-pressed', 'true')
  const ticks = await page
    .locator('.eye-deck .ticks span:visible')
    .evaluateAll((labels) => labels.map((el) => el.getBoundingClientRect()))
  expect(ticks.length).toBeGreaterThanOrEqual(3)
  for (let i = 1; i < ticks.length; i++) expect(ticks[i]!.left).toBeGreaterThan(ticks[i - 1]!.right)
})
