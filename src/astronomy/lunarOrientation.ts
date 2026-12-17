import { AstroTime, Body, RotationAxis } from 'astronomy-engine'
import { DEG, rotate, transformBasis, type Basis } from './frames'
import type { SkySnapshot } from './observation'
import { J2000_JD } from './time'

/** Lunar longitudes 0°, 90° east and north pole in the site's ENU axes.
 * The IAU spin W is measured eastward from the ascending node of the
 * lunar equator on the J2000 equator. The sub-observer point then falls
 * out of the actual site-to-Moon ray, with no second libration offset. */
export function lunarFrame(sky: SkySnapshot): Basis {
  const tt = AstroTime.FromTerrestrialTime(sky.jdTt - J2000_JD)
  const { ra, dec, spin, north } = RotationAxis(Body.Moon, tt)
  const a = ra * 15 * DEG,
    d = dec * DEG,
    w = (spin % 360) * DEG
  const equatorial = (angle: number) => {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    return {
      x: -c * Math.sin(a) - s * Math.sin(d) * Math.cos(a),
      y: c * Math.cos(a) - s * Math.sin(d) * Math.sin(a),
      z: s * Math.cos(d),
    }
  }
  return transformBasis([equatorial(w), equatorial(w + Math.PI / 2), north], (axis) =>
    rotate(axis, sky.eciToEnu),
  )
}
