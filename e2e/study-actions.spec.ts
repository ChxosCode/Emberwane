import { expect, test, type Page } from '../tools/release/browser'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const flight = (p: Page) => p.getByLabel('Flight time', { exact: true })
async function run(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function launch(page: Page, train = false) {
  await page.goto('/')
  await run(page, 'Pause', 'Explore', train ? 'Follow a persistent train' : 'Inspect a Geminid')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
  if (!train) await expect(flight(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
}
test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

for (const hasTouch of [true, false]) {
  test.describe(hasTouch ? 'Touch' : 'Fine pointer', () => {
    test.use({ hasTouch })
    test('Train and Recovery protect the study name and return action across header layouts', async ({
      page,
    }) => {
      await launch(page, true)
      for (const train of [true, false]) {
        if (!train) {
          await run(page, 'Back to flight')
          await page.keyboard.press('o')
        }
        await expect(button(page, train ? 'Play train' : 'Play recovery')).toBeVisible()
        const back = button(page, 'Back to flight')
        const title = page.locator('#flight-title strong')
        for (const [width, height] of [
          [320, 568],
          [560, 320],
          [568, 320],
          [760, 1000],
          [768, 1024],
          [780, 900],
          [820, 1180],
          [1024, 768],
          [1180, 820],
          [1200, 800],
          [1280, 800],
        ] as const) {
          await page.setViewportSize({ width, height })
          await expect(title).toHaveText(train ? /train/i : /recovery/i)
          await expect(back).toBeInViewport({ ratio: 1 })
          await expect(back).toContainText('Back to flight')
          await expect(button(page, width < 1200 ? 'More' : 'Other exits')).toBeVisible()
          const labels = page.locator('#flight-title strong, [data-exit="flight"] > span')
          await expect
            .poll(
              () =>
                labels.evaluateAll((els) =>
                  els.map((el) => {
                    const node = el as HTMLElement
                    const rect = node.getBoundingClientRect()
                    return (
                      rect.width > 0 &&
                      rect.height > 0 &&
                      node.scrollWidth <= node.clientWidth + 1 &&
                      parseFloat(getComputedStyle(node).fontSize) > 0
                    )
                  }),
                ),
              { message: 'Header labels at ' + width },
            )
            .toEqual([true, true])
          await expect(page.locator('header .tools')).toBeInViewport({ ratio: 1 })
        }
      }
    })
  })
}

test('the return action follows the current study time only inside the flight', async ({
  page,
}) => {
  await launch(page)
  const back = button(page, 'Back to flight')
  await page.keyboard.press('o')
  await run(page, '+5s')
  await expect(back).toHaveAccessibleDescription(/previous Flight cursor/)
  await back.click()
  await expect(flight(page)).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await page.keyboard.press('o')
  await run(page, 'Before')
  await expect(back).toHaveAccessibleDescription(/previous Flight cursor/)
  await run(page, 'Flight end')
  await expect(back).toHaveAccessibleDescription(/cursor stays here/)
  await back.click()
  await expect(flight(page)).toHaveAttribute('aria-valuetext', '08:01:27.969 UTC')
})

test('camera commands leave the editor on Response, copy is cancellable and reset is per observer', async ({
  page,
}) => {
  await launch(page)
  await page.keyboard.press('o')
  await run(page, 'Observer B', 'Gaze', 'Look away', 'Response')
  const response = button(page, 'Response')
  await expect(page.getByRole('group', { name: 'Observer mode' })).toBeInViewport()
  await run(page, 'Center gaze direction', 'Target marker')
  await expect(response).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Target marker')).toHaveAttribute('aria-pressed', 'false')
  await run(page, 'Observer A', 'Copy A to B', 'Cancel', 'Observer B')
  await expect(button(page, 'Reference')).toHaveAttribute('aria-pressed', 'true')
  await run(page, 'Adaptation', 'Reset observer B')
  await expect(button(page, 'Reference')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Target marker')).toHaveAttribute('aria-pressed', 'false')
  await run(page, 'Observer A')
  await expect(button(page, 'Adaptation')).toHaveAttribute('aria-pressed', 'true')
})

test('custom wind remains distinct and an invalid draft survives a cancelled preset', async ({
  page,
}) => {
  await launch(page, true)
  await run(page, 'Wind')
  const east = page.getByLabel('East wind at 95 km', { exact: true })
  await east.fill('21')
  await east.press('Enter')
  await expect(page.getByText(/Custom · Synthetic/)).toBeVisible()
  await east.fill('101')
  const adjust = page.locator('[data-adjust-graph]')
  const age = page.getByTestId('train-age')
  await run(page, 'Visit graph')
  await expect(adjust).toHaveText(/Wind.*Custom.*Unapplied wind edit/)
  await adjust.click()
  await expect(
    page.getByRole('group', { name: 'Train wind profile' }).locator('button[aria-pressed=true]'),
  ).toHaveCount(0)
  await run(page, 'Still', 'Cancel', 'Back to editor')
  await expect(east).toHaveValue('101')
  await run(page, 'Visit graph', 'East', 'Replace wind values')
  await expect(button(page, 'East')).toHaveAttribute('aria-pressed', 'true')
  await adjust.click()
  await expect(adjust).toHaveText(/Wind.*East/)
  await run(page, 'Back to editor')
  await expect(age).toHaveText('+1:00')
  await expect(east).toHaveValue('30')
  await expect(button(page, 'East')).toHaveAttribute('aria-pressed', 'true')
})

test.describe('Compact controls', () => {
  test.use({ hasTouch: true })
  test('short and narrow studies keep a whole wind correction and focused response above playback', async ({
    page,
  }) => {
    await launch(page, true)
    const sizes = [
      [568, 320],
      [320, 440],
    ] as const
    const east = page.getByLabel('East wind at 95 km', { exact: true })
    await page.setViewportSize({ width: 568, height: 320 })
    await east.fill('101')
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await expect(east).toBeFocused()
      for (const control of [
        east,
        page.locator('.wind-row .validation-error'),
        button(page, 'Restore value'),
        button(page, 'Play train'),
        page.locator('.train-deck .ticks'),
      ]) {
        await expect(control).toBeInViewport({ ratio: 0.99 })
      }
    }
    await run(page, 'Restore value', 'Back to flight')
    await page.keyboard.press('o')
    await run(page, 'Response')
    const slider = page.getByRole('slider', { name: 'Response', exact: true })
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await slider.focus()
      for (const control of [
        slider,
        button(page, 'Observer A'),
        button(page, 'Play recovery'),
        page.locator('.eye-deck .ticks'),
      ]) {
        await expect(control).toBeInViewport({ ratio: 0.99 })
      }
    }
  })
})
