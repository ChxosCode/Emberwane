import { expect, it } from 'vitest'
import { terrainFromAlpha } from '../../src/landscapes/obstruction'
import { band } from '../../src/landscapes/projection'
import { checkSilhouette } from './panoramaChecks'

function terrain(heights: number[], gaps = true) {
  const width = 720
  const height = 20
  const alpha = new Uint8Array(width * height)
  for (let x = 0; x < width; x++) {
    const top = heights[Math.floor(((x + 480) % width) / 240)]!
    for (let y = 0; y < top; y++) {
      if (gaps && x % 6 === 0 && y === 2) continue
      alpha[(height - 1 - y) * width + x] = 255
    }
  }
  return terrainFromAlpha(width, height, alpha, band(-40, height))
}

it('distinguishes three landmarks and counts the real sky openings', () => {
  const result = checkSilhouette(terrain([6, 10, 15]), 20)
  expect(result.gapColumns).toBe(120)
  expect(result.minDifferenceDeg).toBeGreaterThan(3)
})

it('rejects even one duplicate sector, including across the south wrap', () => {
  for (const heights of [
    [6, 6, 15],
    [6, 10, 10],
    [6, 10, 6],
  ])
    expect(() => checkSilhouette(terrain(heights), 20)).toThrow('Repeated')
})

it('rejects filling the canopy even when the skyline stays distinct', () => {
  expect(() => checkSilhouette(terrain([6, 10, 15], false), 20)).toThrow('No sky gaps')
})
