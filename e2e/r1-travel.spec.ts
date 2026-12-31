import { test, expect, type Page } from '../tools/release/browser'
import { seekUtc } from './observationRoutes'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const time = (page: Page) => page.getByLabel('Simulation UTC', { exact: true })

// In Guided the permanent activity launcher is independent of the active
// shower. Check the live stream name in the Sky panel after each trip.
async function expectShower(page: Page, name: string) {
  await button(page, 'Sky').click()
  await expect(
    page.getByRole('region', { name: 'Highlights' }).getByText(name, { exact: true }),
  ).toBeVisible()
  await button(page, 'Close sky controls').click()
}

test('free travel revisits the opening, follows both seasons and saves a quiet observation', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  const at = await time(page).getAttribute('datetime')
  await button(page, 'Rewind 10 seconds').click()
  await expect(time(page)).toHaveAttribute(
    'datetime',
    new Date(Date.parse(at!) - 10000).toISOString(),
  )
  await button(page, 'Forward 10 seconds').click()
  await expect(time(page)).toHaveAttribute('datetime', at!)
  await page.getByLabel('Playback speed', { exact: true }).selectOption({ label: '60×' })
  await seekUtc(page, '2026-08-13T08:18:22.000Z')
  await expectShower(page, 'Perseids')
  await expect(button(page, 'Change time')).toContainText('03:18:22')
  await expect(button(page, 'Play')).toBeVisible()
  await expect(page.getByLabel('Playback speed', { exact: true })).toHaveValue('60')
  const heading = page.getByLabel('Azimuth', { exact: true })
  await expect(heading).toHaveText('000°')
  await seekUtc(page, '2026-04-07T05:08:13.000Z')
  await button(page, 'Sky').click()
  await expect(page.getByText('Between supported showers', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Highlights' }).getByRole('button', { name: 'Replay' }),
  ).toHaveCount(0)
  await button(page, 'Close sky controls').click()
  await button(page, 'Save observation').click()
  const save = page.getByRole('dialog', { name: 'Save observation' })
  await save.getByRole('textbox', { name: 'Observation name' }).fill('Quiet April')
  await save.getByRole('button', { name: 'Save observation' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await seekUtc(page, '2026-12-14T08:01:27.000Z')
  await expectShower(page, 'Geminids')
  await expect(heading).toHaveText('000°')
  await page.reload()
  await button(page, 'Pause').click()
  await button(page, 'More').click()
  await button(page, 'Library').click()
  await page.getByRole('button', { name: /^Preview Quiet April · Chicago/ }).click()
  await button(page, 'Open paused').click()
  await expect(time(page)).toHaveAttribute('datetime', '2026-04-07T05:08:13.000Z')
  await seekUtc(page, '2026-08-13T08:18:22.000Z')
  await expectShower(page, 'Perseids')
})

test('moving with the same instant or wall time is reversible, even inside a visit', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await seekUtc(page, '2026-12-14T08:01:27.000Z')
  const openTokyo = async () => {
    await button(page, 'Change location').click()
    await page.getByRole('dialog').getByRole('button', { name: /Tokyo/ }).first().click()
  }
  await openTokyo()
  await expect(page.getByRole('dialog')).toContainText('17:01:27')
  await button(page, 'Same local time').click()
  await expect(page.getByRole('dialog')).not.toContainText('17:01:27')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Change location')).toContainText('Chicago')
  await expect(time(page)).toHaveAttribute('datetime', '2026-12-14T08:01:27.000Z')
  await openTokyo()
  await button(page, 'Keep location').click()
  await expect(button(page, 'Change location')).toContainText('Tokyo')
  await expect(button(page, 'Change time')).toContainText('17:01:27')
  await expect(time(page)).toHaveAttribute('datetime', '2026-12-14T08:01:27.000Z')
  await button(page, 'Explore').click()
  await button(page, 'Guided examples').click()
  await button(page, 'Watch Perseids').click()
  await expect(button(page, 'Leave visit')).toBeVisible()
  await openTokyo()
  await button(page, 'Same local time').click()
  await button(page, 'Keep location').click()
  await expect(button(page, 'Change location')).toContainText('Tokyo')
  await button(page, 'Leave visit').click()
  await expect(button(page, 'Change location')).toContainText('Tokyo')
  await expect(time(page)).toHaveAttribute('datetime', '2026-12-14T08:01:27.000Z')
  await expect(button(page, 'Play')).toBeVisible()
})
