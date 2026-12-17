import type { View } from '../../src/observer/view'

/** Independent pinhole projection for the full-frame comparisons. A
 * horizontal screen crop would miss the curvature at wide fields of view. */
export function grassDifference(
  width: number,
  height: number,
  view: View,
  still: Uint8ClampedArray,
  breeze: Uint8ClampedArray,
) {
  if (
    width * height * 4 !== still.length ||
    still.length !== breeze.length ||
    width < 1 ||
    height < 1
  )
    throw Error('Expected matching RGBA frames')
  const rad = Math.PI / 180
  const cutoff = Math.sin(-8 * rad)
  const pitch = view.altitude * rad
  const step = (2 * Math.tan((view.fov * rad) / 2)) / height
  let eligible = 0,
    changed = 0,
    protectedChanges = 0,
    sum = 0,
    peakDelta = 0
  for (let y = 0; y < height; y++) {
    const up = (height / 2 - y - 0.5) * step
    const vertical = Math.sin(pitch) + up * Math.cos(pitch)
    for (let x = 0; x < width; x++) {
      const across = (x + 0.5 - width / 2) * step
      const meadow = vertical / Math.sqrt(1 + across * across + up * up) < cutoff
      if (meadow) eligible++
      const i = (y * width + x) * 4
      const r = breeze[i]! - still[i]!,
        g = breeze[i + 1]! - still[i + 1]!,
        b = breeze[i + 2]! - still[i + 2]!
      if (!(r || g || b)) continue
      if (!meadow) protectedChanges++
      changed++
      const delta = Math.abs(2126 * r + 7152 * g + 722 * b)
      sum += delta
      peakDelta = Math.max(peakDelta, delta)
    }
  }
  return {
    eligible,
    changed,
    protectedChanges,
    meanDelta: eligible ? sum / (10000 * eligible) : 0,
    peakDelta: peakDelta / 10000,
  }
}
