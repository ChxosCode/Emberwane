import type { LandscapeId } from '../src/landscapes/registry'
import type { Page } from '../tools/release/browser'
import { crop } from './observation'

// The north and south heads are both outside this low southwest view.
// Use the same cloudless sky patch, then exposed rock or meadow, well
// clear of the silhouettes in the two different landscape masks.
export const offAxis = { azimuth: 230, altitude: 6, fov: 52 }
const clip = { x: 384, y: 144, width: 512, height: 512 }
export const terrainFrame = (p: Page) => crop(p, clip)
export async function sampleTerrain(p: Page, landscape: LandscapeId, image: Buffer) {
  return p.evaluate(
    async ({ encoded, valley }) => {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const surface = document.createElement('canvas')
      surface.width = surface.height = 512
      const ctx = surface.getContext('2d')!
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      function mean(x: number, y: number, width: number, height: number) {
        const { data } = ctx.getImageData(x, y, width, height)
        let total = 0
        for (let i = 0; i < data.length; i += 4) total += data[i]! + data[i + 1]! + data[i + 2]!
        return total / (3 * width * height)
      }
      return {
        sky: mean(64, 32, 384, 48),
        terrain: valley ? mean(48, 292, 128, 22) : mean(64, 400, 384, 64),
      }
    },
    { encoded: image.toString('base64'), valley: landscape === 'mountain-valley' },
  )
}
