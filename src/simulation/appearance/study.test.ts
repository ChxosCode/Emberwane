import { describe, expect, it } from 'vitest'
import { DEG } from '../../astronomy/frames'
import { magnitude, type Vec3 } from '../../astronomy/vector'
import { createArrivals, entryRegion } from '../arrivals'
import { compileEmission, emissionProfiles } from '../emission'
import { integrateFlight } from '../flights/exposure'
import { flightObserver } from '../flights/observer'
import { breakupDefaults, type FlightBranch } from '../fragmentation'
import {
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
  type MotionSolution,
} from '../solutions'
import { defaultAppearance, exposurePresets } from './index'
import { appearanceReading } from './diagnostics'
import { opticalProfile, sweptKernel } from './optics'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const detailed = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
const compact = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
const { instant, video } = exposurePresets
const at = start + 1189.04 // a 16 ms shutter entirely after the split
const spectrum = compileEmission({ ...emissionProfiles.depleted, lines: 1 })

// Relative to the current ray, the collinear fragment tracks lie on a
// great circle. A head-centered perspective camera maps this circle to
// a straight line. Rotate it across the detector to stress subpixel phase.
const head = observer.direction(detailed.sampleMotion(at)!.position).enu
function offset(ray: Vec3, fov: number, dpr: number) {
  const a = magnitude(head),
    b = magnitude(ray)
  const chord = Math.hypot(head.x / a - ray.x / b, head.y / a - ray.y / b, head.z / a - ray.z / b)
  return (Math.tan(2 * Math.asin(chord / 2)) * dpr * 541) / (2 * Math.tan((fov * DEG) / 2))
}

function image(flight: MotionSolution, dpr: number, fov: number, gain = 1) {
  const kernel = opticalProfile(defaultAppearance, dpr)
  const u = 0.8,
    v = 0.6
  const edge = Math.ceil(
    offset(observer.direction(flight.sampleMotion(at - 16)!.position).enu, fov, dpr) +
      2 * kernel.radius +
      2,
  )
  const n = 2 * edge + 1
  const values = new Float64Array(n * n)
  let expected = 0
  integrateFlight(
    flight,
    observer,
    at,
    (_, h, w, _s, _c, from, to) => {
      if (!from || !to) throw new Error('Missing sweep endpoints')
      const a = offset(from, fov, dpr),
        b = offset(to, fov, dpr)
      const length = Math.abs(b - a)
      const mid = (a + b) / 2
      const cx = u * mid + 0.35,
        cy = v * mid + 0.48
      const r = kernel.radius * Math.SQRT2 + length / 2
      const weight = gain * (h + w)
      expected += weight
      for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
        for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
          const X = x - cx,
            Y = y - cy
          const i = (edge + y) * n + edge + x
          values[i] =
            values[i]! + weight * sweptKernel(kernel, X * u + Y * v, Y * u - X * v, length)
        }
      }
    },
    0.2,
    spectrum,
    video,
  )
  return { values, expected, actual: values.reduce((a, b) => a + b, 0) }
}

describe('Optical study on real Geminid trajectories', () => {
  it('conserves the full shutter signal across magnification and sample density', () => {
    const base = image(compact, 1, 108)
    expect(base.expected).toBeGreaterThan(0)
    for (const [dpr, fov] of [
      [1, 30],
      [2, 30],
      [1, 2],
      [2, 2],
      [1, 1],
      [2, 1],
    ] as const) {
      const result = image(compact, dpr, fov)
      expect(result.expected).toBe(base.expected)
      expect(Math.abs(result.actual / base.expected - 1)).toBeLessThan(0.001)
    }
  })
  it('preserves the resolved profile under gain and equivalent coincident fragment grouping', () => {
    const system = compact.system!
    const [parent, group] = system.branches
    const count = group!.multiplicity
    expect(count).toBe(8)
    const children = Array.from({ length: count }, (_, i): FlightBranch => ({
      ...group!,
      id: 'child-' + i,
      multiplicity: 1,
      sampleMotion(utc) {
        const state = group!.sampleMotion(utc)
        return state && { ...state, intensity: state.intensity / count }
      },
    }))
    const explicit = { ...compact, system: { ...system, branches: [parent!, ...children] } }
    const single = image(compact, 1, 5)
    const many = image(explicit, 1, 5, 40)
    let error = 0
    for (let i = 0; i < single.values.length; i++)
      error += Math.abs(many.values[i]! / 40 - single.values[i]!)
    expect(error / single.actual).toBeLessThan(0.001)
  })
  it('resolves the grain wake before shutter blur and separates it from motion streaks', () => {
    const erosion = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('erosion') }),
    )
    const splitNow = appearanceReading(detailed, observer, detailed.peakMs, 0.2, instant)
    const grainsNow = appearanceReading(erosion, observer, start + 1018, 0.2, instant)
    expect(splitNow.instantDeg).toBeCloseTo(0, 7)
    expect(grainsNow.instantDeg).toBeCloseTo(0.051496, 5)
    expect(grainsNow.exposureDeg).toBeCloseTo(grainsNow.instantDeg!, 6)
    const a = appearanceReading(detailed, observer, detailed.peakMs, 0.2, video)
    const b = appearanceReading(erosion, observer, start + 1018, 0.2, video)
    expect(a.exposureDeg).toBeCloseTo(0.209, 2)
    expect(b.exposureDeg).toBeCloseTo(0.209, 2)
    const tracked = appearanceReading(detailed, observer, detailed.peakMs, 0.2, {
      ...video,
      tracking: true,
    })
    expect(tracked.flux).toBeCloseTo(a.flux, 10)
    expect(tracked.exposureDeg).toBeCloseTo(0, 6)
  })
})
