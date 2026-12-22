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
      'Observation settings',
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
      await safe.controls(study.settings, study.camera, ...steps)
      await safe.reading(page.getByTestId(label + '-age'))
    }
    await tap(page, study.settings)
    const rail = await screen(landscape)
    await rail.controls(study.collapse, ...steps)
    await rail.reading(page.locator('.edit-stamp'))
    await tap(page, study.collapse, 'Back to flight')
    await showFlightGraph(page)
    await expect(page.getByLabel('Flight time', { exact: true })).toBeVisible()
  })
}
