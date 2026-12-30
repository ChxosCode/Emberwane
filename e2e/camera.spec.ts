import { openObservationSettings } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { openActivity } from './observationRoutes'
import { showFlightGraph, openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const panel = (p: Page) => p.getByRole('dialog', { name: 'Camera', exact: true })
const axis = (p: Page, name: string) => panel(p).getByRole('spinbutton', { name, exact: true })
const click = async (p: Page, ...names: string[]) => {
  for (const name of names) await button(p, name).click()
}
const set = async (p: Page, name: string, value: string) => {
  const input = axis(p, name)
  await input.fill(value)
  await input.press('Enter')
  await expect(input).toHaveAttribute('aria-invalid', 'false')
}

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

test('keyboard aiming holds the displayed sky, preserves pause, and resumes the previous speed', async ({
  page: p,
}) => {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(+epoch + 1000))
  await p.goto('/')
  const time = p.getByLabel('Simulation UTC')
  const speed = p.getByLabel('Playback speed', { exact: true })
  await speed.selectOption('10')
  await p.clock.fastForward(1000)
  const instant = await time.getAttribute('datetime')
  await button(p, 'Camera').press('Enter')
  await expect(button(p, 'Decrease azimuth')).toBeFocused()
  await p.clock.fastForward(2000)
  await expect(time).toHaveAttribute('datetime', instant!)
  await expect(axis(p, 'Field of view')).toHaveAttribute('min', '2')
  await expect(axis(p, 'Azimuth')).toHaveAccessibleDescription('degrees')
  await set(p, 'Azimuth', '360')
  await expect(axis(p, 'Azimuth')).toHaveValue('0')
  await button(p, 'Decrease azimuth').press('Space')
  await expect(axis(p, 'Azimuth')).toHaveValue('355')
  await set(p, 'Altitude', '90')
  await expect(button(p, 'Increase altitude')).toBeDisabled()
  await set(p, 'Field of view', '2')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Camera')).toBeFocused()
  await expect(speed).toHaveValue('10')
  await expect(p.getByTestId('azimuth')).toHaveText('355°')
  await expect(p.getByTestId('altitude')).toHaveText('90°')
  await p.clock.fastForward(1000)
  expect(Date.parse((await time.getAttribute('datetime'))!) - Date.parse(instant!)).toBe(10000)
  await click(p, 'Pause', 'Camera')
  const altitude = axis(p, 'Altitude')
  await altitude.fill('-1')
  await altitude.press('Escape')
  await expect(altitude).toHaveValue('90')
  await altitude.press('Escape')
  await expect(panel(p)).toHaveCount(0)
  await expect(button(p, 'Play')).toBeVisible()
})

test('observation zoom buttons match keyboard steps and never move the clock', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  const utc = p.getByLabel('Simulation UTC')
  const held = await utc.getAttribute('datetime')
  const fov = p.getByRole('slider', { name: 'Field of view' })
  await click(p, 'Zoom in')
  await expect(fov).toHaveValue('69')
  await p.keyboard.press('-')
  await expect(fov).toHaveValue('72')
  await fov.press('Home')
  await expect(button(p, 'Zoom in')).toBeDisabled()
  await click(p, 'Zoom out')
  await expect(fov).toHaveAttribute('aria-valuetext', '2.2 degrees')
  await click(p, 'Reset view')
  await expect(fov).toHaveValue('72')
  await expect(utc).toHaveAttribute('datetime', held!)
})

test('Flight preserves tracking on zoom, releases it on a turn and keeps the experiment draft', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Inspect a Perseid', 'Follow')
  const time = p.getByLabel('Flight time', { exact: true })
  const before = await time.inputValue()
  await click(p, 'Camera')
  await expect(axis(p, 'Field of view')).toHaveAttribute('min', '1')
  await set(p, 'Field of view', '1')
  await click(p, 'Close camera')
  await expect(button(p, 'Follow')).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'Camera', 'Increase azimuth', 'Close camera')
  await expect(button(p, 'Follow')).toHaveAttribute('aria-pressed', 'false')
  await expect(time).toHaveValue(before)
  await openTool(p, 'Edit experiment')
  const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('-1')
  await click(p, 'Camera', 'Increase field of view', 'Close camera')
  await expect(mass).toHaveValue('-1')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await expect(button(p, 'Loop experiment')).toBeDisabled()
  await expect(time).toHaveValue(before)
})

test('aiming does not redirect Recovery gaze or alter the study time', async ({ page: p }) => {
  await p.goto('/')
  await click(
    p,
    'Pause',
    'Explore',
    'Inspect a Geminid',
    'Tools',
    'After flight',
    'Study recovery',
    'Gaze',
  )
  const gaze = p.getByLabel('Gaze azimuth', { exact: true })
  const value = await gaze.inputValue()
  const time = p.getByLabel('Recovery time', { exact: true })
  const cursor = await time.inputValue()
  await click(p, 'Camera')
  await set(p, 'Azimuth', '225')
  await click(p, 'Close camera')
  await expect(gaze).toHaveValue(value)
  await expect(time).toHaveValue(cursor)
  await click(p, 'Camera')
  await expect(axis(p, 'Azimuth')).toHaveValue('225')
  await click(p, 'Close camera')
})

test('Train preserves the chosen target during zoom and lets a deliberate turn switch to Fixed', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Follow a persistent train')
  const target = p.getByLabel('Train camera', { exact: true })
  await target.selectOption('brightest')
  await click(p, 'Camera', 'Increase field of view', 'Close camera')
  await expect(target).toHaveValue('brightest')
  await click(p, 'Camera', 'Decrease azimuth', 'Close camera')
  await expect(target).toHaveValue('fixed')
  await expect(p.getByTestId('train-age')).toHaveText('+1:00')
})

test('ordinary Flight and Observation headers clear Camera through the toolbar breakpoints', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause')
  for (const flight of [false, true]) {
    if (flight) {
      await openObservationSettings(p)
      await click(p, 'Restart observation')
      await openActivity(p)
      await click(p, 'Inspect flight')
      await showFlightGraph(p)
      await expect(p.getByLabel('Flight time', { exact: true })).toBeVisible()
    }
    for (const width of [
      320, 390, 568, 760, 761, 1024, 1179, 1180, 1259, 1260, 1280, 1419, 1420, 1440, 1500,
    ]) {
      await p.setViewportSize({ width, height: width === 568 ? 320 : 800 })
      await expect(button(p, width <= 760 ? 'More' : 'Camera')).toBeVisible()
      if (flight) await expect(button(p, 'Tools')).toBeVisible()
      const overlap = await p
        .locator('header button:visible, footer .camera:visible, footer .compass:visible')
        .evaluateAll((nodes) => {
          const boxes = nodes.map((el) => el.getBoundingClientRect())
          return boxes.some(
            (a, i) =>
              a.x < 0 ||
              a.right > innerWidth + 1 ||
              boxes
                .slice(i + 1)
                .some(
                  (b) =>
                    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
                ),
          )
        })
      expect(overlap, 'Header at ' + width + ' px').toBe(false)
    }
  }
})

test.describe('compact camera', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('More opens the camera without raising the keyboard and preserves validation through rotation', async ({
    page: p,
  }) => {
    await p.goto('/?demo')
    await button(p, 'Pause').tap()
    const more = button(p, 'More')
    await more.tap()
    await button(p, 'Camera').tap()
    await expect(button(p, 'Decrease azimuth')).toBeFocused()
    const fov = axis(p, 'Field of view')
    await expect(fov).toHaveAttribute('min', '30')
    await fov.fill('1')
    await p.evaluate(() => {
      Object.defineProperty(visualViewport!, 'height', { value: 174, configurable: true })
      visualViewport!.dispatchEvent(new Event('resize'))
    })
    const restore = button(p, 'Restore value')
    await expect
      .poll(async () =>
        panel(p).evaluate((el) => {
          const r = el.getBoundingClientRect()
          const items = [
            ...el.querySelectorAll(
              'input[aria-invalid=true], .validation-error, .correction button',
            ),
          ]
          return (
            items.length === 3 &&
            items.every((item) => {
              const rect = item.getBoundingClientRect()
              return (
                rect.top >= r.top &&
                rect.bottom <= 174 &&
                item.contains(
                  document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2),
                )
              )
            })
          )
        }),
      )
      .toBe(true)
    await p.evaluate(() => {
      Reflect.deleteProperty(visualViewport!, 'height')
      visualViewport!.dispatchEvent(new Event('resize'))
    })
    await p.setViewportSize({ width: 568, height: 320 })
    await expect(fov).toHaveValue('1')
    await expect(fov).toBeFocused()
    await restore.tap()
    await expect(fov).toHaveValue('72')
    await button(p, 'Close camera').tap()
    await expect(more).toBeFocused()
    await more.tap()
    await button(p, 'Camera').tap()
    await p.setViewportSize({ width: 1280, height: 800 })
    await button(p, 'Close camera').tap()
    await expect(button(p, 'Camera')).toBeFocused()
    await button(p, 'Camera').tap()
    await p.setViewportSize({ width: 390, height: 844 })
    await button(p, 'Close camera').tap()
    await expect(more).toBeFocused()
  })
})
