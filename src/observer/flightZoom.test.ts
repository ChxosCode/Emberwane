import { expect, it } from 'vitest'
import { graphZoomStep, minimumSpanMs, zoomFlight } from './flightZoom'

const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const flight = { start, stop: start + 2736.36, utcMs: start + 1178 }

it('keeps the cursor anchored and releases the window at the full duration', () => {
  const { stop, utcMs } = flight
  const [left, right] = zoomFlight(flight, null, 1 / graphZoomStep, utcMs)!
  expect(right - left).toBeCloseTo((stop - start) / graphZoomStep, 3)
  expect((utcMs - left) / (right - left)).toBeCloseTo((utcMs - start) / (stop - start), 6)
  expect(zoomFlight(flight, [left, right], graphZoomStep, utcMs)).toBeNull()
})

it('keeps every zoom step inside the flight even with an off-cursor wheel or pinch', () => {
  for (const utcMs of [start, flight.utcMs, flight.stop]) {
    for (const anchor of [start, flight.utcMs, flight.stop]) {
      const cursor = { ...flight, utcMs }
      const range = zoomFlight(cursor, null, 0.0001, anchor)!
      expect(range[0]).toBeGreaterThanOrEqual(start)
      expect(range[1]).toBeLessThanOrEqual(flight.stop)
      expect(range[0]).toBeLessThanOrEqual(utcMs)
      expect(range[1]).toBeGreaterThanOrEqual(utcMs)
      expect(range[1] - range[0]).toBe(minimumSpanMs)
      expect(zoomFlight(cursor, range, 1 / graphZoomStep, utcMs)).toBe(range)
    }
  }
})

it('leaves short or empty flights at full range', () => {
  for (const duration of [0, 14, 20]) {
    expect(zoomFlight({ start, stop: start + duration, utcMs: start }, null, 0.5, start)).toBeNull()
  }
})
