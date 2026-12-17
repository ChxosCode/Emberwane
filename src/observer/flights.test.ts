import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { createFlight } from '../simulation/flights/model'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { flightObserver } from '../simulation/flights/observer'
import {
  brightestEntry,
  createFlightView,
  flightCursor,
  projectGuide,
  replayStart,
} from './flights'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8)
const entries = createArrivals(837294).between(epoch, epoch + 60_000, entryRegion(site, 150))
const first = createFlight(entries[0]!)!

describe('luminous sky map', () => {
  it('selects the strongest range-corrected peak without changing the timeline', () => {
    const observer = flightObserver(site)
    const originals = [...entries]
    const brightest = brightestEntry(entries, site)
    const values = entries
      .map((e) => createFlight(e)!)
      .map((f) => observer.measure(f, f.peakMs).received)
    expect(brightest).toBe(entries[values.indexOf(Math.max(...values))])
    expect(entries).toEqual(originals)
    expect(brightestEntry([], site)).toBeUndefined()
  })

  it('preserves the selected flight when changing display gain or seeking across hours', () => {
    const view = createFlightView(site, 837294)
    const at = (t: number, mag = false) => view.sample(t, 0.2, mag).flights
    const before = at(first.peakMs)
    expect(before).toContainEqual(first)
    expect(at(first.endMs + 100)).toContainEqual(first)
    expect(at(first.endMs + LIGHT_HISTORY_MS + 1)).not.toContainEqual(first)
    at(first.peakMs + 4 * 3600000)
    expect(at(first.peakMs, true)).toEqual(before)
    expect(view.sample(first.peakMs, 10, false).flights).toEqual(
      before.filter((f) => f.entry.massMg >= 10),
    )
  })

  it('clamps entry and completion and skips whole loops without accumulating frame deltas', () => {
    const stop = first.endMs + LIGHT_HISTORY_MS
    const start = replayStart(first)
    expect(flightCursor(first, first.entry.utcMs - 100, false).utcMs).toBe(first.entry.utcMs)
    expect(flightCursor(first, first.peakMs, true).utcMs).toBe(first.peakMs)
    expect(flightCursor(first, stop + 300, false)).toEqual({ utcMs: stop, finished: true })
    expect(flightCursor(first, stop + (stop - start) * 1024 + 20, true)).toEqual({
      utcMs: start + 20,
      finished: false,
    })
  })

  it('clips a guide without connecting separated arcs or showing hidden tracks', () => {
    const observer = flightObserver(site)
    const guide = projectGuide(
      first,
      observer,
      ({ azimuthDeg, altitudeDeg }) => ({ x: azimuthDeg, y: altitudeDeg }),
      true,
    )
    expect(guide.begin?.x).toBeCloseTo(observer.measure(first, first.onsetMs).azimuthDeg)
    expect(guide.end?.y).toBeCloseTo(observer.measure(first, first.endMs).altitudeDeg)
    const zoomed = projectGuide(
      first,
      observer,
      ({ azimuthDeg, altitudeDeg }) => ({ x: azimuthDeg, y: altitudeDeg }),
      true,
      2,
    )
    expect(zoomed.begin).toEqual(guide.begin)
    expect(zoomed.end).toEqual(guide.end)
    expect(zoomed.path.split('L').length).toBeGreaterThan(guide.path.split('L').length * 10)
    let n = 0
    const gaps = projectGuide(first, observer, () => (++n === 15 ? null : { x: n, y: n }), true)
    expect(gaps.path.split('M')).toHaveLength(3)
    expect(projectGuide(first, observer, () => null, false).path).toBe('')
  })
})
