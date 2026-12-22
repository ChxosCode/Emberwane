import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { openTool } from './tools'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const time = (p: Page) => p.getByLabel('Flight time', { exact: true })
const stamp = '08:01:27.711 UTC'
const mass = (p: Page) => p.getByRole('spinbutton', { name: 'Mass', exact: true })
const chart = (p: Page) => p.getByRole('region', { name: 'Scientific graph' })
const range = (p: Page) => time(p).evaluate((el: HTMLInputElement) => [el.min, el.max, el.value])
async function visit(p: Page) {
  test.slow()
  await p.goto('/')
  for (const action of ['Pause', 'Explore', 'Inspect a Geminid']) await button(p, action).click()
  await expect(time(p)).toHaveAttribute('aria-valuetext', stamp)
  await expect(button(p, 'Graph')).toHaveAttribute('aria-pressed', 'false')
  await expect(chart(p)).toBeHidden()
  await button(p, 'Edit experiment').click()
  await expect(chart(p)).toBeVisible()
  await button(p, '316').click()
  await expect(p.getByRole('region', { name: 'Experiment results' })).toContainText('3,887 W')
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
test('D2 keeps the private trial, cursor and range while lifting, folding and detaching', async ({
  page: p,
}) => {
  await visit(p)
  const result = p.getByRole('region', { name: 'Experiment results' })
  await expect(result).toContainText('2.86× brighter here')
  await expect(result).toContainText('4,162 W')
  await expect(result).toContainText('61.4 ms ahead')
  await expect(p.locator('g[data-curve]')).toHaveCount(2)
  await button(p, 'Peak detail').click()
  const bounds = await range(p)
  expect(Number(bounds[1]) - Number(bounds[0])).toBeCloseTo(350, 1)
  const field = await mass(p).elementHandle()
  const plot = await time(p).elementHandle()
  await mass(p).fill('0.009')
  await button(p, 'Fold editor').click()
  await expect(mass(p)).toBeHidden()
  await expect(time(p)).toBeVisible()
  await button(p, 'Expand timeline').click()
  await expect(button(p, 'Keep detached graph')).toBeVisible()
  await button(p, 'Restore graph size').click()
  await expect(button(p, 'Detach graph')).toBeVisible()
  await button(p, 'Expand timeline').click()
  await button(p, 'Keep detached graph').click()
  await button(p, 'Restore graph size').click()
  await expect(button(p, 'Attach graph')).toBeVisible()
  await button(p, 'Minimize timeline').click()
  await p.keyboard.press('g')
  await expect(chart(p)).toBeHidden()
  await p.keyboard.press('k')
  await expect(mass(p)).toHaveValue('0.009')
  await expect(button(p, 'Apply to sky')).toBeDisabled()
  await p.keyboard.press('g')
  await expect(p.locator('.workspace')).toHaveAttribute('data-graph-size', 'tiny')
  await button(p, 'Restore timeline').click()
  await button(p, 'Attach graph').click()
  expect(await field?.evaluate((el) => el.isConnected)).toBe(true)
  expect(await plot?.evaluate((el) => el.isConnected)).toBe(true)
  expect(await range(p)).toEqual(bounds)
  await button(p, 'Restore value').click()
  await expect(mass(p)).toHaveValue('316')
  await expect(time(p)).toHaveAttribute('aria-valuetext', stamp)
  await scanAccessibility(p, 'Flight trial and attached graph')
  await button(p, 'Apply to sky').click()
  await expect(p.locator('dialog.meteor-dialog[open]')).toContainText('08:01:26.533 UTC')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Apply to sky')).toBeFocused()
  await expect(time(p)).toHaveAttribute('aria-valuetext', stamp)
})

test('display changes leave playing intent alone and survive both study round trips', async ({
  page: p,
}) => {
  await visit(p)
  await p.getByLabel('Playback speed', { exact: true }).selectOption('0.01')
  await button(p, 'Play').click()
  for (const action of [
    'Fold editor',
    'Detach graph',
    'Expand timeline',
    'Graph',
    'Open editor',
    'Graph',
    'Restore graph size',
  ]) {
    await button(p, action).click()
    await expect(button(p, 'Pause')).toBeVisible()
  }
  await expect(time(p)).not.toHaveAttribute('aria-valuetext', stamp)
  await button(p, 'Pause').click()
  await p.getByLabel('Graph quantity').selectOption('velocity')
  for (const name of ['Simulate persistent train', 'Study recovery']) {
    await openTool(p, 'After flight')
    await button(p, name).click()
    await expect(
      p.getByRole('slider', {
        name: name.startsWith('Simulate') ? 'Time after flight' : 'Recovery time',
        exact: true,
      }),
    ).toBeVisible()
    await button(p, 'Back to flight').click()
    await expect(button(p, 'Attach graph')).toBeVisible()
    await expect(p.getByLabel('Graph quantity')).toHaveValue('velocity')
  }
  await button(p, 'View example sky').click()
  await expect(button(p, 'Graph')).toHaveCount(0)
})

test.describe('D2 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('a draft and zoom survive rotation, the detached plot remains actionable beside the editor', async ({
    page: p,
  }) => {
    await visit(p)
    await button(p, 'Peak detail').tap()
    const before = await range(p)
    await mass(p).fill('0.009')
    await button(p, 'Detach graph').tap()
    const panel = p.locator('.flyout')
    const graph = p.locator('.flight-chart')
    expect((await graph.boundingBox())!.y).toBeLessThan((await panel.boundingBox())!.y)
    await p.setViewportSize({ width: 844, height: 390 })
    await expect.poll(async () => (await graph.boundingBox())!.x).toBeGreaterThan(390)
    await expect(mass(p)).toHaveAttribute('aria-invalid', 'true')
    await button(p, 'Collapse Experiment').tap()
    await expect(time(p)).toBeVisible()
    await button(p, 'Reopen Experiment').tap()
    expect(await range(p)).toEqual(before)
    await time(p).tap()
    await expect(time(p)).not.toHaveAttribute('aria-valuetext', stamp)
    await p.setViewportSize({ width: 390, height: 844 })
    await button(p, 'Attach graph').tap()
    await expect(mass(p)).toHaveValue('0.009')
    await button(p, 'Restore value').tap()
    await expect(mass(p)).toHaveValue('316')
  })
})
