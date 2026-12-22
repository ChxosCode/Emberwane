import { expect, test, type Locator, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true })
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

// Use the browser's sequential focus order throughout. A locator action can
// focus an otherwise unreachable control and mask a trap or a covered stop.
async function reach(page: Page, target: Locator, key: 'Tab' | 'Shift+Tab' = 'Tab') {
  await expect(target).toBeVisible()
  const stops: string[] = []
  for (let i = 0; i < 48; i++) {
    const stop = await target.evaluate((goal) => {
      const el = document.activeElement
      if (!(el instanceof HTMLElement) || el.tabIndex < 0) return null
      const box = el.getBoundingClientRect()
      const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      return {
        name: el.getAttribute('aria-label') || el.innerText.trim().slice(0, 40) || el.tagName,
        reached: el === goal,
        covered: !el.contains(center) || !!el.closest('[inert]'),
      }
    })
    if (stop) {
      stops.push(stop.name)
      if (stop.covered) throw new Error('Covered keyboard stop in ' + stops.join(' → '))
      if (stop.reached) return
    }
    await page.keyboard.press(key)
  }
  throw new Error('Could not reach ' + target + ' via ' + key + '. Stops were ' + stops.join(' → '))
}

async function activate(page: Page, ...names: string[]) {
  for (const name of names) {
    await reach(page, button(page, name))
    await page.keyboard.press('Enter')
  }
}

async function restoreInvalid(page: Page, field: Locator, draft: string, expected: string) {
  await reach(page, field)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(draft)
  await page.keyboard.press('Tab')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(button(page, 'Restore value')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(field).toHaveValue(expected)
  await expect(field).toBeFocused()
}

async function pauseWithoutShortcuts(page: Page, compact = false) {
  await page.goto('/')
  await expect(button(page, 'Pause')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(button(page, 'Play')).toBeVisible()
  const original = await page.getByLabel('Simulation UTC').getAttribute('datetime')
  if (compact) await activate(page, 'More')
  await activate(page, 'Help', 'Keyboard shortcuts')
  const shortcuts = page.getByRole('checkbox', { name: 'Single-key shortcuts' })
  await reach(page, shortcuts)
  await page.keyboard.press('Space')
  await expect(shortcuts).not.toBeChecked()
  await page.keyboard.press('Escape')
  await expect(button(page, compact ? 'More' : 'Help')).toBeFocused()
  return original!
}

async function inspect(page: Page) {
  await reach(page, button(page, 'Explore'), 'Shift+Tab')
  await page.keyboard.press('Enter')
  await activate(page, 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await expect(region(page, 'Flight inspection')).toBeFocused()
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
  )
}

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

test('keyboard only: correct an experiment, read and step Flight and Train, then return to the paused sky', async ({
  page,
}) => {
  const original = await pauseWithoutShortcuts(page)
  const settings = button(page, 'Observation settings')
  await reach(page, settings, 'Shift+Tab')
  await page.keyboard.press('Enter')
  await restoreInvalid(page, page.getByLabel('Latitude (°)', { exact: true }), '104', '41.8781')
  await page.keyboard.press('Escape')
  await expect(settings).toBeFocused()

  await inspect(page)
  await activate(page, 'Edit experiment')
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await restoreInvalid(page, mass, '-1', '110.7338')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Edit experiment')).toBeFocused()

  await activate(page, 'Chart readings')
  await expect(region(page, 'Chart readings')).toContainText('1,480 W')
  await page.keyboard.press('Tab')
  await expect(button(page, 'Close chart readings')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Chart readings')).toBeFocused()
  const cursor = slider(page, 'Flight time')
  await reach(page, cursor)
  await page.keyboard.press('ArrowRight')
  await expect(cursor).toHaveAttribute('aria-valuetext', '08:01:27.712 UTC')

  await reach(page, button(page, 'Tools'), 'Shift+Tab')
  await page.keyboard.press('Enter')
  await activate(page, 'After flight', 'Simulate persistent train')
  await expect(region(page, 'Persistent train')).toBeFocused()
  const train = slider(page, 'Time after flight')
  await reach(page, train)
  await expect(train).toHaveAccessibleDescription(/Source light.*Afterglow.*Persistent/)
  await page.keyboard.press('ArrowRight')
  await expect(train).toHaveAttribute('aria-valuetext', '60.1 seconds after flight end')
  await activate(page, 'Back to flight')
  await expect(region(page, 'Flight inspection')).toBeFocused()
  await activate(page, 'Other exits', 'Leave example')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', original)
  await expect(button(page, 'Play')).toBeVisible()
})

test('keyboard only: reach the compact observer switch and return through the More menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const original = await pauseWithoutShortcuts(page, true)
  await activate(page, 'More', 'Current view')
  await expect(region(page, 'Current view')).toContainText(/Geminid radiant.*Paused/)
  await activate(page, 'Refresh')
  await expect(button(page, 'Refresh')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'More')).toBeFocused()

  await inspect(page)
  await activate(page, 'Tools', 'After flight', 'Study recovery')
  await expect(region(page, 'Observer recovery')).toBeFocused()
  await activate(page, 'Observer A settings', 'Observer B')
  await expect(button(page, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Reopen Observer settings')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Observer B settings')).toBeFocused()
  const recovery = slider(page, 'Recovery time')
  await reach(page, recovery)
  await expect(recovery).toHaveAccessibleDescription(/Observer B/)
  await expect(recovery).toHaveAttribute('aria-valuetext', '0.258 seconds before flight end')
  await page.keyboard.press('ArrowRight')
  await expect(recovery).toHaveAttribute('aria-valuetext', '0.742 seconds after flight end')
  await activate(page, 'Back to flight')
  await expect(region(page, 'Flight inspection')).toBeFocused()
  await activate(page, 'More', 'Leave example')
  await expect(button(page, 'More')).toBeFocused()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', original)
  await expect(button(page, 'Play')).toBeVisible()
})
