import { observerXYZ } from './cie'

/** Linear sRGB. A model color has Y = 1 and may be outside the screen gamut. */
export type RGB = readonly [number, number, number]
export const neutralColor: RGB = Object.freeze([1, 1, 1])
export const firstNm = 380
export const lastNm = 780
export const samples = lastNm - firstNm + 1

function tristimulus(spectrum: Float64Array) {
  if (spectrum.length !== samples) throw new RangeError('Expected 380–780 nm at 1 nm intervals')
  let x = 0,
    y = 0,
    z = 0
  for (let i = 0; i < spectrum.length; i++) {
    const ray = spectrum[i]!
    if (!(ray >= 0)) throw new RangeError('Invalid spectral sample')
    x += ray * observerXYZ[i * 3]!
    y += ray * observerXYZ[i * 3 + 1]!
    z += ray * observerXYZ[i * 3 + 2]!
  }
  if (!Number.isFinite(x + y + z)) throw new RangeError('Spectral integral overflow')
  return { x, y, z }
}

/** Relative photopic Y for energy in 1 nm bins. */
export function spectrumY(spectrum: Float64Array) {
  return tristimulus(spectrum).y
}

// CSS Color 4: D65 XYZ → linear sRGB. Divide by Y once, after summing
// radiance across wavelengths. Clipping here would bias additive mixtures.
export function spectrumColor(spectrum: Float64Array): RGB {
  const { x, y, z } = tristimulus(spectrum)
  if (y === 0) throw new RangeError('A dark spectrum has no chromaticity')
  const X = x / y,
    Z = z / y
  return [
    3.2409699419045226 * X - 1.537383177570094 - 0.4986107602930034 * Z,
    -0.9692436362808796 * X + 1.8759675015077202 + 0.04155505740717559 * Z,
    0.05563007969699366 * X - 0.20397695888897652 + 1.0569715142428786 * Z,
  ]
}

/** Chromatic part only. The observer applies gray extinction separately. */
export function redden(color: RGB, lossMag: number): RGB {
  if (!(lossMag >= 0 && Number.isFinite(lossMag))) throw new RangeError('Invalid atmospheric loss')
  if (!lossMag) return color
  // The sky shader's tint models nonnegative primaries. For a narrow
  // spectrum, offset into that domain before applying it. Otherwise Y could
  // change sign near the horizon. Restore the extended gamut after scaling.
  const offset = -Math.min(0, color[0], color[1], color[2])
  const r = color[0] + offset
  const g = (color[1] + offset) * 2 ** (-0.105 * lossMag)
  const b = (color[2] + offset) * 2 ** (-0.25 * lossMag)
  const y = 0.21263900587151027 * r + 0.715168678767756 * g + 0.07219231536073371 * b
  const scale = (1 + offset) / y
  if (!Number.isFinite(scale)) return neutralColor // Complete attenuation in the remaining channels.
  return [r * scale - offset, g * scale - offset, b * scale - offset]
}

function encode(value: number) {
  const bounded = Math.min(1, Math.max(0, value))
  const srgb = bounded <= 0.0031308 ? 12.92 * bounded : 1.055 * bounded ** (1 / 2.4) - 0.055
  return Math.round(srgb * 255)
    .toString(16)
    .padStart(2, '0')
}

/** Diagnostic preview at Y = 0.5. Compress toward neutral just enough
 * to fit all three channels, preserving Y and the direction of the tint. */
export function swatch(color: RGB) {
  const [r, g, b] = color
  const scale = 0.5 / Math.max(1, Math.abs(r - 1), Math.abs(g - 1), Math.abs(b - 1))
  const channel = (v: number) => encode(0.5 + scale * (v - 1))
  return ('#' + channel(r) + channel(g) + channel(b)).toUpperCase()
}
