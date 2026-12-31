import { expect, it } from 'vitest'
import { chicago } from '../../exploration/places'
import { visitTrack } from './visitTrack'

const stop = (instant: string) => ({ site: chicago.site, utcMs: Date.parse(instant) })

it('keeps one live cursor through midnight and the last replay', () => {
  const start = stop('2026-05-19T01:45Z')
  const dawn = {
    ...stop('2026-05-19T07:58Z'),
    playback: { speed: 600, endUtcMs: Date.parse('2026-05-19T09:28Z') },
  }
  const spans = visitTrack([start, dawn])
  expect(spans.map((s) => s.minutes)).toEqual([45, 373, 135])
  for (const utcMs of [start.utcMs, dawn.utcMs, dawn.playback.endUtcMs]) {
    expect(spans.filter((s) => s.cursor(utcMs))).toHaveLength(1)
  }
  expect(spans[0]!.cursor(start.utcMs)).toBeUndefined()
  expect(spans[1]!.cursor(start.utcMs)).toBe('0%')
  expect(spans.at(-1)!.gradient).not.toBe(spans[1]!.gradient)
})

it('keeps equal stops distinct and uses elapsed time across a repeated local hour', () => {
  const first = stop('2026-11-01T06:30Z')
  const second = stop('2026-11-01T07:30Z')
  const spans = visitTrack([first, first, second])
  expect(spans.map((s) => s.minutes)).toEqual([45, 0, 60, 45])
  expect(spans[1]!.gradient).toMatch(/^linear-gradient\(to right,#[0-9a-f]+,#[0-9a-f]+\)$/)
  expect(spans[1]!.cursor(first.utcMs)).toBeUndefined()
  expect(spans[2]!.cursor((first.utcMs + second.utcMs) / 2)).toBe('50%')
  expect(visitTrack([])).toEqual([])
})
