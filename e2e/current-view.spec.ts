import { expect, test, type Page } from '../tools/release/browser'
import { showFlightGraph, openTool } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const snapshot = (p: Page) => p.getByRole('region', { name: 'Current view', exact: true })
const help = (p: Page) => p.getByRole('dialog', { name: 'Help', exact: true })
const summary = (p: Page) => help(p).locator('summary').filter({ hasText: 'Current view' })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })

async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function open(p: Page) {
  await p.keyboard.press('s')
  await expect(summary(p)).toBeFocused()
  await expect(snapshot(p)).toBeVisible()
}
async function guided(p: Page, example: string) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', example)
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
}
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('capture is on expansion, only Refresh changes the frozen reading, and each refresh is acknowledged once', async ({
  page: p,
}) => {
  const start = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: start })
  await p.clock.pauseAt(new Date(+start + 1000))
  await p.goto('/')
  await click(p, 'Help')
  const time = field(p, 'Simulation UTC')
  await expect(time).toHaveAttribute('datetime', /08:01:20.000Z/)
  await p.clock.fastForward(60000)
  await summary(p).press('Enter')
  const current = snapshot(p)
  await expect(current).toContainText('08:02:20.000 UTC')
  const original = await current.innerText()
  const changes = await current.evaluateHandle((el) => {
    const updates: string[] = []
    const status = el.querySelector('[aria-live="polite"]')!
    const observer = new MutationObserver(() => updates.push(status.textContent ?? ''))
    observer.observe(status, { childList: true, subtree: true, characterData: true })
    return { updates, observer }
  })
  await p.clock.fastForward(15000)
  await expect(time).toHaveAttribute('datetime', /08:02:35.000Z/)
  await expect(current).toHaveText(original, { useInnerText: true })
  expect(await changes.evaluate((c) => c.updates)).toEqual([])
  const refresh = button(p, 'Refresh')
  await refresh.press('Enter')
  await expect(current).toContainText('08:02:35.000 UTC')
  await expect(refresh).toBeFocused()
  await refresh.press('Space')
  await expect
    .poll(() => changes.evaluate((c) => c.updates))
    .toEqual(['Snapshot refreshed.', 'Snapshot refreshed.'])
  await changes.evaluate((c) => c.observer.disconnect())
  await summary(p).press('Space')
  await expect(current).toHaveCount(0)
  await p.clock.fastForward(5000)
  await summary(p).press('Space')
  await expect(current).toContainText('08:02:40.000 UTC')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Pause')).toBeVisible()
})

test('S respects native controls, hidden sky, browser modifiers and the shortcut preference', async ({
  page: p,
}) => {
  await p.goto('/?demo')
  await click(p, 'Pause')
  const fov = field(p, 'Field of view')
  await fov.press('s')
  await expect(help(p)).toHaveCount(0)
  await button(p, 'Play').press('Alt+s')
  await expect(help(p)).toHaveCount(0)
  await click(p, 'Hide controls')
  await open(p)
  await expect(snapshot(p)).toContainText('Fictional demo shower')
  await expect(snapshot(p)).not.toContainText(/UTC|radiant|Reference field|Center of view/)
  await p.keyboard.press('Escape')
  await expect(p.locator('canvas')).toBeFocused()
  await p.keyboard.press('Escape')
  await click(p, 'Help', 'Keyboard shortcuts')
  await expect(help(p)).toContainText('Current view snapshot')
  await p.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
  await expect(help(p)).not.toContainText('Current view snapshot')
  await p.keyboard.press('Escape')
  await p.keyboard.press('s')
  await expect(help(p)).toHaveCount(0)
  await click(p, 'Help')
  await summary(p).click()
  await expect(snapshot(p)).toContainText('Paused')
})

test('sky orientation distinguishes a selected object, camera center and mean radiant', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
  await p.keyboard.press('n')
  const find = p.getByRole('search', { name: 'Find in sky' })
  await find.getByRole('searchbox').fill('Castor')
  await find.getByRole('button', { name: 'Castor', exact: true }).click()
  await open(p)
  const current = snapshot(p)
  await expect(current).toContainText('Facing north toward Cepheus')
  await expect(current).toContainText('Castor · Above horizon · Outside the camera view')
  await expect(current).toContainText('189.3° azimuth · 80.3° altitude')
  expect(await current.ariaSnapshot()).toContain('189.3 degrees azimuth')
  await p.keyboard.press('Escape')
  await click(p, 'Center Castor')
  await expect(p.getByTestId('azimuth')).toHaveText('188°')
  await open(p)
  await expect(current).toContainText('Castor · In view')
  await expect(current).toContainText('Facing south toward Gemini')
})

test('a sky without meteor layers describes the center without implying a shower is visible', async ({
  page: p,
}) => {
  await guided(p, 'View the Milky Way')
  await open(p)
  await expect(snapshot(p)).toContainText('toward Sagittarius')
  await expect(snapshot(p)).toContainText('Meteor layers are off.')
  await expect(snapshot(p)).not.toContainText('Geminid radiant')
})

test('a Perseid snapshot pairs the reference result with its own chance and preserves the best-path estimate', async ({
  page: p,
}) => {
  await guided(p, 'Inspect a Perseid')
  await click(p, 'Models', 'Jump to thermal emission peak', 'Watch', 'Observing conditions')
  await field(p, 'Field azimuth').press('Home')
  await expect(p.getByTestId('field-chance')).toHaveText('1.81%')
  await click(p, 'Help')
  await summary(p).click()
  const visibility = snapshot(p)
    .getByRole('heading', { name: 'Whole-flight visibility' })
    .locator('..')
  await expect(visibility).toContainText(
    /Reference field chance.*1\.81%.*Simulated outcome.*Missed.*Watching best path.*100\.00%/,
  )
  await expect(snapshot(p)).toContainText('North · 0° AZ')
})

test('a snapshot preserves the cursor and separates source power from terrain obstruction', async ({
  page: p,
}) => {
  await guided(p, 'Compare landscapes')
  const current = snapshot(p)
  await expect(p.getByTestId('reference')).toHaveText('Seen')
  await open(p)
  await expect(current).toContainText('82,952 W')
  await expect(current).toContainText('−0.92 mag')
  await expect(current).toContainText('Whole-flight visibility')
  await p.keyboard.press('Escape')
  await click(p, 'Mountain Valley')
  await expect(p.getByTestId('reference')).toHaveText('Obscured')
  await open(p)
  await expect(current).toContainText('08:03:48.871 UTC')
  await expect(current).toContainText('82,952 W')
  await expect(current).toContainText(/Received magnitude.*Obscured.*Simulated outcome.*Obscured/)
})

test('a faint source can remain nonzero without measured light or drift at the site', async ({
  page: p,
}) => {
  await guided(p, 'Follow a persistent train')
  await click(p, 'Light')
  await field(p, 'Persistent').press('Home')
  await click(p, '+15m')
  await expect(p.getByTestId('train-age')).toHaveText('+15:00')
  await open(p)
  const current = snapshot(p)
  await expect(current).toContainText('No modeled light reaches the site at this instant.')
  await expect(current).toContainText(/9\.409e-197.*Mean drift.*Unavailable/)
  await expect(current).not.toContainText(/blocked|behind terrain/)
})

test('recovery reads only the selected observer at the same instant', async ({ page: p }) => {
  await guided(p, 'Explore a fireball')
  await p.keyboard.press('o')
  await field(p, 'Recovery graph').selectOption('margin')
  await click(p, '+5s')
  const current = snapshot(p)
  for (const [slot, relation, sign] of [
    ['A', 'below', 'negative 0.052'],
    ['B', 'above', 'positive 0.064'],
  ] as const) {
    const observer = button(p, 'Observer ' + slot)
    if (slot === 'A') await observer.click()
    else {
      // Force one history slice to yield before the next task, independent of
      // machine speed. Inspect the original node, not a refocused replacement.
      await observer.focus()
      const pending = await observer.evaluate(async (el: HTMLButtonElement) => {
        const original = performance.now
        let t = performance.now()
        try {
          performance.now = () => (t += 10)
          el.click()
          await Promise.resolve()
          return {
            busy: document.querySelector('.eye-deck')?.getAttribute('aria-busy'),
            focused: document.activeElement === el,
          }
        } finally {
          performance.now = original
        }
      })
      expect(pending).toEqual({ busy: 'true', focused: true })
    }
    await expect(field(p, 'Recovery time')).toHaveAccessibleDescription(
      new RegExp('Effective.*' + sign),
    )
    await expect(observer).toBeFocused()
    await open(p)
    await expect(current).toContainText('Recovery · Observer ' + slot)
    await expect(current).toContainText(
      'HIP 104756 is ' + relation + ' the modeled visibility threshold.',
    )
    await expect(current).toContainText('5.000 s after flight end')
    expect(await current.ariaSnapshot()).toContain(sign + ' magnitudes')
    await p.keyboard.press('Escape')
    await expect(button(p, 'Observer ' + slot)).toBeFocused()
  }
})

test.describe('compact snapshots', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })
  test('More reads the paused Flight without closing a draft, changing zoom or requiring shortcuts', async ({
    page: p,
  }) => {
    await guided(p, 'Inspect a Geminid')
    await click(p, 'More', 'Help', 'Keyboard shortcuts')
    await p.getByRole('checkbox', { name: 'Single-key shortcuts' }).uncheck()
    await click(p, 'Close help')
    await showFlightGraph(p)
    await click(p, 'Zoom graph', 'Zoom in', 'Done')
    const cursor = field(p, 'Flight time')
    const max = await cursor.getAttribute('max')
    await openTool(p, 'Edit experiment')
    const mass = p.getByRole('spinbutton', { name: 'Mass', exact: true })
    await mass.fill('-1')
    await click(p, 'More', 'Current view')
    await expect(summary(p)).toBeFocused()
    await expect(snapshot(p)).toContainText('At the cursor · Thermal · Entire event')
    await expect(snapshot(p)).toContainText('08:01:27.711 UTC')
    expect(await snapshot(p).ariaSnapshot()).toContain('34.450 kilometers per second')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [844, 390],
    ] as const) {
      await p.setViewportSize({ width, height })
      const content = help(p).getByRole('region', { name: 'Using this view' })
      await expect
        .poll(() => content.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1)
      await snapshot(p).locator('dd').last().scrollIntoViewIfNeeded()
      await expect(snapshot(p).locator('dd').last()).toBeInViewport()
      await expect(button(p, 'Close help')).toBeInViewport({ ratio: 1 })
    }
    await button(p, 'Close help').tap()
    await expect(button(p, 'More')).toBeFocused()
    await expect(mass).toHaveValue('-1')
    await expect(mass).toHaveAttribute('aria-invalid', 'true')
    await expect(cursor).toHaveAttribute('max', max!)
  })
  test('Train remains readable from More while its editor is open and graph is hidden', async ({
    page: p,
  }) => {
    await guided(p, 'Follow a persistent train')
    await expect(button(p, 'Collapse Train settings')).toBeVisible()
    await click(p, 'Graph')
    await expect(button(p, 'Chart readings')).toBeHidden()
    await click(p, 'More', 'Current view')
    const current = snapshot(p)
    await expect(current).toContainText('Persistent light dominates at the source.')
    await expect(current).toContainText(
      /Source · persistent.*0\.1999.*Received · persistent.*0\.1083/,
    )
    expect(await current.ariaSnapshot()).toContain('1,124 meters')
    await expect(current).toContainText('60.000 s after flight end')
    await p.keyboard.press('Escape')
    await expect(button(p, 'More')).toBeFocused()
    await expect(button(p, 'Collapse Train settings')).toBeVisible()
  })
})
