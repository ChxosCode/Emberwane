import type { LandscapeId } from '../../src/landscapes/registry'
import { skyProjection } from '../../src/observer/celestialGeometry'
import { measureImage } from './metrics'
import { scenes } from './scenes'
import { trainReading } from './trainStudy'
import { contrastReading } from './contrast'

export type Diagnostics = ReturnType<typeof diagnose>

interface Patch {
  x: number
  y: number
  width: number
  height: number
}

/** Register fixed sky and terrain directions on the full capture viewport.
 * Return no measurement rather than sliding an offscreen patch onto a
 * different subject. The boxes use top-down device pixels, like the PNGs. */
export function illuminationPatches(
  width: number,
  height: number,
  sceneId: string,
  landscape: LandscapeId = 'mountain-valley',
) {
  if (sceneId !== 'V08' && sceneId !== 'V15') return null
  const { view } = scenes.find((s) => s.id === sceneId)!
  const size = Math.round(height * 0.02)
  if (size < 1 || width < size) return null
  function box(azimuthDeg: number, altitudeDeg: number): Patch | null {
    const p = skyProjection(view, { azimuthDeg, altitudeDeg }, width / height)
    if (!p) return null
    const x = Math.round(((1 + p.x) * width - size) / 2)
    const y = Math.round(((1 - p.y) * height - size) / 2)
    if (x < 0 || x + size > width || y < 0 || y + size > height) return null
    return { x, y, width: size, height: size }
  }
  if (sceneId === 'V08') {
    const sky = box(334, 46)
    return sky && { sky, ridge: null, foreground: null }
  }
  // The 7G valley has pine branches in the old 5.3° sample. Keep the
  // full box on the exposed ridge. The two prairie samples follow the
  // same bearing as the sky through the meadow and darker near grass.
  const prairie = landscape === 'open-prairie'
  const sky = box(185.8, 15)
  const ridge = prairie ? box(185.8, -2.5) : box(186.75, 7)
  const foreground = box(185.8, prairie ? -5.5 : -8)
  return sky && ridge && foreground ? { sky, ridge, foreground } : null
}

/** Paired, top-down screen captures. All thresholds are differences in
 * 8-bit display levels. The frame and +10 metrics retain the 7A.1 region. */
export function diagnose(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  sky: Uint8ClampedArray,
  sceneId: string,
  landscape: LandscapeId = 'mountain-valley',
) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height * 4 !== pixels.length ||
    sky.length !== pixels.length
  )
    throw new RangeError('Expected two full RGBA frames with matching dimensions')

  const half = Math.floor(Math.min(width / 2, height / 5))
  const frame = { x: 0, y: 0, width, height }
  const center = half
    ? {
        x: Math.floor(width / 2) - half,
        y: Math.floor(height / 2) - half,
        width: 2 * half,
        height: 2 * half,
      }
    : frame
  const ordinary = /^V0[2-7]$/.test(sceneId)
  const region = ordinary ? center : frame
  function crop(data: Uint8ClampedArray, area: typeof frame) {
    if (area === frame) return data
    const copy = new Uint8ClampedArray(area.width * area.height * 4)
    for (let y = 0; y < area.height; y++) {
      const start = ((area.y + y) * width + area.x) * 4
      copy.set(data.subarray(start, start + 4 * area.width), 4 * y * area.width)
    }
    return copy
  }
  const image = crop(pixels, region)
  const control = crop(sky, region)
  const metrics = measureImage(region.width, region.height, image, control)
  const difference = metrics.difference!
  const delta = (i: number) =>
    (2126 * (pixels[i]! - sky[i]!) +
      7152 * (pixels[i + 1]! - sky[i + 1]!) +
      722 * (pixels[i + 2]! - sky[i + 2]!)) /
    10000

  function fireballReading(centroid: typeof difference.centroid) {
    // Match the full +10 footprint used for clippedPixels. Two-channel
    // clipping is neither single-channel saturation nor pure white.
    let singleChannelPixels = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const clipped =
        Number(pixels[i] === 255) + Number(pixels[i + 1] === 255) + Number(pixels[i + 2] === 255)
      if (clipped === 1 && delta(i) >= 10) singleChannelPixels++
    }
    // Translate the equal-weight +150 footprint back to screen coordinates.
    return {
      singleChannelPixels,
      centerXPx: centroid ? center.x + centroid.x : null,
      centerYPx: centroid ? center.y + centroid.y : null,
    }
  }

  // The V08 atmosphere itself can exceed +50. Isolate the bright center
  // while retaining the full frame for comparison with the landscape.
  function coreShape(threshold: 50 | 150) {
    const area = threshold === 150 ? center : region
    const mask = new Uint8ClampedArray(area.width * area.height * 4)
    let chroma = 0
    for (let y = 0; y < area.height; y++)
      for (let x = 0; x < area.width; x++) {
        const i = ((area.y + y) * width + area.x + x) * 4
        if (delta(i) < threshold) continue
        const r = pixels[i]!,
          g = pixels[i + 1]!,
          b = pixels[i + 2]!
        chroma += Math.max(r, g, b) - Math.min(r, g, b)
        // Keep the original signal only at qualifying pixels. Black elsewhere
        // cannot exceed the +10 threshold against any sky.
        const dest = (y * area.width + x) * 4
        mask[dest] = r
        mask[dest + 1] = g
        mask[dest + 2] = b
      }
    const shape = measureImage(
      area.width,
      area.height,
      mask,
      area === region ? control : crop(sky, area),
    ).difference!
    const { majorSigmaPx, minorSigmaPx, bounds, pixels10: count } = shape
    const core = {
      threshold,
      pixels: count,
      majorSigmaPx,
      minorSigmaPx,
      aspect: minorSigmaPx > 0 ? majorSigmaPx / minorSigmaPx : null,
      meanChroma: count ? chroma / count : null,
      bounds: bounds && {
        ...bounds,
        x: bounds.x + area.x - region.x,
        y: bounds.y + area.y - region.y,
      },
    }
    return { core, fireball: threshold === 150 ? fireballReading(shape.centroid) : null }
  }
  const { core, fireball } =
    sceneId === 'V08'
      ? coreShape(150)
      : ordinary || sceneId === 'V09'
        ? coreShape(50)
        : { core: null, fireball: null }

  const patchRegions = illuminationPatches(width, height, sceneId, landscape)
  // Keep darkening in this mean, including changes smaller than +10.
  function mean(patch: Patch) {
    let sum = 0
    for (let y = patch.y; y < patch.y + patch.height; y++)
      for (let x = patch.x; x < patch.x + patch.width; x++) sum += delta(4 * (y * width + x))
    return sum / (patch.width * patch.height)
  }
  const patches = patchRegions && {
    sky: mean(patchRegions.sky),
    ridge: patchRegions.ridge && mean(patchRegions.ridge),
    foreground: patchRegions.foreground && mean(patchRegions.foreground),
  }
  return {
    region,
    ...metrics,
    difference,
    core,
    fireball,
    train: sceneId === 'V10' ? trainReading(width, height, pixels, sky) : null,
    glowPixels: core?.threshold === 50 ? difference.pixels10 - difference.pixels50 : null,
    patchRegions,
    patches,
    contrast: contrastReading(width, height, pixels, sceneId),
  }
}
