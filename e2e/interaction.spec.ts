import { openTool } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true })

async function open(page: Page) {
  const run = async (...names: string[]) => {
    for (const name of names) await button(page, name).click()
  }
  await page.goto('/')
  await run('Pause', 'Observation settings')
  await field(page, 'Start time (UTC)').fill('08:01:26')
  await field(page, 'Show Geminid flights').check()
  await field(page, 'Sky model').selectOption('thermal')
  await run('Restart observation')
  const panel = button(page, 'Geminids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await run('Geminids activity')
  await run('Inspect flight', 'Jump to thermal emission peak')
  return run
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('the previous edited meteor is restorable from Flight and from the map', async ({ page }) => {
  const run = await open(page)
  await run('Illumination', 'Try 1 kg fireball')
  await expect(page.getByTestId('flash-mag')).toHaveText('−9.48')
  const cursor = await field(page, 'Flight time').inputValue()
  await run('Study recovery', 'Observer B', 'Stars', 'HIP 760', '+5s', 'Back to flight')
  await run('Emission', 'Composition', 'Na 4×', 'Close panel', 'Next entry', 'Edit experiment')
  await expect(button(page, 'Experiment')).toHaveCount(0)
  await run('Restore last experiment')
  await expect(button(page, 'Experiment')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Flight time')).toHaveValue(cursor)
  await expect(button(page, 'Play')).toBeVisible()
  await run('Emission', 'Composition')
  await expect(button(page, 'Na 4×')).toHaveAttribute('aria-pressed', 'true')
  await run('Illumination')
  await expect(page.getByTestId('flash-mag')).toHaveText('−9.48')
  await run('Study recovery')
  for (const name of ['Observer B', 'HIP 760', '+5s']) {
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  await run('Other exits', 'Back to observation', 'Restore last experiment')
  await expect(button(page, 'Experiment')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Flight time')).toHaveValue(cursor)
  await run('Edit experiment')
  await expect(field(page, 'Mass')).toHaveValue('1000000')
  await run('Reset entire experiment', 'Reset experiment', 'Back to observation')
  await expect(button(page, 'Restore last experiment')).toHaveCount(0)
})

test('a failed replacement cannot be selected or replayed as the new trial', async ({ page }) => {
  // Simulate one worker reply failing after the first successful calculation.
  await page.addInitScript(() => {
    let failures = 2
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const job = args[0]
        if (job?.experiment?.massMg === 321 && failures-- > 0) {
          setTimeout(
            () =>
              worker.dispatchEvent(
                new MessageEvent('message', {
                  data: { serial: job.serial, error: 'Injected calculation failure' },
                }),
              ),
            30,
          )
          return
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  const run = await open(page)
  await run('Compare', 'Edit experiment')
  const mass = field(page, 'Mass')
  const edit = async (v: string) => {
    await mass.fill(v)
    await mass.press('Enter')
  }
  await edit('100')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await edit('321')
  await expect(button(page, 'Retry')).toBeVisible()
  await expect(button(page, 'Loop experiment')).toBeDisabled()
  await expect(button(page, 'Jump to experiment emission peak')).toBeDisabled()
  await expect(page.locator('g[data-curve]')).toHaveCount(3)
  await run('Restore previous settings')
  await expect(mass).toHaveValue('100')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await edit('321')
  await run('Retry')
  await expect(button(page, 'Loop experiment')).toBeEnabled()
  await expect(mass).toHaveValue('321')
  await expect(page.locator('g[data-curve]')).toHaveCount(4)
  await run('Back to observation')
  await expect(button(page, 'Restore last experiment')).toBeVisible()
  await field(page, 'Minimum entry mass').selectOption('100')
  await run('Discard saved experiment')
  await expect(button(page, 'Restore last experiment')).toHaveCount(0)
})

test('browsing tabs and element charts cannot switch the light source', async ({ page }) => {
  const run = await open(page)
  const graph = field(page, 'Graph quantity')
  const time = await field(page, 'Flight time').inputValue()
  await graph.selectOption('velocity')
  await run('Emission', 'Composition', 'Evolution', 'Spectrum')
  await expect(graph).toHaveValue('velocity')
  await expect(field(page, 'Emission source')).toHaveValue('profile')
  await expect(button(page, 'Classic')).toHaveAttribute('aria-pressed', 'true')
  await graph.selectOption('fraction')
  await run('Classical', 'Thermal')
  await expect(button(page, 'Classic')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Emission source')).toHaveValue('profile')
  await run('Composition', 'Na 4×', 'Spectrum')
  await expect(field(page, 'Emission source')).toHaveValue('material')
  await expect(button(page, 'Spectral')).toHaveAttribute('aria-pressed', 'true')
  await expect(graph).toHaveValue('fraction')
  await expect(field(page, 'Flight time')).toHaveValue(time)
})

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
]) {
  test('drawer focus and visible stepping at ' + viewport.width + ' px', async ({ page }) => {
    await page.setViewportSize(viewport)
    const run = await open(page)
    const step = field(page, 'Step size')
    const time = field(page, 'Flight time')
    const start = Number(await time.inputValue())
    const compact = viewport.width < 1000
    if (compact) await run('More')
    await step.press('Home')
    await step.selectOption('100')
    await expect(step).toBeFocused()
    if (compact) await page.keyboard.press('Escape')
    else await step.press('Shift+Tab')
    await page.keyboard.press('l')
    await expect.poll(async () => Number(await time.inputValue())).toBeCloseTo(start + 100, 2)
    const toggle = button(page, 'Enhanced')
    await run('Enhanced')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await openTool(page, 'Edit experiment')
    await expect(page.getByRole('region', { name: 'Experiment', exact: true })).toBeFocused()
    const compare = button(page, 'Compare')
    if (compact) {
      await expect(compare).toBeHidden()
      await expect(button(page, 'Forward 100 milliseconds')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Experiment', exact: true })).toBeFocused()
    } else {
      await compare.focus()
      await expect(compare).toBeFocused()
    }
    await page.keyboard.press('Escape')
    if (compact) {
      await expect(button(page, 'Reopen Experiment')).toBeVisible()
      await page.keyboard.press('Escape')
    }
    await expect(button(page, viewport.width < 1180 ? 'Tools' : 'Edit experiment')).toBeFocused()
    await openTool(page, 'Appearance')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await run('Enhanced')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })
}
