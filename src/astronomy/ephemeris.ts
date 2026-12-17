import {
  AstroTime,
  Body,
  e_tilt,
  HelioVector,
  KM_PER_AU,
  RotateVector,
  Rotation_EQJ_ECL,
  Rotation_EQJ_EQD,
  SiderealTime,
  SunPosition,
  Vector,
  type RotationMatrix,
} from 'astronomy-engine'
import { DEG, rotate, transformBasis, unrotate, wrapDegrees, type Basis } from './frames'
import { J2000_JD, J2000_NOON_UTC_MS, MS_PER_DAY, julianDateUtc, ttMinusUtcSeconds } from './time'
import type { Vec3 } from './vector'

const axes: Basis = [
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 },
]

// Isolate the library's time, vector and rotation conventions at this boundary.
function basisOf(rotation: RotationMatrix, time: AstroTime): Basis {
  return transformBasis(axes, (v) => {
    const { x, y, z } = RotateVector(rotation, new Vector(v.x, v.y, v.z, time))
    return { x, y, z }
  })
}

// Galactic axes in ICRS, Gaia DR3 §4.1.7, Eq. 4.62. Match the SVS map
// and Hipparcos stars. Astronomy Engine's Galactic origin differs by ~9″.
export const galacticToEci: Basis = [
  { x: -0.0548755604162154, y: -0.873437090234885, z: -0.4838350155487132 },
  { x: 0.4941094278755837, y: -0.4448296299600112, z: 0.746982244497219 },
  { x: -0.8676661490190047, y: -0.1980763734312015, z: 0.4559837761750669 },
]
const equatorToEcliptic = Rotation_EQJ_ECL()

export interface EarthOrientation {
  readonly gastDeg: number
  readonly eciToEcefBasis: Basis
}

/** Earth-centered J2000 mean equatorial → true equator of date → rotating Earth.
 * UTC approximates UT1. Polar motion is neglected. */
export function ephemerisAt(utcMs: number) {
  if (!Number.isFinite(utcMs) || Math.abs(utcMs) > 8.64e15)
    throw new RangeError('Invalid UTC instant')
  const time = new AstroTime((utcMs - J2000_NOON_UTC_MS) / MS_PER_DAY)
  // Keep UT1 and TT separate without modifying the library's global ΔT function.
  const offset = ttMinusUtcSeconds(utcMs)
  if (offset !== null) time.tt = time.ut + offset / 86400
  // Astronomy Engine reuses nutation within 1e-6 days of its last sample.
  // Displace that cache so the last caller (including SunPosition, which
  // offsets time by ~499 s) cannot change the last bits of an entry position.
  e_tilt(time.AddDays(1))
  const gastDeg = SiderealTime(time) * 15
  const cos = Math.cos(gastDeg * DEG)
  const sin = Math.sin(gastDeg * DEG)
  const trueEquator = basisOf(Rotation_EQJ_EQD(time), time)
  const eciToEcefBasis = transformBasis(trueEquator, ({ x, y, z }) => ({
    x: cos * x + sin * y,
    y: -sin * x + cos * y,
    z,
  }))

  // Meteor calendars use J2000 solar longitude. The apparent equinox of date
  // drifts relative to that frame and must not be used to index shower data.
  const earth = HelioVector(Body.Earth, time)
  const ecliptic = RotateVector(equatorToEcliptic, earth)
  return {
    utcMs,
    jdUtc: julianDateUtc(utcMs),
    jdTt: J2000_JD + time.tt,
    gastDeg,
    eciToEcefBasis,
    solarLongitudeJ2000Deg: wrapDegrees(Math.atan2(-ecliptic.y, -ecliptic.x) / DEG),
    // SunPosition internally shifts its argument by light travel time using
    // the library's ΔT model. Anchor that calculation to our TT instant.
    solarLongitudeApparentDeg: SunPosition(AstroTime.FromTerrestrialTime(time.tt)).elon,
    sunEciKm: { x: -earth.x * KM_PER_AU, y: -earth.y * KM_PER_AU, z: -earth.z * KM_PER_AU },
  }
}

/** Positions in km or directions. Velocities also require a rotation-rate term. */
export function eciToEcef(v: Vec3, orientation: EarthOrientation) {
  return rotate(v, orientation.eciToEcefBasis)
}

export function ecefToEci(v: Vec3, orientation: EarthOrientation) {
  return unrotate(v, orientation.eciToEcefBasis)
}
