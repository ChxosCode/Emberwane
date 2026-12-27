import { expect, test } from '../tools/release/browser'
import { openTool } from './tools'

test('a complex erosion trial holds the study while gaze edits settle and reopens with the requested settings', async ({
  page,
}) => {
  test.setTimeout(60000)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const edit = async (name: string, value: string) => {
    const input = page.getByRole('spinbutton', { name, exact: true })
    await input.fill(value)
    await input.press('Enter')
  }
  await page.goto('/')
  await button('Pause').click()
  await button('Explore').click()
  await button('Inspect a Geminid').click()
  await expect(page.getByLabel('Flight time')).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
    { timeout: 15000 },
  )
  await openTool(page, 'Edit experiment')
  await edit('Air-relative speed at entry', '20')
  await expect(button('Loop experiment')).toBeEnabled()
  await button('Breakup').click()
  await page.getByLabel('Breakup mechanism').selectOption('erosion')
  await expect(page.getByLabel('Threshold (kPa)')).toHaveAccessibleDescription(/kilopascals/)
  await page.getByLabel('Breakup trigger').selectOption('time')
  await expect(page.getByLabel('Threshold (s)')).toHaveAccessibleDescription(/seconds/)
  await expect(page.getByLabel('Erosion (kg/MJ)')).toHaveAccessibleDescription(
    /kilograms per megajoule/,
  )
  await edit('Threshold (s)', '0')
  await edit('Erosion (kg/MJ)', '100')
  await edit('Release batches', '8')
  await edit('Mass bins', '16')
  await expect(button('Inspect trial emission peak')).toBeEnabled({ timeout: 15000 })
  await button('Inspect trial emission peak').click()
  await openTool(page, 'After flight')
  await button('Study recovery').click()
  await button('Gaze').click()
  const gaze = page.getByRole('slider', { name: 'Gaze azimuth' })
  await expect(gaze).toBeVisible({ timeout: 15000 })
  await button('+5s').click()
  await page.getByLabel('Recovery graph').selectOption('margin')
  const updating = page.getByText(/Updating observer A/)
  await expect(updating).toHaveCount(0, { timeout: 15000 })
  await button('Play recovery').click()
  // An input burst before the change event exercises the actual slider handler.
  // Read both sides of one animation frame inside the page to avoid timing IPC.
  const during = await gaze.evaluate(async (input: HTMLInputElement) => {
    const time = () => document.querySelector('[data-testid="recovery-age"]')!.textContent
    for (const value of ['43', '13', '17']) {
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await Promise.resolve()
    const before = time()
    const pending = document.body.innerText.includes('Previous readings shown')
    document.querySelector<HTMLButtonElement>('[aria-label="Center gaze"]')!.click()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const after = time()
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return { before, after, pending }
  })
  expect(during.pending).toBe(true)
  expect(during.after).toBe(during.before)
  await expect(updating).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByTestId('recovery-age')).not.toHaveText(during.before!)
  await button('Pause recovery').click()
  await expect(gaze).toHaveValue('17')
  const notice = page.getByTestId('recovery-notice')
  await expect(notice).toHaveAttribute('aria-live', 'polite')
  await expect(notice).toHaveText('Recovery readings updated for observer A.')
  const reticle = page.getByRole('img', { name: 'Fixed gaze direction' })
  // Centering follows the available sky beside the inspector.
  const horizontal = () =>
    reticle.evaluate((el) => {
      const bounds = el.closest<HTMLElement>('.ui-study')!
      const sky = JSON.parse(bounds.dataset.preview!)
      const center = (100 * (sky.left + sky.width / 2)) / bounds.clientWidth
      return parseFloat((el as HTMLElement).style.left) - center
    })
  await expect.poll(horizontal).toBeCloseTo(0, 1)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(horizontal).not.toBeCloseTo(0, 1)
  await button('Center gaze direction').click()
  await expect.poll(horizontal).toBeCloseTo(0, 1)
  await page.keyboard.press('ArrowRight')
  await expect.poll(horizontal).not.toBeCloseTo(0, 1)
  await page.keyboard.press('r')
  await expect.poll(horizontal).toBeCloseTo(0, 1)
  await button('Back to flight').click()
  await openTool(page, 'After flight')
  await button('Study recovery').click()
  await expect(gaze).toHaveValue('17', { timeout: 15000 })
  await expect(button('Play recovery')).toBeVisible()
  await expect(page.getByLabel('Recovery graph')).toHaveValue('margin')
  // A multi-slice observer switch must keep an open readings popover and
  // its cursor alive even while the old observer's data is unavailable.
  const readings = page.getByRole('region', { name: 'Chart readings', exact: true })
  const age = await page.getByTestId('recovery-age').innerText()
  await button('Chart readings').click()
  await expect(readings).toContainText('Observer A')
  await page.keyboard.press('b')
  await expect(button('Observer B')).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 })
  await expect(readings).toContainText('Observer B')
  await expect(readings).toContainText(age)
  await expect(readings).toContainText('Effective')
  await expect(notice).toHaveText('Recovery readings updated for observer B.')
  expect(await page.pageErrors()).toEqual([])
})
