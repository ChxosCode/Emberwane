import { test, expect, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
test('the packaged Library keeps a guided snapshot independent of the fresh sky', async ({
  page,
}) => {
  test.slow()
  await page.goto('/')
  await button(page, 'Pause').click()
  const time = page.getByLabel('Simulation UTC', { exact: true })
  const current = await time.getAttribute('datetime')
  await button(page, 'Explore').click()
  await button(page, 'Guided examples').click()
  await button(page, 'Watch Geminids').click()
  await expect(button(page, 'Leave visit')).toBeVisible()
  await button(page, 'Pause').click()
  const saved = await time.getAttribute('datetime')
  await button(page, 'Save observation').click()
  const form = page.getByRole('dialog', { name: 'Save observation' })
  await form.getByRole('textbox').fill('Geminids in Chicago')
  await form.getByRole('button', { name: 'Save observation', exact: true }).click()
  await expect(form).toHaveCount(0)
  await button(page, 'Leave visit').click()
  await expect(time).toHaveAttribute('datetime', current!)
  await button(page, 'More').click()
  await button(page, 'Library').click()
  const gallery = page.getByRole('dialog', { name: 'Library' })
  await expect(gallery.locator('.photo-main img')).toHaveCount(1, { timeout: 30000 })
  await gallery.getByRole('button', { name: /Preview Geminids in Chicago/ }).click()
  await expect(button(page, 'Open paused')).toBeEnabled({ timeout: 20000 })
  await scanAccessibility(page, 'Packaged saved observation preview')
  await button(page, 'Open paused').click()
  await expect(time).toHaveAttribute('datetime', saved!, { timeout: 20000 })
  await expect(button(page, 'Play')).toBeVisible()
})

test('the photographic strip survives reload, viewport changes and rapid selection across sites', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/')
  await button(page, 'Pause').click()
  const anchor = await page.getByLabel('Simulation UTC').getAttribute('datetime')
  for (const [example, name] of [
    ['Watch NEOWISE', 'NEOWISE'],
    ['View the Milky Way', 'The Milky Way'],
    ['Watch Hale-Bopp', 'Hale-Bopp at dusk'],
    ['Winter’s Last Light', 'Valley aurora'],
  ] as const) {
    await button(page, 'Explore').click()
    await button(page, 'Guided examples').click()
    await button(page, example).click()
    await expect(button(page, 'Leave visit')).toBeVisible({ timeout: 20000 })
    await button(page, 'Pause').click()
    await button(page, 'Save observation').click()
    const save = page.getByRole('dialog', { name: 'Save observation' })
    await save.getByRole('textbox').fill(name)
    if (name === 'Hale-Bopp at dusk')
      await save.getByRole('switch', { name: 'Play on open' }).click()
    await save.getByRole('button', { name: 'Save observation', exact: true }).click()
    await expect(save).toHaveCount(0)
    await button(page, 'Leave visit').click()
    await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', anchor!)
  }
  await page.reload()
  await button(page, 'Pause').click()
  const start = await page.getByLabel('Simulation UTC').getAttribute('datetime')
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'More').click()
  await button(page, 'Library').click()
  const gallery = page.getByRole('dialog', { name: 'Library' })
  await expect(gallery.locator('.photo-main img')).toHaveCount(4, { timeout: 30000 })
  const pictures = await gallery
    .locator('.photo-main img')
    .evaluateAll((images) => images.map((img) => (img as HTMLImageElement).src))
  expect(new Set(pictures).size).toBe(4)
  await expect(gallery.getByRole('button', { name: 'Resume previous session' })).toHaveCount(0)
  const shot = async (name: string) => {
    if (process.env.EMBERWANE_R3_EVIDENCE)
      await page.screenshot({ path: test.info().outputPath(name + '.png'), animations: 'disabled' })
  }
  await shot('library')
  await gallery.getByRole('button', { name: /Preview Valley aurora/ }).click()
  await expect(button(page, 'Open paused')).toBeEnabled({ timeout: 20000 })
  await button(page, 'Browse').click()
  const strip = page.getByRole('navigation', { name: 'Saved skies' })
  await expect(strip).toContainText('Kelso Dunes')
  await shot('aurora')
  await strip.getByRole('button', { name: /Preview The Milky Way/ }).click()
  await strip.getByRole('button', { name: /Preview NEOWISE/ }).click()
  await strip.getByRole('button', { name: /Preview Hale-Bopp/ }).click()
  await expect(button(page, 'Open & play')).toBeEnabled({ timeout: 20000 })
  await expect(strip.getByRole('button', { name: /Preview Hale-Bopp/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await shot('comet')
  await page.setViewportSize({ width: 1360, height: 800 })
  await button(page, 'Previous saved sky').click()
  await expect(button(page, 'Open paused')).toBeEnabled({ timeout: 20000 })
  await shot('desktop-dock')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Browse')).toBeVisible()
  await page.keyboard.press('Escape')
  await button(page, 'Close library').click()
  expect(await page.getByLabel('Simulation UTC').getAttribute('datetime')).toBe(start)
})
