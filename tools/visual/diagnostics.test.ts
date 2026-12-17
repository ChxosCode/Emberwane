import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { DEG } from '../../src/astronomy/frames'
import { maskFixture } from '../../src/landscapes/maskFixture'
import { terrainBlocks } from '../../src/landscapes/obstruction'
import type { LandscapeId } from '../../src/landscapes/registry'
import { bearing } from '../../src/renderer/guidesProjection'
import { diagnose, illuminationPatches } from './diagnostics'
import { profiles, scenes } from './scenes'

function frame(width: number, height: number) {
  const sky = new Uint8ClampedArray(width * height * 4).fill(20)
  const pixels = sky.slice()
  function set(x: number, y: number, r: number, g = r, b = r) {
    pixels.set([r, g, b, 255], 4 * (y * width + x))
  }
  return {
    set,
    read: (scene: string, landscape?: LandscapeId) =>
      diagnose(width, height, pixels, sky, scene, landscape),
  }
}

describe('controlled optical comparisons', () => {
  it('rejects truncated pixels before cropping', () => {
    expect(() =>
      diagnose(10, 10, new Uint8ClampedArray(400), new Uint8ClampedArray(399), 'V02'),
    ).toThrow(RangeError)
  })
  it('separates the +50 core from weaker light and crops unrelated flashes', () => {
    const { set, read } = frame(20, 20)
    set(0, 0, 255)
    set(6, 6, 30)
    set(7, 7, 69)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) set(8 + i, 8 + j, 70)
    const result = read('V04')
    expect(result).toMatchObject({
      region: { x: 6, y: 6, width: 8, height: 8 },
      clippedPixels: 0,
      difference: { pixels10: 10, pixels50: 8 },
      fireball: null,
      train: null,
      glowPixels: 2,
      core: {
        threshold: 50,
        pixels: 8,
        bounds: { x: 2, y: 2, width: 4, height: 2 },
        meanChroma: 0,
      },
    })
    expect(result.core?.aspect).toBeCloseTo(Math.sqrt(5))
    expect(read('V09').core?.pixels).toBe(9)
  })
  it('separates the high-contrast center from a broad flash and reports screen chroma', () => {
    const { set, read } = frame(20, 20)
    set(0, 0, 255)
    set(8, 8, 169)
    set(9, 8, 170)
    set(10, 8, 220, 190, 180)
    expect(read('V08')).toMatchObject({
      region: { x: 0, y: 0, width: 20, height: 20 },
      difference: { pixels50: 4 },
      fireball: { singleChannelPixels: 0, centerXPx: 9.5, centerYPx: 8 },
      train: null,
      core: {
        threshold: 150,
        pixels: 2,
        meanChroma: 20,
        aspect: null,
        bounds: { x: 9, y: 8, width: 2, height: 1 },
      },
      glowPixels: null,
      patches: null,
    })
    expect(read('V02').core?.pixels).toBe(3)
  })
  it('counts only one-channel clipping in the full +10 footprint even without a +150 core', () => {
    const { set, read } = frame(20, 20)
    set(0, 0, 255, 20, 20)
    set(1, 0, 20, 255, 20)
    set(2, 0, 20, 20, 255)
    set(3, 0, 0, 0, 255) // Below +10 despite a saturated blue channel.
    set(4, 0, 255, 255, 20)
    set(5, 0, 255)
    expect(read('V08')).toMatchObject({
      difference: { pixels10: 5, clippedPixels: 5, whitePixels: 1 },
      fireball: { singleChannelPixels: 3, centerXPx: null, centerYPx: null },
    })
  })
  it('tracks the +150 centroid in full screen coordinates across frames', () => {
    const positions = [0, 1, 2].map((step) => {
      const { set, read } = frame(24, 20)
      set(9 + step, 7 + 2 * step, 170)
      set(10 + step, 7 + 2 * step, 230)
      set(10 + step, 8 + 2 * step, 200)
      return read('V08').fireball
    })
    for (const [step, position] of positions.entries()) {
      expect(position?.centerXPx).toBeCloseTo(9 + step + 2 / 3)
      expect(position?.centerYPx).toBeCloseTo(7 + 2 * step + 1 / 3)
    }
  })
  it('reports V10 train strips independently of the fireball and ordinary cores', () => {
    const { set, read } = frame(160, 80)
    set(70, 22, 30)
    set(74, 23, 50)
    set(80, 45, 29)
    expect(read('V10')).toMatchObject({
      fireball: null,
      core: null,
      train: { upper: { centroidXPx: 73, widthPx: 1, peakDelta: 30 }, lower: null },
    })
  })
  it('keeps signed changes in separate sky, ridge, grass and foreground patches', () => {
    const { set, read } = frame(160, 100)
    set(94, 19, 16)
    set(98, 42, 28)
    set(99, 42, 255) // Just outside the ridge.
    set(95, 82, 22)
    set(66, 36, 12)
    set(95, 67, 36)
    set(95, 75, 26)
    expect(read('V15')).toMatchObject({
      patchRegions: { ridge: { x: 97, y: 41, width: 2, height: 2 } },
      patches: { sky: -1, ridge: 2, foreground: 0.5 },
      core: null,
    })
    expect(read('V15', 'open-prairie').patches).toEqual({ sky: -1, ridge: 4, foreground: 1.5 })
    expect(read('V08').patches).toEqual({ sky: -2, ridge: null, foreground: null })
    expect(read('V10').patches).toBeNull()
    expect(frame(16, 100).read('V15').patches).toBeNull()
  })
  it.each(['mountain-valley', 'open-prairie'] as const)(
    'keeps the same %s sky and terrain samples at every profile and density',
    (landscape) => {
      const mask = maskFixture(landscape)
      const prairie = landscape === 'open-prairie'
      for (const profile of Object.values(profiles)) {
        const w = profile.width * profile.dpr,
          h = profile.height * profile.dpr
        for (const id of ['V08', 'V15']) {
          const { view } = scenes.find((s) => s.id === id)!
          const camera = new PerspectiveCamera(view.fov, w / h)
          camera.rotation.set(view.altitude * DEG, -view.azimuth * DEG, 0, 'YXZ')
          camera.updateMatrixWorld()
          const ray = (x: number, y: number) =>
            bearing(new Vector3((2 * x) / w - 1, 1 - (2 * y) / h, 0).unproject(camera))
          const boxes = illuminationPatches(w, h, id, landscape)!
          const check = (box: typeof boxes.sky, az: number, alt: number, solid: boolean) => {
            const { x, y, width, height } = box
            const center = ray(x + width / 2, y + height / 2)
            expect(Math.abs(center.azimuthDeg - az)).toBeLessThan(0.09)
            expect(Math.abs(center.altitudeDeg - alt)).toBeLessThan(0.06)
            let hits = 0
            for (let j = 0; j < height; j++)
              for (let i = 0; i < width; i++) {
                if (terrainBlocks(mask, ray(x + i + 0.5, y + j + 0.5))) hits++
              }
            expect(hits).toBe(solid ? width * height : 0)
          }
          if (id === 'V08') check(boxes.sky, 334, 46, false)
          else {
            check(boxes.sky, 185.8, 15, false)
            check(boxes.ridge!, prairie ? 185.8 : 186.75, prairie ? -2.5 : 7, true)
            check(boxes.foreground!, 185.8, prairie ? -5.5 : -8, true)
          }
        }
      }
    },
  )
  it('reports a null shape ratio and color when no core survives', () => {
    const { set, read } = frame(20, 20)
    set(10, 10, 67, 20, 20)
    expect(read('V07')).toMatchObject({
      core: { pixels: 0, meanChroma: null, bounds: null, aspect: null },
      glowPixels: 0,
    })
  })
})
