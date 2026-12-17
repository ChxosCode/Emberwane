import { add, dot, magnitude, subtract } from '../../astronomy/vector'
import { neutralColor } from '../emission'
import type { FlightObserver } from '../flights/observer'
import { createFlashField, type FlashSettings, type FlashSource } from '../illumination'
import { scale } from '../physics/path'
import type { FlightSolution } from '../solutions'
import { projectSky } from './harmonics'

// Only the small coefficient sets survive the projection of an emitter.
// Reuse the angular scratch buffer.
let build: ReturnType<typeof createFlashField> | undefined

// All Thermal branches follow the same straight Earth-fixed path. Only
// the response per unit light varies smoothly along that path, even at
// a split. Preserve every branch's actual position, power and ownership
// at the queried UTC rather than interpolating a sampled light curve.
function skyAlongPath(
  { entry }: FlightSolution,
  observer: FlightObserver,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
) {
  const origin = observer.direction(entry.positionEcefKm).enu
  const ahead = observer.direction(add(entry.positionEcefKm, entry.velocityEcefKmS)).enu
  const v = subtract(ahead, origin)
  const axis = scale(v, 1 / magnitude(v))
  const closest = subtract(origin, scale(axis, dot(origin, axis)))
  // Space samples more closely near the observer. A fixed step in asinh
  // along the ray spans at most about 8% of local range, with a 3 km soft
  // floor matching the scattering solver's near-source regularization.
  // For distant flights limit the vertical spacing near closest approach
  // to 8 km, where changing height can move a source through the horizon.
  const height = Math.max(3, magnitude(closest))
  const step = Math.min(0.08, 8 / (height * Math.max(0.25, Math.abs(axis.z))))
  const knots = new Map<number, Float32Array>()
  const atmosphere = { ...settings, mode: 'physical' as const }
  function knot(i: number) {
    let coefficients = knots.get(i)
    if (!coefficients) {
      const enu = add(closest, scale(axis, height * Math.sinh(i * step)))
      // Factor out inverse square dilution to reduce curvature in the
      // lookup. Keep the actual branch distance in the final weight.
      const lux100 = Math.max(9, dot(enu, enu)) / 10000
      build ??= createFlashField()
      const field = build(
        [{ enu, lux100, color: neutralColor }],
        atmosphere,
        extinction,
        elevationM,
      )!
      // Scattering is broadband, so apply the branch tint after lookup.
      coefficients = projectSky(field).filter((_, j) => j % 4 === 3)
      knots.set(i, coefficients)
    }
    return coefficients
  }
  function accumulate(target: Float32Array, { enu, lux100, color }: FlashSource) {
    const x = Math.asinh(dot(enu, axis) / height) / step
    const i = Math.floor(x)
    // Cubic interpolation keeps a smooth derivative near an illumination
    // peak, independently of the time order in which it is sampled.
    const a = knot(i - 1),
      b = knot(i),
      c = knot(i + 1),
      d = knot(i + 2)
    const weight = (lux100 * 10000) / Math.max(9, dot(enu, enu))
    const t = x - i,
      u = 1 - t
    const wa = -0.5 * t * u * u,
      wd = -0.5 * u * t * t,
      wb = u - 2 * wa + wd,
      wc = t + wa - 2 * wd
    for (let m = 0; m < a.length; m++) {
      const j = m * 4
      const light = weight * (wa * a[m]! + wb * b[m]! + wc * c[m]! + wd * d[m]!)
      target[j] = target[j]! + light * color[0]
      target[j + 1] = target[j + 1]! + light * color[1]
      target[j + 2] = target[j + 2]! + light * color[2]
      target[j + 3] = target[j + 3]! + light
    }
  }
  return { observer, atmosphere, extinction, elevationM, accumulate }
}

// Surface orientation, material, display gain, tint and V offset leave
// the angular response to a unit emitter unchanged.
const paths = new WeakMap<FlightSolution, ReturnType<typeof skyAlongPath>>()

/** Add a unit emitter's contribution to RGBA harmonics at any position
 * along this incoming flight. Never use for a different trajectory. */
export function skyAccumulator(
  solution: FlightSolution,
  observer: FlightObserver,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
) {
  let path = paths.get(solution)
  if (
    !path ||
    path.observer !== observer ||
    path.extinction !== extinction ||
    path.elevationM !== elevationM ||
    path.atmosphere.aerosolShare !== settings.aerosolShare ||
    path.atmosphere.directionality !== settings.directionality ||
    path.atmosphere.scaleHeightKm !== settings.scaleHeightKm
  ) {
    path = skyAlongPath(solution, observer, settings, extinction, elevationM)
    paths.set(solution, path)
  }
  return path.accumulate
}
