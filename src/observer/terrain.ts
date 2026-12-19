import type { LandscapeProjection } from '../landscapes/projection'
import { obstructionAlphaThreshold, terrainFromBits, type Terrain } from '../landscapes/obstruction'

export class InvalidSilhouette extends Error {}

// Source PNG integrity is checked at fetch. Verify the packed result too,
// since an individual canvas strip can silently read back blank.
export function packedChecksum(alpha: Uint8Array) {
  let hash = 0x811c9dc5
  for (const byte of alpha) hash = Math.imul(hash ^ byte, 0x01000193)
  return hash >>> 0
}

export {
  clearHorizon,
  horizonProfile,
  obstructionFor,
  terrainBlocks,
  terrainFromAlpha,
  type Terrain,
} from '../landscapes/obstruction'

/** Read the canonical mask once per load, independent of display quality. */
export function terrainMask(
  image: HTMLImageElement,
  projection: LandscapeProjection,
  centerAzimuthDeg = 0,
): Terrain {
  const { naturalWidth: width, naturalHeight: height } = image
  if (!width || !height) throw new Error('Empty landscape mask')
  const canvas = document.createElement('canvas')
  // Limit both the canvas width and transient RGBA readback on mobile.
  // Read integer texels with no resizing or filtering at strip boundaries.
  canvas.width = width > 4096 ? 2048 : width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  try {
    if (!ctx || !canvas.width) throw new Error('Cannot read landscape mask')
    // Pack directly from the strips. No full-size intermediate alpha plane
    // is needed while the old and new landscape images are both resident.
    const bits = new Uint8Array(Math.ceil((width * height) / 8))
    for (let x = 0; x < width; x += canvas.width) {
      const count = Math.min(canvas.width, width - x)
      ctx.clearRect(0, 0, count, height)
      ctx.drawImage(image, x, 0, count, height, 0, 0, count, height)
      const rgba = ctx.getImageData(0, 0, count, height).data
      let offset = 3
      for (let y = 0; y < height; y++) {
        const row = y * width + x
        for (let i = row; i < row + count; i++, offset += 4) {
          if (rgba[offset]! >= obstructionAlphaThreshold)
            bits[i >>> 3] = bits[i >>> 3]! | (1 << (i & 7))
        }
      }
    }
    const terrain = terrainFromBits(width, height, bits, projection, centerAzimuthDeg)
    // Shipped panoramas include a clear top margin. A lost canvas
    // may return blank pixels, while a missing alpha channel is all opaque.
    if (!terrain.stats.highestDeg) throw new InvalidSilhouette('Missing landscape silhouette')
    for (let i = 0; i < width; i++) {
      if (bits[i >>> 3]! & (1 << (i & 7)))
        throw new InvalidSilhouette('Missing landscape silhouette')
    }
    return terrain
  } finally {
    canvas.width = canvas.height = 0
  }
}
