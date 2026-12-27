import { describe, expect, it } from 'vitest'
import { linkedScale } from './linkedTimeline'
import type { VisualEvent } from './carbonWorkspace'

const epoch = Date.UTC(2026, 11, 14, 8, 1, 20)
const event = (id: string, offset: number): VisualEvent => ({
  id: `authored:${id}`,
  name: id,
  entryMs: epoch + offset,
})

describe('Linked Strip', () => {
  it('connects equal-width cards to unequal entry times independently of peak time', () => {
    const items = [event('last', 17800), event('first', 5100), event('veil', 10800)]
    const { ticks, percent, last } = linkedScale(items, epoch)
    expect(ticks.map((t) => t.event.name)).toEqual(['first', 'veil', 'last'])
    expect(ticks.map((t) => Math.round(t.center))).toEqual([17, 50, 83])
    expect(ticks[1]!.position).toBeCloseTo((100 * 10.8) / 22)
    expect(ticks[2]!.position).toBeLessThan(percent(epoch + 19564))
    expect(last).toBe(epoch + 22000)
    expect(items[0]!.name).toBe('last')
  })
  it('keeps every simultaneous identity and orders ties stably', () => {
    const data = Array.from({ length: 32 }, (_, i) => event(String(i), -1250))
    const { ticks, first, last } = linkedScale(data, epoch)
    expect(first).toBe(epoch - 1250)
    expect(last).toBeGreaterThan(epoch)
    expect(ticks.map((t) => t.event.id)).toEqual(data.map((e) => e.id))
    expect(new Set(ticks.map((t) => t.center)).size).toBe(32)
    expect(ticks.every((t) => t.position === 0)).toBe(true)
  })
  it('keeps sub-millisecond separation, long tails and openings before the start', () => {
    const first = event('a', 1),
      second = event('b', 1.25)
    const { ticks, last, percent } = linkedScale([first, second], epoch - 4000, 60000)
    expect(last).toBe(epoch + 56000)
    expect(percent(epoch - 4000)).toBe(0)
    expect(ticks[1]!.position).toBeGreaterThan(ticks[0]!.position)
    expect(linkedScale([], epoch).ticks).toEqual([])
  })
})
