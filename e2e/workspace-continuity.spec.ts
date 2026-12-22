import { expect, test, type Page } from '../tools/release/browser'
import { showFlightGraph, waitForSurvey } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const sky = (page: Page) => page.getByLabel('Night sky', { exact: true })
const flightTime = (page: Page) => page.getByLabel('Flight time', { exact: true })

async function open(page: Page, example = 'Inspect a Perseid') {
  await page.goto('/')
  for (const action of ['Pause', 'Explore', example]) await button(page, action).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await waitForSurvey(page)
}

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

test('an expanded editor keeps a valid camera and draft through a hidden rotation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await button(page, 'More').click()
  await button(page, 'Follow').click()
  await page.keyboard.press('Escape')
  await button(page, 'Edit experiment').click()
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('-1')
  await button(page, 'Expand editor').click()
  const half = button(page, 'Use half-height editor')
  await expect(half).toBeFocused()
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()

  // The reframed sky follows the Flyout and graph through hidden rotation.
  for (const [width, height] of [
    [844, 390],
    [390, 844],
    [390, 609],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
          const head = box('.head-ring')
          const root = box('.workspace')
          const { left, top, width, height } = JSON.parse(
            document.querySelector('.workspace')!.getAttribute('data-preview')!,
          )
          return Math.hypot(
            head.x + head.width / 2 - root.left - left - width / 2,
            head.y + head.height / 2 - root.top - top - height / 2,
          )
        }),
      )
      .toBeLessThan(2)
    await expect(sky(page)).toBeFocused()
  }
  await page.keyboard.press('Escape')
  await expect(half).toBeFocused()
  await expect(mass).toHaveValue('-1')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await button(page, 'Close panel').click()
  await expect(flightTime(page)).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await button(page, 'More').click()
  await expect(button(page, 'Follow')).toHaveAttribute('aria-pressed', 'true')
})

test('fullscreen entry and browser exit preserve the hidden Flight, graph range and camera', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Follow').click()
  await showFlightGraph(page)
  const cursor = flightTime(page)
  const full = await cursor.getAttribute('max')
  await cursor.press('+')
  await expect(cursor).not.toHaveAttribute('max', full!)
  const time = await cursor.getAttribute('aria-valuetext')
  const range = await cursor.getAttribute('max')
  const fullscreen = () =>
    page.evaluate(() => document.fullscreenElement === document.documentElement)
  await button(page, 'Fullscreen').click()
  await expect.poll(fullscreen).toBe(true)
  await expect(button(page, 'Exit fullscreen')).toBeVisible()
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  await page.evaluate(() => document.exitFullscreen())
  await expect.poll(fullscreen).toBe(false)
  await expect(sky(page)).toBeFocused()
  await page.mouse.move(600, 220)
  await page.mouse.down()
  await page.keyboard.press('f')
  await expect.poll(fullscreen).toBe(true)
  await page.mouse.move(460, 280)
  await page.mouse.up()
  await expect(sky(page)).toBeFocused()
  await page.keyboard.press('f')
  await expect.poll(fullscreen).toBe(false)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Fullscreen')).toBeFocused()
  await expect(button(page, 'Follow')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(cursor).toHaveAttribute('aria-valuetext', time!)
  await expect(cursor).toHaveAttribute('max', range!)
})

test('hiding an open chart removes its popover and cancels unfinished sky and graph drags', async ({
  page,
}) => {
  await open(page, 'Inspect a Geminid')
  await showFlightGraph(page)
  await button(page, 'Chart readings').click()
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  await expect(page.locator(':popover-open')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Chart readings')).toBeFocused()

  const graph = flightTime(page)
  const box = (await graph.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2)
  await page.mouse.down()
  const pressed = await graph.getAttribute('aria-valuetext')
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2)
  await page.mouse.up()
  await expect(sky(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(graph).toHaveAttribute('aria-valuetext', pressed!)

  await button(page, 'Follow').click()
  await page.mouse.move(610, 220)
  await page.mouse.down()
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  await page.mouse.move(522, 224)
  await page.mouse.up()
  await expect(sky(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Follow')).toHaveAttribute('aria-pressed', 'true')
})

test('Recovery keeps the observer, graph, time and saved view through hidden reflow', async ({
  page,
}) => {
  await open(page, 'Explore a fireball')
  await page.keyboard.press('o')
  await button(page, 'Observer B').click()
  await page.getByLabel('Recovery graph').selectOption('margin')
  await button(page, '+5s').click()
  const time = page.getByLabel('Recovery time', { exact: true })
  await expect(time).toHaveAccessibleDescription(/Observer B.*positive 0\.064/)
  const selected = await time.getAttribute('aria-valuetext')
  await page.keyboard.press('h')
  await expect(sky(page)).toBeFocused()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(sky(page)).toBeFocused()
  await expect.poll(() => page.locator('canvas').evaluate((el) => el.clientWidth)).toBe(844)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(sky(page)).toBeFocused()
  await page.keyboard.press('s')
  await expect(page.getByRole('region', { name: 'Current view' })).toContainText(
    /Observer B.*positive 0\.064/,
  )
  await page.keyboard.press('Escape')
  await expect(sky(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Play recovery')).toBeVisible()
  await expect(time).toHaveAttribute('aria-valuetext', selected!)
  await expect(page.getByLabel('Recovery graph')).toHaveValue('margin')
  await expect(button(page, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Back to flight').click()
  await expect(flightTime(page)).toHaveAttribute('aria-valuetext', '08:01:28.297 UTC')
})
