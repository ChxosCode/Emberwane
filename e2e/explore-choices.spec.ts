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
  'Watch NEOWISE',
  'Watch Hale-Bopp',
  'Watch McNaught',
  'Fictional demo',
]
const studies = [
  'Inspect a Geminid',
  'Inspect a Perseid',
  'Explore a fireball',
  'Follow a persistent train',
]
const comparisons = ['Compare landscapes', 'Inspect a split', 'Inspect grain lag']
const personal = ['Scenario', 'Aurora', 'Save current sky']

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
  const filters = ['All', 'Watch', 'Investigate', 'Compare']
  const watching = [skies[0]!, ...watch, ...skies.slice(1)]
  const all = [...watching, ...studies, ...comparisons]
  const visits = dialog.getByRole('group', { name: 'Guided examples' })
  await expect(visits.getByRole('button')).toHaveCount(all.length)
  for (const label of [custom, 'My scenarios', ...filters, ...all, ...personal]) {
    await page.keyboard.press('Tab')
    const option = choice(page, label)
    await expect(option).toBeFocused()
    if (filters.includes(label)) {
      await expect(option).toHaveAttribute('aria-pressed', String(label === 'All'))
    } else
      await expect(option).toHaveAccessibleDescription(
        label === custom
          ? /Choose a shower/
          : watching.includes(label)
            ? /^Plays/
            : all.includes(label)
              ? /^Paused/
              : /\S/,
      )
  }
  for (const [name, names] of [
    ['Watch', watching],
    ['Investigate', studies],
    ['Compare', comparisons],
    ['All', all],
  ] as const) {
    await choice(page, name).click()
    await expect(choice(page, name)).toHaveAttribute('aria-pressed', 'true')
    await expect(visits.getByRole('button')).toHaveCount(names.length)
    for (const label of names)
      await expect(visits.getByRole('button', { name: label, exact: true })).toBeVisible()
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

test('all playing examples keep the same way back to the initial paused sky', async ({ page }) => {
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
  test('setup and filters are immediately reachable, and scrolling keeps all examples and exits accessible', async ({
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
        for (const control of [
          choice(page, custom),
          choice(page, 'Watch'),
          first,
          choice(page, 'Watch Perseids'),
        ]) {
          if (await control.evaluate((el) => !!el.closest('.options')))
            await control.evaluate((el) => el.scrollIntoView({ block: 'center' }))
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
        await last.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await expect(last).toBeInViewport({ ratio: 1 })
        await expect(close).toBeInViewport({ ratio: 1 })
        if (visiting) await expect(choice(page, 'Leave example')).toBeInViewport({ ratio: 1 })
        await close.tap()
        await expect(explore(page)).toBeHidden()
      }
    }
  })
})
