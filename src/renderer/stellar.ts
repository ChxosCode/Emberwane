import { BufferAttribute, BufferGeometry } from 'three'
import { equatorialToEci } from '../astronomy/frames'
import type { Catalog } from './catalog'

// A restrained display palette ordered by observed B−V. These are
// chromaticity anchors, not temperatures or intrinsic stellar spectra.
const palette = [
  [-0.32, 0.63, 0.79, 1.21],
  [0, 0.76, 0.88, 1.16],
  [0.35, 0.93, 0.97, 1.05],
  [0.56, 1, 1, 1],
  [0.8, 1.05, 0.96, 0.86],
  [1.1, 1.12, 0.93, 0.74],
  [1.55, 1.21, 0.84, 0.6],
  [2.0, 1.26, 0.74, 0.51],
] as const

export function stellarTint(bv: number | null) {
  if (bv === null) return [1, 1, 1] as const
  let i = 1
  while (i < palette.length - 1 && bv > palette[i]![0]) i++
  const a = palette[i - 1]!,
    b = palette[i]!
  const t = Math.min(1, Math.max(0, (bv - a[0]) / (b[0] - a[0])))
  const mix = (j: 1 | 2 | 3) => a[j] + t * (b[j] - a[j])
  const r = mix(1),
    g = mix(2),
    blue = mix(3)
  const y = 0.212639 * r + 0.715169 * g + 0.072192 * blue
  return [r / y, g / y, blue / y] as const
}

// Independent of meteor seeds and array order. Store an exactly representable
// 24-bit phase for the shader. All frequencies make whole cycles per period.
export function phaseForHip(hip: number) {
  let n = hip ^ 0x8a1db90f
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 8) / 16777216
}

export const phasePeriodMs = 1024000

export function stellarPhase(utcMs: number, rate = 1) {
  // Stretch the period in simulation time during travel. The waves keep
  // their usual cadence on screen, with no second clock to drift on a seek.
  const period = phasePeriodMs * Math.max(1, Math.abs(rate))
  return (((utcMs % period) + period) % period) / period
}

export function scintillationGain(enabled: boolean, rate: number) {
  if (!enabled) return 0
  // Ease out over successive doublings, retaining some variation even
  // while scanning hours of sky. Slow motion keeps its full amplitude.
  const doublings = Math.log2(Math.max(1, Math.abs(rate)))
  return 1 / Math.sqrt(1 + 0.08 * doublings * doublings)
}

export function stellarGeometry(catalog: Catalog, response: BufferAttribute) {
  const geometry = new BufferGeometry()
  const positions = new Float32Array(catalog.length * 3)
  const photometry = new Float32Array(catalog.length * 2)
  const colors = new Float32Array(catalog.length * 3)
  // Recovery weights refer to this exact order, including faint sources.
  catalog.forEach((star, index) => {
    const { x, y, z } = equatorialToEci(star)
    positions.set([x, y, z], index * 3)
    photometry.set([star.magnitude, phaseForHip(star.hip)], index * 2)
    colors.set(stellarTint(star.bv), index * 3)
  })
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('photometry', new BufferAttribute(photometry, 2))
  geometry.setAttribute('starTint', new BufferAttribute(colors, 3))
  geometry.setAttribute('response', response)
  return geometry
}
