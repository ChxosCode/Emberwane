import { describe, expect, it } from 'vitest'
import { isScenarioStart, resolveTime, type ScenarioTime } from './time'

describe('scenario time', () => {
  const first = Date.UTC(1900, 0, 1)
  const last = Date.UTC(2101, 0, 1) - 1

  it('accepts whole UTC milliseconds throughout the configured start years', () => {
    for (const start of [first, -1, 0, last]) expect(isScenarioStart(start)).toBe(true)
    for (const start of [first - 1, last + 1, 0.25, NaN, Infinity, -Infinity]) {
      expect(isScenarioStart(start)).toBe(false)
      expect(() => resolveTime(start, { kind: 'absolute', utcMs: 0 })).toThrow(RangeError)
    }
  })

  it('moves only relative positions and never accumulates elapsed time', () => {
    const start = Date.UTC(2026, 11, 14, 8)
    const opening: ScenarioTime = Object.freeze({ kind: 'relative', offsetMs: 80_000 })
    const event: ScenarioTime = { kind: 'relative', offsetMs: 90_000 }
    const fixed: ScenarioTime = { kind: 'absolute', utcMs: start + 80_000 }
    for (const epoch of [start, start + 300_000, start]) {
      expect(resolveTime(epoch, fixed)).toBe(start + 80_000)
      expect(resolveTime(epoch, opening)).toBe(epoch + 80_000)
      expect(resolveTime(epoch, event) - resolveTime(epoch, opening)).toBe(10_000)
    }
  })

  it('keeps fractional positions across midnight and either end of the start range', () => {
    const offsetMs = -10_932.125
    expect(resolveTime(first, { kind: 'relative', offsetMs })).toBe(first + offsetMs)
    expect(resolveTime(first, { kind: 'absolute', utcMs: first + offsetMs })).toBe(first + offsetMs)
    expect(resolveTime(last, { kind: 'relative', offsetMs: 1.25 })).toBe(last + 1.25)
    expect(resolveTime(0, { kind: 'absolute', utcMs: -0.25 })).toBe(-0.25)
  })

  it('rejects nonfinite values and out-of-range results after resolving the offset', () => {
    const limit = 8.64e15
    for (const value of [NaN, Infinity, -Infinity, limit + 1, -limit - 1]) {
      expect(() => resolveTime(0, { kind: 'absolute', utcMs: value })).toThrow(RangeError)
      expect(() => resolveTime(0, { kind: 'relative', offsetMs: value })).toThrow(RangeError)
    }
    expect(() => resolveTime(1, { kind: 'relative', offsetMs: limit })).toThrow(RangeError)
    expect(() => resolveTime(-1, { kind: 'relative', offsetMs: -limit })).toThrow(RangeError)
  })
})
