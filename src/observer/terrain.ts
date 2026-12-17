import type { LandscapeProjection } from '../landscapes/projection'
import {
  obstructionAlphaThreshold,
  terrainFromAlpha,
  type Terrain,
} from '../landscapes/obstruction'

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
  // Copy integer texels with no resizing or filtering at strip boundaries.
  canvas.width = width > 4096 ? 2048 : width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  try {
    if (!ctx || !canvas.width) throw new Error('Cannot read landscape mask')
    const alpha = new Uint8Array(width * height)
    for (let x = 0; x < width; x += canvas.width) {
      const count = Math.min(canvas.width, width - x)
      ctx.clearRect(0, 0, count, height)
      ctx.drawImage(image, x, 0, count, height, 0, 0, count, height)
      const rgba = ctx.getImageData(0, 0, count, height).data
      let offset = 3
      for (let y = 0; y < height; y++) {
        const row = y * width + x
        for (let i = 0; i < count; i++, offset += 4) alpha[row + i] = rgba[offset]!
      }
    }
    const terrain = terrainFromAlpha(width, height, alpha, projection, centerAzimuthDeg)
    // Shipped panoramas include a clear top margin. A lost canvas
    // may return blank pixels, while a missing alpha channel is all opaque.
    if (
      !terrain.stats.highestDeg ||
      alpha.subarray(0, width).some((a) => a >= obstructionAlphaThreshold)
    )
      throw new InvalidSilhouette('Missing landscape silhouette')
    return terrain
  } finally {
    canvas.width = canvas.height = 0
  }
}
