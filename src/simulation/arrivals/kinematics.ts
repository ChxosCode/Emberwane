import { DEG, wrapDegrees } from '../../astronomy/frames'
import type { Vec3 } from '../../astronomy/vector'

/** Linear drift per degree of J2000 solar longitude, centered on the shower. */
const kinematicFields = [
  'referenceLongitudeDeg',
  'sunRelativeLongitudeDeg',
  'longitudeDrift',
  'latitudeDeg',
  'latitudeDrift',
  'geocentricKmS',
  'speedDriftKmSPerDeg',
  'speedSigmaKmS',
  'coreScaleDeg',
  'haloScaleDeg',
  'haloWeight',
  'maxOffsetDeg',
] as const
export type Kinematics = Readonly<Record<(typeof kinematicFields)[number], number>>

// Moorhead et al. (2021), tables 1 and 2. Speed scatter is an observational
// proxy from Shober et al., table 2. See docs/kinematics.md for limitations.
export const geminidKinematics: Kinematics = Object.freeze({
  referenceLongitudeDeg: 262.2,
  sunRelativeLongitudeDeg: 207.995,
  longitudeDrift: -0.092,
  latitudeDeg: 10.466,
  latitudeDrift: -0.103,
  geocentricKmS: 33.881,
  speedDriftKmSPerDeg: 0.088,
  speedSigmaKmS: 0.47,
  coreScaleDeg: 0.26,
  haloScaleDeg: 0.53,
  haloWeight: 0.35,
  maxOffsetDeg: 3,
})

export const SPEED_SIGMA_LIMIT = 4
const obliquity = (84381.406 / 3600) * DEG // IAU 2006, mean J2000 obliquity.
const cosE = Math.cos(obliquity)
const sinE = Math.sin(obliquity)

export function validateKinematics(model: Kinematics): void {
  for (const key of kinematicFields)
    if (!Number.isFinite(model[key])) throw new RangeError('Non-finite kinematics field: ' + key)
  if (Math.abs(model.latitudeDeg) > 90) throw new RangeError('Invalid ecliptic latitude')
  if (model.speedSigmaKmS < 0 || model.geocentricKmS <= SPEED_SIGMA_LIMIT * model.speedSigmaKmS) {
    throw new RangeError('Geocentric speeds must remain positive')
  }
  if (
    model.maxOffsetDeg < 0 ||
    model.maxOffsetDeg >= 90 ||
    model.coreScaleDeg < 0 ||
    model.haloScaleDeg < 0
  ) {
    throw new RangeError('Invalid radiant dispersion')
  }
  if (model.haloWeight < 0 || model.haloWeight > 1) throw new RangeError('Invalid halo weight')
}

/** Unit ECI vector toward the source. Incoming travel is in the opposite direction. */
export function meanStream(model: Kinematics, longitudeDeg: number) {
  if (!Number.isFinite(longitudeDeg)) throw new RangeError('Invalid solar longitude')
  const delta = wrapDegrees(longitudeDeg - model.referenceLongitudeDeg + 180) - 180
  // Undo the Sun-relative subtraction before rotating from ecliptic to equatorial.
  const lon = (longitudeDeg + model.sunRelativeLongitudeDeg + delta * model.longitudeDrift) * DEG
  const lat = (model.latitudeDeg + delta * model.latitudeDrift) * DEG
  const geocentricKmS = model.geocentricKmS + delta * model.speedDriftKmSPerDeg
  if (Math.abs(lat) > Math.PI / 2 || geocentricKmS <= SPEED_SIGMA_LIMIT * model.speedSigmaKmS) {
    throw new RangeError('Drift exceeds valid range of stream model')
  }
  const x = Math.cos(lat) * Math.cos(lon)
  const y = Math.cos(lat) * Math.sin(lon)
  const z = Math.sin(lat)
  const radiant = { x, y: y * cosE - z * sinE, z: y * sinE + z * cosE }
  return { radiant, geocentricKmS }
}

// Invert a bounded Rayleigh CDF without accumulating a point mass at the cutoff.
function rayleigh(scale: number, limit: number, uniform: number) {
  if (scale === 0 || limit === 0) return 0
  const cdf = -Math.expm1(-0.5 * (limit / scale) ** 2)
  return scale * Math.sqrt(-2 * Math.log1p(-uniform * cdf))
}

function offsetDirection({ x, y, z }: Vec3, angle: number, bearing: number): Vec3 {
  // Rotate on the sphere in an orthonormal tangent basis, including at the poles.
  const radius = Math.hypot(x, y)
  const eastX = radius ? -y / radius : 1
  const eastY = radius ? x / radius : 0
  const east = Math.sin(angle) * Math.cos(bearing)
  const north = Math.sin(angle) * Math.sin(bearing)
  const forward = Math.cos(angle)
  return {
    x: x * forward + eastX * east - z * eastY * north,
    y: y * forward + eastY * east + z * eastX * north,
    z: z * forward + radius * north,
  }
}

/** Uniform draws on (0, 1). Direction and speed use independent event streams. */
export function sampleStream(
  model: Kinematics,
  mean: ReturnType<typeof meanStream>,
  angularRandom: () => number,
  speedRandom: () => number,
) {
  const scale = angularRandom() < model.haloWeight ? model.haloScaleDeg : model.coreScaleDeg
  const offsetDeg = rayleigh(scale, model.maxOffsetDeg, angularRandom())
  const radiant = offsetDirection(mean.radiant, offsetDeg * DEG, 2 * Math.PI * angularRandom())
  // Box–Muller with a bounded radial variate keeps a fixed cost per event.
  const normal =
    rayleigh(1, SPEED_SIGMA_LIMIT, speedRandom()) * Math.cos(2 * Math.PI * speedRandom())
  const geocentricKmS = mean.geocentricKmS + normal * model.speedSigmaKmS
  return { radiant, geocentricKmS, offsetDeg }
}
