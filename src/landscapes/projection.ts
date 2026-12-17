import { DEG } from '../astronomy/frames'

/** A full turn, with the canonical mask cropped to the celestial hemisphere.
 * Plain numbers and strings also survive the worker's structured clone. */
export interface EquirectangularBand {
  readonly kind: 'equirectangular'
  readonly topDeg: number
  readonly bottomDeg: number
}

// 'valley' is the archived 120° obstruction fixture. Registered landscapes
// are full-turn bands, including Mountain Valley since obstruction v2.
export type LandscapeProjection = 'valley' | EquirectangularBand

export function band(bottomDeg: number, topDeg: number): EquirectangularBand {
  if (!(bottomDeg >= -90 && bottomDeg < 0 && topDeg > 0 && topDeg <= 90))
    throw new RangeError('Landscape band must span the horizon within −90° to 90°')
  return { kind: 'equirectangular', topDeg, bottomDeg }
}

/** By default true north is u=0.5. The original valley repeats every third of a turn. */
export function horizontalSpan(projection: LandscapeProjection) {
  return projection === 'valley' ? 120 : 360
}

export function bearingU(
  projection: LandscapeProjection,
  azimuthDeg: number,
  centerAzimuthDeg = 0,
) {
  const raw = (azimuthDeg - centerAzimuthDeg) / horizontalSpan(projection) + 0.5
  return raw - Math.floor(raw)
}

// v runs upwards. Every band mask covers [0°,topDeg], even when the
// corresponding display texture continues well below the horizon.
// Preserve the archived fixture's original texture mapping exactly.
export function horizonV(projection: LandscapeProjection) {
  return projection === 'valley' ? 0.362 : 0
}

export function valleyScale(u: number) {
  const t = Math.min(1, Math.max(0, (Math.abs(u - 0.5) - 0.28) / 0.18))
  return 1.48 - 0.25 * t * t * (3 - 2 * t)
}

export function maskV(projection: LandscapeProjection, u: number, altitudeDeg: number) {
  return projection === 'valley'
    ? 0.362 + altitudeDeg * DEG * valleyScale(u)
    : altitudeDeg / projection.topDeg
}

export function elevationAt(projection: LandscapeProjection, u: number, v: number) {
  return projection === 'valley' ? (v - 0.362) / (DEG * valleyScale(u)) : projection.topDeg * v
}
