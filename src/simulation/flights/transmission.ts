import type { Vec3 } from '../../astronomy/vector'

/** Additional direct transmission in [0,1] to a finite source. The displacement
 * is east, north, up in kilometres, before pointing or lens transformations.
 * The caller already accounts for range, clear-air extinction and terrain. */
export type DirectBeam = (enuKm: Vec3, utcMs: number) => number

export function beamFraction(beam: DirectBeam, enu: Vec3, utcMs: number) {
  const fraction = beam(enu, utcMs)
  if (!(fraction >= 0 && fraction <= 1)) throw new RangeError('Invalid direct transmission')
  return fraction
}
