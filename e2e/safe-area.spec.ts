import { observationTitle } from './setupRoutes'
import { showFlightGraph } from './tools'
import { expect, test } from '../tools/release/browser'
import {
  emulateScreen,
  landscape,
  open,
  phone,
  portrait,
  tap,
  verifyFlightInsets,
} from './safeArea'

test.use(phone)

test('Observation keeps map, clock and playback accessible when the cutout changes sides', async ({
  page,
}) => {
  await open(page)
  const screen = await emulateScreen(page)
  const time = page.getByRole('timer', { name: 'Simulation UTC' })
  const paused = await time.getAttribute('datetime')
  for (const layout of [
    portrait,
    { ...landscape, insets: { ...landscape.insets, right: 0 } },
    { ...landscape, height: 320, insets: { ...landscape.insets, left: 0 } },
  ]) {
    const safe = await screen(layout)
    await safe.controls(
      'Explore',
      observationTitle(page),
      'More',
      'Reset view',
      'Rewind 10 seconds',
      'Play',
      'Forward 10 seconds',
      page.getByLabel('Field of view', { exact: true }),
      'Geminids activity',
    )
    await safe.reading(time)
    await expect(time).toHaveAttribute('datetime', paused!)
    await tap(page, 'Geminids activity')
    await safe.controls('Collapse Geminids panel', 'Inspect featured Geminid')
    await tap(page, 'Collapse Geminids panel')
  }
})

test('Flight keeps the reference result clear of camera controls and the rail clear of cutouts', async ({
  page,
}) => {
  await verifyFlightInsets(page)
})

for (const study of [
  {
    name: 'Train',
    example: 'Follow a persistent train',
    settings: 'Train settings',
    camera: 'Enhanced',
    step: '10 seconds',
    collapse: 'Collapse Train settings',
  },
  {
    name: 'Recovery',
    example: 'Explore a fireball',
    settings: 'Observer A settings',
    camera: 'Zoom in during recovery',
    step: '1 second',
    collapse: 'Collapse Observer settings',
  },
]) {
  test(`${study.name} settings clear the portrait header and the rotated cutout`, async ({
    page,
  }) => {
    await open(page, study.example)
    if (study.name === 'Recovery') await tap(page, 'Tools', 'After flight', 'Study recovery')
    const screen = await emulateScreen(page)
    const label = study.name.toLowerCase()
    const steps = ['Back to flight', 'Back ' + study.step, 'Play ' + label, 'Forward ' + study.step]
    for (const layout of [landscape, portrait]) {
      const safe = await screen(layout)
      await safe.controls(study.collapse, 'Graph', 'More', ...steps)
      await safe.reading(page.getByTestId(label + '-age'))
      await tap(page, study.collapse)
      await safe.controls(study.settings, page.locator('.scientific-summary .lead'), ...steps)
      const summary = (await page.locator('.scientific-summary').boundingBox())!
      const plot = (await page.locator('.study-chart').boundingBox())!
      expect(Math.abs(plot.y - summary.y - summary.height)).toBeLessThan(2)
      await tap(page, 'More')
      const camera = page.getByRole('button', { name: study.camera, exact: true })
      await camera.scrollIntoViewIfNeeded()
      await safe.controls(camera)
      await tap(page, 'Close more actions', study.settings)
    }
    const rail = await screen(landscape)
    await rail.controls(study.collapse, ...steps)
    await rail.reading(page.getByTestId(label + '-age'))
    await tap(page, study.collapse, 'Back to flight')
    await showFlightGraph(page)
    await expect(page.getByLabel('Flight time', { exact: true })).toBeVisible()
  })
}

test('a folded measurement picker stays inside the safe area through rotation', async ({
  page,
}) => {
  await open(page, 'Follow a persistent train')
  const screen = await emulateScreen(page)
  const lead = page.locator('.scientific-summary .lead')
  await tap(page, 'Collapse Train settings')
  await screen(portrait)
  await lead.tap()
  const chooser = page.getByRole('dialog', { name: 'Primary reading' })
  const last = chooser.getByRole('button', { name: 'Deposited mass' })
  for (const device of [
    portrait,
    landscape,
    { ...landscape, height: 320, insets: { ...landscape.insets, left: 0, right: 59 } },
  ]) {
    const safe = await screen(device)
    await safe.reading(chooser)
    await last.scrollIntoViewIfNeeded()
    await safe.controls('Close measurements', last)
  }
  await last.tap()
  await expect(chooser).toBeHidden()
  await expect(lead).toBeFocused()
  await expect(lead).toHaveAccessibleName(/Deposited mass/)
  await expect(page.getByTestId('train-age')).toHaveText('+1:00')
})

for (const [workspace, guide, collapse, reading] of [
  ['Flight', 'Inspect a Geminid', 'Collapse Experiment', 'Added light'],
  ['Train', 'Follow a persistent train', 'Collapse Train settings', 'Deposited mass'],
  ['Recovery', 'Explore a fireball', 'Collapse Observer settings', 'First return'],
] as const) {
  test(`${workspace} picker follows inset-only changes with a scrolled choice focused`, async ({
    page,
  }) => {
    await open(page, guide)
    if (workspace === 'Flight') await tap(page, 'Edit experiment')
    if (workspace === 'Recovery') await tap(page, 'Tools', 'Observer recovery')
    await tap(page, collapse)
    const screen = await emulateScreen(page)
    await screen(portrait)
    const summary = page.getByRole('region', { name: 'Flyout summary' })
    const lead = summary.getByRole('button', { name: /^Primary measurement/ })
    await lead.tap()
    const picker = page.getByRole('dialog', { name: 'Primary reading' })
    const choice = picker.getByRole('button', { name: reading, exact: true })
    const right = { ...landscape, insets: { ...landscape.insets, left: 0, right: 59 } }
    const left = { ...landscape, insets: { ...landscape.insets, left: 59, right: 0 } }
    const rotated = await screen(right, 'insets-first')
    await rotated.reading(picker)
    await page.keyboard.press('End')
    await expect(choice).toBeFocused()
    await rotated.controls(choice)
    // Let the cutout change independently of resize and move back the other
    // way. Merely staying clear of the edge won't catch a stale anchor.
    const bottom = { ...right, insets: { ...right.insets, bottom: 50 } }
    for (const side of [left, right, bottom]) {
      const safe = await screen(side, 'insets-only')
      await safe.reading(picker)
      await expect
        .poll(async () =>
          Math.abs((await summary.boundingBox())!.x - (await picker.boundingBox())!.x),
        )
        .toBeLessThan(1)
      await safe.controls('Close measurements', choice)
      await expect(choice).toBeFocused()
    }
    await page.keyboard.press('Enter')
    await expect(picker).toBeHidden()
    await expect(lead).toBeFocused()
    await expect(lead).toHaveAccessibleName('Primary measurement 1, ' + reading)
  })
}
