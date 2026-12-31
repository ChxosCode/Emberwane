export type Mode = 'astronomical' | 'adaptive' | 'enhanced'

const halfDegree = Math.PI / 360
const narrow = Math.tan(10 * halfDegree)
const wide = Math.tan(72 * halfDegree)

function positive(value: number) {
  if (!Number.isFinite(value) || value <= 0)
    throw new RangeError('Expected a positive finite measurement')
  return value
}

function halfTangent(degrees: number) {
  if (positive(degrees) >= 180) throw new RangeError('Expected an angle below 180 degrees')
  return Math.tan(degrees * halfDegree)
}

// Round the two corners of a clamp with tangent quadratics. Inside the
// limits, more than one shoulder away, the result is exactly the input.
function softClamp(x: number, low: number, high: number, shoulder: number) {
  if (x <= low - shoulder) return low
  if (x >= high + shoulder) return high
  if (x < low + shoulder) return low + (x - low + shoulder) ** 2 / (4 * shoulder)
  if (x > high - shoulder) return high - (high - x + shoulder) ** 2 / (4 * shoulder)
  return x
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
    case 'enhanced': {
      // Use the estimated viewing distance only to set the wide-field
      // anchor. Recomputing an eye-size target at every zoom would keep
      // the image stationary while the neighboring stars spread apart.
      if (fovDeg <= 10) return 1
      const gain = softClamp((2 * distanceMm * wide) / heightMm, 1, 6, 0.65)
      if (fovDeg >= 72) return gain
      // Ease at both ends in log tangent space. Even at the ceiling,
      // log(6)/(0.94 * log(wide/narrow)) < 0.91, so the centered disk
      // grows strictly as the vertical field narrows.
      const t = Math.log(lens / narrow) / Math.log(wide / narrow)
      return gain ** ((softClamp(t, 0.03, 0.97, 0.03) - 0.03) / 0.94)
    }
    default:
      throw new RangeError('Unknown apparent scale mode')
  }
}

/** Convert linear gain to the angular radius multiplier used by the shaders. */
export function angularFactor(diameterDeg: number, scale: number) {
  const radius = halfTangent(diameterDeg)
  if (scale === 1) return 1
  return Math.atan(radius * positive(scale)) / (diameterDeg * halfDegree)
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
