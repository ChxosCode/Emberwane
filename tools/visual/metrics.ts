type Pixels = Uint8Array | Uint8ClampedArray

export type ImageMetrics = ReturnType<typeof measureImage>

/**
 * Tightly packed, top-down RGBA from an opaque screen capture. Measure display
 * codes, not linear radiance. A matching background isolates brightening only.
 * Keep this self-contained so it can run on either side of the browser boundary.
 */
export function measureImage(width: number, height: number, pixels: Pixels, background?: Pixels) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw new RangeError('Expected positive integer image dimensions')
  if (pixels.length !== width * height * 4 || (background && background.length !== pixels.length))
    throw new RangeError('Expected one RGBA tuple per pixel in each image')

  // Integer Rec. 709 weights keep threshold comparisons exact, including gray 10 and 50.
  const luma = (p: Pixels, i: number) => 2126 * p[i]! + 7152 * p[i + 1]! + 722 * p[i + 2]!
  let sum = 0,
    clippedPixels = 0,
    whitePixels = 0
  let peak = 0,
    pixels10 = 0,
    pixels50 = 0,
    clipped = 0,
    white = 0
  let left = width,
    top = height,
    right = 0,
    bottom = 0
  let sx = 0,
    sy = 0,
    sxx = 0,
    syy = 0,
    sxy = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const value = luma(pixels, i)
    const saturated = pixels[i] === 255 || pixels[i + 1] === 255 || pixels[i + 2] === 255
    const fullWhite = value === 255 * 10000
    sum += value
    if (saturated) clippedPixels++
    if (fullWhite) whitePixels++
    if (!background) continue

    const delta = value - luma(background, i)
    if (delta > peak) peak = delta
    if (delta < 10 * 10000) continue
    pixels10++
    if (delta >= 50 * 10000) pixels50++
    if (saturated) clipped++
    if (fullWhite) white++
    const x = (i / 4) % width
    const y = Math.floor(i / 4 / width)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
    sx += x
    sy += y
    sxx += x * x
    syy += y * y
    sxy += x * y
  }

  const frame = { meanLuma: sum / (10000 * width * height), clippedPixels, whitePixels }
  if (!background) return { ...frame, difference: null }

  // Equal weight per pixel of the +10 footprint. The two covariance eigenvalues
  // give orientation-independent spread even for a diagonal streak.
  const n = pixels10 || 1
  const x = sx / n,
    y = sy / n
  const xx = sxx / n - x * x,
    yy = syy / n - y * y,
    xy = sxy / n - x * y
  const gap = Math.hypot(xx - yy, 2 * xy)
  return {
    ...frame,
    difference: {
      maxDelta: peak / 10000,
      pixels10,
      pixels50,
      clippedPixels: clipped,
      whitePixels: white,
      bounds: pixels10
        ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
        : null,
      centroid: pixels10 ? { x, y } : null,
      majorSigmaPx: Math.sqrt(Math.max(0, (xx + yy + gap) / 2)),
      minorSigmaPx: Math.sqrt(Math.max(0, (xx + yy - gap) / 2)),
    },
  }
}
