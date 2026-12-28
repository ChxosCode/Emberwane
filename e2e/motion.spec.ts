import { showModels } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const back = (p: Page) => button(p, 'Return to previous view')
async function openMap(p: Page) {
  const epoch = new Date('2026-01-01T00:00:00.000Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(+epoch + 1000))
  await p.goto('/')
  await button(p, 'Pause').click()
  await p.clock.runFor(100)
}
async function center(p: Page, name: string) {
  await p.keyboard.press('n')
  const finder = p.getByRole('search', { name: 'Find in sky' })
  await finder.getByRole('searchbox').fill(name)
  await finder.getByRole('button', { name: 'Center ' + name, exact: true }).click()
  await expect(finder).toBeHidden()
}
async function position(p: Page) {
  return [
    await p.getByTestId('azimuth').innerText(),
    await p.getByTestId('altitude').innerText(),
    await p.getByLabel('Field of view', { exact: true }).inputValue(),
  ]
}
async function startReturn(p: Page) {
  await center(p, 'Jupiter')
  await p.clock.fastForward(800)
  await expect(p.getByTestId('azimuth')).toHaveText('124°')
  await back(p).click()
  await p.clock.runFor(128)
  expect(await position(p)).not.toEqual(['349°', '45°', '72'])
  await expect(back(p)).toBeVisible()
}

test('hiding controls, tabbing, Help and play/pause do not strand a return in mid-turn', async ({
  page: p,
}) => {
  await openMap(p)
  const initial = await position(p)
  await startReturn(p)
  await p.keyboard.press('Tab')
  await button(p, 'Play').click()
  await button(p, 'Pause').click()
  await p.keyboard.press('h')
  await p.clock.runFor(96)
  await p.keyboard.press('h')
  await button(p, 'Help').click()
  await p.clock.fastForward(850)
  await button(p, 'Close help').click()
  expect(await position(p)).toEqual(initial)
  await expect(back(p)).toBeHidden()
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
})

test('Camera preserves the return until a real edit and holds a draft through an arriving frame', async ({
  page: p,
}) => {
  await openMap(p)
  const initial = await position(p)
  await startReturn(p)
  await button(p, 'Camera').press('Enter')
  const azimuth = p.getByRole('spinbutton', { name: 'Azimuth', exact: true })
  await azimuth.fill('370')
  await p.clock.fastForward(850)
  await expect(azimuth).toHaveValue('370')
  await azimuth.press('Escape')
  await expect(azimuth).toHaveValue('349')
  await azimuth.press('Escape')
  expect(await position(p)).toEqual(initial)
  await expect(back(p)).toBeHidden()
  await startReturn(p)
  await button(p, 'Camera').press('Enter')
  await azimuth.fill('225')
  await azimuth.press('Enter')
  await button(p, 'Close camera').click()
  await p.clock.fastForward(850)
  await expect(p.getByTestId('azimuth')).toHaveText('225°')
  await back(p).click()
  await p.clock.fastForward(850)
  expect(await position(p)).toEqual(initial)
})

test('saving during a turn preserves the displayed direction while canceling lets the turn finish', async ({
  page: p,
}) => {
  await openMap(p)
  const home = await position(p)
  await startReturn(p)
  await button(p, 'Explore').click()
  await button(p, 'Save current sky').click()
  await p.keyboard.press('Escape')
  await expect(button(p, 'Save current sky')).toBeFocused()
  await p.keyboard.press('Escape')
  await p.clock.fastForward(900)
  expect(await position(p)).toEqual(home)
  await startReturn(p)
  const visible = await position(p)
  expect(visible).not.toEqual(home)
  await button(p, 'Explore').click()
  await button(p, 'Save current sky').click()
  await p.clock.fastForward(900)
  await button(p, 'Save').click()
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  await expect(button(p, 'Explore')).toBeVisible()
  await p.clock.fastForward(900)
  await button(p, 'Explore').click()
  await button(p, 'My scenarios').click()
  await button(p, 'Reopen').click()
  // Play is visible behind the modal while IndexedDB is still reading.
  // Wait for the committed opening before comparing all three coordinates.
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  await expect(button(p, 'Play')).toBeVisible()
  expect(await position(p)).toEqual(visible)
})

test('retargeting remembers the last settled sky and a manual takeover retains Back', async ({
  page: p,
}) => {
  await openMap(p)
  const initial = await position(p)
  await center(p, 'Jupiter')
  await p.clock.runFor(112)
  await center(p, 'Castor')
  await p.clock.fastForward(800)
  await back(p).click()
  await p.clock.runFor(96)
  await p.mouse.move(640, 400)
  await p.mouse.down()
  await p.mouse.move(693, 386)
  await p.mouse.up()
  const manual = await position(p)
  await p.clock.fastForward(800)
  expect(await position(p)).toEqual(manual)
  expect(manual).not.toEqual(initial)
  await back(p).click()
  await p.clock.runFor(112)
  const fov = p.getByLabel('Field of view', { exact: true })
  await fov.press('Home')
  await p.clock.fastForward(800)
  await expect(fov).toHaveValue('2')
  await back(p).click()
  await p.clock.fastForward(800)
  expect(await position(p)).toEqual(initial)
  await expect(back(p)).toBeHidden()
})

test('enabling reduced motion or suspending the page finishes a turn at its destination', async ({
  page: p,
}) => {
  await openMap(p)
  const initial = await position(p)
  await startReturn(p)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.clock.runFor(32)
  await expect(back(p)).toBeHidden()
  expect(await position(p)).toEqual(initial)
  await p.clock.fastForward(900)
  expect(await position(p)).toEqual(initial)
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.clock.runFor(32)
  await startReturn(p)
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await p.clock.fastForward(2000)
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await p.clock.runFor(32)
  expect(await position(p)).toEqual(initial)
  await expect(back(p)).toBeHidden()
  await expect(button(p, 'Play')).toBeVisible()
})

test('opening Appearance during the Flight entrance protects the new camera setting', async ({
  page: p,
}) => {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(+epoch + 1000))
  await p.goto('/')
  await expect(button(p, 'Pause')).toBeVisible()
  await p.clock.fastForward(16)
  await p.clock.fastForward(9000)
  await button(p, 'Inspect featured Geminid').click()
  const time = p.getByLabel('Flight time', { exact: true })
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
  await p.clock.runFor(64)
  await p.keyboard.press('a')
  const fov = p.getByLabel('Inspection field of view', { exact: true })
  await expect(fov).toHaveValue('30')
  await fov.press('Home')
  await p.clock.runFor(320)
  await expect(fov).toHaveValue('1')
  await expect(time).toHaveAttribute('aria-valuetext', '08:01:27.462 UTC')
})

test('holding a toggle acts once while continuous steps and zoom repeat', async ({ page: p }) => {
  await openMap(p)
  const repeat = async (key: string) => {
    await p.keyboard.down(key)
    await p.keyboard.down(key)
    await p.keyboard.up(key)
  }
  await repeat('h')
  await expect(button(p, 'Explore')).toBeHidden()
  await p.keyboard.press('h')
  await repeat('l')
  await p.clock.runFor(32)
  await expect(p.getByLabel('Simulation UTC')).toHaveText(/08:01:40/)
  await repeat('-')
  await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue('78')
  await button(p, 'Explore').click()
  await button(p, 'Inspect a Perseid').click()
  await p.clock.resume()
  const graph = p.getByLabel('Flight time', { exact: true })
  await expect(graph).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  // The selected UTC can appear under the launch dialog. Shortcuts are
  // deliberately ignored until the dialog closes and the model is ready.
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await showModels(p)
  await expect(button(p, 'Compare')).toBeEnabled()
  await expect(button(p, 'Compare')).toHaveAttribute('aria-pressed', 'false')
  await repeat('c')
  await expect(button(p, 'Compare')).toHaveAttribute('aria-pressed', 'true')
  await repeat('l')
  await expect(graph).toHaveAttribute('aria-valuetext', '08:18:22.020 UTC')
})

test.describe('touch input', () => {
  test.use({ hasTouch: true })
  test('revealing controls, secondary buttons and zoom preserve Follow until a deliberate drag', async ({
    page: p,
  }) => {
    await p.goto('/')
    for (const name of ['Pause', 'Explore', 'Inspect a Perseid', 'Follow'])
      await button(p, name).tap()
    const follow = button(p, 'Follow')
    const tracking = () => expect(follow).toHaveAttribute('aria-pressed', 'true')
    const time = p.getByLabel('Flight time', { exact: true })
    await tracking()
    await p.keyboard.press('h')
    await p.touchscreen.tap(640, 225)
    await tracking()
    await p.mouse.click(640, 225, { button: 'right' })
    await tracking()
    await p.mouse.wheel(0, 40)
    await tracking()
    const camera = p.locator('.sky-actions .camera')
    await expect(camera).toContainText('32° FOV')
    const touch = await p.context().newCDPSession(p)
    const contacts = (gap: number) => [
      { x: 640 - gap, y: 225, id: 1 },
      { x: 640 + gap, y: 225, id: 2 },
    ]
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: contacts(60) })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: contacts(100) })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(camera).not.toContainText('32° FOV')
    await tracking()
    await p.mouse.move(640, 225)
    await p.mouse.down()
    await p.mouse.move(642, 226)
    await tracking()
    await p.mouse.move(690, 225)
    await p.mouse.up()
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    await expect(time).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  })
})
