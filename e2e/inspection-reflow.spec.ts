import { expect, test, type Locator, type Page } from '../tools/release/browser'
import { applyTextSpacing } from './textSpacing'
import { showFlightGraph, expectFlightModel, openTool } from './tools'

const half = { width: 640, height: 400 }
const narrow = { width: 320, height: 256 }
const shortest = { width: 320, height: 200 }
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

test.use({ viewport: half, reducedMotion: 'reduce' })

async function inspect(p: Page, name = 'Inspect a Geminid') {
  await p.goto('/')
  for (const action of ['Pause', 'Explore', name]) await button(p, action).click()
  await expect(p.locator('.ui-deck')).toBeVisible({ timeout: 15000 })
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await applyTextSpacing(p)
}

// toBeInViewport alone also passes when an opaque sticky panel covers a control.
async function reachable(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 1 })
  await expect
    .poll(() =>
      control.evaluate((node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      }),
    )
    .toBe(true)
}

async function scrollGraph(p: Page, label: string, playback: string) {
  const slider = p.getByLabel(label, { exact: true })
  await slider.focus()
  await p.setViewportSize(shortest)
  await expect(slider).toBeFocused()
  await reachable(slider)
  await reachable(button(p, playback))
}

test('magnified Flight preserves graph, model selection and draft correction with increased spacing', async ({
  page: p,
}) => {
  await inspect(p)
  await button(p, 'More').click()
  await p.getByLabel('Step size').selectOption('100')
  await p.keyboard.press('Escape')
  await p.setViewportSize(narrow)
  await reachable(button(p, 'Next entry'))
  await showFlightGraph(p)
  await p.getByLabel('Graph quantity').focus()
  await reachable(p.getByLabel('Graph quantity'))
  await scrollGraph(p, 'Flight time', 'Play')
  await p.setViewportSize(narrow)
  await openTool(p, 'Models')
  await button(p, 'Classical').click()
  await expectFlightModel(p, 'classical')
  await button(p, 'Close panel').click()
  await openTool(p, 'Edit experiment')
  const field = p.getByLabel('Mass', { exact: true })
  await field.fill('-1')
  await reachable(field)
  await field.press('Tab')
  const restore = button(p, 'Restore value')
  await expect(restore).toBeFocused()
  await reachable(restore)
  await reachable(button(p, 'Forward 100 milliseconds'))
  await reachable(button(p, 'Play'))
  await restore.press('Enter')
  await expect(field).toHaveValue('110.7338')
  await p.setViewportSize(half)
  await expect(field).toBeFocused()
  await reachable(field)
  expect(await field.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await button(p, 'Close panel').click()
  await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
})

test('spaced Flight toolbar and readings stay clear of adjacent controls at desktop breakpoints', async ({
  page: p,
}) => {
  await inspect(p, 'Inspect a Perseid')
  for (const width of [1180, 1260, 1420, 1500]) {
    await p.setViewportSize({ width, height: 800 })
    const tools = p.getByRole('navigation', { name: 'Flight tools' })
    await reachable(button(p, 'Tools'))
    await button(p, 'Tools').click()
    await expect(button(p, 'After flight')).toBeVisible()
    await button(p, 'Close tools').click()
    expect(
      await tools.evaluate((el) => el.scrollWidth - el.clientWidth),
      String(width),
    ).toBeLessThanOrEqual(1)
    await reachable(button(p, 'Observing conditions'))
  }
  await p.setViewportSize({ width: 761, height: 601 })
  await expect
    .poll(() =>
      p.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        return rect('.ui-deck').top - rect('.facts').bottom
      }),
    )
    .toBeGreaterThanOrEqual(0)
  await expect(p.getByTestId('reference')).toBeVisible()
})

test('Recovery keeps the observer launcher below the header and A/B above playback at high zoom', async ({
  page: p,
}) => {
  await inspect(p)
  await openTool(p, 'After flight')
  await button(p, 'Study recovery').click()
  await button(p, 'Collapse Observer settings').click()
  const launcher = button(p, 'Observer A settings')
  for (const size of [half, narrow]) {
    await p.setViewportSize(size)
    await launcher.focus()
    await reachable(launcher)
    await expect
      .poll(() =>
        launcher.evaluate(
          (el) =>
            el.getBoundingClientRect().top -
            document.querySelector('header')!.getBoundingClientRect().bottom,
        ),
      )
      .toBeGreaterThanOrEqual(0)
  }
  await scrollGraph(p, 'Recovery time', 'Play recovery')
  await launcher.click()
  await button(p, 'Observer B').click()
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await reachable(button(p, 'Play recovery'))
  await button(p, 'Collapse Observer settings').click()
  await button(p, 'Observer B settings').focus()
  await reachable(button(p, 'Observer B settings'))
})

test('Train keeps the wind fields, panel controls and playback reachable with increased spacing', async ({
  page: p,
}) => {
  await inspect(p, 'Follow a persistent train')
  await scrollGraph(p, 'Time after flight', 'Play train')
  const input = p.getByLabel('East wind at 95 km')
  for (const size of [half, narrow]) {
    await p.setViewportSize(size)
    await input.focus()
    await reachable(input)
    await button(p, 'Collapse Train settings').focus()
    await reachable(button(p, 'Collapse Train settings'))
    await reachable(button(p, 'Play train'))
    const drawer = p.getByRole('region', { name: 'Atmospheric experiment' })
    expect(await drawer.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
})
