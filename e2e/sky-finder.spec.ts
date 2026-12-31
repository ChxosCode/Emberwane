import { expect, test, type Page } from '../tools/release/browser'
import { openSubject, seekUtc } from './observationRoutes'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const sky = (p: Page) => button(p, 'Sky')
const finder = (p: Page) => p.getByRole('search', { name: 'Find in sky' })
const field = (p: Page) => finder(p).getByRole('searchbox', { name: 'Search sky' })
const selected = (p: Page) => p.getByRole('region', { name: 'Selected object' })
const fov = (p: Page) => p.getByLabel('Field of view', { exact: true })

test.beforeEach(async ({ page: p }) => {
  await p.goto('/?research')
  await button(p, 'Pause').click()
  await seekUtc(p, '2026-12-14T08:01:20.000Z')
})
test.afterEach(async ({ page: p }) => {
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  expect(await p.pageErrors()).toEqual([])
})

test('name, designation and HIP lookup separate selection from camera movement', async ({
  page: p,
}) => {
  await sky(p).click()
  await button(p, 'Find objects, places and controls').click()
  await expect(field(p)).toBeFocused()
  await expect(finder(p)).toContainText('Active shower')
  await field(p).fill('missing object')
  await expect(finder(p).getByRole('status')).toContainText('No matches')
  await field(p).press('Escape')
  await expect(finder(p)).toBeHidden()
  await expect(button(p, 'Find objects, places and controls')).toBeFocused()
  await p.keyboard.press('n')
  await field(p).fill('α Gem')
  await field(p).press('ArrowDown')
  await expect(button(p, 'Castor')).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(selected(p)).toContainText('HIP 36850')
  await expect(selected(p)).toContainText('0.47° from Geminid radiant')
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
  await selected(p).getByRole('button', { name: 'Details' }).click()
  await expect(selected(p)).toContainText('Received V')
  await selected(p).getByRole('button', { name: 'Center Castor' }).click()
  await expect(selected(p).getByRole('button', { name: 'Details' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(button(p, 'Return to previous view')).toBeVisible()
  await expect(fov(p)).toHaveValue('72')
  await expect(selected(p)).toContainText('In view')
  await button(p, 'Show Gemini').click()
  await expect(selected(p)).toContainText('Constellation')
  await button(p, 'Return to previous view').click()
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
  await expect(selected(p)).toBeHidden()
  await p.keyboard.press('n')
  await field(p).fill('HIP 36850')
  await expect(finder(p).getByRole('button', { name: 'Castor', exact: true })).toBeVisible()
  await field(p).press('Escape')
})

test('guides and planet navigation keep independent display and navigation settings', async ({
  page: p,
}) => {
  await openSubject(p, 'Stars & planets')
  await button(p, 'Sky guides').click()
  const modes = p.getByRole('group', { name: 'Constellation figures' })
  await expect(modes.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true')
  await modes.getByRole('button', { name: 'All' }).click()
  const names = p.getByRole('checkbox', { name: 'Constellation names' })
  await names.check()
  const opacity = p.getByRole('slider', { name: 'Guide opacity' })
  await opacity.press('End')
  await expect(opacity).toHaveAttribute('aria-valuetext', '100 percent')
  await opacity.press('Escape')
  await expect(button(p, 'Sky guides')).toBeFocused()
  await openSubject(p, 'Observation')
  await p.locator('summary').filter({ hasText: 'Astronomical details' }).click()
  await button(p, 'Center Jupiter').click()
  await expect(selected(p)).toContainText('Jupiter')
  await expect(p.getByTestId('azimuth')).toHaveText('124°')
  await button(p, 'Close identification').click()
  await expect(selected(p)).toBeHidden()
  await button(p, 'Return to previous view').click()
  await expect(p.getByTestId('azimuth')).toHaveText('349°')
  await openSubject(p, 'Stars & planets')
  await button(p, 'Sky guides').click()
  await expect(names).toBeChecked()
  await expect(modes.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
})

test.describe('Find on touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  test('below-horizon and obstructed results remain discoverable, and compact framing reveals the sky', async ({
    page: p,
  }) => {
    // Open Sky has no foreground. Arcturus is behind the valley's eastern conifers.
    await openSubject(p, 'Stars & planets')
    await button(p, 'Sky display').tap()
    const landscape = p.getByRole('combobox', { name: 'Landscape', exact: true })
    await landscape.selectOption('mountain-valley')
    await expect(landscape).toHaveAttribute('aria-busy', 'false')
    await button(p, 'Close sky controls').tap()
    await button(p, 'Find').tap()
    await field(p).fill('Arcturus')
    await expect(finder(p)).toContainText('Behind landscape')
    await field(p).fill('Moon')
    await expect(finder(p)).toContainText('below horizon')
    await finder(p).getByRole('button', { name: 'Moon', exact: true }).tap()
    await expect(sky(p)).toHaveAttribute('aria-expanded', 'false')
    await expect(selected(p).getByRole('button', { name: 'Center Moon' })).toBeDisabled()
    await expect(p.getByTestId('azimuth')).toHaveText('349°')
    await button(p, 'Close identification').tap()
    await button(p, 'Find').tap()
    await field(p).fill('Gemini')
    await finder(p).getByRole('button', { name: 'Frame Gemini', exact: true }).tap()
    await expect(sky(p)).toHaveAttribute('aria-expanded', 'false')
    await expect(selected(p)).toContainText('Gemini')
    await expect(fov(p)).not.toHaveValue('72')
    await expect(selected(p).getByRole('button', { name: 'Center Gemini' })).toBeEnabled()
    // A fresh sky snapshot must not auto-close a panel the observer just opened.
    await sky(p).tap()
    await button(p, 'Forward 10 seconds').tap()
    await expect(p.getByRole('complementary', { name: 'Sky map details' })).toBeVisible()
    await button(p, 'Rewind 10 seconds').tap()
    await button(p, 'Close sky controls').tap()
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(selected(p)).toBeInViewport({ ratio: 1 })
    await button(p, 'Return to previous view').tap()
    await expect(fov(p)).toHaveValue('72')
  })
})
