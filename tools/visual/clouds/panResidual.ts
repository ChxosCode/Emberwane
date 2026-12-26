export interface PanCrop {
  x: number
  y: number
  width: number
  height: number
}

// Reproject over frozen UTC. Older horizontal tracks keep the historical
// even-pixel sampling. Supplied camera poses measure every pixel, allowing
// changes in pitch, yaw and zoom with only two decoded frames per side.
export async function panResidual({
  pairs,
  altitude,
  fov,
  step,
  crop = { x: 100, y: 500, width: 1080, height: 110 },
  lossless = false,
  poses,
  reference,
}: {
  pairs: string[][]
  altitude: number
  fov: number
  step: number
  crop?: PanCrop
  lossless?: boolean
  poses?: { azimuth: number; altitude: number; fov: number; utcMs: number }[]
  reference?: string[]
}) {
  const rad = Math.PI / 180
  if (poses && (poses.length !== pairs.length || poses.some((p) => p.utcMs !== poses[0]!.utcMs)))
    throw Error('Expected one frozen camera track')
  if (reference && (!poses || reference.length !== pairs.length))
    throw Error('Expected one dense reference per frozen pose')
  const stride = poses ? 1 : 2
  const ctx = new OffscreenCanvas(1280, 800).getContext('2d', { willReadFrequently: true })!
  async function decode(src: string) {
    const img = new Image()
    img.src = lossless ? src : 'data:image/jpeg;base64,' + src
    await img.decode()
    if (img.naturalWidth !== 1280 || img.naturalHeight !== 800)
      throw Error('Pan clip must be 1280 × 800')
    ctx.drawImage(img, 0, 0)
    const bytes = ctx.getImageData(0, 0, 1280, 800).data
    const y = new Float32Array(1280 * 800)
    for (let i = 0; i < y.length; i++)
      y[i] = 0.2126 * bytes[4 * i]! + 0.7152 * bytes[4 * i + 1]! + 0.0722 * bytes[4 * i + 2]!
    return y
  }
  // With a matched dense sequence, reproject the signed rendering error.
  // This removes changes shared with the denser image before taking |Δ|.
  async function signal(src: string, index: number) {
    const pixels = await decode(src)
    if (reference) {
      const dense = await decode(reference[index]!)
      for (let i = 0; i < pixels.length; i++) pixels[i] = pixels[i]! - dense[i]!
    }
    return pixels
  }
  const results = []
  const width = pairs[0]?.length ?? 0
  if (width < 2 || pairs.length < 2 || pairs.some((p) => p.length !== width))
    throw Error('Incomplete pan')
  for (let side = 0; side < width; side++) {
    let previous = await signal(pairs[0]![side]!, 0)
    const errors = []
    for (const [i, pair] of pairs.slice(1).entries()) {
      const before = poses?.[i],
        after = poses?.[i + 1]
      const delta = (before && after ? after.azimuth - before.azimuth : step) * rad
      const c = Math.cos(delta),
        s = Math.sin(delta)
      const currentPitch = (after?.altitude ?? altitude) * rad
      const previousPitch = (before?.altitude ?? altitude) * rad
      const ce = Math.cos(currentPitch),
        se = Math.sin(currentPitch)
      const cp = Math.cos(previousPitch),
        sp = Math.sin(previousPitch)
      const focal = 400 / Math.tan(0.5 * (after?.fov ?? fov) * rad)
      const previousFocal = 400 / Math.tan(0.5 * (before?.fov ?? fov) * rad)
      const current = await signal(pair[side]!, i + 1)
      let sum = 0,
        n = 0
      for (let y = crop.y; y < crop.y + crop.height; y += stride) {
        const v = (399.5 - y) / focal
        const forward = ce - v * se,
          up = se + v * ce
        for (let x = crop.x; x < crop.x + crop.width; x += stride) {
          const u = (x - 639.5) / focal
          const north = c * forward - s * u
          const z = up * sp + north * cp
          if (z <= 0) continue
          const scale = previousFocal / z
          const px = 639.5 + scale * (c * u + s * forward),
            py = 399.5 - scale * (up * cp - north * sp)
          if (px < 0 || px >= 1279 || py < 0 || py >= 799) continue
          const col = Math.floor(px),
            row = Math.floor(py),
            dx = px - col,
            dy = py - row
          const p = 1280 * row + col
          const a = previous[p]! * (1 - dx) + previous[p + 1]! * dx
          const b = previous[p + 1280]! * (1 - dx) + previous[p + 1281]! * dx
          sum += Math.abs(current[1280 * y + x]! - (a * (1 - dy) + b * dy))
          n++
        }
      }
      if (!n || !Number.isFinite(sum)) throw Error('Invalid pan comparison')
      errors.push(sum / n)
      previous = current
    }
    results.push({ mean: errors.reduce((a, b) => a + b, 0) / errors.length, errors })
  }
  return {
    standard: results[0]!,
    reference: results[1]!,
    ...(width > 2 && { additional: results.slice(2) }),
  }
}
