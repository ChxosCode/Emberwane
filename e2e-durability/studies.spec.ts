import { showFlightGraph } from '../e2e/tools'
import { rows } from '../e2e/fixtures/workspaceRows'
import { click, evidence, expect, readings, resume, start, test, type Page } from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const checkpoint = async (p: Page) => (await rows(p)).unnamed[0]
const investigation = async (p: Page) => (await checkpoint(p))?.snapshot.investigation

async function flight(p: Page) {
  await start(p)
  await click(p, 'Explore', 'Inspect a Geminid')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await field(p, 'Playback speed').selectOption('0.05')
  await showFlightGraph(p)
  await field(p, 'Graph quantity').selectOption('velocity')
  await click(p, 'Tools', 'After flight')
}

async function returnToSky(p: Page, cursor: string, parkedUtcMs: number) {
  await click(p, 'Back to flight')
  await expect(button(p, 'Play')).toBeVisible()
  await showFlightGraph(p)
  await expect(field(p, 'Graph quantity')).toHaveValue('velocity')
  await expect(field(p, 'Playback speed')).toHaveValue('0.05')
  await expect(field(p, 'Flight time')).toHaveAttribute('aria-valuetext', cursor)
  await click(p, 'Back to observation')
  await expect(button(p, 'Play')).toBeVisible()
  await expect(field(p, 'Simulation UTC')).toHaveAttribute(
    'datetime',
    new Date(parkedUtcMs).toISOString(),
  )
}

const wind = (p: Page) => field(p, 'East wind at 95 km')
async function train(p: Page) {
  await expect(button(p, 'Play train')).toBeVisible()
  await expect(field(p, 'Time after flight')).toHaveAttribute(
    'aria-valuetext',
    '10.01 seconds after flight end',
  )
  const result = await readings(p)
  expect(result['Train age']).toBe('10.010 s after flight end')
  expect(result.Playback).toBe('Paused · 120×')
  for (const name of [
    'Source · afterglow',
    'Source · persistent',
    'Received · afterglow',
    'Received · persistent',
    'Mean drift',
  ])
    expect(result[name], name).toMatch(/[1-9]/)
  return result
}

test('Train', async ({ profile }) => {
  const p = await profile.launch()
  await flight(p)
  await click(p, 'Simulate persistent train', 'East', 'First 30 seconds', '+10s')
  await field(p, 'Time after flight').press('ArrowRight')
  await field(p, 'Train camera').selectOption('fixed')
  await field(p, 'Train speed').selectOption('120')
  await wind(p).fill('122')
  await wind(p).press('Enter')
  await button(p, 'Wind').focus()
  await expect
    .poll(() => investigation(p))
    .toMatchObject({
      train: { rate: 120, zoom: true, follow: false, endOffsetMs: 10010 },
      drafts: [{ editor: 'train', field: 'wind.95.eastMS', text: '122' }],
    })
  const original = (await checkpoint(p))!
  const baseline = await train(p)
  expect(baseline.Entry).toBe(original.snapshot.investigation!.flight.entry.id)
  await expect(button(p, 'East')).toHaveAttribute('aria-pressed', 'true')

  const phone = await profile.launch({ width: 390, height: 844 })
  await start(phone)
  await resume(phone, 'Train')
  expect(await train(phone)).toEqual(baseline)
  expect(await checkpoint(phone)).toEqual(original)
  await expect(button(phone, 'East')).toHaveAttribute('aria-pressed', 'true')
  await expect(wind(phone)).toHaveValue('122')
  await expect(wind(phone)).toHaveAttribute('aria-invalid', 'true')
  await wind(phone).press('Escape')
  await expect(wind(phone)).toHaveValue('30')
  await wind(phone).fill('29')
  await wind(phone).press('Enter')
  await expect(button(phone, 'East')).toHaveAttribute('aria-pressed', 'false')
  await click(phone, 'Still', 'Collapse Train settings')
  await expect
    .poll(() => investigation(phone))
    .toMatchObject({
      train: { settings: { wind: Array(3).fill({ eastMS: 0, northMS: 0 }) } },
      drafts: [],
    })
  const edited = (await checkpoint(phone))!
  expect(edited.workspaceId).toBe(original.workspaceId)
  expect(edited.revision).not.toBe(original.revision)
  expect(edited.snapshot.observation).toEqual(original.snapshot.observation)
  const still = await readings(phone)
  expect(still['Mean drift']).toBe('0 m')
  expect(still['Source · persistent']).toBe(baseline['Source · persistent'])

  const desktop = await profile.launch()
  await start(desktop)
  await resume(desktop, 'Train')
  await expect(button(desktop, 'Play train')).toBeVisible()
  await click(desktop, 'Train settings')
  await expect(button(desktop, 'Still')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(desktop, 'Train camera')).toHaveValue('fixed')
  expect(await readings(desktop)).toEqual(still)
  expect(await checkpoint(desktop)).toEqual(edited)
  // At ten seconds the study is outside the flight. Recover the parked cursor.
  await returnToSky(desktop, '08:01:27.711 UTC', original.snapshot.observation.utcMs)
  evidence({ checkpointBytes: Buffer.byteLength(JSON.stringify(original)), baseline, still })
})

async function recovery(p: Page) {
  await expect(button(p, 'Play recovery')).toBeVisible()
  await expect(p.getByRole('region', { name: 'Recovery timeline' })).toHaveAttribute(
    'aria-busy',
    'false',
  )
  await expect(field(p, 'Recovery graph')).toHaveValue('margin')
  const result = await readings(p)
  expect(result['Recovery time']).toBe('1.000 s after flight end')
  expect(result.Playback).toBe('Paused · 30×')
  expect(result.Target).toMatch(/^Test star/)
  for (const label of [
    'Sensitivity loss',
    'Effective margin',
    'Contrast-only margin',
    'Baseline margin',
  ])
    expect(result[label], label).toMatch(/\d mag$/)
  return result
}

test('Recovery', async ({ profile }) => {
  const p = await profile.launch()
  await flight(p)
  await click(p, 'Study recovery', '+1s', 'Gaze', 'Look away', 'Target', 'Custom at gaze')
  await field(p, 'Recovery speed').selectOption('30')
  await button(p, 'Target').focus()
  const a = await recovery(p)
  expect(a.Observer).toBe('A')
  await click(p, 'Observer B', 'Adaptation', 'Response')
  await field(p, 'Starting state').selectOption('partial')
  await click(p, 'Target')
  const b = await recovery(p)
  expect(b.Observer).toBe('B')
  expect(b['Recovery gaze']).not.toEqual(a['Recovery gaze'])
  expect(b['Sensitivity loss']).not.toEqual(a['Sensitivity loss'])
  await expect
    .poll(() => investigation(p))
    .toMatchObject({
      recovery: { slot: 'B', tab: 'target', endOffsetMs: 1000, b: { initialMag: 1 } },
    })
  const original = (await checkpoint(p))!
  expect(b.Entry).toBe(original.snapshot.investigation!.flight.entry.id)

  const phone = await profile.launch({ width: 568, height: 320 })
  await start(phone)
  await resume(phone, 'Recovery')
  expect(await recovery(phone)).toEqual(b)
  expect(await checkpoint(phone)).toEqual(original)
  await expect(button(phone, 'Custom at gaze')).toHaveAttribute('aria-pressed', 'true')
  await field(phone, 'Magnitude V').press('ArrowRight')
  await click(phone, 'Collapse Observer settings')
  const changed = await recovery(phone)
  expect(changed['Effective margin']).not.toBe(b['Effective margin'])
  expect(changed['Sensitivity loss']).toBe(b['Sensitivity loss'])
  await expect
    .poll(() => investigation(phone))
    .toMatchObject({
      recovery: { slot: 'B', target: { hip: null, magnitude: 6.01 } },
    })
  const edited = (await checkpoint(phone))!
  expect(edited.workspaceId).toBe(original.workspaceId)
  expect(edited.revision).not.toBe(original.revision)
  expect(edited.snapshot.observation).toEqual(original.snapshot.observation)

  const desktop = await profile.launch()
  await start(desktop)
  await resume(desktop, 'Recovery')
  expect(await recovery(desktop)).toEqual(changed)
  expect(await checkpoint(desktop)).toEqual(edited)
  await expect(button(desktop, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await click(desktop, 'Observer B settings')
  await expect(field(desktop, 'Magnitude V')).toHaveValue('6.01')
  await click(desktop, 'Observer A')
  const restoredA = await recovery(desktop)
  expect(restoredA.Observer).toBe('A')
  expect(restoredA['Recovery gaze']).toEqual(a['Recovery gaze'])
  expect(restoredA['Sensitivity loss']).toEqual(a['Sensitivity loss'])
  expect(restoredA.Target).toEqual(changed.Target)
  // One second after physical end still falls within the Flight transport.
  await returnToSky(desktop, '08:01:28.969 UTC', original.snapshot.observation.utcMs)
  evidence({ checkpointBytes: Buffer.byteLength(JSON.stringify(original)), a, b, changed })
})
