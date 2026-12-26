import { expect, it } from 'vitest'
import { type Interval, verifyWindow, variation } from './reconstructionTiming'

const crossing: Interval = {
  start: 40,
  end: 240,
  peaks: { emission: 143.25, clear: 144.5, cloudy: 66.34375 },
  target: 'Geminid',
}
const draws = Array.from({ length: 15 }, (_, i) => ({
  utc: 20 * i,
  wall: 1000 + 20 * i,
  flight: i >= 3 && i <= 8,
  gpuMs: i < 2 || i > 12 ? 999 : 2,
}))

it('computes the distribution on the requested interval and keeps the nearest live offsets separate from peak times', () => {
  const sample = verifyWindow(crossing, draws, true)
  expect(sample).toMatchObject({
    firstUtc: 40,
    lastUtc: 240,
    count: 11,
    gapMs: 20,
    cadence: null,
    gpu: { median: 2, p95: 2 },
  })
  expect(sample.peaks.map((p) => p.offsetMs)).toEqual([-3.25, -4.5, -6.34375])
  const noTimer = verifyWindow(
    crossing,
    draws.map((d) => ({ ...d, gpuMs: null })),
    false,
  )
  expect(noTimer).toMatchObject({ gpu: null, cadence: { draws: 11, perSecond: 50, p95: 20 } })
  expect(noTimer.peaks.every((x) => x.nearestGpuMs === null)).toBe(true)
})

it('rejects missing meteor submissions, bad timers, stalls and shifted capture windows', () => {
  expect(() => verifyWindow(crossing, draws.slice(3), true)).toThrow(/Incomplete/)
  expect(() => verifyWindow(crossing, draws.slice(0, 11), true)).toThrow(/Incomplete/)
  expect(() =>
    verifyWindow(
      crossing,
      draws.map((d) => ({ ...d, flight: false })),
      true,
    ),
  ).toThrow(/flight/)
  expect(() =>
    verifyWindow(
      crossing,
      draws.map((d) => ({ ...d, gpuMs: null })),
      true,
    ),
  ).toThrow(/measurement/)
  expect(() =>
    verifyWindow(
      crossing,
      draws.map((d) => ({ ...d, utc: Math.floor(d.utc / 50) * 50 })),
      true,
    ),
  ).toThrow(/clock/)
  expect(() =>
    verifyWindow(
      crossing,
      draws.filter((_, i) => i < 4 || i > 9),
      true,
    ),
  ).toThrow(/gap/)
  expect(() =>
    verifyWindow({ ...crossing, peaks: { ...crossing.peaks!, emission: 254 } }, draws, true),
  ).toThrow(/coverage/)
})

it('retains negative differences and warns on sparse or variable trials', () => {
  expect(variation([])).toBeNull()
  expect(variation([4])).toMatchObject({ median: 4, inconclusive: true })
  expect(variation([-5, -4, -6])).toMatchObject({
    median: -5,
    low: -6,
    high: -4,
    inconclusive: false,
  })
  expect(variation([-1, 2, 3])).toMatchObject({ median: 2, inconclusive: true })
})
