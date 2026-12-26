import { expect, it } from 'vitest'
import { historySummary, repeated, scenes, trialOrder } from './temporalTiming'
import { compareRounds, type HistorySample } from './reconstructionTiming'

it('keeps the fresh 384 render and Clear paired, with alternating temporal order', () => {
  for (const id of scenes) {
    const first = trialOrder(id, 0)
    expect(first.slice(0, 2)).toEqual(['clear', 'linear'])
    expect(first.length).toBe(new Set(first).size)
    if (repeated.has(id)) {
      expect(first).toContain('detail')
      expect(first).toContain('smooth')
      expect(trialOrder(id, 1)).toEqual(['wind', 'camera', 'linear', 'clear'])
      expect(trialOrder(id, 2)).toEqual(['clear', 'wind', 'camera', 'linear'])
      expect(trialOrder(id, 3)).toEqual(['linear', 'camera', 'wind', 'clear'])
    }
  }
  expect(trialOrder('CL24', 1, ['camera', 'linear', 'sequence'])).toEqual([
    'sequence',
    'camera',
    'linear',
    'clear',
  ])
})

const span = { start: 10, end: 40 }
const memory = 737280
const draw = (utc: number, used: boolean, reason: string, allocation = memory) => {
  const history: HistorySample = { used, reason, bytes: 2 * allocation, historyBytes: allocation }
  return { utc, flight: false, gpuMs: null, wall: utc, history }
}

it('counts only active UTC draws, preserving fallback reasons even when every draw rejects history', () => {
  const frames = [
    draw(0, false, 'Fresh'),
    draw(10, true, 'Wind'),
    draw(20, false, 'Transient light'),
    draw(30, false, 'Transient light'),
    draw(40, true, 'Wind'),
    draw(50, true, 'Wind'),
  ]
  expect(historySummary('wind', span, frames, 2 * memory, memory)).toEqual({
    total: 4,
    eligible: 2,
    reasons: { Wind: 2, 'Transient light': 2 },
  })
  expect(historySummary('camera', span, frames.slice(2, 4), 2 * memory, memory).eligible).toBe(0)
})

it('never labels missing, unallocated or independent results as live history', () => {
  expect(() =>
    historySummary('linear', span, [draw(10, true, 'Wind')], 2 * memory, memory),
  ).toThrow(/Independent/)
  expect(() => historySummary('camera', span, [draw(10, true, 'Reprojecting', 0)], 0, 0)).toThrow(
    /Independent/,
  )
  expect(() =>
    historySummary('sequence', span, [draw(10, true, 'Sequence')], 2 * memory, 0),
  ).toThrow(/allocation/)
  expect(() => historySummary('camera', span, [draw(10, false, '')], 2 * memory, memory)).toThrow(
    /Missing/,
  )
  expect(() => historySummary('wind', span, [], 0, 0)).toThrow(/Missing/)
})

it('compares matched live medians against Linear and keeps single-round profiles uncertain', () => {
  const trial = (name: 'clear' | 'linear' | 'camera' | 'detail', ms: number) => ({
    trial: name,
    timed: { gpu: { median: ms, p95: ms + 1 } },
  })
  const rounds = [1, 2, 3, 4].map((offset, i) => [
    trial('clear', offset),
    trial('linear', offset + 4),
    trial('camera', offset + 5),
    ...(i ? [] : [trial('detail', offset + 6)]),
  ])
  const result = compareRounds(rounds, 'linear')
  expect(result[0]?.controlDifference).toBeNull()
  expect(result[1]?.controlDifference).toMatchObject({ median: 1, inconclusive: false })
  expect(result[2]?.controlDifference).toMatchObject({ median: 2, inconclusive: true })
  expect(result[1]?.added?.median).toBe(5)
  expect(() => compareRounds([[trial('clear', 1), trial('detail', 3)]], 'linear')).toThrow(
    /Missing matched/,
  )
})
