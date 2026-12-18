import { expect, it } from 'vitest'
import { nearestTick } from './timelineSelection'

const minute = { startMs: 120_000, utcMs: 160_000 }
const ticks = [125_000, 157_000, 161_000].map((utcMs) => ({ utcMs }))
const at = (tick: { utcMs: number }) => tick.utcMs
function click(detail: number, width = 300) {
  return {
    detail,
    clientX: 65,
    currentTarget: { getBoundingClientRect: () => ({ left: 40, width }) },
  } as unknown as MouseEvent
}

it('uses the displayed time without coordinates and the actual tick location with a pointer', () => {
  expect(nearestTick(click(0), minute, ticks, at)).toBe(ticks[2])
  expect(nearestTick(click(1), minute, ticks, at)).toBe(ticks[0])
  expect(nearestTick(click(2), minute, ticks, at)).toBe(ticks[0])
})

it('keeps the later tick on a tie and ignores empty or unmeasurable pointer targets', () => {
  expect(nearestTick(click(0), { ...minute, utcMs: 159_000 }, ticks, at)).toBe(ticks[2])
  expect(nearestTick(click(0), minute, [], at)).toBeUndefined()
  expect(nearestTick(click(1, 0), minute, ticks, at)).toBeUndefined()
})
