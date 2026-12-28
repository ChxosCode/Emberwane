import { KM_PER_AU } from 'astronomy-engine'
import { DEG } from '../frames'
import { MS_PER_DAY } from '../time'
import { magnitude } from '../vector'
import { cometCatalog, type CometId } from './catalog'
import { photometry } from './photometry'
import { trajectoryAt } from './trajectory'

// C.2.1 appearance study. See docs/comet-activity.md for the source observations,
// projection conventions and distinctions between estimates and art direction.
// Days from perihelion, characteristic coma diameter in thousands of km,
// degree of condensation (0–9), relative dust and gas activity (0–1), and
// provisional angular scales of the dust and plasma profiles in degrees.
// These last two describe the projected illustration, not visibility limits.
type Knot = readonly [number, number, number, number, number, number, number]
const profiles: Record<CometId, readonly Knot[]> = {
  'hale-bopp': [
    [-91, 1450, 5.1, 0.12, 0.1, 2, 2.4],
    [-60, 1620, 6.7, 0.26, 0.32, 4, 6],
    [-31, 1590, 7.5, 0.51, 0.78, 7, 12],
    [-17, 1540, 7.9, 0.74, 1, 10, 17],
    [-6, 1490, 8, 0.91, 0.89, 13, 18],
    [0, 1470, 8, 0.99, 0.71, 15, 17],
    [6, 1470, 7.8, 1, 0.52, 19, 16],
    [16, 1400, 7.4, 0.86, 0.3, 17, 13],
    [30, 1280, 6.6, 0.54, 0.09, 12, 6],
    [50, 1150, 5.4, 0.2, 0.028, 5, 2],
    [92, 1030, 4.6, 0.034, 0.012, 1.4, 0.7],
  ],
  neowise: [
    [-34, 332, 4.8, 0.016, 0.04, 0.5, 0.3],
    [-23, 380, 5.3, 0.04, 0.08, 0.8, 0.55],
    [-6, 275, 6.6, 0.21, 0.35, 1.3, 1.2],
    [0, 195, 7.9, 0.57, 0.69, 1.7, 2.3],
    [3.7, 245, 7.7, 0.74, 0.81, 3.1, 3.5],
    [7, 332, 7.6, 0.89, 0.96, 6.3, 7],
    [12, 394, 7.4, 1, 1, 12.6, 11],
    [16, 393, 7, 0.92, 0.76, 14, 12],
    [20, 382, 6.5, 0.7, 0.4, 10.5, 9],
    [28, 370, 5.7, 0.22, 0.12, 2.4, 3],
    [47, 467, 4, 0.034, 0.026, 0.52, 0.37],
    [90, 400, 2, 0.002, 0.004, 0.1, 0.07],
  ],
  mcnaught: [
    [-44, 234, 5.4, 0.004, 0.012, 0.18, 0.16],
    [-15, 180, 7.8, 0.07, 0.14, 0.65, 0.5],
    [-6, 152, 8.2, 0.28, 0.53, 2.6, 2.7],
    [-2, 139, 8.5, 0.61, 0.87, 6, 5],
    [0, 131, 8.6, 0.8, 1, 8, 6],
    [2, 136, 8.8, 0.9, 0.92, 11, 6.6],
    [5, 151, 8.9, 0.98, 0.7, 22, 6.1],
    [7, 165, 8.9, 1, 0.56, 29, 5.3],
    [12, 207, 8.6, 0.79, 0.36, 32, 4.4],
    [23, 314, 7.9, 0.37, 0.14, 29, 2.6],
    [33, 380, 7.3, 0.16, 0.075, 24, 1.6],
    [47, 444, 6.5, 0.04, 0.032, 7.5, 0.7],
    [56, 495, 5.8, 0.009, 0.012, 2.4, 0.4],
    [67, 525, 4, 0.003, 0.006, 1.1, 0.2],
    [80, 514, 3.1, 0.001, 0.002, 0.6, 0.12],
  ],
}

// Shape-preserving cubic tangents. A local extremum has zero slope. The
// harmonic mean of adjacent secants avoids negative activity between samples.
function profileAt(series: readonly Knot[], day: number) {
  let i = 0
  while (i + 2 < series.length && day > series[i + 1]![0]) i++
  const a = series[i]!,
    b = series[i + 1]!,
    span = b[0] - a[0]
  const t = Math.min(1, Math.max(0, (day - a[0]) / span))
  return (k: 1 | 2 | 3 | 4 | 5 | 6) => {
    const slope = (x: Knot, y: Knot) => (y[k] - x[k]) / (y[0] - x[0])
    function tangent(j: number) {
      const left = series[j - 1],
        mid = series[j]!,
        right = series[j + 1]
      if (!left || !right) return slope(a, b)
      const u = slope(left, mid),
        v = slope(mid, right)
      return u * v > 0 ? (2 * u * v) / (u + v) : 0
    }
    return (
      a[k] +
      (b[k] - a[k]) * t * t * (3 - 2 * t) +
      span * t * (1 - t) * ((1 - t) * tangent(i) - t * tangent(i + 1))
    )
  }
}

/** A common Earth-view realization. Moving around the Earth changes the
 * projected directions and the foreground, never the source activity. */
export function activityAt(id: CometId, utcMs: number) {
  const a = cometCatalog.find((c) => c.id === id)
  if (!a) return null
  const geometry = trajectoryAt(a, utcMs)
  if (!geometry) return null
  const days = (utcMs - a.perihelionUtcMs) / MS_PER_DAY
  const deltaAu = magnitude(geometry.eciKm) / KM_PER_AU
  const { heliocentricAu: rAu, phaseDeg } = geometry
  const profile = profileAt(profiles[id], days)
  const comaDiameterKm = profile(1) * 1000
  const comaDiameterDeg = (2 * Math.atan(comaDiameterKm / (2 * deltaAu * KM_PER_AU))) / DEG
  const photo = photometry(id, utcMs, rAu, deltaAu, phaseDeg)
  return {
    id,
    utcMs,
    days,
    rAu,
    deltaAu,
    phaseDeg,
    ...photo,
    // Integrated visual coma signal, relative to a magnitude-zero source.
    comaFlux: 10 ** (-0.4 * photo.magnitude),
    comaDiameterKm,
    comaDiameterDeg,
    condensation: profile(2),
    dustActivity: profile(3),
    gasActivity: profile(4),
    dustLengthDeg: profile(5),
    plasmaLengthDeg: profile(6),
  }
}

export type CometActivity = NonNullable<ReturnType<typeof activityAt>>
