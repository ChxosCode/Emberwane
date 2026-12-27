import { expect, test, type Page } from '../tools/release/browser'
import { openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const cue = (p: Page) => p.locator('.ui-deck').getByRole('status')
test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
test('Train explains only a range change that jumps to flight end', async ({ page: p }) => {
  await p.goto('/')
  for (const name of ['Pause', 'Explore', 'Follow a persistent train']) await button(p, name).tap()
  const age = p.getByTestId('train-age')
  await expect(age).toHaveText('+1:00', { timeout: 15000 })
  const zoomIn = button(p, 'First 30 seconds')
  const zoomOut = button(p, 'All 15 minutes')
  const scrubber = p.getByLabel('Time after flight', { exact: true })
  await expect(zoomIn).toHaveAccessibleDescription(
    'Showing all 15 minutes. First 30 seconds moves the cursor to flight end.',
  )
  await expect(zoomIn).not.toHaveAttribute('aria-pressed')
  const bounds = await scrubber.boundingBox()
  await zoomIn.tap()
  await expect(zoomOut).toHaveText('All 15 min')
  await expect(zoomOut).toHaveAccessibleDescription(
    'Showing the first 30 seconds after flight end.',
  )
  await expect(zoomOut).not.toHaveAttribute('aria-pressed')
  await expect(age).toHaveText('+0.000 s')
  await expect(scrubber).toHaveAttribute('aria-valuetext', 'At flight end')
  await expect(cue(p)).toHaveText('At flight end')
  await expect(cue(p)).toBeInViewport({ ratio: 1 })
  expect(await scrubber.boundingBox()).toEqual(bounds)
  await button(p, 'Forward 1 second').tap()
  await expect(age).toHaveText('+1.000 s')
  await expect(cue(p)).toHaveText('')
  await zoomOut.tap()
  await zoomIn.tap()
  await expect(age).toHaveText('+1.000 s')
  await expect(cue(p)).toHaveText('')
})

test('Recovery explains a jump to emission peak without shifting the graph', async ({
  page: p,
}) => {
  await p.goto('/')
  for (const name of ['Pause', 'Explore', 'Inspect a Geminid']) await button(p, name).tap()
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
  await openTool(p, 'After flight')
  for (const name of ['Study recovery', 'More', '+5s']) await button(p, name).tap()
  const age = p.getByTestId('recovery-age')
  await expect(age).toHaveText('+5.000 s')
  const scrubber = p.getByLabel('Recovery time', { exact: true })
  await expect(scrubber).toHaveAttribute('aria-valuetext', '5 seconds after flight end')
  const bounds = await scrubber.boundingBox()
  await button(p, 'Flash').tap()
  await expect(age).toHaveText('−0.258 s')
  await expect(scrubber).toHaveAttribute('aria-valuetext', '0.258 seconds before flight end')
  await expect(cue(p)).toHaveText('Moved to peak')
  await expect(cue(p)).toBeInViewport({ ratio: 1 })
  expect(await scrubber.boundingBox()).toEqual(bounds)
  await button(p, '60 s').tap()
  await expect(cue(p)).toHaveText('')
  await button(p, 'Flash').tap()
  await expect(age).toHaveText('−0.258 s')
  await expect(cue(p)).toHaveText('')
  for (const [range, step] of [
    ['Flash', '10 milliseconds'],
    ['60 s', '1 second'],
    ['10 min', '10 seconds'],
  ] as const) {
    await button(p, range).tap()
    await expect(button(p, 'Back ' + step)).toBeVisible()
    await expect(button(p, 'Forward ' + step)).toBeVisible()
  }
})
