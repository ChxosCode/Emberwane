import { expect, test, type Page } from '../tools/release/browser'
import { nameSky, openSky, rows } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true })
const polling = { timeout: 10_000 }
const title = 'Shared sky'
const copy = 'Independent study'
const replace = 'Replace previous work'

async function review(p: Page) {
  await dialog(p, 'Explore the sky').getByRole('button', { name: 'Resolve conflict' }).click()
  await expect(dialog(p, 'Unfinished work')).toContainText(title)
  await expect(button(p, 'Resume previous work')).toBeEnabled()
}

// Both tabs open an identical definition. The first tab turns paths on. The
// second enables entry markers and must choose how to protect this variation.
async function withConflict(
  first: Page,
  journey: (other: Page, existing: Awaited<ReturnType<typeof rows>>) => Promise<void>,
) {
  await first.goto('/')
  await button(first, 'Pause').click()
  await button(first, 'Explore').click()
  await button(first, 'Save current sky').click()
  await nameSky(first, title)
  const other = await first.context().newPage()
  try {
    await other.goto('/')
    await button(other, 'Pause').click()
    await openSky(other, title)
    await first.keyboard.press('t')
    await expect
      .poll(async () => (await rows(first)).named[0]?.snapshot.scenario.presentation.paths, polling)
      .toBe(true)
    const existing = await rows(first)
    await other.keyboard.press('g')
    await expect(button(other, 'Review work')).toBeEnabled(polling)
    await button(other, 'Explore').click()
    await review(other)
    expect(await rows(first)).toEqual(existing)
    await journey(other, existing)
    expect(await other.pageErrors()).toEqual([])
  } finally {
    await other.close()
  }
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

test('Decide later keeps both versions and Save current work as a copy forks only this tab', async ({
  page,
}) => {
  await withConflict(page, async (other, existing) => {
    await other.setViewportSize({ width: 390, height: 844 })
    await button(other, 'Decide later').click()
    await expect(button(other, 'Resolve conflict')).toBeFocused()
    expect(await rows(other)).toEqual(existing)
    await review(other)
    await button(other, 'Save current work as a copy').click()
    await nameSky(other, copy)
    const both = await rows(other)
    expect(both.skies).toHaveLength(2)
    expect(both.named).toHaveLength(2)
    expect(both.skies).toContainEqual(existing.skies[0])
    expect(both.named).toContainEqual(existing.named[0])
    const variation = both.skies.find((s) => s.name === copy)!
    const work = both.named.find((c) => c.owner === variation.id)!
    expect(variation.scenario.presentation).toMatchObject({ entries: true, paths: false })
    expect(work.workspaceId).not.toBe(existing.named[0]!.workspaceId)
    expect(work.snapshot.scenario).toEqual(variation.scenario)
    await other.keyboard.press('t')
    await expect
      .poll(
        async () =>
          (await rows(other)).named.find((c) => c.owner === variation.id)?.snapshot.scenario
            .presentation.paths,
        polling,
      )
      .toBe(true)
    const edited = await rows(other)
    expect(edited.named).toContainEqual(existing.named[0])
    expect(edited.skies).toEqual(both.skies)
  })
})

test('a stale replacement warning requires a new review before it can replace the changed autosave', async ({
  page,
}) => {
  await withConflict(page, async (other, existing) => {
    await button(other, replace).click()
    const confirmation = dialog(other, replace + '?')
    await expect(confirmation).toContainText('The saved sky will stay unchanged.')
    // Change the existing work after the competing tab has reviewed it.
    await page.keyboard.press('g')
    await expect
      .poll(
        async () => (await rows(page)).named[0]?.snapshot.scenario.presentation.entries,
        polling,
      )
      .toBe(true)
    const newer = await rows(page)
    expect(newer.named[0]!.revision).not.toBe(existing.named[0]!.revision)
    await confirmation.getByRole('button', { name: replace }).click()
    await expect(confirmation.getByRole('alert')).toContainText('This work changed')
    await expect(button(other, replace)).toBeDisabled()
    await button(other, 'Retry').click()
    await expect(dialog(other, 'Unfinished work')).toContainText(title)
    expect(await rows(page)).toEqual(newer)
    await button(other, replace).click()
    await expect(confirmation).toBeVisible()
    expect(await rows(page)).toEqual(newer)
    await confirmation.getByRole('button', { name: replace }).click()
    await expect(other.getByRole('dialog')).toHaveCount(0)
    const accepted = await rows(other)
    expect(accepted.skies).toEqual(existing.skies)
    expect(accepted.named).toHaveLength(1)
    expect(accepted.named[0]!.workspaceId).not.toBe(existing.named[0]!.workspaceId)
    expect(accepted.named[0]!.snapshot.scenario.presentation).toMatchObject({
      entries: true,
      paths: false,
    })
    // The old writer can continue editing, but can no longer replace that work.
    await page.keyboard.press('g')
    await expect(button(page, 'Review work')).toBeEnabled(polling)
    expect(await rows(other)).toEqual(accepted)
  })
})

test('resuming previous work protects the competing sky and hands subsequent edits to the reviewed session', async ({
  page,
}) => {
  await withConflict(page, async (other, existing) => {
    await button(other, 'Resume previous work').click()
    const confirmation = dialog(other, 'Resume this workspace?')
    await confirmation.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog(other, 'Explore the sky')).toContainText('Unsaved changes')
    expect(await rows(other)).toEqual(existing)
    await review(other)
    await button(other, 'Resume previous work').click()
    await confirmation.getByRole('button', { name: 'Resume work' }).click()
    await expect(other.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 })
    await expect(button(other, 'Play')).toBeVisible()
    await expect(button(other, 'Review work')).toHaveCount(0)
    expect(await rows(other)).toEqual(existing)
    await other.keyboard.press('g')
    await expect
      .poll(
        async () => (await rows(other)).named[0]?.snapshot.scenario.presentation.entries,
        polling,
      )
      .toBe(true)
    const after = await rows(other)
    expect(after.named[0]!.workspaceId).toBe(existing.named[0]!.workspaceId)
    expect(after.named[0]!.snapshot.scenario.presentation.paths).toBe(true)
    expect(after.named[0]!.revision).not.toBe(existing.named[0]!.revision)
    expect(after.skies).toEqual(existing.skies)
  })
})
