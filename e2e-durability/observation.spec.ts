import { openObservationSettings, setupTab, chooseShower, selectedShower } from '../e2e/setupRoutes'
import { openSubject } from '../e2e/observationRoutes'
import { rows } from '../e2e/fixtures/workspaceRows'
import { click, evidence, expect, readings, resume, start, test, type Page } from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const current = async (p: Page) => (await rows(p)).unnamed[0]

async function sighting(p: Page, time: string, mag: string, id: string) {
  await expect(field(p, 'Flight time')).toHaveAttribute('aria-valuetext', time + ' UTC')
  await expect(p.getByTestId('received-mag')).toHaveText(mag)
  const result = await readings(p)
  expect(result['Captured UTC']).toBe('2026-12-14 ' + time + ' UTC')
  expect(result.Entry).toBe(id)
  expect(result['Flight model']).toBe('Empirical')
  return result
}

test('Observation', async ({ profile }) => {
  const p = await profile.launch()
  const epoch = new Date('2026-01-01T00:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(+epoch + 1000))
  await p.goto('/')
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', '2026-12-14T08:01:20.000Z')
  // Sample both events independently. A single jump skips the fainter neighbour.
  for (const ms of [7462, 375, 63, 1100]) await p.clock.fastForward(ms)
  await click(p, 'Pause')
  await p.clock.resume()
  // Passive observation alone never claims the unnamed workspace.
  await p.keyboard.press('t')
  await expect
    .poll(async () => (await current(p))?.snapshot.observation.navigation?.sighting?.instant)
    .toBe(Date.parse('2026-12-14T08:01:27.837Z'))
  const first = (await current(p))!
  const { recent, featured } = first.snapshot.observation.navigation!
  expect(recent!.id).not.toBe(featured!.id)

  const next = await profile.launch()
  await start(next)
  await click(next, 'Explore', 'Resume work · Observation · Unnamed sky')
  await expect(next.getByRole('dialog')).toHaveCount(0)
  await expect(button(next, 'Play')).toBeVisible()
  await expect(field(next, 'Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:29.000Z',
  )
  expect(await current(next)).toEqual(first)
  await next.keyboard.press('i')
  const witnessed = await sighting(next, '08:01:27.837', '+6.93', recent!.id)
  await click(next, 'Back to observation', 'Geminids activity', 'Inspect last meteor')
  expect(await sighting(next, '08:01:27.837', '+6.93', recent!.id)).toEqual(witnessed)
  await click(next, 'Back to observation', 'Inspect featured Geminid')
  const peak = await sighting(next, '08:01:27.462', '+0.82', featured!.id)
  await click(next, 'Back to observation', 'Collapse Geminids panel')
  await openSubject(next, 'Stars & planets')
  await click(next, 'Sky guides', 'Show shower guide', 'Frame shower guide')
  await field(next, 'Playback speed').selectOption('5')
  await expect
    .poll(async () => (await current(next))?.snapshot)
    .toMatchObject({
      kind: 'observation',
      observation: {
        rate: 5,
        navigation: { celestial: 'constellation:Gem', framed: true, guides: { shower: true } },
      },
    })
  const edited = (await current(next))!
  expect(edited.workspaceId).toBe(first.workspaceId)
  expect(edited.revision).not.toBe(first.revision)
  const view = await readings(next)
  const compact = await profile.launch({ width: 640, height: 400 })
  await start(compact)
  await resume(compact, 'Observation')
  await expect(compact.getByRole('region', { name: 'Selected object' })).toContainText('Gemini')
  await expect(button(compact, 'Play')).toBeVisible()
  expect(await readings(compact)).toEqual(view)
  evidence({ witnessed, peak, view, checkpointBytes: Buffer.byteLength(JSON.stringify(edited)) })
})

test('Staged settings', async ({ profile }) => {
  const phone = await profile.launch({ width: 390, height: 844 })
  await start(phone)
  await openObservationSettings(phone)
  const latitude = 'Latitude (°)'
  const setting = (p: Page, name: string) =>
    p.getByRole('dialog', { name: 'Observation settings' }).getByLabel(name, { exact: true })
  await setupTab(phone, 'Meteors')
  await setting(phone, 'Sky model').selectOption('thermal')
  await chooseShower(phone, 'PER')
  await setting(phone, latitude).fill('43')
  await setting(phone, latitude).press('Enter')
  await setting(phone, latitude).fill('-91')
  await setting(phone, latitude).press('Enter')
  await expect
    .poll(
      async () =>
        (await current(phone))?.snapshot.observation.drafts.find((d) => d.field === 'latitudeDeg')
          ?.text,
    )
    .toBe('-91')
  const saved = (await current(phone))!
  expect(saved.snapshot.scenario.sky.shower.id).toBe('GEM')

  const side = await profile.launch({ width: 568, height: 320 })
  await start(side)
  await click(side, 'Explore')
  const card = button(side, 'Resume work · Observation · Unnamed sky')
  await expect(card).toBeEnabled()
  await expect(side.getByRole('dialog')).not.toContainText('-91')
  await card.press('Enter')
  await expect(side.getByRole('dialog')).toHaveCount(0)
  await expect(button(side, 'Explore')).toContainText('Geminids')
  await expect(button(side, 'Play')).toBeVisible()
  await openObservationSettings(side, 'keyboard')
  await expect(selectedShower(side)).toHaveValue('PER')
  await expect(setting(side, latitude)).toHaveValue('-91')
  await expect(setting(side, latitude)).toHaveAttribute('aria-invalid', 'true')
  await expect(setting(side, latitude)).toHaveAccessibleDescription(/Last committed 43/)
  await setting(side, latitude).press('Escape')
  await expect(setting(side, latitude)).toHaveValue('43')
  await chooseShower(side, 'GEM')
  await expect(setting(side, 'Sky model')).toHaveValue('thermal')
  await click(side, 'Cancel observation settings')
  await expect.poll(async () => (await current(side))?.snapshot.observation.drafts).toEqual([])
  const cleaned = (await current(side))!
  expect(cleaned.snapshot.scenario).toEqual(saved.snapshot.scenario)
  expect(cleaned.workspaceId).toBe(saved.workspaceId)
  expect(cleaned.revision).not.toBe(saved.revision)

  const desktop = await profile.launch()
  await start(desktop)
  await resume(desktop, 'Observation')
  await openObservationSettings(desktop)
  await expect(setting(desktop, latitude)).not.toHaveValue('43')
  await expect(setting(desktop, latitude)).not.toHaveAttribute('aria-invalid', 'true')
  await expect(setting(desktop, 'Sky model')).toHaveValue('empirical')
  evidence({
    drafts: saved.snapshot.observation.drafts.length,
    afterClose: cleaned.snapshot.observation.drafts.length,
  })
})
