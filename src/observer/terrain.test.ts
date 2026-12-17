import { afterEach, expect, it, vi } from 'vitest'
import { band } from '../landscapes/projection'
import { terrainBlocks, terrainMask } from './terrain'

afterEach(() => vi.unstubAllGlobals())

// Simulate reading a wide PNG through the mobile canvas strips, including
// a short last strip. Distinct alpha values straddle the first boundary.
function readback(width: number, alpha: (x: number, y: number) => number) {
  let left = 0
  const ctx = {
    clearRect() {},
    drawImage(_: unknown, x: number) {
      left = x
    },
    getImageData(_: number, _y: number, w: number, h: number) {
      const data = new Uint8ClampedArray(4 * w * h)
      for (let i = 0; i < w * h; i++) data[i * 4 + 3] = alpha(left + (i % w), Math.floor(i / w))
      return { data }
    },
  }
  const canvas = { width: 0, height: 0, getContext: () => ctx }
  vi.stubGlobal('document', { createElement: () => canvas })
  const image = { naturalWidth: width, naturalHeight: 4 } as HTMLImageElement
  return { canvas, read: () => terrainMask(image, band(-56, 32), 30) }
}

it('preserves bearings, alpha threshold and column order through strip readback', () => {
  const width = 4100
  const { canvas, read } = readback(width, (x, y) => {
    if (y === 3) return 255
    if (y === 2 && x === 2047) return 127
    if (y === 2 && x === 2048) return 128
    if (y === 1 && x === width - 1) return 255
    return 0
  })
  const mask = read()
  const blocked = (column: number, altitudeDeg: number) =>
    terrainBlocks(mask, { azimuthDeg: 30 + 360 * ((column + 0.5) / width - 0.5), altitudeDeg })
  expect(blocked(2047, 12)).toBe(false)
  expect(blocked(2048, 12)).toBe(true)
  expect(blocked(width - 1, 20)).toBe(true)
  expect(blocked(0, 20)).toBe(false)
  expect(mask.stats?.highestDeg).toBe(24)
  expect([canvas.width, canvas.height]).toEqual([0, 0])
})

it.each([0, 255])(
  'rejects an unusable mask with constant alpha %i and releases its canvas',
  (a) => {
    const { canvas, read } = readback(4, () => a)
    expect(read).toThrow('Missing landscape silhouette')
    expect([canvas.width, canvas.height]).toEqual([0, 0])
  },
)
