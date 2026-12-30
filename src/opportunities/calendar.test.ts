import { expect, it } from 'vitest'
import { afterLastUtcMs, firstUtcMs } from '../astronomy/time'
import { hour, nightOn, observingNight, searchSpan } from './calendar'

const chicago = 'America/Chicago'
const span = (start: string, end: string) => ({
  startUtcMs: Date.parse(start),
  endUtcMs: Date.parse(end),
})

it('keeps both sides of local midnight together and starts a new night at local noon', () => {
  const night = { date: '2026-05-18', ...span('2026-05-18T17:00Z', '2026-05-19T17:00Z') }
  const midnight = Date.parse('2026-05-19T05:00Z')
  for (const time of [night.startUtcMs, midnight - 1, midnight, night.endUtcMs - 1]) {
    expect(observingNight(time, chicago)).toEqual(night)
  }
  expect(observingNight(night.endUtcMs, chicago).date).toBe('2026-05-19')
})

it('includes the real elapsed time across missing, repeated and half-hour clock changes', () => {
  expect(nightOn('2026-03-07', chicago)).toEqual(span('2026-03-07T18:00Z', '2026-03-08T17:00Z'))
  const fall = span('2026-10-31T17:00Z', '2026-11-01T18:00Z')
  for (const time of ['2026-11-01T06:30Z', '2026-11-01T07:30Z']) {
    expect(searchSpan(Date.parse(time), chicago, 'night')).toEqual(fall)
  }
  const lordHowe = nightOn('2026-04-04', 'Australia/Lord_Howe')
  expect(lordHowe.endUtcMs - lordHowe.startUtcMs).toBe(24.5 * hour)
})

it('keeps the Pacific/Apia date-line jump contiguous with no night on the skipped date', () => {
  const zone = 'Pacific/Apia'
  const noon = Date.parse('2011-12-30T22:00Z')
  expect(nightOn('2011-12-30', zone)).toEqual({ startUtcMs: noon, endUtcMs: noon })
  expect(observingNight(noon - 1, zone)).toMatchObject({ date: '2011-12-29', endUtcMs: noon })
  expect(observingNight(noon, zone)).toMatchObject({ date: '2011-12-31', startUtcMs: noon })
})

it('excludes tonight from the previous week, next 30 dates and rolling year', () => {
  const time = Date.parse('2024-02-28T22:00Z')
  expect(searchSpan(time, chicago, 'recent')).toEqual(
    span('2024-02-21T18:00Z', '2024-02-28T18:00Z'),
  )
  expect(searchSpan(time, chicago, 'upcoming')).toEqual(
    span('2024-02-29T18:00Z', '2024-03-30T17:00Z'),
  )
  expect(searchSpan(time, chicago, 'year')).toEqual(span('2024-02-29T18:00Z', '2025-02-28T18:00Z'))
  expect(searchSpan(Date.parse('2026-11-01T07:30Z'), chicago, 'year')).toEqual(
    span('2026-11-01T18:00Z', '2027-11-01T17:00Z'),
  )
})

it('clips partial and empty searches to the half-open simulation range', () => {
  expect(searchSpan(firstUtcMs, 'UTC', 'night')).toEqual({
    startUtcMs: firstUtcMs,
    endUtcMs: firstUtcMs + 12 * hour,
  })
  expect(searchSpan(firstUtcMs, chicago, 'recent')).toEqual({
    startUtcMs: firstUtcMs,
    endUtcMs: firstUtcMs,
  })
  for (const horizon of ['upcoming', 'year'] as const) {
    expect(searchSpan(afterLastUtcMs - 1, chicago, horizon)).toEqual({
      startUtcMs: afterLastUtcMs,
      endUtcMs: afterLastUtcMs,
    })
  }
  expect(() => observingNight(firstUtcMs - 1, 'UTC')).toThrow(RangeError)
  expect(() => observingNight(afterLastUtcMs, 'UTC')).toThrow(RangeError)
  expect(() => observingNight(firstUtcMs, 'Unknown/Zone')).toThrow(RangeError)
})
