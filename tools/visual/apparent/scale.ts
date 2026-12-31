import { angularGain, enhancedGain, softClamp } from '../../../src/observer/diskScale'
export type Mode = 'astronomical' | 'adaptive' | 'enhanced'

const halfDegree = Math.PI / 360

function positive(value: number) {
  if (!Number.isFinite(value) || value <= 0)
    throw new RangeError('Expected a positive finite measurement')
  return value
}

function halfTangent(degrees: number) {
  if (positive(degrees) >= 180) throw new RangeError('Expected an angle below 180 degrees')
  return Math.tan(degrees * halfDegree)
}

/** Linear multiplier of the projected diameter at the optical axis.
 * Use the visible canvas height in CSS pixels, independent of the GPU buffer. */
export function scaleFactor(
  mode: Mode,
  fovDeg: number,
  viewportHeightCssPx: number,
  pxPerMm: number,
  distanceMm: number,
) {
  const lens = halfTangent(fovDeg)
  const heightMm = positive(viewportHeightCssPx) / positive(pxPerMm)
  positive(distanceMm)
  switch (mode) {
    case 'astronomical':
      return 1
    case 'adaptive':
      // Desired physical diameter / natural on-screen diameter. The
      // body's angular size cancels, so both bodies get the same gain.
      return softClamp((2 * distanceMm * lens) / heightMm, 1, 8, 0.08)
    case 'enhanced':
      // The original study held the gain fixed beyond its 72° anchor.
      return enhancedGain(Math.min(72, fovDeg), viewportHeightCssPx, pxPerMm * distanceMm)
    default:
      throw new RangeError('Unknown apparent scale mode')
  }
}

/** Convert linear gain to the angular radius multiplier used by the shaders. */
export function angularFactor(diameterDeg: number, scale: number) {
  halfTangent(diameterDeg)
  return angularGain(diameterDeg, positive(scale))
}

/** Centered disk diameter on the canvas in CSS pixels, excluding glare. */
export function projectedDiameter(
  diameterDeg: number,
  scale: number,
  fovDeg: number,
  viewportHeightCssPx: number,
) {
  return (
    (positive(viewportHeightCssPx) * halfTangent(diameterDeg) * positive(scale)) /
    halfTangent(fovDeg)
  )
}

/** Width on a plane normal to the line of sight at the given distance, in mm. */
export function physicalDiameter(diameterDeg: number, distanceMm: number) {
  return 2 * positive(distanceMm) * halfTangent(diameterDeg)
}

/** Vertical angle in degrees subtended by the canvas at the observer's eye. */
export function matchedFov(heightCssPx: number, pxPerMm: number, distanceMm: number) {
  return (
    Math.atan(positive(heightCssPx) / positive(pxPerMm) / (2 * positive(distanceMm))) / halfDegree
  )
}
