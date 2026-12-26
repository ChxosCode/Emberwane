import { readFile } from 'node:fs/promises'
import { expect, test } from '../tools/release/browser'
import { reviewSavedSky } from '../src/scenarios/file'
import { cloudBrowser } from './fixtures/cloudWeather'
import { nameSky, rows } from './fixtures/workspaceRows'
import { openSubject } from './observationRoutes'
import { waitForSurvey } from './tools'

cloudBrowser()

test('a shared sky keeps its pinned clearing while Resume work restores the private wind edit', async ({
  page,
}) => {
  test.slow()
  const label = 'Window in the clouds'
  const ready = { timeout: 30_000 }
  const click = async (...names: string[]) => {
    for (const name of names) await page.getByRole('button', { name, exact: true }).click(ready)
  }
  const placements = async () => {
    await openSubject(page, 'Atmosphere')
    await click('Edit clouds', 'Placements')
  }
  const list = page.getByRole('group', { name: 'Saved placements' })
  const clearing = list.getByRole('button', { name: /Clearing 2/ })

  await page.goto('/')
  await click('Pause', 'Rewind 10 seconds')
  await waitForSurvey(page)
  await placements()
  await click('Add cloud', 'Place')
  await expect(list.getByRole('button', { name: /Cloud 1/ })).toContainText('Drifting')
  await click('Clear a gap')
  await page.getByRole('group', { name: 'Aim placement' }).press('ArrowRight')
  await click('Place')
  await expect(clearing).toContainText('Pinned')
  await click('Close sky controls', 'Explore', 'Save current sky')
  await nameSky(page, label)
  const saved = (await rows(page)).skies[0]!
  expect(saved.scenario.clouds).toMatchObject({
    enabled: true,
    nextId: 3,
    regions: [
      { id: 1, kind: 'cloud', drift: true },
      { id: 2, kind: 'clearing', drift: false },
    ],
  })

  await placements()
  await clearing.click()
  await page.getByRole('checkbox', { name: 'Follow wind' }).check()
  await expect(clearing).toContainText('Drifting')
  const working = async () => (await rows(page)).named[0]?.snapshot.scenario.clouds
  const [cloud, gap] = saved.scenario.clouds!.regions
  await expect.poll(working, ready).toMatchObject({
    regions: [cloud, { id: 2, shapeSeed: gap!.shapeSeed, ray: gap!.ray, drift: true }],
  })
  const privateSky = await working()

  await click(
    'Close sky controls',
    'Explore',
    'My scenarios',
    'More actions for ' + label,
    'Export saved sky',
  )
  await expect(page.getByRole('dialog')).toContainText('Your current changes are excluded')
  const download = page.waitForEvent('download')
  await click('Download file')
  const bytes = await readFile(await (await download).path(), 'utf8')
  expect(JSON.parse(bytes)).toEqual(reviewSavedSky(label, saved.scenario))

  await page.reload()
  await click('Pause', 'Explore', 'My scenarios', 'Resume Observation · ' + label)
  await expect(page.getByRole('dialog')).toHaveCount(0, ready)
  await placements()
  await expect(clearing).toContainText('Drifting')
  expect(await working()).toEqual(privateSky)
  expect((await rows(page)).skies).toEqual([saved])
})
