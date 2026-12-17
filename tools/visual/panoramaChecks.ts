import { horizonProfile, type Terrain } from '../../src/landscapes/obstruction'

/** Check full-turn landmarks separately from the many small openings that
 * would disappear if the scientific mask were replaced by a horizon line. */
export function checkSilhouette(mask: Terrain, topDeg: number) {
  if (!mask.columns) throw Error('Missing skyline columns')
  const { firstOpen, top } = mask.columns
  const rowDeg = topDeg / mask.height
  let gapColumns = 0
  for (let x = 0; x < mask.width; x++) {
    // Require solid ground below the opening and another obstruction above it.
    if (firstOpen[x]! > 0 && top[x]! - firstOpen[x]! > 1.5 * rowDeg) gapColumns++
  }
  if (!gapColumns) throw Error('No sky gaps below the canopy')

  // The source width need not be divisible by three. Compare each pair of
  // 120° views centered on 0°, 120° and 240° in one-degree bearing bins.
  const skyline = horizonProfile(mask, 360)
  let minDifferenceDeg = Infinity
  for (const center of [0, 120, 240]) {
    let sum = 0
    for (let i = 0; i < 120; i++) {
      const x = center + i + 300
      sum += Math.abs(skyline[x % 360]! - skyline[(x + 120) % 360]!)
    }
    minDifferenceDeg = Math.min(minDifferenceDeg, sum / 120)
  }
  if (minDifferenceDeg <= rowDeg) throw Error('Repeated 120° skyline within one mask row')
  return { gapColumns, minDifferenceDeg }
}
