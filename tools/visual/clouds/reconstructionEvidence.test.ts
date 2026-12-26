import { afterEach, expect, it, vi } from 'vitest'
import { gallery } from './gallery'
import { sequence } from './lightingSequence'
import { panResidual } from './panResidual'
import { detailAtKey, horizons, motionCases, variants, viewport } from './reconstructionEvidence'

afterEach(() => vi.unstubAllGlobals())

it('pairs filters within the actual diffuse format and omits unsupported float captures', () => {
  const all = variants(true)
  expect(all.map((v) => v.format)).toEqual(['RGBA16F', 'RGBA16F', 'RGBA8', 'RGBA8'])
  expect(all.map((v) => v.filter)).toEqual(['encoded', 'linear', 'encoded', 'linear'])
  expect(variants(false)).toEqual(all.slice(2))
})
it('holds UTC and camera elevation fixed across the three lossless pans', () => {
  const plans = motionCases(12).filter((c) => c.pan)
  expect(plans.map((c) => c.id)).toEqual(['CL02', 'CL18', 'CL24'])
  for (const p of plans) {
    const n = p.id === 'CL02' ? 48 : 12
    const { positions, key } = sequence(p, 8000, 90, n, [])
    expect(positions[key]).toEqual({ utcMs: 8000, azimuth: 90 })
    expect(
      positions.every((frame, i) => frame.utcMs === 8000 && frame.azimuth === 90 + 0.5 * (i - key)),
    ).toBe(true)
    const c = horizons[p.id]!
    expect(c.x + c.width).toBeLessThanOrEqual(viewport.width)
    expect(c.y + c.height).toBeLessThanOrEqual(viewport.height)
  }
  expect(() => motionCases(13)).toThrow()
})

// Supply known decoded luma samples. Real image decoding is exercised by
// the capture CLI. Avoid native canvas or a browser dependency in Vitest.
function pixels(frames: Record<string, Uint8ClampedArray>) {
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 1280
      naturalHeight = 800
      async decode() {}
    },
  )
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        let path = ''
        return {
          drawImage(image: { src: string }) {
            path = image.src
          },
          getImageData() {
            return { data: frames[path] }
          },
        }
      }
    },
  )
}
it('measures loss of edge contrast even when mean brightness matches', async () => {
  pixels({
    flat: new Uint8ClampedArray(8).fill(100),
    split: new Uint8ClampedArray([0, 0, 0, 255, 200, 200, 200, 255]),
  })
  const m = await detailAtKey({
    source: 'flat',
    reference: 'split',
    crop: { x: 0, y: 0, width: 2, height: 1 },
  })
  expect(m).toEqual({
    lumaMAE: 100,
    lumaBias: 0,
    edgeMAE: 200,
    edgeMagnitude: 0,
    referenceEdgeMagnitude: 200,
  })
})
it('measures residuals on the requested crop in the PNG sequence', async () => {
  const base = new Uint8ClampedArray(1280 * 800 * 4)
  const changed = base.slice()
  const crop = horizons.CL18!
  changed.fill(7, 4 * 1280 * crop.y, 4 * 1280 * (crop.y + crop.height))
  pixels({ base, changed })
  const args = {
    pairs: [
      ['base', 'base'],
      ['changed', 'base'],
    ],
    altitude: 9,
    fov: 27,
    step: 0.5,
    lossless: true,
  }
  expect((await panResidual({ ...args, crop })).standard.mean).toEqual(7)
  expect((await panResidual({ ...args, crop })).reference.mean).toEqual(0)
})
it('marks lossless clips, their peaks and their independent reconstruction metrics', () => {
  const files = ['frames/A.png', 'frames/B.png']
  const frames = [{ utcMs: 8000.125, azimuth: 45, files }]
  const images = files.map((file) => ({
    file,
    label: file,
    difference: null,
    summary: 'Mean residual',
  }))
  const scene = {
    id: 'CL22M',
    name: 'Window',
    notes: '',
    seed: 126,
    utcMs: 8000,
    images,
    clip: { fps: 6, key: 0, frames, markers: [{ label: 'Cloudy peak', index: 0 }] },
  }
  const html = gallery([scene], { ...viewport, edition: 'C.5.4.1' })
  expect(html).toContain('Mean residual')
  expect(html).toContain('id="markers"')
  expect(html).toContain('C.5.4.1')
  expect(() => gallery([scene], { ...viewport, edition: 'C.5.3' })).toThrow(
    'Expected a local image',
  )
})
