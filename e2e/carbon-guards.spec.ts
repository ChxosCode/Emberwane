import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { rows } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const opening = (p: Page) => p.getByLabel('Seconds from start', { exact: true })
const sequence = (p: Page) => p.getByRole('group', { name: 'Event sequence' })
const preview = (p: Page) => p.getByLabel('Preview position')
const guard = (p: Page) => p.getByRole('dialog', { name: /^Discard / })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function winter(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Winter’s Last Light')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
  await click(p, 'Pause', 'Rewind 10 seconds', 'Scenario overview', 'Edit opening')
  await expect(button(p, 'Play preview')).toBeEnabled()
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', hasTouch: true })
test('a parked opening survives Live sky cancellation and only explicit discard ends the visit', async ({
  page: p,
}) => {
  await winter(p)
  const time = p.getByLabel('Simulation UTC')
  const prior = await time.getAttribute('datetime')
  await opening(p).fill('10')
  await click(p, 'Go to Library', 'Live sky')
  await expect(guard(p)).toBeVisible()
  await expect(button(p, 'Keep editing')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(button(p, 'Live sky')).toBeFocused()
  await click(p, 'Go to Opening')
  await expect(opening(p)).toHaveValue('10')
  await expect(button(p, 'Play preview')).toBeEnabled()
  await click(p, 'Close scenario')
  await expect(button(p, 'Keep editing')).toBeInViewport()
  await scanAccessibility(p, 'Carbon active opening guard')
  await click(p, 'Keep editing', 'Go to Library')
  await p.keyboard.press('Escape')
  await expect(guard(p)).toContainText('opening')
  await click(p, 'Discard edit')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(time).toHaveAttribute('datetime', prior!)
  await click(p, 'Scenario overview', 'Edit opening')
  await expect(opening(p)).toHaveValue('0')
  await click(p, 'Go to Library', 'Live sky')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

test('an early peak explains the held cursor on the strip, including touch and both placements', async ({
  page: p,
}) => {
  await winter(p)
  await opening(p).fill('10')
  await click(p, 'Fold panel')
  const event = (name: string) =>
    sequence(p).getByRole('button', { name: new RegExp('^Go to ' + name) })
  const status = sequence(p).getByRole('status')
  await event('First glint').press('Enter')
  await expect(status).toHaveText('First glint peaked 3.722 s before the opening.')
  await expect(preview(p)).toHaveValue('0')
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [568, 320],
  ] as const) {
    await p.setViewportSize({ width, height })
    for (const mode of ['Attach timeline', 'Detach timeline']) {
      await button(p, mode).tap()
      await event('Through the veil').tap()
      await expect(preview(p)).toHaveValue('2279')
      await expect(status).not.toContainText('before the opening')
      await event('First glint').tap()
      await expect(preview(p)).toHaveValue('2279')
      await expect(status).toBeInViewport({ ratio: 1 })
      await expect(status).toContainText('3.722 s before the opening')
      await expect(button(p, 'Play preview')).toBeInViewport()
      await expect(button(p, 'Reopen panel')).toBeVisible()
    }
  }
  await click(p, 'Reopen panel', 'Cancel', 'Close scenario')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

test('multiple parked changes are named together and a cancelled exit preserves invalid fields', async ({
  page: p,
}) => {
  await winter(p)
  await opening(p).fill('9')
  await click(p, 'Go to Observation')
  await p.getByLabel('Start time (UTC)').fill('10:00:00')
  await click(p, 'Go to Meteors')
  await p
    .getByRole('article', { name: /^Last light/ })
    .getByRole('button', { name: 'Edit timing and location' })
    .click()
  const field = p.getByLabel('Seconds from observation start', { exact: true })
  await field.fill('no')
  await click(p, 'Go to Explore', 'Close Explore')
  await expect(guard(p)).toContainText('observation settings, opening and meteor placement')
  await click(p, 'Keep editing', 'Go to Meteors')
  await expect(field).toHaveValue('no')
  await click(p, 'Cancel', 'Go to Observation')
  await expect(p.getByLabel('Start time (UTC)')).toHaveValue('10:00:00')
  await click(p, 'Go to Opening')
  await expect(opening(p)).toHaveValue('9')
  await click(p, 'Cancel', 'Close scenario')
  await expect(guard(p)).toContainText('observation settings')
  await expect(guard(p)).not.toContainText('meteor placement')
  await click(p, 'Discard edit')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

async function interrupt(p: Page) {
  await p
    .locator('canvas')
    .first()
    .evaluate((el: HTMLCanvasElement) => {
      const ext = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      window.addEventListener('restore-graphics', () => ext.restoreContext(), { once: true })
      ext.loseContext()
    })
  await expect(p.getByText('Graphics interrupted')).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event('restore-graphics')))
  await expect(p.locator('dialog[data-interruption]')).toBeHidden()
}

test('a graphics interruption parks the unfinished opening for the same observation', async ({
  page: p,
}) => {
  await winter(p)
  await opening(p).fill('6.125')
  await interrupt(p)
  await click(p, 'Scenario overview', 'Resume opening draft')
  await expect(opening(p)).toHaveValue('6.125')
})

test('a parked placement survives graphics loss until explicit cancellation', async ({
  page: p,
}) => {
  await winter(p)
  await click(p, 'Cancel', 'Go to Meteors')
  await p
    .getByRole('article', { name: /^Last light/ })
    .getByRole('button', { name: 'Edit timing and location' })
    .click()
  const field = p.getByLabel('Seconds from observation start', { exact: true })
  await field.fill('18.999')
  await interrupt(p)
  await click(p, 'Scenario overview', 'Go to Meteors')
  await expect(field).toHaveValue('18.999')
  await click(p, 'Cancel', 'Close meteor dialog')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

test('saving the applied sky asks before discarding an unapplied opening and writes only after confirmation', async ({
  page: p,
}) => {
  await winter(p)
  await opening(p).fill('10')
  await click(p, 'Go to Library', 'Save current sky')
  const name = p.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Original timing')
  await name.press('Enter')
  await click(p, 'Keep editing')
  await expect(name).toHaveValue('Original timing')
  expect((await rows(p)).skies).toHaveLength(0)
  await name.press('Enter')
  await click(p, 'Discard edit')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  const { skies } = await rows(p)
  expect(skies).toHaveLength(1)
  expect(skies[0]?.scenario.opening.time).toEqual({ kind: 'relative', offsetMs: 0 })
})
