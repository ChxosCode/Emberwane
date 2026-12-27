import { expect, test, type Page, type Locator } from '../tools/release/browser'
import { flightPreview, openTool, showModels } from './tools'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function click(page: Page, ...labels: string[]) {
  for (const label of labels) await button(page, label).click()
}
async function enter(page: Page, example = 'Inspect a Geminid') {
  await page.goto('/')
  await click(page, 'Pause', 'Explore', example)
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
}
const box = async (el: Locator) => (await el.boundingBox())!
async function hit(el: Locator) {
  await expect(el).toBeInViewport({ ratio: 1 })
  expect(
    await el.evaluate((node) => {
      const { left, top, width, height } = node.getBoundingClientRect()
      return node.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    }),
  ).toBe(true)
}
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('editor resize, rotation and keyboard collapse keep the same draft and projected head', async ({
  page: p,
}) => {
  await enter(p)
  const time = p.getByLabel('Flight time')
  const initial = await time.getAttribute('aria-valuetext')
  await openTool(p, 'Edit experiment')
  const panel = p.getByRole('region', { name: 'Experiment', exact: true })
  const mass = p.getByLabel('Mass', { exact: true })
  await expect(panel).toBeFocused()
  const grip = button(p, 'Collapse Experiment')
  const play = button(p, 'Play')
  const head = p.locator('.head-ring')
  const baseline = (await box(panel)).height
  const summary = p.getByRole('region', { name: 'Flyout summary' })
  await hit(summary)
  expect(baseline + (await box(summary)).height).toBeGreaterThan(300)
  expect(baseline).toBeLessThan(445)
  await mass.fill('0.009')
  await expect(mass).toHaveAttribute('aria-invalid', 'true')
  await button(p, 'Expand editor').press('Enter')
  // The live graph occupies its own row even while the sheet expands.
  await expect.poll(async () => (await box(panel)).height).toBeGreaterThan(baseline + 90)
  await hit(time)
  await grip.press('Space')
  await expect(time).toBeVisible()
  await expect(time).toHaveAttribute('aria-valuetext', initial!)
  await expect(mass).toBeHidden()
  await button(p, 'Reopen Experiment').press('Enter')
  await expect(mass).toHaveValue('0.009')
  await expect(button(p, 'Use half-height editor')).toBeVisible()
  await click(p, 'Use half-height editor')
  await mass.focus()
  for (const [width, height] of [
    [844, 390],
    [568, 320],
    [320, 568],
    [390, 844],
  ] as const) {
    await p.setViewportSize({ width, height })
    await expect(mass).toBeFocused()
    await expect(mass).toHaveAttribute('aria-invalid', 'true')
    await expect(mass).toHaveValue('0.009')
    await hit(grip)
    await hit(play)
    const bar = await box(play)
    expect(bar.height).toBeGreaterThanOrEqual(44)
    await expect
      .poll(async () => {
        const frame = await box(head),
          center = await flightPreview(p)
        return Math.max(
          Math.abs(frame.x + frame.width / 2 - center.x),
          Math.abs(frame.y + frame.height / 2 - center.y),
        )
      })
      .toBeLessThan(6)
  }
  await mass.press('Escape')
  await expect(mass).toHaveValue('110.7338')
  await mass.fill('254')
  await click(p, 'Expand editor', 'Collapse Experiment', 'Reopen Experiment')
  await expect(mass).toHaveValue('254')
  await expect(panel.locator('.experiment-status')).toContainText('Unapplied edits')
  await mass.press('Escape')
  await click(p, 'Close panel')
  await expect(button(p, 'Tools')).toBeFocused()
  await expect(time).toHaveAttribute('aria-valuetext', initial!)
  await showModels(p)
  await expect(button(p, 'Experiment')).toHaveCount(0)
})
test('touch grip snaps without scrubbing and persists size for each workspace', async ({
  page: p,
}) => {
  await enter(p)
  await openTool(p, 'Overview')
  const touch = await p.context().newCDPSession(p)
  async function drag(delta: number) {
    const r = await box(button(p, 'Collapse Overview'))
    const point = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ ...point, y: point.y + delta }],
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await drag(-90)
  await expect(button(p, 'Use half-height editor')).toBeVisible()
  await drag(90)
  await expect(button(p, 'Expand editor')).toBeVisible()
  await drag(90)
  await expect(button(p, 'Reopen Overview')).toBeVisible()
  await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await click(p, 'Reopen Overview', 'Expand editor', 'Close panel')
  await openTool(p, 'After flight')
  await expect(button(p, 'Use half-height editor')).toBeVisible()
  await click(p, 'Study recovery')
  await expect(button(p, 'Expand editor')).toBeVisible()
  await click(p, 'Target', 'HIP 104756', 'Observer B', 'Collapse Observer settings')
  await hit(button(p, 'Observer B settings'))
  await click(p, 'Observer B settings')
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'HIP 104756')).toHaveAttribute('aria-pressed', 'true')
})
test('the Train rail shows both signed wind inputs and preserves its model context', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 844, height: 390 })
  await enter(p, 'Follow a persistent train')
  const header = p.locator('#flight-title')
  await expect(header).toContainText('Geminid · Thermal')
  const panel = p.getByRole('region', { name: 'Atmospheric experiment' })
  await expect(panel).toContainText('Synthetic · m/s')
  await expect(panel).toContainText('relative light at the source')
  await expect(panel).toContainText('Received light includes distance')
  await expect(panel).toContainText('After reloading, use Resume work')
  for (const [direction, value] of [
    ['East', '-15'],
    ['North', '12'],
  ] as const) {
    const input = p.getByLabel(direction + ' wind at 95 km')
    await expect(input).toHaveValue(value)
    await input.focus()
    await hit(input)
    expect((await box(input)).height).toBeGreaterThanOrEqual(40)
  }
  await hit(button(p, 'Play train'))
  await hit(button(p, 'Collapse Train settings'))
  await click(p, 'Observing conditions')
  await expect(header).toContainText('Thermal')
  await expect(button(p, 'Reset conditions')).toBeVisible()
  await click(p, 'Close train panel')
  await expect(header).toContainText('Geminid · Thermal')
  await expect(button(p, 'Wind')).toHaveAttribute('aria-pressed', 'true')
})
test('the compact observer switch is independent of the grip and leaves all gaze actions visible', async ({
  page: p,
}) => {
  await enter(p)
  await openTool(p, 'After flight')
  await click(p, 'Study recovery', 'More', '+5s', 'Gaze')
  const header = p.locator('.observer-panel .scientific-summary')
  const pair = header.getByRole('group', { name: 'Observer comparison' })
  await expect(pair).toBeVisible()
  await expect(p.getByRole('group', { name: 'Observer response' })).toBeVisible()
  await expect(button(p, 'Gaze')).toHaveAttribute('aria-pressed', 'true')
  for (const name of [
    'Observer A',
    'Observer B',
    'Face meteor',
    'Look away',
    'Use camera direction',
    'Center gaze',
  ]) {
    await hit(button(p, name))
  }
  await button(p, 'Observer B').tap()
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Collapse Observer settings')).toHaveAttribute('aria-expanded', 'true')
  await expect(button(p, 'Reference')).toHaveAttribute('aria-pressed', 'true')
  await button(p, 'Observer B').focus()
  for (const [width, height] of [
    [768, 1024],
    [320, 568],
    [390, 844],
  ] as const) {
    await p.setViewportSize({ width, height })
    await expect(pair).toHaveCount(1)
    await expect(button(p, 'Observer B')).toBeFocused()
    await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
    await hit(button(p, 'Gaze'))
  }
  await click(p, 'Target', 'HIP 104756', 'Collapse Observer settings')
  await expect(pair).toHaveCount(1)
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'Observer B settings')).toHaveAccessibleDescription('Observer B')
  await click(p, 'Observer B settings', 'Observing conditions')
  await expect(pair).toHaveCount(1)
  await click(p, 'Close observer panel')
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(p, 'HIP 104756')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('recovery-age')).toHaveText('+5.000 s')
})
test('train and conditions editors leave playback reachable on short and magnified displays', async ({
  page: p,
}) => {
  await enter(p, 'Follow a persistent train')
  await click(p, 'Data')
  const time = p.getByLabel('Time after flight', { exact: true })
  const value = await time.inputValue()
  for (const [width, height] of [
    [560, 320],
    [559, 320],
    [844, 390],
    [640, 400],
    [430, 932],
    [320, 568],
    [768, 1024],
    [1024, 768],
  ] as const) {
    await p.setViewportSize({ width, height })
    await expect(button(p, 'Data')).toHaveAttribute('aria-pressed', 'true')
    await expect(time).toHaveValue(value)
    await hit(button(p, 'Play train'))
    await hit(button(p, 'Back to flight'))
    await hit(button(p, 'Collapse Train settings'))
    if (width <= 760 || height <= 600) {
      await click(p, 'Collapse Train settings')
      await hit(button(p, 'Train settings'))
      await expect(time).toBeVisible()
      await click(p, 'Train settings')
    }
  }
  await p.setViewportSize({ width: 844, height: 390 })
  await click(p, 'Observing conditions')
  await hit(button(p, 'Close train panel'))
  await click(p, 'Close train panel')
  await expect(button(p, 'Data')).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'Collapse Train settings', 'More', '+5m')
  await expect(time).toHaveValue('300000')
})

test('200% page magnification keeps the camera, clock and scientific controls independent', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 800 })
  await enter(p)
  const time = p.getByLabel('Flight time')
  const value = await time.getAttribute('aria-valuetext')
  const graph = await time.getAttribute('max')
  const scale = await p.context().newCDPSession(p)
  await scale.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
  await expect.poll(() => p.evaluate(() => window.visualViewport?.scale)).toBeCloseTo(2)
  await expect(time).toHaveAttribute('aria-valuetext', value!)
  await expect(time).toHaveAttribute('max', graph!)
  expect(
    await p.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset').trim(),
    ),
  ).not.toMatch(/^[1-9]/)
  await scale.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
  // Desktop zoom reflows the same display at half its CSS dimensions.
  await p.setViewportSize({ width: 640, height: 400 })
  await expect(button(p, 'Tools')).toBeVisible()
  await openTool(p, 'Appearance')
  await hit(button(p, 'Collapse Appearance'))
  await hit(button(p, 'Play'))
  await click(p, 'Close panel')
  await expect(time).toHaveAttribute('aria-valuetext', value!)
  await expect(time).toHaveAttribute('max', graph!)
})
