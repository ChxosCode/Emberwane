import { expect, it } from 'vitest'
import { referenceMeteor, valid } from '../scenarios/meteors/fixture'
import { createMeteor, resolveMeteor } from '../scenarios/meteors'
import { placementDraft, readPlacement, reschedule, timeFields } from './meteorSchedule'

const { values, epoch, site } = referenceMeteor()
const initial = valid(createMeteor(values, epoch))
it.each([false, true])(
  'converts both time rules without moving the event (duplicate %s)',
  (duplicate) => {
    const draft = placementDraft(initial, epoch, duplicate)
    const instant = initial.entry.utcMs + (duplicate ? 5000 : 0)
    expect(readPlacement(draft, epoch, site).utcMs).toBe(instant)
    draft.rule = 'relative'
    const relative = readPlacement(draft, epoch, site)
    expect(relative.time).toEqual({ kind: 'relative', offsetMs: instant - epoch })
    expect(relative.utcMs).toBe(instant)
    const moved = valid(resolveMeteor(reschedule(initial.definition, relative), epoch))
    const copy = placementDraft(moved, epoch, true)
    expect(copy.rule).toBe('relative')
    expect(readPlacement(copy, epoch, site).utcMs).toBe(instant + 5000)
  },
)
it('keeps signed millisecond precision on leap days, across midnight and before the start', () => {
  const start = Date.UTC(2024, 2, 1)
  const fields = timeFields(start - 1, start)
  expect(fields).toEqual({ date: '2024-02-29', clock: '23:59:59.999', seconds: '-0.001' })
  const draft = placementDraft(initial, start, false)
  for (const rule of ['absolute', 'relative'] as const)
    expect(readPlacement({ ...draft, ...fields, rule }, start, site).utcMs).toBe(start - 1)
  for (const seconds of ['0.29', '+1.001', '-123.456', '+0', '-.125'])
    expect(readPlacement({ ...draft, rule: 'relative', seconds }, start, site).valid).toBe(true)
})
it('rejects normalized dates, fractional milliseconds and invalid active coordinates', () => {
  const draft = placementDraft(initial, epoch, false)
  for (const clock of ['', '24:00:00', '12:30:60', '12:30:30.1234'])
    expect(readPlacement({ ...draft, clock }, epoch, site).errors.clock).toBeTruthy()
  expect(readPlacement({ ...draft, date: '2026-02-29' }, epoch, site).valid).toBe(false)
  for (const seconds of ['', '0.0004', '9e2', 'Infinity', '1'.repeat(24)])
    expect(readPlacement({ ...draft, rule: 'relative', seconds }, epoch, site).valid).toBe(false)
  expect(
    readPlacement({ ...draft, mode: 'direction', distance: '-1', bearing: '361' }, epoch, site)
      .errors,
  ).toMatchObject({ distance: expect.any(String), bearing: expect.any(String) })
  expect(
    readPlacement({ ...draft, mode: 'coordinates', latitude: '', longitude: '-181' }, epoch, site)
      .valid,
  ).toBe(false)
  expect(readPlacement({ ...draft, mode: 'above', latitude: '' }, epoch, site).placement).toEqual({
    latitudeDeg: site.latitudeDeg,
    longitudeDeg: site.longitudeDeg,
  })
})
it('returns to the exact source ray without losing its custom timing', () => {
  const moved = valid(
    createMeteor({ ...values, placement: { latitudeDeg: 40, longitudeDeg: -100 } }, epoch),
  )
  const draft = placementDraft(moved, epoch, false)
  const restored = reschedule(
    moved.definition,
    readPlacement({ ...draft, mode: 'original', rule: 'relative', seconds: '-5' }, epoch, site),
  )
  expect(restored.version).toBe(1)
  expect(valid(resolveMeteor(restored, epoch)).entry).toEqual({
    ...initial.entry,
    utcMs: epoch - 5000,
  })
})
