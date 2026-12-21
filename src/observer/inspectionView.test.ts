import { describe, expect, it } from 'vitest'
import { enuToEcef } from '../astronomy/earth'
import { observeAt } from '../astronomy/observation'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { createFlight } from '../simulation/flights/model'
import { flightObserver } from '../simulation/flights/observer'
import {
  empiricalSolution,
  numericalSolution,
  solveTrace,
  type FlightSolution,
} from '../simulation/solutions'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import {
  fitTrajectory,
  flightDirection,
  solutionPath,
  pickFlight,
  viewedFlights,
  type Project,
} from './inspectionView'
import { wideFov, maxFov } from './view'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
const empirical = empiricalSolution(entry)!
const thermal = numericalSolution(solveTrace(entry, 'thermal'))
const classical = numericalSolution(solveTrace(entry, 'classical'))
const sky = observeAt({ site, epochUtcMs: epoch }, 0)
const env = environment(sky)
const open = { width: 1, height: 1, alpha: Uint8Array.of(0) }
const covered = { ...open, alpha: Uint8Array.of(255) }
const project: Project = ({ azimuthDeg, altitudeDeg }) => ({ x: azimuthDeg, y: altitudeDeg })

// Fixed northward range. Vary east and up to test paths across north
// and the horizon independently of any one physical model.
function segment(x: number, z: number, dx: number, dz: number): FlightSolution {
  return {
    ...empirical,
    endMs: epoch + 1000,
    sampleMotion(t) {
      const u = (t - epoch) / 1000
      return {
        position: enuToEcef({ x: x + dx * u, y: 100, z: z + dz * u }, site),
        intensity: 1,
        velocity: entry.velocityEcefKmS,
      }
    },
  }
}

describe('Framing and projecting inspected trajectories', () => {
  it('resolves a one-degree slice of a long guide without inventing an endpoint', () => {
    const nearNorth = segment(-50, 10, 100, 0)
    const guide = solutionPath(
      nearNorth,
      observer,
      (h) => (Math.abs(h.azimuthDeg - 1.7) < 0.5 ? project(h) : null),
      open,
      1,
    )
    expect(guide.path).toMatch(/^M.+L/)
    expect(guide.begin).toBeNull()
    expect(guide.end).toBeNull()
  })
  it('covers the longest path independent of list ordering and respects narrow layouts', () => {
    const list = [empirical, thermal, classical]
    const frame = fitTrajectory(list, observer, 1.5)!
    expect(frame).toEqual(fitTrajectory([...list].reverse(), observer, 1.5))
    expect(frame).toEqual(fitTrajectory([classical], observer, 1.5))
    expect(frame.fov).toBe(wideFov)
    expect(frame.altitude).toBeCloseTo(44.85, 1)
    const narrow = fitTrajectory(list, observer, 0.5)!
    expect(narrow.fov).toBeGreaterThan(frame.fov)
    expect(narrow.fov).toBeLessThanOrEqual(maxFov)
    expect(narrow.azimuth).toBe(frame.azimuth)
    expect(fitTrajectory([], observer, 1)).toBeNull()
  })
  it('frames a path straddling true north and clips an underground endpoint to the horizon', () => {
    const north = fitTrajectory([segment(-50, 10, 100, 0)], observer, 1)!
    expect(Math.min(north.azimuth, 360 - north.azimuth)).toBeLessThan(0.001)
    const sinking = segment(0, 100, 0, -200)
    expect(flightDirection(sinking, observer, sinking.endMs)).toBeNull()
    const horizon = fitTrajectory([sinking], observer, 1)!
    expect(horizon.altitude).toBeCloseTo(22.5, 3)
    expect(flightDirection(thermal, observer, thermal.endMs + 1)).toBeNull()
  })
  it('keeps separate visible arcs across gaps and hides low paths under opaque terrain', () => {
    const low = segment(-50, 10, 100, 0)
    const guide = solutionPath(
      low,
      observer,
      (h) => (Math.min(h.azimuthDeg, 360 - h.azimuthDeg) < 5 ? null : project(h)),
      open,
    )
    expect(guide.id).toBe(entry.id)
    expect(guide.path.match(/M/g)).toHaveLength(2)
    expect(guide.begin!.x).toBeGreaterThan(330)
    expect(guide.end!.x).toBeLessThan(30)
    expect(solutionPath(low, observer, project, covered)).toMatchObject({
      begin: null,
      end: null,
      path: '',
    })
  })
})

describe('Recent meteor selection', () => {
  const bright = createFlight(entry)!
  it('recovers recently emitted light only inside the current exposure, including the wake', () => {
    const hits = (at: number) => viewedFlights([bright], observer, project, open, env, at)
    expect(hits(bright.onsetMs)).toHaveLength(0)
    const recent = hits(bright.endMs + 20)
    expect(recent[0]!.flight).toBe(bright)
    expect(recent[0]!.instant).toBe(bright.peakMs)
    expect(recent[0]!.mag).toBeCloseTo(0.82, 2)
    expect(hits(bright.endMs + LIGHT_HISTORY_MS + 1)).toHaveLength(0)
  })
  it('orders visible candidates by received brightness and excludes off-camera or too-faint events', () => {
    const faint = { ...bright, peakIntensity: bright.peakIntensity / 2 }
    const list = [faint, bright]
    const hits = viewedFlights(list, observer, project, open, env, bright.peakMs)
    expect(hits[0]!.flight).toBe(bright)
    expect(hits[0]!.mag).toBeLessThan(hits.find((h) => h.flight === faint)!.mag)
    expect(hits.every((h, i) => !i || h.mag >= hits[i - 1]!.mag)).toBe(true)
    expect(viewedFlights(list, observer, () => null, open, env, bright.peakMs)).toHaveLength(0)
    const harsh = environment(sky, { ...defaultConditions, limit: -5 })
    expect(viewedFlights(list, observer, project, open, harsh, bright.peakMs)).toHaveLength(0)
  })
})

it('picks the nearest meteor and inspects its brightest local sample, with stable ties', () => {
  const hit = (id: string, x: number, mag: number, instant = epoch) => ({
    flight: { ...thermal, entry: { ...entry, id } },
    instant,
    x,
    y: 50,
    mag,
  })
  const closer = hit('a', 50.1, 4)
  const brighter = hit('b', 51, -5)
  const peak = hit('a', 51.5, -3, epoch + 58)
  const outside = hit('a', 52.1, -8)
  const tied = hit('c', 50.1, -3)
  const nearby = [brighter, peak, closer, tied, outside]
  expect(pickFlight(nearby, 500, 250, 1000, 500)).toBe(peak)
  expect(pickFlight(nearby.reverse(), 500, 250, 1000, 500)).toBe(peak)
  expect(pickFlight([closer, brighter, outside], 500, 250, 1000, 500)).toBe(closer)
  expect(pickFlight([closer, hit('d', 50.1, 1)], 500, 250, 1000, 500)?.flight.entry.id).toBe('d')
  expect(pickFlight(nearby, 500, 270, 1000, 500)).toBeUndefined()
  expect(pickFlight([closer, hit('a', 50.1, 4, epoch + 1)], 500, 250, 1000, 500)?.instant).toBe(
    epoch + 1,
  )
})
