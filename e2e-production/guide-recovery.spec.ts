import { expect, test } from '../tools/release/browser'
import { checkGuideRecovery } from '../tools/release/guideRecovery'

test('a missing guide, a stale HTML response and a fresh tab preserve an edited flight', async ({
  page,
}) => {
  test.setTimeout(60000)
  await checkGuideRecovery(page)
})

test('switching sections cancels a slow guide and prevents a delayed download', async ({
  page,
}) => {
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('./')
  await click('Pause')
  await click('Help')
  const downloads: string[] = []
  page.on('download', (download) => downloads.push(download.suggestedFilename()))
  let release!: () => void
  const blocked = new Promise<void>((resolve) => {
    release = resolve
  })
  const asset = /\/assets\/observation-[\w-]+\.md$/
  await page.route(asset, async (route) => {
    await blocked
    await route.continue()
  })
  const aborted = page.waitForEvent('requestfailed', { predicate: (r) => asset.test(r.url()) })
  try {
    await click('Download Observation guide (.md)')
    await expect(page.getByRole('dialog', { name: 'Help' }).getByRole('status')).toContainText(
      'Preparing',
    )
    await click('Keyboard shortcuts')
    await aborted
  } finally {
    release()
  }
  await click('Using this view')
  await expect(page.getByRole('button', { name: 'Retry download' })).toHaveCount(0)
  expect(downloads).toEqual([])
  await click('Close help')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})
