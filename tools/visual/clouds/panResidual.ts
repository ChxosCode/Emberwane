// Run on the decoded Daylight clip only. Reproject each pixel onto the
// previous view at a fixed altitude, FOV and UTC. A stationary optical field
// should change very little after alignment. JPEG and resampling also count.
export async function panResidual({
  pairs,
  altitude,
  fov,
  step,
}: {
  pairs: string[][]
  altitude: number
  fov: number
  step: number
}) {
  const rad = Math.PI / 180
  const c = Math.cos(step * rad),
    s = Math.sin(step * rad)
  const ce = Math.cos(altitude * rad),
    se = Math.sin(altitude * rad)
  const focal = 400 / Math.tan(0.5 * fov * rad)
  const ctx = new OffscreenCanvas(1280, 800).getContext('2d', { willReadFrequently: true })!
  async function decode(src: string) {
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + src
    await img.decode()
    if (img.naturalWidth !== 1280 || img.naturalHeight !== 800)
      throw Error('Daylight clip must be 1280 × 800')
    ctx.drawImage(img, 0, 0)
    const bytes = ctx.getImageData(0, 0, 1280, 800).data
    const y = new Float32Array(1280 * 800)
    for (let i = 0; i < y.length; i++)
      y[i] = 0.2126 * bytes[4 * i]! + 0.7152 * bytes[4 * i + 1]! + 0.0722 * bytes[4 * i + 2]!
    return y
  }
  const results = []
  for (const side of [0, 1]) {
    let previous = await decode(pairs[0]![side]!)
    const errors = []
    for (const pair of pairs.slice(1)) {
      const current = await decode(pair[side]!)
      let sum = 0,
        n = 0
      for (let y = 500; y < 610; y += 2) {
        const v = (399.5 - y) / focal
        const forward = ce - v * se,
          up = se + v * ce
        for (let x = 100; x < 1180; x += 2) {
          const u = (x - 639.5) / focal
          const north = c * forward - s * u
          const scale = focal / (up * se + north * ce)
          const px = 639.5 + scale * (c * u + s * forward),
            py = 399.5 - scale * (up * ce - north * se)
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
      errors.push(sum / n)
      previous = current
    }
    results.push({ mean: errors.reduce((a, b) => a + b, 0) / errors.length, errors })
  }
  return { standard: results[0]!, reference: results[1]! }
}
