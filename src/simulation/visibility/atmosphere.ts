import { DEG } from '../../astronomy/frames'

// Young (1994). The input is a geometric elevation. Clamp rays
// below the local tangent plane to the horizon and test occlusion separately.
function young(cosZenith: number) {
  const c = cosZenith
  return (
    ((1.002432 * c + 0.148386) * c + 0.0096467) /
    (((c + 0.149864) * c + 0.0102963) * c + 0.000303978)
  )
}

const zenith = young(1)

export function airMass(altitudeDeg: number) {
  if (!Number.isFinite(altitudeDeg)) throw new RangeError('Invalid altitude')
  return young(Math.sin(Math.min(90, Math.max(0, altitudeDeg)) * DEG)) / zenith
}

/** Direct beam loss in magnitudes, including one air mass at the zenith. */
export function extinctionMag(altitudeDeg: number, k: number) {
  if (!(k >= 0 && Number.isFinite(k))) throw new RangeError('Invalid extinction coefficient')
  return k * airMass(altitudeDeg)
}

/** Surviving fraction of incident light for a nonnegative loss in magnitudes. */
export function transmission(lossMag: number) {
  if (!(lossMag >= 0)) throw new RangeError('Invalid extinction loss')
  return 10 ** (-0.4 * lossMag)
}
