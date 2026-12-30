import { observationTitle, openObservationSettings, setupTab } from './setupRoutes'
import { openActivity } from './observationRoutes'
import { test, expect, type Page } from '../tools/release/browser'
import { showModels, openTool, type ToolName } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tools: [ToolName, string][] = [
  ['Overview', 'Summary'],
  ['Models', 'Compare'],
  ['Edit experiment', 'Breakup'],
  ['Emission', 'Composition'],
  ['Appearance', 'Exposure'],
  ['Illumination', 'Sky'],
  ['After flight', 'Study recovery'],
]
async function inspect(page: Page) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const exits = button(page, (await button(page, 'More').isVisible()) ? 'More' : 'Other exits')
  await expect(button(page, 'View example sky')).toBeVisible()
  await exits.click()
  await expect(button(page, 'Leave example')).toBeVisible()
  await expect(button(page, 'Continue from here')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(exits).toBeFocused()
  await showModels(page)
  await expect(button(page, 'Jump to thermal emission peak')).toBeEnabled()
  await button(page, 'Watch').click()
}
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(
    'all seven tools preserve the inspection and graph at ' + width + ' px',
    async ({ page }) => {
      await page.setViewportSize({ width, height })
      await inspect(page)
      const time = page.getByLabel('Flight time')
      const graph = page.getByLabel('Graph quantity')
      await graph.selectOption('velocity')
      await button(page, 'Zoom graph').click()
      await page
        .getByRole('group', { name: 'Graph zoom' })
        .getByRole('button', { name: 'Zoom in' })
        .click()
      await button(page, 'Done').click()
      const cursor = await time.inputValue()
      const zoom = await time.getAttribute('max')
      for (const [name, action] of tools) {
        await openTool(page, name)
        const panel = page.getByRole('region', {
          name: name === 'Edit experiment' ? 'Experiment' : name,
          exact: true,
        })
        await expect(panel).toBeVisible()
        await expect(button(page, action)).toBeVisible()
        await expect(time).toHaveValue(cursor)
        await expect(graph).toHaveValue('velocity')
        await expect(time).toHaveAttribute('max', zoom!)
      }
      await page.keyboard.press('Escape')
      if (width === 390) {
        await expect(button(page, 'Reopen After flight')).toBeVisible()
        await page.keyboard.press('Escape')
      }
      await expect(button(page, 'Tools')).toBeFocused()
      await showModels(page)
      await expect(button(page, 'Thermal')).toHaveAttribute('aria-pressed', 'true')
      await expect(button(page, 'Compare')).toHaveAttribute('aria-pressed', 'false')
      await expect(button(page, 'Play')).toBeVisible()
      await expect(page.locator('.peak-guide')).toHaveCount(1)
    },
  )
}

test('a compact picker, Escape and contextual help keep focus and comparison state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await inspect(page)
  await openTool(page, 'Models')
  await button(page, 'Compare').click()
  await button(page, 'Classical').click()
  await button(page, 'Tools').click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Models', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Reopen Models')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Tools')).toBeFocused()
  await showModels(page)
  await expect(button(page, 'Classical')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Compare')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Watch').click()
  await button(page, 'More').click()
  await button(page, 'Help').click()
  const dialog = page.getByRole('dialog', { name: 'Help' })
  await dialog.getByText('Return to the sky', { exact: true }).click()
  await expect(dialog.getByText('Continue from here', { exact: true })).toBeVisible()
  await button(page, 'Keyboard shortcuts').click()
  await expect(dialog).toContainText('Compare / Jump to emission peak')
  await button(page, 'How the model works').click()
  await expect(dialog).toContainText('Ablation')
  await button(page, 'Using this view').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download Flight guide (.md)').click(),
  ])
  expect(download.suggestedFilename()).toBe('Emberwane-Flight.md')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Explore')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Explore')).toContainText('Geminids')
  await expect(observationTitle(page)).toBeVisible()
})

test('the first-use hint dismisses and Explore cancels pending discovery', async ({ page }) => {
  await page.goto('/')
  await expect(button(page, 'Dismiss navigation hint')).toBeVisible()
  await button(page, 'Dismiss navigation hint').click()
  await expect(button(page, 'Dismiss navigation hint')).toHaveCount(0)
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await page.getByLabel('Start time (UTC)').fill('08:00:00')
  await setupTab(page, 'Meteors')
  await page.getByRole('dialog').getByLabel('Sky model').selectOption('thermal')
  await button(page, 'Restart observation').click()
  await openActivity(page)
  await button(page, 'Find a meteor').click()
  await expect(button(page, 'Cancel search')).toBeVisible()
  await button(page, 'Explore').click()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Find a meteor')).toBeVisible()
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
})

test('guided controls fit short displays and both sides of the toolbar breakpoint', async ({
  page,
}) => {
  await inspect(page)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1179, 800],
    [1180, 800],
    [1260, 800],
    [1280, 720],
    [1380, 800],
    [1420, 850],
    [1440, 900],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(button(page, 'Tools')).toBeVisible()
    await expect(button(page, 'View example sky')).toBeVisible()
    await expect(button(page, width <= 760 || height <= 600 ? 'More' : 'Other exits')).toBeVisible()
    const overlaps = await page.locator('header button:visible').evaluateAll((buttons) => {
      const boxes = buttons.map((button) => button.getBoundingClientRect())
      return boxes.some(
        (b, i) =>
          b.left < 0 ||
          b.right > innerWidth + 1 ||
          boxes.slice(i + 1).some((other) => other.left < b.right && other.right > b.left),
      )
    })
    expect(overlaps, 'controls at ' + width + 'px').toBe(false)
  }
})
