import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const explore = (page: Page) => page.getByRole('dialog', { name: 'Explore the sky', exact: true })
const choice = (page: Page, name: string) =>
  explore(page).getByRole('button', { name, exact: true })

const watch = ['Watch Geminids', 'Watch Perseids']
const custom = 'Custom observation'
const skies = [
  'Winter’s Last Light',
  'Moonlit Geminids',
  'Explore the night sky',
  'View the Milky Way',
  'Fictional demo',
]
const studies = [
  'Inspect a Geminid',
  'Inspect a Perseid',
  'Explore a fireball',
  'Follow a persistent train',
]
const comparisons = ['Compare landscapes', 'Inspect a split', 'Inspect grain lag']
const personal = ['Scenario', 'Aurora', 'Save current sky', 'My scenarios']

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Pause').click()
})

test('the initial Explore destinations follow visual and keyboard order and explain their initial state', async ({
  page,
}) => {
  await button(page, 'Explore').click()
  const dialog = explore(page)
  await expect(dialog).toHaveAccessibleDescription(/temporary/)
  await expect(choice(page, 'Close Explore')).toBeFocused()
  const groups = [
    ['Your sky', personal],
    ['Primary choices', [...watch, custom]],
    ['Explore the sky', skies],
    ['Investigate meteors', studies],
    ['Compare', comparisons],
  ] as const
  await expect(dialog.getByRole('group')).toHaveCount(groups.length)
  for (const [name, labels] of groups) {
    const group = dialog.getByRole('group', { name, exact: true })
    await expect(group.getByRole('button')).toHaveCount(labels.length)
    for (const label of labels) {
      await page.keyboard.press('Tab')
      const option = group.getByRole('button', { name: label, exact: true })
      await expect(option).toBeFocused()
      if (personal.includes(label)) {
        await expect(option).toHaveAccessibleDescription(/\S/)
        continue
      }
      await expect(option).toHaveAccessibleDescription(
        label === custom
          ? /Choose a shower/
          : [...watch, ...skies].includes(label)
            ? /^Plays/
            : /^Paused/,
      )
    }
  }
  await expect(choice(page, 'Inspect a Geminid')).toHaveAccessibleDescription(
    /Thermal emission peak/,
  )
  await expect(choice(page, 'Inspect a Perseid')).toHaveAccessibleDescription(
    /Empirical emission peak/,
  )
  await choice(page, custom).click()
  await expect(page.getByRole('dialog', { name: 'Observation settings' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Explore')).toBeFocused()
  await expect(button(page, 'Play')).toBeVisible()
})

test('all seven playing examples keep the same way back to the initial paused sky', async ({
  page,
}) => {
  const initial = await page.getByLabel('Simulation UTC').getAttribute('datetime')
  for (const label of [...watch, ...skies]) {
    await button(page, 'Explore').click()
    await choice(page, label).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(button(page, 'Explore')).toContainText('Example')
    await expect(button(page, 'Pause')).toBeVisible()
  }
  await button(page, 'Explore').click()
  await expect(choice(page, 'Restart Fictional demo')).toHaveAttribute('aria-current', 'true')
  await expect(choice(page, 'Leave example')).toHaveAccessibleDescription(
    /Geminids.*14 Dec 2026.*Paused/,
  )
  await choice(page, 'Leave example').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', initial!)
  await expect(button(page, 'Play')).toBeVisible()
  await expect(button(page, 'Explore')).not.toContainText('Example')
})

for (const [kind, labels] of [
  ['studies', studies],
  ['comparisons', comparisons],
] as const) {
  test('the prepared ' + kind + ' open paused and preserve the original view', async ({ page }) => {
    test.setTimeout(60000)
    const initial = await page.getByLabel('Simulation UTC').getAttribute('datetime')
    for (const label of labels) {
      await button(page, 'Explore').click()
      await choice(page, label).click()
      await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
      const train = label === 'Follow a persistent train'
      await expect(button(page, train ? 'Play train' : 'Play')).toBeVisible()
      await expect(button(page, train ? 'Back to flight' : 'View example sky')).toBeVisible()
      await button(page, 'Other exits').click()
      await button(page, 'Leave example').click()
      await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', initial!)
      await expect(button(page, 'Play')).toBeVisible()
    }
  })
}

test.describe('touch and resized windows', () => {
  test.use({ hasTouch: true })
  test('watch and setup are immediately reachable, and scrolling keeps the exits accessible', async ({
    page,
  }) => {
    test.setTimeout(60000)
    const launcher = button(page, 'Explore')
    const close = choice(page, 'Close Explore')
    for (const visiting of [false, true]) {
      if (visiting) {
        await launcher.tap()
        await choice(page, 'Watch Geminids').tap()
        await button(page, 'Pause').tap()
      }
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [568, 320],
        [844, 390],
        [768, 1024],
        [1024, 768],
        [1280, 800],
        [1920, 1080],
      ] as const) {
        await page.setViewportSize({ width, height })
        await launcher.tap()
        const first = choice(page, visiting ? 'Restart Watch Geminids' : 'Watch Geminids')
        if (visiting) await expect(first).toHaveAttribute('aria-current', 'true')
        for (const control of [first, choice(page, 'Watch Perseids'), choice(page, custom)]) {
          await expect(control).toBeInViewport({ ratio: 1 })
          const reachable = await control.evaluate((el) => {
            const r = el.getBoundingClientRect()
            return (
              r.height >= 44 &&
              el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            )
          })
          expect(reachable, width + ' × ' + height).toBe(true)
        }
        const last = choice(page, 'Inspect grain lag')
        await last.scrollIntoViewIfNeeded()
        await expect(last).toBeInViewport({ ratio: 1 })
        await expect(close).toBeInViewport({ ratio: 1 })
        if (visiting) await expect(choice(page, 'Leave example')).toBeInViewport({ ratio: 1 })
        await close.tap()
        await expect(explore(page)).toBeHidden()
      }
    }
  })
})
