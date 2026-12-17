export type SkyContrast = ReturnType<typeof contrastReading>

/** Fixed-camera display measurements in Rec. 709 luma codes. The central
 * square spans 40% of frame height in both axes, even in portrait. */
export function contrastReading(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  sceneId: string,
) {
  if (sceneId !== 'V01' && sceneId !== 'V06' && sceneId !== 'V14') return null
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    pixels.length !== width * height * 4
  )
    throw new RangeError('Expected a full RGBA frame')

  // Never move a sky sample to accommodate a narrower field.
  if (width < 0.4 * height || height < 25) return null
  const edge = (size: number, i: number) => Math.round(size / 2 + ((i - 5) * height) / 25)
  const medians = new Float64Array(100)
  const peaks = new Float64Array(100)
  for (let row = 0; row < 10; row++) {
    const top = edge(height, row)
    const bottom = edge(height, row + 1)
    for (let col = 0; col < 10; col++) {
      const left = edge(width, col)
      const right = edge(width, col + 1)
      const cell = new Float64Array((right - left) * (bottom - top))
      let n = 0
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) {
          const i = 4 * (y * width + x)
          cell[n++] = (2126 * pixels[i]! + 7152 * pixels[i + 1]! + 722 * pixels[i + 2]!) / 10000
        }
      cell.sort()
      const median = cell[Math.floor(n / 2)]!
      medians[10 * row + col] = median
      peaks[10 * row + col] = cell[n - 1]! - median
    }
  }

  // V14's dark lane runs through (624, 416) at 1280 × 800. Compare the
  // flanks on the same row. Cell medians suppress individual star peaks.
  const laneDelta = sceneId === 'V14' ? (medians[53]! + medians[55]!) / 2 - medians[54]! : null
  return {
    background: medians.sort()[50]!,
    // Nearest-rank p90 gives an isolated hot pixel little leverage. V06
    // contains a meteor, so use its matched no-flight difference instead.
    starDelta: sceneId === 'V06' ? null : peaks.sort()[89]!,
    laneDelta,
  }
}

interface Frame {
  shot: { moonlight: boolean }
  images: readonly {
    variant: string
    measurements: { contrast: SkyContrast; difference: { maxDelta: number } }
  }[]
}

/** Broad regression limits around the four 7D viewport profiles. These
 * describe screen contrast only, independent of reference-observer scoring. */
export function checkContrast(id: string, frames: readonly Frame[]) {
  if (id !== 'V01' && id !== 'V06' && id !== 'V14') return
  function read(moonlight: boolean) {
    const frame = frames.find((f) => f.shot.moonlight === moonlight)
    const data = frame?.images.find((i) => i.variant === 'glare')?.measurements
    if (!data?.contrast)
      throw Error(`Missing ${id} contrast with Moonlight ${moonlight ? 'on' : 'off'}`)
    return { ...data.contrast, meteorDelta: data.difference.maxDelta }
  }
  function expectRange(label: string, value: number | null, low: number, high: number) {
    if (value === null || !Number.isFinite(value) || value < low || value > high)
      throw Error(`Unexpected ${id} ${label} (${value}, expected ${low}–${high})`)
  }
  const on = read(true)
  if (id === 'V06') {
    const off = read(false)
    // Background 47 vs 12, moonlit peak 43–52% of the unlit crossing.
    expectRange('moonlit background', on.background, 35, 60)
    expectRange('dark background', off.background, 9, 18)
    expectRange('dark meteor peak', off.meteorDelta, 180, 255)
    expectRange('moonlit peak ratio', on.meteorDelta / off.meteorDelta, 0.3, 0.65)
  } else if (id === 'V01') {
    // Background 13, stellar p90 79–109.
    expectRange('background', on.background, 9, 18)
    expectRange('stellar peak contrast', on.starDelta, 60, 130)
  } else {
    // Background 31, stellar p90 129–159, lane depression 12.5–13.
    expectRange('background', on.background, 23, 40)
    expectRange('stellar peak contrast', on.starDelta, 100, 190)
    expectRange('dark lane contrast', on.laneDelta, 9, 17)
  }
}
