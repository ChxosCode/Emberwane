import { BufferAttribute, DynamicDrawUsage } from 'three'

/** Signed magnitude margins in the exact order of the local catalog.
 * Both arrays are physical predictions. Diagnostic gain is display-only. */
export interface PerceptionPreview {
  readonly margins: Float32Array
  readonly baselineMargins: Float32Array
  readonly deficitMag: number
  readonly diagnostic: boolean
}

/** Compare two smooth thresholds, normalized to the original image. At a
 * margin of zero the sigmoid reaches 1/2. Use the ratio's limiting form
 * for deeply subthreshold stars to avoid dividing by a vanishing signal. */
export function starResponse(baseline: number, current: number) {
  if (!Number.isFinite(baseline)) return 0
  if (current >= baseline) return 1
  if (!Number.isFinite(current)) return 0
  if (baseline < -4) return Math.exp(10 * (current - baseline))
  return (1 + Math.exp(-10 * baseline)) / (1 + Math.exp(-10 * current))
}

/** No feedback from the displayed frame. A backward seek and a forward
 * seek to the same margins produce the same vertex weights. */
export function createPerception(count: number) {
  const weights = new Float32Array(count).fill(1)
  const response = new BufferAttribute(weights, 1).setUsage(DynamicDrawUsage)
  const faintGain = { value: 1 }
  function update(preview?: PerceptionPreview | null) {
    faintGain.value = 1
    if (!preview) return false
    const { margins, baselineMargins, deficitMag, diagnostic } = preview
    if (margins.length !== count || baselineMargins.length !== count)
      throw new RangeError('Perception and stellar catalog lengths differ')
    if (!(deficitMag >= 0 && Number.isFinite(deficitMag)))
      throw new RangeError('Invalid perception deficit')
    // Margins already include the physical deficit once. Only the delayed
    // component receives a total 3× emphasis in the diagnostic image.
    const extra = diagnostic ? 2 * deficitMag : 0
    let changed = false
    for (let i = 0; i < count; i++) {
      const baseline = baselineMargins[i]!
      const gain = starResponse(baseline, margins[i]! - extra)
      weights[i] = gain
      // Never activate a preview solely because some stars are masked.
      if (Number.isFinite(baseline) && gain < 1) changed = true
    }
    if (!changed && !deficitMag) return false
    response.needsUpdate = true
    // Decorative points, diffuse sky and dark terrain have no calibrated
    // stellar magnitude. Keep a bounded fraction of their contrast.
    faintGain.value = 0.3 + 0.7 * Math.exp(-0.55 * (deficitMag + extra))
    return true
  }
  return { response, faintGain, update }
}
