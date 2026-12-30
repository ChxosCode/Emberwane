import { expect, test, type Page } from '../tools/release/browser'
import { rows } from './fixtures/workspaceRows'

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const until = { timeout: 15000 }
const savedFlight = async (page: Page) =>
  (await rows(page)).unnamed[0]?.snapshot.investigation?.flight
const replay = (page: Page) => page.getByRole('slider', { name: 'Meteor replay cursor' })

async function resume(page: Page) {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Explore').click()
  await page
    .getByRole('button', { name: /^Resume work · (Flight|Meteor replay|Replay) · Unnamed sky$/ })
    .click()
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
  await resume(page)
  await expect(mass).toHaveValue('316')
  await expect(replay(page)).toHaveCount(0)
  expect((await savedFlight(page))?.entry).toEqual(work?.entry)
})

test('a new private replay resumes Guided at the same instant without the scientific editor', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Pause').click()
  await button(page, 'Sky').click()
  await button(page, 'Meteors').click()
  // An actual edit starts the checkpoint. Passive viewing alone does not.
  await page.getByRole('slider', { name: 'Brightness', exact: true }).press('ArrowRight')
  await button(page, 'Back to Highlights').click()
  await button(page, 'Replay').click()
  await expect(replay(page)).toHaveAttribute('max', '300')
  await replay(page).press('ArrowLeft')
  const before = await replay(page).inputValue()
  await button(page, 'Path').click()
  await expect.poll(async () => (await savedFlight(page))?.paths, until).toBe(true)
  const work = await savedFlight(page)
  expect(work?.guided).toBe(true)
  await resume(page)
  await expect(replay(page)).toHaveValue(before)
  await expect(button(page, 'Path')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Edit experiment')).toHaveCount(0)
  expect((await savedFlight(page))?.entry).toEqual(work?.entry)
})
