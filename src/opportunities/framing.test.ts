import { expect, it } from 'vitest'
import { DEG } from '../astronomy/frames'
import { skyDirection, skyProjection } from '../observer/celestialGeometry'
import type { View } from '../observer/view'
import { frameOpportunity } from './framing'
import type { Target, Viewport } from './types'

const moon = { name: 'Moon', azimuthDeg: 358.4, altitudeDeg: 20.8, radiusDeg: 0.28 }
const venus = { name: 'Venus', azimuthDeg: 2.1, altitudeDeg: 19, radiusDeg: 0.008 }
const pair = { targets: [moon, venus], fov: 4 }

function clearance(view: View, target: Target, { width, height, insets = {} }: Viewport) {
  const { left = 0, right = 0, top = 0, bottom = 0 } = insets
  // Project a ring on the sphere through the app's camera. A 90° square
  // reference camera maps the angular radius to tan(radius) in its plane.
  const center = { azimuth: target.azimuthDeg, altitude: target.altitudeDeg, fov: 90 }
  const r = Math.tan((target.radiusDeg ?? 0) * DEG)
  let pixels = Infinity
  for (let angle = 0; angle < 360; angle += 10) {
    const rim = skyDirection(center, r * Math.cos(angle * DEG), r * Math.sin(angle * DEG), 1)
    const p = skyProjection(view, rim, width / height)!
    const x = ((1 + p.x) * width) / 2
    const y = ((1 - p.y) * height) / 2
    pixels = Math.min(pixels, x - left, width - right - x, y - top, height - bottom - y)
  }
  return pixels
}

it('keeps the entire pair across north clear of asymmetric controls after rotation', () => {
  const portrait = {
    width: 390,
    height: 844,
    insets: { left: 16, right: 50, top: 122, bottom: 190 },
  }
  const landscape = {
    width: 844,
    height: 390,
    insets: { left: 204, right: 28, top: 50, bottom: 118 },
  }
  const before = structuredClone(pair)
  for (const viewport of [portrait, landscape]) {
    const view = frameOpportunity(pair, viewport)!
    expect(view.fov).toBeGreaterThanOrEqual(pair.fov)
    for (const target of pair.targets) expect(clearance(view, target, viewport)).toBeGreaterThan(5)
  }
  expect(frameOpportunity(pair, portrait)!.fov).toBeGreaterThan(
    frameOpportunity(pair, landscape)!.fov,
  )
  expect(pair).toEqual(before)
})

it('widens a compact frame to fit the lunar disk even when its center would fit', () => {
  const viewport = { width: 320, height: 844, insets: { left: 90, right: 40 } }
  const point = frameOpportunity({ targets: [{ ...moon, radiusDeg: 0 }], fov: 2 }, viewport)!
  const disk = frameOpportunity({ targets: [moon], fov: 2 }, viewport)!
  expect(clearance(point, moon, viewport)).toBeLessThan(0)
  expect(disk.fov).toBeGreaterThan(point.fov)
  expect(clearance(disk, moon, viewport)).toBeGreaterThan(5)
})

it('recovers from an unusable preferred aim but declines impossible frames', () => {
  const viewport = { width: 320, height: 480, insets: { top: 50, bottom: 180 } }
  const aim = { azimuthDeg: 180, altitudeDeg: 4 }
  const view = frameOpportunity({ ...pair, aim }, viewport)!
  for (const target of pair.targets) expect(clearance(view, target, viewport)).toBeGreaterThan(5)
  const east = { name: 'East', azimuthDeg: 90, altitudeDeg: 0 }
  const west = { name: 'West', azimuthDeg: 270, altitudeDeg: 0 }
  expect(frameOpportunity({ targets: [east, west], fov: 90 })).toBeNull()
  expect(frameOpportunity(pair, { width: 320, height: 200, insets: { bottom: 200 } })).toBeNull()
  expect(frameOpportunity({ targets: [{ ...moon, altitudeDeg: -1 }], fov: 5 })).toBeNull()
  expect(frameOpportunity({ targets: [], fov: 5 })).toBeNull()
})
