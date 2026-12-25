import { expect, it } from 'vitest'
import { maskFixture } from '../landscapes/maskFixture'
import { resolveScenario, resolveTime, type Scenario } from '../scenarios'
import { resolveMeteorSet } from '../scenarios/meteors'
import { readScenarioFile, encodeScenarioFile } from '../scenarios/file'
import { numericalSolution, solveTrace } from '../simulation/solutions'
import { meteorCalculation } from './authoredMeteor'
import { type AuthoredSky } from './authoredSky'
import {
  compositionEvents,
  frameAspect,
  frameEvent,
  framing,
  openingForm,
  readOpening,
  summarizeEvents,
  timeRule,
} from './composition'
import { canOmitAurora, sharedScenario, sharingDraft } from './sharedScenario'
import { winterSky } from './winterSky'
import { capture, settle, start } from './observerTestHarness'
import { changedSky } from './scenarioLinks'

const sky = winterSky()
const { epochUtcMs: epoch } = sky.sky
const terrain = maskFixture('mountain-valley')
function solve(source: Scenario): AuthoredSky {
  const defs = source.meteors!
  const values = resolveMeteorSet(defs, source.sky.epochUtcMs)
  if (!values.ok) throw Error(values.issues[0]?.message)
  const events = values.value.events.map((event) => {
    const { entry, model, experiment, profile } = meteorCalculation(event, 1)
    return {
      ...event,
      solution: numericalSolution(solveTrace(entry, model, experiment, { profile })),
      bytes: 0,
      emission: null,
    }
  })
  return {
    definitions: defs,
    events,
    excluded: events.filter((e) => e.definition.role === 'replacement').map((e) => e.original.id),
    find: (id) => events.find((e) => e.entry.id === id),
  }
}
const authored = solve(sky)
const studies = compositionEvents(sky, authored, terrain)

it('the winter guide contains three distinct, reproducible flights inside both framing shapes', async () => {
  expect(sky.aurora).toMatchObject({
    preset: 'active',
    seed: 150,
    bands: 3,
    baseKm: 100,
    coverage: 1,
    motion: 1,
    brightness: 1,
  })
  expect(authored.excluded).toHaveLength(1)
  expect(studies.map((e) => e.event.entry.utcMs - epoch)).toEqual([5100, 10800, 17800])
  expect(studies.map((e) => e.event.definition.time.kind)).toEqual([
    'absolute',
    'relative',
    'relative',
  ])
  for (const { estimate } of studies) expect(Number.isFinite(estimate.receivedMag)).toBe(true)
  for (const aspect of [390 / 844, 16 / 9, 844 / 390]) {
    expect(summarizeEvents(studies, epoch, sky.opening.view, aspect).map((e) => e.status)).toEqual([
      'In frame',
      'In frame',
      'In frame',
    ])
  }
  const result = encodeScenarioFile('Winter', sky)
  if (!result.ok) throw Error(result.message)
  expect(await readScenarioFile(result.blob)).toMatchObject({ ok: true, value: { scenario: sky } })
})

it('resolves one lead-in into the selected time rule without changing a meteor', () => {
  const target = studies[1]!
  const newOpening = frameEvent(target, sky.opening, epoch, 390 / 844)!
  expect(newOpening.time.kind).toBe('relative')
  expect(resolveTime(epoch, newOpening.time)).toBeCloseTo(target.start - 3000, 3)
  expect(frameEvent(studies[0]!, sky.opening, epoch, 1, 8)?.time.kind).toBe('absolute')
  expect(frameEvent(target, sky.opening, epoch, 1, -1)).toBeNull()
  expect(framing(target, newOpening.view, 390 / 844)).toBe('In frame')
  expect(target.event.entry.utcMs).toBe(epoch + 10800)
  expect(summarizeEvents(studies, epoch + 10799, sky.opening.view, 1)[0]?.notes).toContain(
    'Before opening',
  )
})

it('distinguishes observer geography from camera shape and respects overlapping light', () => {
  const target = studies[2]!
  const angle = 24
  const view = { ...sky.opening.view, azimuth: angle }
  expect(framing(target, view, frameAspect('portrait', 1))).not.toBe(
    framing(target, view, frameAspect('desktop', 1)),
  )
  expect(framing(target, { ...view, azimuth: 180 }, 1)).toBe('Outside frame')
  const second = { ...target, event: studies[1]!.event }
  const both = summarizeEvents([target, second], epoch, sky.opening.view, 1)
  expect(both.every((e) => e.notes.includes('Overlaps another meteor'))).toBe(true)
  const moved = {
    ...sky,
    sky: { ...sky.sky, site: { latitudeDeg: 60, longitudeDeg: 15, elevationM: 0 } },
  }
  const hidden = compositionEvents(moved, authored, terrain)
  expect(hidden.map((e) => e.hidden)).toEqual(Array(3).fill('Below the horizon'))
  expect(frameEvent(hidden[0]!, sky.opening, epoch, 1)).toBeNull()
})

it.each(['absolute', 'relative'] as const)(
  'preserves %s precision and pre-start openings even while rotating the camera',
  (kind) => {
    const original = { ...sky.opening, time: timeRule(epoch - 2321.875, epoch, kind) }
    const input = openingForm(original, epoch)
    const result = readOpening({ ...input, azimuth: '360', altitude: '85.75' }, original, epoch)
    expect(result.opening?.time).toEqual(original.time)
    expect(result.opening?.view).toMatchObject({ azimuth: 0, altitude: 85.75 })
    const converted = readOpening(
      { ...input, kind: kind === 'absolute' ? 'relative' : 'absolute' },
      original,
      epoch,
    ).opening!
    expect(resolveTime(epoch, converted.time)).toBe(epoch - 2321.875)
  },
)

it.each([
  ['seconds', '-'],
  ['date', '2026-02-30'],
  ['clock', '25:01:00'],
  ['fov', '109'],
  ['azimuth', '-1'],
  ['altitude', '91'],
])('rejects invalid %s drafts without changing the committed view', (key, raw) => {
  const form = openingForm(sky.opening, epoch)
  if (key !== 'seconds') form.kind = 'absolute'
  const result = readOpening({ ...form, [key]: raw }, sky.opening, epoch)
  expect(result.opening).toBeNull()
  expect(result.errors).toHaveProperty(key)
})

it('shares only the requested site and camera, keeping even an inactive anchor until explicitly omitted', () => {
  const source = { ...sky, aurora: { ...sky.aurora!, enabled: false } }
  expect(canOmitAurora(source)).toBe(true)
  const proposal = {
    ...sharingDraft(source),
    alternate: true,
    latitudeDeg: '0',
    longitudeDeg: '-82.333333333',
    elevationM: '12.7',
    view: { ...sky.opening.view, azimuth: 27 },
  }
  const next = sharedScenario(source, proposal).scenario!
  expect(next.sky.site).toEqual({ latitudeDeg: 0, longitudeDeg: -82.333333333, elevationM: 12.7 })
  expect(next.aurora).toEqual(source.aurora)
  expect(next.meteors).toEqual(source.meteors)
  expect(next.opening.view.azimuth).toBe(27)
  expect(source.sky.site.latitudeDeg).toBe(41.8781)
  expect(source.opening.view.azimuth).toBe(0)
  expect(sharedScenario(source, { ...proposal, latitudeDeg: '91' }).scenario).toBeNull()
  expect(sharedScenario(source, { ...proposal, elevationM: '' }).scenario).toBeNull()
  const stripped = sharedScenario(source, { ...proposal, omit: true }).scenario!
  expect(stripped.formatVersion).toBe(4)
  expect(stripped.sky.atmosphere).toBe(2)
  expect(stripped).not.toHaveProperty('aurora')
  expect(resolveScenario(stripped).ok).toBe(true)
  const { meteors: _drop, ...plain } = source
  expect(sharedScenario(plain, { ...proposal, omit: true }).scenario?.formatVersion).toBe(4)
  expect(sharedScenario(sky, { ...proposal, omit: true }).scenario?.aurora).toEqual(sky.aurora)
  expect(
    sharedScenario(
      { ...source, compatibility: { ...sky.compatibility, sharedScience: 999 } },
      proposal,
    ).scenario,
  ).toBeNull()
})

it('holds an opening separately from the private working instant, including a guided visit and replay', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const initial = capture(app)
  const link = app.links.current.value
  const next = {
    ...initial.opening,
    time: { kind: 'relative' as const, offsetMs: -3245.625 },
    rate: 0.5,
    view: { azimuth: 145, altitude: 12, fov: 44 },
  }
  const time = app.snapshot.value!.utcMs
  expect(app.applyOpening(next)).toBe(true)
  expect(app.snapshot.value!.utcMs).toBe(time)
  expect(changedSky(link, capture(app))).toBe(true)
  app.launchExample('watchPerseids')
  await settle()
  app.leaveExample()
  await settle()
  expect(app.links.current.value).toBe(link)
  expect(capture(app).opening).toEqual(next)
  expect(app.view).toEqual(initial.opening.view)
  expect(app.replayOpening()).toBe(true)
  expect(app.view).toEqual(next.view)
  expect(app.playing.value).toBe(true)
  expect(app.rate.value).toBe(0.5)
  const current = app.captureScenario(null)
  expect(current).toMatchObject({
    ok: true,
    scenario: { opening: { time: { kind: 'absolute', utcMs: initial.sky.epochUtcMs - 3245.625 } } },
  })
})
