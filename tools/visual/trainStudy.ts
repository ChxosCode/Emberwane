export type TrainReading = ReturnType<typeof trainReading>

/**
 * Fixed V10 framing, 12° vertical field. Scale the two strips with height
 * so their angular positions stay fixed across aspect ratios and DPR.
 * Compare only frames with the same camera, gain and optical settings.
 */
export function trainReading(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  sky: Uint8ClampedArray,
) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    pixels.length !== width * height * 4 ||
    sky.length !== pixels.length
  )
    throw new RangeError('Expected two full RGBA frames with matching dimensions')

  // At 1280 × 800, x = [480, 800), y = [220, 240) and [450, 470).
  const left = Math.max(0, Math.floor(width / 2 - height / 5))
  const right = width - left
  function strip(top: number) {
    const start = Math.round((height * top) / 800)
    const stop = Math.round((height * (top + 20)) / 800)
    let count = 0,
      sum = 0,
      moment = 0,
      peak = 0
    for (let y = start; y < stop; y++) {
      for (let x = left; x < right; x++) {
        const i = 4 * (y * width + x)
        const delta =
          2126 * (pixels[i]! - sky[i]!) +
          7152 * (pixels[i + 1]! - sky[i + 1]!) +
          722 * (pixels[i + 2]! - sky[i + 2]!)
        if (delta < 10 * 10000) continue
        count++
        sum += delta
        moment += x * delta
        peak = Math.max(peak, delta)
      }
    }
    if (!count) return null
    // Use occupied pixels per row, so a bend or a gap between two strands
    // does not count as a solid slab. The result still depends on slope.
    return { centroidXPx: moment / sum, widthPx: count / (stop - start), peakDelta: peak / 10000 }
  }
  return { upper: strip(220), lower: strip(450) }
}
