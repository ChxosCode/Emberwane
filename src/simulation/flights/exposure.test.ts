import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { integrateFlight, LIGHT_HISTORY_MS, SHUTTER_MS } from './exposure'
import { createFlight } from './model'
import { flightObserver } from './observer'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8)
const entry = createArrivals(837294).between(epoch, epoch + 10_000, entryRegion(site, 150))[0]!
const flight = createFlight(entry)!
const observer = flightObserver(site)

function exposure(at: number, extinction = 0) {
  let head = 0
  let wake = 0
  let count = 0
  integrateFlight(
    flight,
    observer,
    at,
    (_, h, w) => {
      head += h
      wake += w
      count++
    },
    extinction,
  )
  return { head, wake, count }
}

// Independent fine-grid quadrature of the continuous shutter and wake kernels.
// Integrate the entire history including dark intervals, with no endpoint clipping.
function reference(at: number, extinction = 0) {
  const dt = 1 / 32
  let head = 0
  let wake = 0
  for (let age = dt / 2; age < LIGHT_HISTORY_MS; age += dt) {
    const reading = observer.measure(flight, at - age)
    const light = reading.received * transmission(extinctionMag(reading.altitudeDeg, extinction))
    const taper = Math.max(0, 1 - age / SHUTTER_MS)
    head += (light * dt * 0.88 * taper * 2) / SHUTTER_MS
    wake += (light * dt * 0.12 * Math.exp(-age / 32)) / 32
  }
  return { head, wake }
}

describe('short exposure and immediate wake', () => {
  it('emits only inside the luminous interval and its finite history', () => {
    for (const at of [
      flight.entry.utcMs,
      flight.onsetMs,
      flight.endMs + LIGHT_HISTORY_MS,
      flight.endMs + 2000,
    ]) {
      expect(exposure(at)).toEqual({ head: 0, wake: 0, count: 0 })
    }
    expect(exposure(flight.onsetMs + 0.5).head).toBeGreaterThan(0)
    expect(exposure(flight.endMs).head).toBeGreaterThan(0)
    const trailing = exposure(flight.endMs + SHUTTER_MS)
    expect(trailing.head).toBe(0)
    expect(trailing.wake).toBeGreaterThan(0)
    expect(exposure(flight.endMs + SHUTTER_MS + 32).wake).toBeLessThan(trailing.wake)
  })

  it('agrees with integrated linear light through both shoulders and extinction', () => {
    const peak = observer.measure(flight, flight.peakMs).received
    expect(peak).toBeGreaterThan(0)
    for (const at of [
      flight.onsetMs + 22.75,
      flight.peakMs - 10,
      flight.peakMs + 3.125,
      flight.endMs + 9.25,
      flight.endMs + 89.5,
    ]) {
      const actual = exposure(at)
      const expected = reference(at)
      // Absolute error below 0.02% of this flight's received peak.
      expect(Math.abs(actual.head - expected.head)).toBeLessThan(0.0002 * peak)
      expect(Math.abs(actual.wake - expected.wake)).toBeLessThan(0.0002 * peak)
    }
  })

  it('attenuates the head and wake once at each sampled position', () => {
    const at = flight.peakMs + 4.5
    const clear = exposure(at)
    const hazy = exposure(at, 0.6)
    const expected = reference(at, 0.6)
    expect(hazy.count).toBe(clear.count)
    for (const component of ['head', 'wake'] as const) {
      expect(hazy[component]).toBeLessThan(clear[component])
      expect(Math.abs(hazy[component] / expected[component] - 1)).toBeLessThan(0.0002)
    }
    const half = at - 0.5
    const sample = observer.measure(flight, half)
    let first: number | undefined
    integrateFlight(
      flight,
      observer,
      at,
      (_, __, ___, source) => {
        first ??= source
      },
      0.6,
    )
    expect(first).toBeCloseTo(
      sample.received * transmission(extinctionMag(sample.altitudeDeg, 0.6)),
      12,
    )
  })

  it('reconstructs identical spatial samples across different frame histories and seeks', () => {
    function read() {
      const samples: number[][] = []
      integrateFlight(flight, observer, flight.peakMs + 4.5, ({ x, y, z }, head, wake, flux) => {
        samples.push([x, y, z, head, wake, flux])
      })
      return samples
    }
    const direct = read()
    expect(direct.length).toBeGreaterThan(1)
    expect(direct[0]).not.toEqual(direct.at(-1))
    for (const fps of [24, 60, 120]) {
      for (let i = 0; i < fps; i++) exposure(flight.onsetMs + (1000 * i) / fps)
      exposure(flight.entry.utcMs - 60000)
      exposure(flight.endMs + 50)
      expect(read()).toEqual(direct)
    }
  })

  it('accumulates neither visible head nor wake on the far side of Earth', () => {
    const opposite = flightObserver({ latitudeDeg: -42, longitudeDeg: 91, elevationM: 0 })
    let count = 0
    integrateFlight(flight, opposite, flight.peakMs, () => count++)
    expect(count).toBe(0)
  })
})
