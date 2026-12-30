import { describe, expect, it } from 'vitest'
import {
  afterLastUtcMs,
  civil,
  civilDay,
  firstUtcMs,
  inRange,
  resolveWall,
  stepTime,
  validZone,
} from './civil'
import { daylightStrip, solarPhase } from './daylight'

const chicago = 'America/Chicago'
const open = Date.UTC(2026, 11, 14, 8, 1, 27, 462)

describe('civil travel', () => {
  it('compares a destination at the same instant or same local time', () => {
    expect(civil(open, chicago)).toMatchObject({
      date: '2026-12-14',
      clock: '02:01:27',
      offset: 'UTC−06:00',
    })
    expect(civil(open, 'Asia/Tokyo')).toMatchObject({
      date: '2026-12-14',
      clock: '17:01:27',
      offset: 'UTC+09:00',
    })
    expect(resolveWall('2026-12-14', '02:01:27', 'Asia/Tokyo')).toEqual({
      kind: 'valid',
      instants: [Date.UTC(2026, 11, 13, 17, 1, 27)],
    })
  })
  it('explains the gap and shows 23 actual hours in spring', () => {
    const skipped = resolveWall('2026-03-08', '02:30', chicago)
    expect(skipped).toEqual({
      kind: 'gap',
      before: Date.UTC(2026, 2, 8, 7, 59, 59),
      after: Date.UTC(2026, 2, 8, 8),
    })
    const { start, end, ticks } = civilDay('2026-03-08', chicago)!
    expect(end - start).toBe(23 * 3600000)
    expect(ticks.find((t) => t.label === '02')).toBeUndefined()
    expect(stepTime(start + 3600000, chicago, 'hour', 1)).toMatchObject({ clock: '03:00:00' })
    expect(stepTime(start, chicago, 'day', 1)).toMatchObject({
      date: '2026-03-09',
      clock: '00:00:00',
    })
  })
  it('retains both local clock readings on a 25-hour day', () => {
    expect(resolveWall('2026-11-01', '01:30:00', chicago)).toEqual({
      kind: 'valid',
      instants: [Date.UTC(2026, 10, 1, 6, 30), Date.UTC(2026, 10, 1, 7, 30)],
    })
    const { start, end, ticks } = civilDay('2026-11-01', chicago)!
    expect(end - start).toBe(25 * 3600000)
    expect(ticks.filter((t) => t.label === '01')).toHaveLength(2)
  })
  it('handles non-hour transitions and dates skipped entirely', () => {
    const day = civilDay('2026-04-05', 'Australia/Lord_Howe')!
    expect(day.end - day.start).toBe(24.5 * 3600000)
    expect(civilDay('2011-12-30', 'Pacific/Apia')).toBeNull()
  })
  it('clamps month ends and enforces the existing UTC range', () => {
    expect(stepTime(Date.UTC(2024, 0, 31), 'UTC', 'month', 1)).toMatchObject({ date: '2024-02-29' })
    expect(stepTime(Date.UTC(2024, 1, 29), 'UTC', 'year', -1)).toMatchObject({ date: '2023-02-28' })
    expect(resolveWall('2026-02-29', '12:00', 'UTC')).toEqual({ kind: 'invalid' })
    expect(validZone('Nowhere/Unlisted')).toBe(false)
    expect(validZone('+09:00')).toBe(false)
    expect(validZone('Asia/Kathmandu')).toBe(true)
    expect([firstUtcMs - 1, firstUtcMs, afterLastUtcMs - 1, afterLastUtcMs].map(inRange)).toEqual([
      false,
      true,
      true,
      false,
    ])
  })
  it('models a high Arctic summer and winter without forcing a sunrise', () => {
    const site = { latitudeDeg: 85, longitudeDeg: 0, elevationM: 0 }
    for (const [date, expected] of [
      ['2026-06-21', 'Daylight'],
      ['2026-12-21', 'Night'],
    ]) {
      const strip = daylightStrip(site, date!, 'UTC')!
      for (const hour of [0, 6, 12, 18])
        expect(solarPhase(site, strip.start + hour * 3600000)).toBe(expected)
    }
  })
})
