import { expect, test } from '../tools/release/browser'
import {
  button,
  exposed,
  keyboard,
  tablet,
  tapPosition,
  verifyTabletExperiment,
} from './keyboardViewport'
import { emulateScreen, landscape, open, portrait, tap } from './safeArea'

test.use(tablet)
test('tablet keyboard pans without losing the Flight draft, meteor or playback', async ({
  page,
}) => {
  await verifyTabletExperiment(page)
})

test('a keyboard over a cutout leaves the correction and the playback row operable', async ({
  page,
}) => {
  const screen = await emulateScreen(page)
  await screen(portrait)
  await open(page, 'Inspect a Geminid')
  await tap(page, 'Edit experiment')
  const input = page.getByLabel('Efficiency', { exact: true })
  await input.tap()
  await keyboard(page, 390, 94)
  await input.fill('-1')
  for (const [device, height, top] of [
    [portrait, 390, 94],
    [landscape, 180, 60],
    [landscape, 228, 162],
  ] as const) {
    const safe = await screen(device)
    await keyboard(page, height, top)
    await expect(page.locator('html')).toHaveCSS('--keyboard-top', top + 'px')
    const controls = [
      input,
      'Restore value',
      'View example sky',
      'Play',
      'Back 10 milliseconds',
      'Forward 10 milliseconds',
    ]
    await exposed(page, ...controls)
    await safe.controls(...controls)
    await expect(input).toHaveValue('-1')
    await expect(input).toBeFocused()
  }
  await tapPosition(page, 'Restore value')
  await expect(input).toHaveValue('0.7')
  await keyboard(page)
  await expect(input).toBeFocused()
  // Flight keeps its Watch and fold actions fixed while the editor scrolls.
  await exposed(page, input, 'Watch', 'Collapse Experiment')
  const close = button(page, 'Close panel')
  await close.scrollIntoViewIfNeeded()
  await exposed(page, close)
  await close.tap()
  await expect(button(page, 'Watch')).toHaveAttribute('aria-pressed', 'true')
})

test('Train wind corrections follow a split window, rotation and tablet reflow', async ({
  page,
}) => {
  await open(page, 'Follow a persistent train')
  await tap(page, 'Train settings')
  const wind = page.getByLabel('East wind at 95 km')
  await wind.fill('123')
  for (const [width, height, visible, top] of [
    [768, 1024, 580, 175],
    [530, 768, 310, 44],
    [568, 320, 174, 32],
    [1024, 768, 360, 128],
  ] as const) {
    await page.setViewportSize({ width, height })
    await keyboard(page, visible, top)
    await expect(page.locator('html')).toHaveCSS('--keyboard-top', top + 'px')
    await expect(wind).toHaveValue('123')
    await expect(wind).toBeFocused()
    await exposed(
      page,
      wind,
      'Restore value',
      'Back to flight',
      'Play train',
      'Back 10 seconds',
      'Forward 10 seconds',
      page.locator('.edit-stamp'),
    )
  }
  await tapPosition(page, 'Restore value')
  await expect(wind).toHaveValue('-15')
  await expect(wind).toBeFocused()
  await keyboard(page)
  await expect(page.getByTestId('train-age')).toHaveText('+1:00')
})
test('Recovery keeps a selected observer and unsubmitted catalog ID above an offset keyboard', async ({
  page,
}) => {
  await open(page, 'Explore a fireball')
  await tap(
    page,
    'Tools',
    'After flight',
    'Study recovery',
    'Observer A settings',
    'Observer B',
    'Stars',
  )
  const id = page.getByLabel('Catalog ID')
  await id.fill('999999')
  await keyboard(page, 380, 230)
  await exposed(
    page,
    'Observer B',
    id,
    'Find star',
    'Back to flight',
    'Play recovery',
    page.locator('.edit-stamp'),
  )
  await page.setViewportSize({ width: 844, height: 390 })
  await keyboard(page, 180, 90)
  await exposed(
    page,
    id,
    'Find star',
    'Back to flight',
    'Play recovery',
    page.locator('.edit-stamp'),
  )
  await expect(id).toBeFocused()
  await expect(id).toHaveValue('999999')
  await tapPosition(page, 'Find star')
  await keyboard(page)
  await expect(id).toHaveAccessibleDescription(/No match in the local catalog/)
  await expect(button(page, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
})
test('Simulation seed correction and the live clock remain reachable while browser bars move', async ({
  page,
}) => {
  await open(page)
  await tap(page, 'Geminids activity')
  const seed = page.getByLabel('Simulation seed', { exact: true })
  await seed.fill('-1')
  const time = page.getByRole('timer', { name: 'Simulation UTC' })
  const before = await time.getAttribute('datetime')
  for (const [width, height, visible, top] of [
    [768, 1024, 380, 160],
    [390, 844, 395, 46],
    [390, 752, 360, 0],
    [1024, 768, 360, 70],
  ] as const) {
    await page.setViewportSize({ width, height })
    await keyboard(page, visible, top)
    await expect(page.locator('html')).toHaveCSS('--keyboard-inset', height - visible - top + 'px')
    await expect(seed).toBeFocused()
    await expect(seed).toHaveValue('-1')
    await exposed(
      page,
      seed,
      'Restore value',
      'Collapse Geminids panel',
      'Rewind 10 seconds',
      'Play',
      'Forward 10 seconds',
      time,
    )
  }
  await tapPosition(page, 'Restore value')
  await expect(seed).toHaveValue('837294')
  await expect(seed).toBeFocused()
  await keyboard(page)
  await expect(time).toHaveAttribute('datetime', before!)
  await exposed(page, seed, 'Play')
})
test('pinching a focused field never opens a keyboard layout or commits the draft', async ({
  page,
}) => {
  await open(page, 'Inspect a Geminid')
  await tap(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('-1')
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
  await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBeCloseTo(2)
  await expect(page.locator('html')).toHaveCSS('--keyboard-inset', '0px')
  await expect(page.getByLabel('Flight time', { exact: true })).toBeVisible()
  await expect(mass).toBeFocused()
  await expect(mass).toHaveValue('-1')
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
  await session.detach()
})
