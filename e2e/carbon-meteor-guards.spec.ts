import { allowFault, test, expect, type Page } from '../tools/release/browser'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const card = (p: Page, name: string) =>
  p.getByRole('article', { name: new RegExp('^' + name + ' · ') })
const entry = (p: Page) => p.getByLabel('Seconds from observation start', { exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function winter(p: Page) {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Winter’s Last Light')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
  await click(p, 'Pause', 'Rewind 10 seconds', 'Scenario overview')
}
async function more(p: Page, name: string, action: string) {
  await card(p, name).getByRole('button', { name: 'More' }).click()
  await click(p, action)
}
async function parkCopy(p: Page) {
  await winter(p)
  await click(p, 'Manage')
  await more(p, 'Last light', 'Duplicate')
  await entry(p).fill('25.625')
  await p.getByRole('button', { name: /^Go to Through the veil/ }).click()
  await expect(card(p, 'Through the veil')).toBeFocused()
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

test('loading and failed meteor controls protect an opening before closing', async ({
  page: p,
}) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  await p.route(
    /\/(?:src\/components\/MeteorDialog\.vue|assets\/MeteorDialog-[\w-]+\.js)(?:\?.*)?$/,
    async (route) => {
      allowFault(p, route.request().url())
      await gate
      await route.abort()
    },
  )
  await winter(p)
  await click(p, 'Edit opening')
  await p.getByLabel('Seconds from start', { exact: true }).fill('10')
  await click(p, 'Go to Meteors')
  try {
    await expect(p.getByText('Loading meteor controls…')).toBeVisible()
    await click(p, 'Cancel', 'Keep editing')
  } finally {
    release()
  }
  await expect(p.getByText(/The meteor controls could not load/)).toBeVisible()
  await click(p, 'Cancel')
  await expect(button(p, 'Keep editing')).toBeFocused()
  await click(p, 'Discard edit')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

test('standalone removal protects a parked opening on Cancel, Escape and commit', async ({
  page: p,
}) => {
  await winter(p)
  await click(p, 'Edit opening')
  await p.getByLabel('Seconds from start', { exact: true }).fill('10')
  await click(p, 'Go to Scenario')
  await card(p, 'Last light').getByText('Details and actions', { exact: true }).click()
  await click(p, 'Remove')
  await expect(button(p, 'Cancel')).toBeFocused()
  await click(p, 'Cancel', 'Keep editing')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Keep editing')).toBeFocused()
  await click(p, 'Keep editing', 'Remove meteor', 'Keep editing')
  await expect(button(p, 'Remove meteor')).toBeVisible()
  await click(p, 'Remove meteor', 'Discard edit')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await click(p, 'Explore', 'Authored meteors')
  await expect(p.getByRole('article')).toHaveCount(2)
})

test('a label-only change keeps a parked copy and a cancelled undo leaves its timing intact', async ({
  page: p,
}) => {
  await parkCopy(p)
  await more(p, 'Last light', 'Rename')
  const field = p.getByRole('textbox', { name: 'Meteor name' })
  await field.fill('New light')
  await field.press('Enter')
  await expect(card(p, 'New light')).toBeFocused()
  await click(p, 'Undo meteor change', 'Undo change', 'Keep editing', 'Cancel')
  await more(p, 'New light', 'Duplicate')
  await expect(entry(p)).toHaveValue('25.625')
  await click(p, 'Cancel', 'Close meteor dialog')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

test('changing another meteor keeps the copy, replacing its source requires a decision', async ({
  page: p,
}) => {
  await parkCopy(p)
  for (const name of ['Through the veil', 'Last light']) {
    await card(p, name).getByRole('button', { name: 'Edit timing and location' }).click()
    await click(p, '+1 s', 'Apply changes')
    if (name === 'Through the veil') await expect(card(p, name)).toBeFocused()
  }
  await expect(button(p, 'Keep editing')).toBeFocused()
  await click(p, 'Keep editing')
  await expect(entry(p)).toHaveValue('18.800')
  await click(p, 'Cancel')
  await more(p, 'Last light', 'Duplicate')
  await expect(entry(p)).toHaveValue('25.625')
  await p.getByRole('button', { name: /^Go to Through the veil/ }).click()
  await card(p, 'Last light').getByRole('button', { name: 'Edit timing and location' }).click()
  await click(p, '+1 s', 'Apply changes', 'Discard edit')
  await expect(card(p, 'Last light')).toContainText('08:01:38.800')
  await more(p, 'Last light', 'Duplicate')
  await expect(entry(p)).toHaveValue('23.800')
})
