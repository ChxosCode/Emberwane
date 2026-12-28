import { expect, test, vi } from 'vitest'
import { detailWindow, readInstant, shiftDays, shiftedUtc } from './historicalTime'

const startUtcMs = Date.UTC(2006, 11, 1)
const endUtcMs = Date.UTC(2007, 3, 1) - 1
const scene = { startUtcMs, endUtcMs }

test('day and week navigation preserve fractional UTC across year and daylight-saving boundaries', () => {
  const cursor = { scene, utcMs: Date.UTC(2006, 11, 31, 23, 59, 59) + 123.25, seek: vi.fn() }
  expect(shiftedUtc(cursor, 1)).toBe(Date.UTC(2007, 0, 1, 23, 59, 59) + 123.25)
  shiftDays(cursor, 7)
  expect(cursor.seek).toHaveBeenCalledWith(Date.UTC(2007, 0, 7, 23, 59, 59) + 123.25 - startUtcMs)
  cursor.utcMs = Date.UTC(2007, 2, 11, 7, 32)
  expect(shiftedUtc(cursor, -1)).toBe(Date.UTC(2007, 2, 10, 7, 32))
})

test('a week step reaching the coverage limit keeps the clock time on the last or first day', () => {
  const cursor = { scene, utcMs: Date.UTC(2006, 11, 3, 7), seek: vi.fn() }
  expect(shiftedUtc(cursor, -7)).toBe(Date.UTC(2006, 11, 1, 7))
  cursor.utcMs = Date.UTC(2007, 2, 30, 14)
  expect(shiftedUtc(cursor, 7)).toBe(Date.UTC(2007, 2, 31, 14))
  cursor.utcMs = endUtcMs
  shiftDays(cursor, 1)
  expect(cursor.seek).not.toHaveBeenCalled()
})

test('accepts UTC seconds and complete coverage days, rejects invalid or local dates', () => {
  expect(readInstant(scene, '2006-12-01', '00:00')).toBe(startUtcMs)
  expect(readInstant(scene, '2007-03-31', '23:59:59')).toBe(endUtcMs - 999)
  expect(readInstant(scene, '2007-01-18', '00:30:52')).toBe(Date.UTC(2007, 0, 18, 0, 30, 52))
  for (const value of ['2006-11-30', '2007-04-01', '2007-02-29', '01/18/2007', ''])
    expect(readInstant(scene, value, '00:00:00')).toBeNull()
  for (const value of ['24:00:00', '15:04:04-06:00', '23:59:60', ''])
    expect(readInstant(scene, '2007-01-18', value)).toBeNull()
})

test('two-hour scrub stays within bounds and can cross midnight', () => {
  const hour = 3_600_000
  const midnight = Date.UTC(2007, 0, 1)
  expect(detailWindow(scene, midnight + 3.25)).toEqual({
    startUtcMs: midnight - hour,
    endUtcMs: midnight + hour,
  })
  expect(detailWindow(scene, startUtcMs + 1)).toEqual({
    startUtcMs,
    endUtcMs: startUtcMs + 2 * hour,
  })
  expect(detailWindow(scene, endUtcMs)).toEqual({
    startUtcMs: endUtcMs - 999 - 2 * hour,
    endUtcMs: endUtcMs - 999,
  })
})
