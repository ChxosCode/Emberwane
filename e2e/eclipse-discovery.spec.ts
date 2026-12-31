import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { cloudBrowser } from './fixtures/cloudWeather'
import { waitForSurvey } from './tools'
import { guideScenario } from './fixtures/guideScenario'
import { reviewSavedSky } from '../src/scenarios/file'
import { createScenario } from '../src/scenarios'
import { rows } from './fixtures/workspaceRows'

cloudBrowser()
test.setTimeout(60000)
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
const guide = (p: Page) => p.getByRole('dialog', { name: 'Explore the sky' })
const clock = (p: Page) => p.getByRole('region', { name: 'Eclipse clock' })
const utc = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
const ready = { timeout: 20000 }
async function start(p: Page) {
  await p.clock.setFixedTime(new Date('2026-01-10T03:00:00Z'))
  await p.goto('/')
  await button(p, 'Pause').click()
  await waitForSurvey(p)
  await p.clock.setFixedTime(new Date('2026-01-10T03:00:01Z'))
  return (await utc(p).getAttribute('datetime'))!
}
async function catalog(p: Page) {
  await button(p, 'Explore').click()
  await button(p, 'Lunar eclipses').click()
  await expect(button(p, 'By year')).toBeVisible(ready)
}

test('separates next and recommended, reaches both ends of the catalog, and releases the preview', async ({
  page: p,
}) => {
  const home = await start(p)
  await catalog(p)
  await expect(button(p, /Preview Total lunar eclipse · Chicago · 3 Mar 2026/)).toContainText(
    'Next visible here',
    ready,
  )
  await expect(button(p, /Preview Partial lunar eclipse · Chicago · 27 Aug 2026/)).toContainText(
    'Recommended',
  )
  await scanAccessibility(p, 'Lunar eclipse collection')
  await button(p, 'By year').click()
  const year = p.getByLabel('Eclipse year')
  await year.selectOption('1900')
  await expect(button(p, 'Previous year')).toBeDisabled()
  await expect(guide(p)).toContainText('1900', ready)
  await year.selectOption('2100')
  await expect(button(p, 'Next year')).toBeDisabled()
  await expect(button(p, /^Preview .*2100/).first()).toBeVisible(ready)
  await year.selectOption('2025')
  await button(p, /Preview Total lunar eclipse · Chicago · 7 Sep 2025/).click(ready)
  await expect(guide(p)).toContainText('below the horizon here', ready)
  await expect(button(p, 'Watch eclipse')).toHaveCount(0)
  await button(p, 'Other locations').click()
  await expect(button(p, /^Same instant in/).first()).toBeVisible(ready)
  await button(p, /^Same instant in/)
    .first()
    .click()
  await expect(guide(p)).toContainText('Preview ·', ready)
  await button(p, 'Close Explore').click()
  await expect(utc(p)).toHaveAttribute('datetime', home)
  await expect(button(p, 'Play')).toBeVisible()
})

test('Find reaches a historical date, local visibility wins over global peak and a stage survives Visit', async ({
  page: p,
}) => {
  const home = await start(p)
  await button(p, 'Find').click()
  await p.getByRole('searchbox', { name: 'Search sky' }).fill('blood moon March 2026 New York')
  await button(p, /Preview Total lunar eclipse · New York/).click(ready)
  await expect(guide(p)).toContainText('Moonset in 13 min', ready)
  await expect(guide(p)).toContainText('Preview · New York', ready)
  await scanAccessibility(p, 'Eclipse live preview')
  await button(p, 'Moon close-up').click()
  await button(p, 'Viewing details').click()
  await button(p, /^Greatest eclipse/).click()
  await expect(guide(p)).toContainText('06:33:46')
  await expect(guide(p)).toContainText(/below horizon/i)
  await expect(button(p, 'Moon close-up')).toBeDisabled()
  await button(p, /^Preview Best here/).click()
  await expect(guide(p)).toContainText('06:11:07')
  await expect(button(p, 'Restore wide preview')).toBeVisible()
  await button(p, 'Other locations').click()
  await button(p, /^Same instant in Tokyo/).click(ready)
  await expect(guide(p)).toContainText('Preview · Tokyo', ready)
  await expect(button(p, 'Restore wide preview')).toBeVisible()
  await expect(guide(p)).toContainText('20:11:07')
  await button(p, 'Back to guide').click()
  await button(p, 'Back to guide').click()
  await expect(guide(p)).toContainText('Preview · New York', ready)
  await expect(button(p, 'Restore wide preview')).toBeVisible()
  await button(p, 'Visit').click()
  await expect(clock(p)).toBeVisible(ready)
  await button(p, 'Pause').click()
  await expect(utc(p)).toHaveAttribute('datetime', /^2026-03-03T11:11:/)
  await expect(button(p, 'Return to wide view')).toBeVisible()
  await button(p, 'Expand clock').click()
  await expect(clock(p)).toContainText('Visible totality · 19 min 34 s')
  await scanAccessibility(p, 'Expanded Eclipse Clock')
  await button(p, 'Leave visit').click()
  await expect(utc(p)).toHaveAttribute('datetime', home)
})

test('guided example previews the prairie, supports precise playback and saves 1× independently', async ({
  page: p,
}) => {
  const home = await start(p)
  await button(p, 'Explore').click()
  await button(p, 'Guided examples').click()
  await button(p, 'Total lunar eclipse in Chicago').click()
  await expect(guide(p)).toContainText('Preview · Chicago', ready)
  await button(p, 'Watch eclipse').click()
  await expect(clock(p)).toBeVisible(ready)
  await button(p, 'Photos').click()
  await button(p, /^Jump to Peak/).click()
  await expect(utc(p)).toHaveAttribute('datetime', '2025-03-14T06:58:48.000Z')
  await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('600')
  await button(p, 'Save observation').click()
  const dialog = p.getByRole('dialog', { name: 'Save observation' })
  await dialog.getByRole('textbox').fill('Totality')
  await dialog.getByRole('button', { name: 'Save observation', exact: true }).click()
  await expect(dialog).toHaveCount(0, ready)
  const sky = (await rows(p)).skies[0]!.scenario
  expect(sky.sky.landscapeId).toBe('open-prairie')
  expect(sky.opening.rate).toBe(1)
  expect(sky.opening.time).toEqual({ kind: 'absolute', utcMs: Date.parse('2025-03-14T06:58:48Z') })
  await button(p, 'Leave visit').click()
  await expect(utc(p)).toHaveAttribute('datetime', home)
})

test('a temporary eclipse visit from an earlier sky keeps its settings and requires explicit Moonlight repair', async ({
  page: p,
}) => {
  await start(p)
  const { sky, presentation, opening } = guideScenario()
  const original = createScenario({
    sky: { ...sky, conditions: { ...sky.conditions, moonlight: false } },
    presentation,
    opening,
  })
  if (!original.ok) throw Error('Bad test scenario')
  await button(p, 'More').click()
  await button(p, 'Library').click()
  await p
    .getByRole('dialog', { name: 'Library' })
    .locator('input[type=file]')
    .setInputFiles({
      name: 'archive.emberwane.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(reviewSavedSky('Archive', original.scenario))),
    })
  await button(p, 'Open sky').click()
  await expect(p.getByRole('dialog')).toHaveCount(0, ready)
  const before = await utc(p).getAttribute('datetime')
  await catalog(p)
  await button(p, 'By year').click()
  await p.getByLabel('Eclipse year').selectOption('2025')
  await button(p, /^Preview Total lunar eclipse · Chicago · 14 Mar 2025/).click(ready)
  await expect(guide(p)).toContainText('temporary visit uses eclipse lighting')
  await button(p, 'Visit with moonlight').click()
  await expect(clock(p)).toBeVisible(ready)
  await expect(button(p, 'Play')).toBeVisible()
  await expect(button(p, 'Watch eclipse')).toBeEnabled()
  await button(p, 'Explore').click()
  await expect(button(p, 'Visit with moonlight')).toBeVisible(ready)
  await button(p, 'Close Explore').click()
  await expect(button(p, 'Watch eclipse')).toBeEnabled()
  await button(p, 'Watch eclipse').click()
  await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('600')
  await button(p, 'Leave visit').click()
  await expect(p.getByRole('dialog', { name: 'Leave Total lunar eclipse?' })).toContainText(
    'Archive',
  )
  await button(p, 'Leave without saving').click()
  await expect(utc(p)).toHaveAttribute('datetime', before!)
  await button(p, 'Sky').click()
  await button(p, 'Environment').click()
  await button(p, 'Sky conditions').click()
  await expect(p.getByRole('checkbox', { name: 'Moonlight' })).not.toBeChecked()
})

test('brief totality announces automatic slowing only, with scale shared across preview, clock and Moon details', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  const home = await start(p)
  await catalog(p)
  await button(p, 'Highlights').click()
  const row = button(p, /A fleeting totality/)
  await expect(row).toContainText('Less than five minutes', ready)
  await expect(row.locator('canvas')).toBeVisible()
  await row.click()
  await expect(guide(p)).toContainText('Preview · Honolulu', ready)
  const active = (label: string) => expect(button(p, label)).toHaveAttribute('aria-pressed', 'true')
  await active('Enhanced')
  await button(p, 'Astronomical').click()
  await button(p, 'Moon close-up').click()
  await button(p, 'Watch eclipse').click()
  await expect(clock(p)).toBeVisible(ready)
  await button(p, 'Expand clock').click()
  await button(p, /^Jump to Peak/).click()
  await active('Astronomical')
  const rate = p.getByLabel('Playback speed', { exact: true })
  await expect(rate).toHaveValue('60')
  const message = clock(p).getByText('Slowed for totality', { exact: true })
  await expect(message).toBeVisible()
  await rate.selectOption('1')
  await rate.selectOption('60')
  await expect(message).toHaveCount(0)
  await button(p, 'Enhanced').click()
  const time = await utc(p).getAttribute('datetime')
  await button(p, 'Moon details').click()
  const details = p.getByRole('region', { name: 'Selected object' })
  await expect(details).toContainText('Totality begins')
  await active('Enhanced')
  await p.setViewportSize({ width: 568, height: 320 })
  await expect
    .poll(async () => {
      const [card, rail] = await Promise.all([
        details.boundingBox(),
        button(p, 'Sky').boundingBox(),
      ])
      return !!(card && rail && card.x >= rail.x + rail.width)
    })
    .toBe(true)
  await button(p, 'Astronomical').click()
  await p.setViewportSize({ width: 390, height: 844 })
  await button(p, 'Close identification').click()
  await expect(utc(p)).toHaveAttribute('datetime', time!)
  await button(p, 'Leave visit').click()
  await expect(utc(p)).toHaveAttribute('datetime', home)
  await p.reload()
  await button(p, 'Pause').click()
  await catalog(p)
  await button(p, 'Highlights').click()
  await row.click(ready)
  await active('Astronomical')
})
