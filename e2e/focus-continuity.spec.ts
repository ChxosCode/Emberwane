import { expect, test, type Locator, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const popup = (page: Page) => page.getByRole('dialog', { name: 'More actions' })

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

async function launch(page: Page, name: string) {
  await page.goto('/')
  for (const action of ['Pause', 'Explore', name]) await button(page, action).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
}

// A focused control can still be under the sticky heading in More.
async function focused(item: Locator) {
  await expect(item).toBeFocused()
  await expect(item).toBeInViewport({ ratio: 0.99 })
  await expect
    .poll(() =>
      item.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [y + 2, y + height - 2].every((edge) =>
          el.contains(document.elementFromPoint(x + width / 2, edge)),
        )
      }),
    )
    .toBe(true)
}

async function moveIntoMore(page: Page, item: Locator, width: number, height: number) {
  await item.focus()
  await page.setViewportSize({ width, height })
  await focused(button(page, 'More'))
  await expect(popup(page)).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(popup(page)).toBeVisible()
  await focused(item)
}

for (const [example, action, cursor] of [
  ['Follow a persistent train', 'Fit train', 'Time after flight'],
  ['Explore a fireball', 'Center gaze direction', 'Recovery time'],
] as const) {
  test(
    'the focused ' + action + ' command survives both short screen thresholds',
    async ({ page }) => {
      await launch(page, example)
      if (cursor === 'Recovery time') await page.keyboard.press('o')
      const clock = page.getByLabel(cursor, { exact: true })
      await expect(clock).toBeVisible()
      const original = await clock.getAttribute('aria-valuetext')
      const command = button(page, action)
      // All compact camera actions now belong to More. Cross the shared
      // header breakpoint in both directions, keeping the same action
      // focused inside the dialog through the short-screen boundaries.
      for (const [w, h, sizes] of [
        [
          1200,
          800,
          [
            [1199, 800],
            [761, 800],
            [760, 800],
            [390, 501],
            [390, 500],
            [390, 501],
          ],
        ],
        [
          1200,
          601,
          [
            [1200, 600],
            [844, 600],
            [700, 421],
            [700, 420],
            [700, 421],
          ],
        ],
      ] as const) {
        await page.setViewportSize({ width: w, height: h })
        const [first, ...rest] = sizes
        await moveIntoMore(page, command, first[0], first[1])
        for (const [width, height] of rest) {
          await page.setViewportSize({ width, height })
          await expect(popup(page)).toBeVisible()
          await focused(command)
          await expect(clock).toHaveAttribute('aria-valuetext', original!)
        }
        await page.setViewportSize({ width: w, height: h })
        await expect(popup(page)).toHaveCount(0)
        await focused(command)
        await expect(clock).toHaveAttribute('aria-valuetext', original!)
      }
    },
  )
}

test('Flight camera commands stay in More across both short screen thresholds', async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 421 })
  await launch(page, 'Inspect a Geminid')
  await button(page, 'More').press('Enter')
  const frame = button(page, 'Frame flight')
  await frame.focus()
  for (const [width, height] of [
    [700, 420],
    [700, 421],
    [390, 500],
    [390, 501],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(popup(page)).toBeVisible()
    await focused(frame)
    await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
      'aria-valuetext',
      '08:01:27.711 UTC',
    )
  }
  await page.keyboard.press('Escape')
  await focused(button(page, 'More'))
})

test('desktop selects and display actions move to More and back without activating them', async ({
  page,
}) => {
  await launch(page, 'Inspect a Geminid')
  const speed = page.getByRole('combobox', { name: 'Playback speed' })
  await speed.selectOption('0.5')
  for (const action of [
    button(page, 'Frame flight'),
    speed,
    page.getByLabel('Step size'),
    button(page, 'Camera'),
    button(page, 'Hide controls'),
  ]) {
    await moveIntoMore(page, action, 568, 320)
    await expect(popup(page).getByLabel('Playback speed')).toHaveValue('0.5')
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await focused(action)
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await moveIntoMore(page, speed, 568, 320)
  await page.setViewportSize({ width: 844, height: 390 })
  await focused(speed)
  await expect(speed).toHaveValue('0.5')
  await expect(button(page, 'Play')).toBeVisible()
})

test('compact playback selectors leave subsequent dialogs reachable after More closes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 855, height: 446 })
  await launch(page, 'Inspect a Perseid')
  const more = button(page, 'More')
  const clock = page.getByLabel('Flight time', { exact: true })
  const step = page.getByRole('combobox', { name: 'Step size' })
  await more.press('Enter')
  await expect(step).toHaveValue('10')
  await step.selectOption('100')
  await page.keyboard.press('Escape')
  await focused(more)

  // Browser DOM locators alone cannot detect Safari's empty native tree.
  // Guard the ordering verified with the Mac accessibility inspector.
  await page.keyboard.press('s')
  const view = page.getByRole('region', { name: 'Current view', exact: true })
  await expect(view).toContainText('08:18:22.000 UTC')
  expect(
    await view.evaluate((el) => {
      const menu = document.getElementById('more-playback')?.closest('dialog')
      return !!menu && !!(el.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING)
    }),
  ).toBe(true)
  await page.keyboard.press('Escape')
  await more.click()
  await expect(step).toHaveValue('100')
  await button(page, 'Current view').click()
  await expect(view).toContainText('08:18:22.000 UTC')
  await page.keyboard.press('Escape')
  await button(page, 'Tools').click()
  await focused(button(page, 'Close tools'))
  await page.keyboard.press('Escape')
  await more.click()
  await button(page, 'Camera').click()
  await focused(button(page, 'Decrease azimuth'))
  await page.keyboard.press('Escape')
  await focused(more)
  await expect(clock).toHaveAttribute('aria-valuetext', '08:18:22.000 UTC')
  await expect(button(page, 'Forward 100 milliseconds')).toBeVisible()
})

test('focus follows exits to the visible launcher or a remounted inline action', async ({
  page,
}) => {
  await launch(page, 'Inspect a Geminid')
  const exits = button(page, 'Other exits')
  await exits.click()
  await moveIntoMore(page, button(page, 'Leave example'), 390, 844)
  await page.setViewportSize({ width: 1280, height: 800 })
  await focused(exits)
  await button(page, 'View example sky').click()
  const leave = button(page, 'Leave example')
  await moveIntoMore(page, leave, 390, 844)
  await page.setViewportSize({ width: 1280, height: 800 })
  await focused(leave)
})

test('a pending handoff clears when the user chooses another control or opens a modal', async ({
  page,
}) => {
  await launch(page, 'Inspect a Geminid')
  const frame = button(page, 'Frame flight')
  await frame.focus()
  await page.setViewportSize({ width: 568, height: 320 })
  await focused(button(page, 'More'))
  await page.keyboard.press('Shift+Tab')
  await focused(button(page, 'Observing conditions'))
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await focused(button(page, 'Close more actions'))
  await button(page, 'Camera').click()
  const altitude = page.getByRole('spinbutton', { name: 'Altitude' })
  await altitude.fill('-1')
  await page.setViewportSize({ width: 1280, height: 800 })
  await focused(altitude)
  await expect(altitude).toHaveValue('-1')
  await expect(altitude).toHaveAttribute('aria-invalid', 'true')
  await button(page, 'Close camera').click()
  await frame.focus()
  await page.keyboard.press('h')
  await expect(page.locator('canvas')).toBeFocused()
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(page.locator('canvas')).toBeFocused()
  await expect(popup(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await focused(button(page, 'More'))
  await page.keyboard.press('Enter')
  await focused(frame)
})
