import { expect, test, type Page } from '../tools/release/browser'
import { rows } from './fixtures/workspaceRows'

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const until = { timeout: 15000 }
const savedFlight = async (page: Page) =>
  (await rows(page)).unnamed[0]?.snapshot.investigation?.flight
const replay = (page: Page) => page.getByRole('slider', { name: 'Meteor replay cursor' })

async function resume(page: Page, legacy = false) {
  await page.goto('/')
  await button(page, 'Pause').click()
  if (legacy) {
    await button(page, 'More').click()
    await button(page, 'Library').click()
    const library = page.getByRole('dialog', { name: 'Library' })
    await library.getByText('Earlier studies', { exact: true }).click()
    await library.getByRole('button', { name: 'Resume Flight · Unnamed sky' }).click()
  } else {
    await button(page, 'Explore').click()
    await button(page, 'Guided examples').click()
    await button(page, 'Resume previous session').click()
  }
  await expect(page.getByRole('dialog')).toHaveCount(0, until)
  await expect(button(page, 'Play')).toBeVisible()
}

test('an existing private Flight edit reopens with the original instruments on the ordinary URL', async ({
  page,
}) => {
  await page.goto('/?research')
  await button(page, 'Pause').click()
  await button(page, 'Explore').click()
  await button(page, 'Inspect a Geminid').click()
  await expect(page.getByRole('dialog')).toHaveCount(0, until)
  await button(page, 'Edit experiment').click()
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('316')
  await mass.press('Enter')
  await expect(button(page, 'Loop experiment')).toBeEnabled(until)
  await expect.poll(async () => (await savedFlight(page))?.trial?.massMg, until).toBe(316)
  const work = await savedFlight(page)
  expect(work?.guided).toBeUndefined()
  await resume(page, true)
  await expect(mass).toHaveValue('316')
  await expect(replay(page)).toHaveCount(0)
  expect((await savedFlight(page))?.entry).toEqual(work?.entry)
})

test('a new private replay resumes Guided at the same instant without the scientific editor', async ({
  page,
}) => {
  // A temporary Watch visit must leave the previous personal session alone.
  // Start in season and choose an event from the ordinary sky instead.
  await page.clock.setFixedTime(new Date('2026-12-14T08:01:20Z'))
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Sky').click()
  await button(page, 'Meteors').click()
  // Include a deliberate adjustment in the private replay.
  await page.getByRole('slider', { name: 'Brightness', exact: true }).press('ArrowRight')
  await button(page, 'Close sky controls').click()
  await button(page, 'Meteor activity').click()
  await page.getByRole('button', { name: /Brightest this minute/ }).click()
  await expect(replay(page)).toBeVisible()
  await replay(page).press('ArrowLeft')
  const before = await replay(page).inputValue()
  await button(page, 'Path').click()
  await expect.poll(async () => (await savedFlight(page))?.paths, until).toBe(true)
  const work = await savedFlight(page)
  expect(work?.guided).toBe(true)
  await page.clock.setFixedTime(new Date('2027-04-07T05:14:10Z'))
  await resume(page)
  await expect(replay(page)).toHaveValue(before)
  await expect(button(page, 'Path')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Edit experiment')).toHaveCount(0)
  expect((await savedFlight(page))?.entry).toEqual(work?.entry)
})
