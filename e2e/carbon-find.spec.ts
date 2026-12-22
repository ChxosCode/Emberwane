import { test, expect, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { openSky } from './observationRoutes'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page) => page.getByRole('searchbox', { name: 'Search sky' })
const read = (page: Page) => page.getByLabel('Simulation UTC').getAttribute('datetime')

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
test('Find separates celestial details, settings and temporary visits without moving a paused sky', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  const at = await read(page)
  const bearing = await page.getByTestId('azimuth').innerText()
  await button(page, 'Find').click()
  await field(page).fill('Geminids')
  const finder = page.getByRole('search', { name: 'Find in sky' })
  for (const label of ['Geminid radiant', 'Meteor shower', 'Watch Geminids'])
    await expect(finder.getByRole('button', { name: label, exact: true })).toBeVisible()
  await scanAccessibility(page, 'Carbon unified search')
  await button(page, 'Geminid radiant').click()
  await expect(page.getByRole('region', { name: 'Selected object' })).toBeVisible()
  await button(page, 'Back to results').click()
  await expect(button(page, 'Geminid radiant')).toBeFocused()
  await expect(field(page)).toHaveValue('Geminids')
  await button(page, 'Meteor shower').click()
  await expect(button(page, 'Geminid flights')).toBeVisible()
  await button(page, 'Back to results').click()
  await expect(button(page, 'Meteor shower')).toBeFocused()
  await button(page, 'Watch Geminids').press('Enter')
  await expect(button(page, 'Visit example')).toBeVisible()
  await expect(button(page, 'Leave example')).toHaveCount(0)
  await expect(page.getByTestId('azimuth')).toHaveText(bearing)
  expect(await read(page)).toEqual(at)
  await button(page, 'Visit example').click()
  await expect(button(page, 'Leave example')).toBeVisible()
  await button(page, 'Leave example').click()
  await expect(button(page, 'Play')).toBeVisible()
  expect(await read(page)).toEqual(at)
})
test('a named search result preserves its own identity, arrow focus and independent camera history', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Explore').click()
  await button(page, 'Winter’s Last Light').click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await button(page, 'Pause').click()
  const at = await read(page)
  await page.keyboard.press('n')
  await field(page).fill('through the veil')
  await field(page).press('Enter')
  await expect(page.getByRole('article', { name: 'Selected authored meteor' })).toContainText(
    '15 g',
  )
  await button(page, 'Back to results').click()
  await expect(button(page, 'Through the veil')).toBeFocused()
  await expect(field(page)).toHaveValue('through the veil')
  await field(page).fill('northern lights')
  await expect(button(page, 'Find aurora')).toBeVisible()
  await field(page).press('Enter')
  await expect(page.getByTestId('azimuth')).toHaveText('000°')
  expect(await read(page)).toEqual(at)
  await button(page, 'Back to results').click()
  await button(page, 'Close Find in sky').click()
  await openSky(page)
  await button(page, 'View all').click()
  const selected = page.getByRole('button', { name: /^Through the veil ·/ })
  await selected.press('Enter')
  const first = page.getByRole('button', { name: /^First glint ·/ })
  await first.focus()
  const style = async (target: typeof first) =>
    target.evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        fill: s.backgroundColor,
        shadow: s.boxShadow,
        outline: s.outlineStyle,
        line: s.textDecorationLine,
        symbol: getComputedStyle(el.querySelector('svg')!).fill,
      }
    })
  const focus = await style(first)
  const pick = await style(selected)
  expect(focus).toMatchObject({ shadow: 'none', outline: 'none', line: 'none', symbol: 'none' })
  expect(pick.fill).not.toBe(focus.fill)
  expect(pick.symbol).not.toBe('none')
  await selected.focus()
  const both = await style(selected)
  expect(both).toMatchObject({ fill: focus.fill, shadow: 'none', outline: 'none', line: 'none' })
  expect(both.symbol).not.toBe('none')
})
test('an unnamed sky uses observation start and leaves its layers alone while browsing', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await page.keyboard.press('v')
  await openSky(page)
  await button(page, 'View all').click()
  const panel = page.getByRole('region', { name: 'In this sky' })
  await expect(panel).toContainText('Opening not set')
  await expect(panel).toContainText(/No authored meteors/)
  await expect(button(page, 'Geminids activity')).toHaveCount(0)
  await button(page, 'Open Scenario').click()
  await expect(page.getByRole('dialog', { name: 'Scenario' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeVisible()
  await expect(button(page, 'Play')).toBeVisible()
})
