import { showModels } from './tools'
import { test, expect, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cursor = (p: Page) => p.getByLabel('Flight time', { exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function perseid(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Inspect a Perseid')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
}

test('a fixed field draw stays paired with its own probability at every width', async ({
  page: p,
}) => {
  await perseid(p)
  await click(p, 'Models', 'Jump to thermal emission peak', 'Watch')
  const chance = p.getByTestId('field-chance')
  const outcome = p.getByTestId('reference')
  await expect(chance).toHaveText('100.00%')
  await expect(outcome).toHaveText('Seen')
  await click(p, 'Observing conditions')
  const azimuth = p.getByLabel('Field azimuth')
  await expect(azimuth).toHaveValue('180')
  await azimuth.press('Home')
  await expect(azimuth).toHaveValue('0')
  await expect(azimuth).toHaveAttribute(
    'aria-valuetext',
    /^North, 0 degrees azimuth, .* degrees altitude/,
  )
  await click(p, 'Tools', 'Overview', 'Observation')
  await expect(p.getByTestId('detect')).toHaveText('100.00%')
  await expect(chance).toHaveText('1.81%')
  await expect(outcome).toHaveText('Missed')
  await expect(p.getByRole('group', { name: 'Whole flight visibility' })).toContainText('North')
  await click(p, 'Watch')
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [568, 320],
  ] as const) {
    await p.setViewportSize({ width, height })
    await expect(p.getByTestId('detect')).toHaveCount(0)
    await expect(chance).toHaveText('1.81%')
    await expect(outcome).toHaveText('Missed')
    const field = p.getByRole('group', { name: 'Whole flight visibility' })
    await expect(field).toContainText('Reference field')
    // The attached graph shares the flyout with a scrollable Watch pane.
    await field.scrollIntoViewIfNeeded()
    await expect(field).toBeInViewport({ ratio: 1 })
    await expect
      .poll(() =>
        field.evaluate((el) => {
          const facts = el.closest('.facts')!.getBoundingClientRect()
          const r = el.getBoundingClientRect()
          return r.top >= facts.top && r.bottom <= facts.bottom
        }),
      )
      .toBe(true)
  }
})

test('emission, received and contrast jumps use distinct instants for one Classical Perseid', async ({
  page: p,
}) => {
  await perseid(p)
  await showModels(p)
  await p.getByLabel('Graph quantity').selectOption('received')
  await click(p, 'Jump to classical emission peak')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:18:22.357 UTC')
  await click(p, 'Tools', 'Overview', 'Observation', 'Received peak')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:18:22.364 UTC')
  await click(p, 'Best contrast')
  await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:18:22.363 UTC')
  await expect(p.getByTestId('received-mag')).toHaveText('−1.48')
})

test('specialized graphs identify their emitted-power comparison and preserve the cursor', async ({
  page: p,
}) => {
  await perseid(p)
  await click(p, 'Models', 'Jump to thermal emission peak')
  const quantity = p.getByLabel('Graph quantity')
  const card = button(p, 'Thermal')
  await expect(button(p, 'Empirical')).toHaveAccessibleDescription(/Calibrated.*Sky model/)
  await quantity.selectOption('mass')
  await expect(card).toHaveAccessibleDescription(/Experimental.*Remaining mass at cursor.*mg/)
  const mass = await card.innerText()
  for (const key of ['normalLux', 'surfaceReflected', 'solid']) {
    await quantity.selectOption(key)
    await expect(p.getByRole('table', { name: 'Flight model' })).toContainText(
      'Emitted power at cursor',
    )
    await expect(card).toHaveAccessibleDescription(/Emitted power at cursor.*6,415 W/)
    await expect(card).toContainText('6,415 W')
    await expect(cursor(p)).toHaveAttribute('aria-valuetext', '08:18:22.207 UTC')
  }
  await quantity.selectOption('mass')
  await expect(card).toHaveText(mass, { useInnerText: true })
  await click(p, 'Enhanced', 'Help')
  await p
    .getByRole('dialog', { name: 'Help' })
    .getByRole('button', { name: 'Current view', exact: true })
    .click()
  const view = p.getByLabel('Current view', { exact: true })
  await expect(view).toContainText('Enhanced · 40×')
  await expect(view).toContainText('Thermal · Comparison')
  await expect(view).toContainText('South · 180° AZ')
})
