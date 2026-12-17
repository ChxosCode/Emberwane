import { DEG } from '../astronomy/frames'
import type { AppearanceSettings } from '../simulation/appearance'
import type { AngularSample } from '../simulation/appearance/diagnostics'
import { opticalProfile, peakLevel, sweptKernel } from '../simulation/appearance/optics'

/** Central perspective scale in CSS pixels. Projections of long arcs are
 * nonlinear. The observer's actual angular measurements stay independent. */
export function focalLengthPx(height: number, fov: number) {
  return height / (2 * Math.tan(0.5 * fov * DEG))
}

export function angleLabel(angle: number | null) {
  if (angle === null) return '—'
  if (Math.abs(angle) < 1 / 60) return (angle * 3600).toFixed(2) + '″'
  if (Math.abs(angle) < 1) return (angle * 60).toFixed(2) + '′'
  return angle.toFixed(3) + '°'
}

// Match contrastGain in illumination.glsl at the anchor direction. This
// readout estimates a centered view, without reading back WebGL pixels.
function contrast(skyMag: number) {
  const d = Math.max(0, 21.6 - skyMag)
  const x = Math.max(0, Math.min(1, (d - 5) / 10))
  return 2 ** (-1.32877 * d * (0.64 + 0.19 * x * x * (3 - 2 * x)))
}

/** Longitudinal slice through the Refined optical image, in a virtual
 * camera aimed at the leader. Positive distances point back along the path.
 * This is a diagnostic of a single event, not a pixel measurement of the
 * combined scene. Use a fixed sample budget so zoom never allocates a
 * texture proportional to trail length. */
export function profileSlice(
  samples: readonly AngularSample[],
  lens: AppearanceSettings,
  focal: number,
  dpr: number,
  enhanced: boolean,
  skyMag: number,
) {
  if (!samples.length || lens.optics === 'reference' || !(focal > 0)) return null
  const profile = opticalProfile(lens, dpr)
  let lo = 0,
    hi = 0
  const x = (a: number) => focal * dpr * Math.tan(a * DEG)
  for (const p of samples) {
    if (Math.max(Math.abs(p.startDeg), Math.abs(p.endDeg)) >= 89) return null
    const a = x(p.startDeg),
      b = x(p.endDeg)
    lo = Math.min(lo, a, b)
    hi = Math.max(hi, a, b)
  }
  const pad = Math.max(6 * dpr, 0.85 * profile.radius)
  hi += pad
  lo -= pad
  const bins = 1 + 2 * Math.min(1024, Math.max(80, Math.ceil((hi - lo) / profile.sigma[0])))
  const y = new Float64Array(bins)
  const step = (hi - lo) / (bins - 1)
  for (const p of samples) {
    const a = x(p.startDeg),
      b = x(p.endDeg)
    const mid = (a + b) * 0.5,
      length = Math.abs(a - b)
    const radius = length * 0.5 + profile.radius
    const start = Math.max(0, Math.ceil((mid - radius - lo) / step))
    const stop = Math.min(bins - 1, Math.floor((mid + radius - lo) / step))
    for (let i = start; i <= stop; i++) {
      y[i] = y[i]! + p.weight * sweptKernel(profile, lo + i * step - mid, 0, length)
    }
  }
  const gain = (enhanced ? 40 : 1) * dpr * dpr * contrast(skyMag)
  let brightest = 0
  const levels = Array.from(y, (v, i) => {
    if (v > y[brightest]!) brightest = i
    return peakLevel(v * gain)
  })
  return {
    levels,
    peak: levels[brightest]!,
    brightestDeg: Math.atan((lo + brightest * step) / (focal * dpr)) / DEG,
    anchor: (0 - lo) / (hi - lo),
    widthPx: (hi - lo) / dpr,
    // An extremely long path may undersample a narrow peak.
    coarse: step > profile.sigma[0],
  }
}
