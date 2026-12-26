import type { View } from '../../../src/observer/view.ts'
import type { PanCrop } from './panResidual.ts'
import { skyRay } from './weather.ts'
import { towerCrop, cropFor } from './spatialGallery.ts'

export const crops: Record<string, PanCrop> = {
  CL02: { x: 100, y: 360, width: 1080, height: 240 },
  CL03: { x: 180, y: 50, width: 920, height: 340 },
  CL06: { x: 130, y: 190, width: 1020, height: 360 },
  CL18: cropFor('CL18'),
  CL22: { x: 360, y: 300, width: 380, height: 280 },
  CL24: towerCrop,
  CL31: cropFor('CL31'),
  CL33: cropFor('CL33'),
  CL34: cropFor('CL34'),
}
export const columns = 40,
  rows = 20
export const halfCode = 0.5 / 255
export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

// The coarser and finer buffers must see the same final pixel centers.
// Stratify the display grid with a fixed offset per cell to avoid locking
// the sample set to one bilinear phase of a given resolution.
export function probePixels(view: View, crop: PanCrop, top: number[], center: number) {
  const points = []
  let state = 0x34a91f5e
  function offset() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const x = crop.x + Math.floor(((i + offset()) * crop.width) / columns)
      const y = crop.y + Math.floor(((j + offset()) * crop.height) / rows)
      const ray = skyRay(view, (x + 0.5) / 640 - 1, 1 - (y + 0.5) / 400, 1.6)
      // Above the highest opaque point in the local equirectangular mask.
      // Leave space for silhouette interpolation in the display panorama.
      const bearing = Math.atan2(ray.x, -ray.z) / (2 * Math.PI) + 0.5 - center / 360
      const k = Math.floor((bearing - Math.floor(bearing)) * top.length)
      let floor = 0
      for (let dx = -8; dx <= 8; dx++)
        floor = Math.max(floor, top[(k + dx + top.length) % top.length]!)
      if ((Math.asin(ray.y) * 180) / Math.PI > floor + 0.35)
        points.push({ pixel: y * 1280 + x, ray })
    }
  return points
}

export function scoreTransmission(codes: number[], reference: number[], comparison: number[]) {
  if (!codes.length || codes.length !== reference.length || codes.length !== comparison.length)
    throw Error('Unmatched transmission rays')
  let falseClear = 0,
    falseBlocked = 0,
    uncertain = 0
  const errors = codes
    .map((code, i) => {
      const ref = reference[i]!,
        other = comparison[i]!
      if (
        !Number.isInteger(code) ||
        code < 0 ||
        code > 255 ||
        ![ref, other].every((x) => x >= 0 && x <= 1)
      )
        throw Error('Invalid transmission reading')
      const value = code / 255
      const uncertainty = Math.abs(ref - other)
      if (value > 0.95 && ref < 0.5) {
        if (value - halfCode > 0.95 && ref + uncertainty < 0.5) falseClear++
        else uncertain++
      } else if (value < 0.5 && ref > 0.95) {
        if (value + halfCode < 0.5 && ref - uncertainty > 0.95) falseBlocked++
        else uncertain++
      }
      return Math.abs(ref - value) * 100
    })
    .sort((a, b) => a - b)
  return {
    maePP: mean(errors),
    p95PP: errors[Math.ceil(0.95 * codes.length) - 1]!,
    falseClear,
    falseBlocked,
    uncertain,
  }
}
