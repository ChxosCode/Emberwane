import { expect, it } from 'vitest'
import { DEG, enuToHorizontal } from '../astronomy/frames'
import { lunarAt } from '../astronomy/lunar'
import { observeAt } from '../astronomy/observation'
import { skyDirection, skyProjection } from '../observer/celestialGeometry'
import { frameOpportunity } from './framing'
import { generateOpportunities } from './generate'
import { observingSites } from './sites'
import type { Opportunity } from './types'

// Probe more than the framing samples, including the disk limbs, against
// independently recomputed directions throughout each stationary replay.
function directions(item: Opportunity, utcMs: number) {
  const sky = observeAt({ site: item.site, epochUtcMs: utcMs }, 0)
  if (item.family === 'milky-way') return [enuToHorizontal(sky.galacticToEnu[0])]
  if (item.family === 'twilight' || item.key === 'polar-night')
    return [{ azimuthDeg: sky.sun.azimuthDeg, altitudeDeg: item.targets[0]!.altitudeDeg }]
  const moon = item.family === 'moonlight' ? lunarAt(sky) : undefined
  const { azimuthDeg: azimuth, altitudeDeg: altitude } = moon ?? sky.sun
  const radius = Math.tan((moon ? moon.diameterDeg / 2 : 0.28) * DEG)
  return Array.from({ length: 12 }, (_, i) => {
    const angle = i * 30 * DEG
    return skyDirection(
      { azimuth, altitude, fov: 90 },
      radius * Math.cos(angle),
      radius * Math.sin(angle),
      1,
    )
  })
}

const examples = [
  ['Chicago', 'milky-way', '2026-03-27T09:22Z', 'night', 'galactic'],
  ['Chicago', 'twilight', '2026-05-26T01:21Z', 'night', 'dusk'],
  ['Chicago', 'twilight', '2026-05-26T01:21Z', 'night', 'dawn'],
  ['Tromsø', 'moonlight', '2026-02-02T15:16Z', 'night', 'rising'],
  ['Tromsø', 'geography', '2026-06-21T20:00Z', 'night', 'midnight-sun'],
  ['Longyearbyen', 'geography', '2026-12-21T10:00Z', 'recent', 'polar-night'],
] as const

it.each(examples)(
  'keeps the moving target in view at %s for %s on %s (%s, %s)',
  (name, family, utc, horizon, key) => {
    const { site, place } = observingSites.find((s) => s.place.name === name)!
    const result = generateOpportunities({ site, place, utcMs: Date.parse(utc), horizon, family })
    const item = result.items.find((o) => o.key === key && o.playback)!
    expect(item.targets).toHaveLength(1)
    expect(item.framingTargets).toHaveLength(4)
    const end = item.playback!.endUtcMs
    const path = Array.from({ length: 49 }, (_, i) =>
      directions(item, item.utcMs + ((end - item.utcMs) * i) / 48),
    ).flat()
    for (const viewport of [
      { width: 320, height: 844, insets: { left: 16, right: 50, top: 105, bottom: 160 } },
      { width: 1440, height: 900, insets: { left: 320, right: 48, top: 80, bottom: 180 } },
    ]) {
      const { width, height, insets } = viewport
      const view = frameOpportunity(item, viewport)!
      const clearance = path.map((direction) => {
        const p = skyProjection(view, direction, width / height)!
        const x = ((1 + p.x) * width) / 2
        const y = ((1 - p.y) * height) / 2
        return Math.min(
          x - insets.left,
          width - insets.right - x,
          y - insets.top,
          height - insets.bottom - y,
        )
      })
      expect(Math.min(...clearance)).toBeGreaterThan(5)
    }
  },
)
