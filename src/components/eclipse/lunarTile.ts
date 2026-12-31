import type { ObserverSite } from '../../astronomy/earth'
import { DEG, horizontalToEnu, unrotate } from '../../astronomy/frames'
import { lunarAt } from '../../astronomy/lunar'
import { eclipseAt, illuminationAt, moonKm, type EclipseState } from '../../astronomy/lunarEclipse'
import { lunarFrame } from '../../astronomy/lunarOrientation'
import { observeAt } from '../../astronomy/observation'
import { dot } from '../../astronomy/vector'

// All tiles share a small luminance map derived from the validated sky asset.
// An unavailable map or a restricted canvas read leaves the shadow intact.
const mapWidth = 384
const mapHeight = mapWidth / 2
const textures = new WeakMap<HTMLImageElement, Float32Array | null>()
export function textureFor(image?: HTMLImageElement) {
  if (!image) return null
  const existing = textures.get(image)
  if (existing !== undefined) return existing
  const work = document.createElement('canvas')
  work.width = mapWidth
  work.height = mapHeight
  try {
    const ctx = work.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, mapWidth, mapHeight)
    const { data } = ctx.getImageData(0, 0, mapWidth, mapHeight)
    const map = new Float32Array(mapWidth * mapHeight)
    for (let i = 0; i < map.length; i++) {
      const luma =
        (data[4 * i]! * 0.2126 + data[4 * i + 1]! * 0.7152 + data[4 * i + 2]! * 0.0722) / 255
      map[i] = 0.846 + 1.1 * (luma - 0.645)
    }
    textures.set(image, map)
    return map
  } catch {
    textures.set(image, null)
    return null
  }
}
const clamp = (x: number) => Math.max(0, Math.min(1, x))
function smooth(a: number, b: number, x: number) {
  const f = clamp((x - a) / (b - a))
  return f * f * (3 - 2 * f)
}
// Reduced atmospheric display response for the clock, never a source of
// physical readings. Tabulate the radial profile once per thumbnail.
const samples = 160
function palette(e: EclipseState) {
  const table = new Float32Array((samples + 1) * 3)
  const gain = 0.986 - 0.861 * smooth(0.76, 1.58, e.separationKm / (e.umbraKm - moonKm))
  const shoulder = 3.5 + 160 / (1 + 170 * e.light) ** 2
  const indirect = illuminationAt(e.umbraKm, e.umbraKm, e.penumbraKm)
  for (let i = 0; i <= samples; i++) {
    const radius = (i / samples) * e.penumbraKm
    const depth = radius / e.umbraKm,
      rim = Math.min(depth, 1)
    // Outside the umbra, remove the refracted component included in the
    // shared illumination model before applying the photographic shoulder.
    const pass = illuminationAt(radius, e.umbraKm, e.penumbraKm)
    const direct = depth <= 1 ? 0 : clamp((pass - indirect) / (1 - indirect))
    const response = ((1 + shoulder) * direct) / (1 + shoulder * direct)
    const cool = smooth(0.925, 1.045, depth) * (1 - smooth(0.01, 0.23, direct)) * 0.7
    const tone = (warm: number, blue: number) =>
      Math.sqrt(response + (1 - response) * ((warm * (1 - cool) + blue * cool) * gain) ** 2)
    table[3 * i] = tone(0.185 + 1.025 * rim ** 1.3, 0.65)
    table[3 * i + 1] = tone(0.052 + 0.728 * rim ** 1.65, 0.79)
    table[3 * i + 2] = tone(0.035 + 0.36 * rim ** 2.1, 0.92)
  }
  return table
}

/** Orthographic disk in the local upright view. Texture orientation and the
 * geocentric shadow use the same ECI / ENU bases as the sky. No secondary
 * WebGL renderer, time integration, GPU readback or camera magnification. */
export function lunarTile(
  site: ObserverSite,
  utcMs: number,
  size: number,
  map: Float32Array | null,
) {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  const moon = lunarAt(sky)
  const pixels = new Uint8ClampedArray(size * size * 4)
  if (moon.altitudeDeg < 0) return pixels
  const body = lunarFrame(sky)
  const a = moon.azimuthDeg * DEG,
    h = moon.altitudeDeg * DEG
  const right = { x: Math.cos(a), y: -Math.sin(a), z: 0 }
  const up = { x: -Math.sin(h) * Math.sin(a), y: -Math.sin(h) * Math.cos(a), z: Math.cos(h) }
  const forward = horizontalToEnu(moon)
  const e = eclipseAt(utcMs)
  const ramp = e.phase === 'clear' ? null : palette(e)
  for (let y = 0; y < size; y++) {
    const v = 1 - (2 * y + 1) / size
    for (let x = 0; x < size; x++) {
      const u = (2 * x + 1) / size - 1,
        z2 = 1 - u * u - v * v
      if (z2 < 0) continue
      const z = Math.sqrt(z2)
      const normal = {
        x: u * right.x + v * up.x - z * forward.x,
        y: u * right.y + v * up.y - z * forward.y,
        z: u * right.z + v * up.z - z * forward.z,
      }
      let tone = 0.91
      if (map) {
        const point = unrotate(normal, body)
        const col =
          Math.floor(mapWidth * (0.5 + Math.atan2(point.y, point.x) / (2 * Math.PI))) % mapWidth
        const row = Math.min(
          mapHeight - 1,
          Math.floor(mapHeight * (0.5 - Math.asin(Math.max(-1, Math.min(1, point.z))) / Math.PI)),
        )
        tone = map[row * mapWidth + col]!
      }
      let color = 0
      if (ramp) {
        const n = unrotate(normal, sky.eciToEnu)
        const along = dot(n, e.axis)
        const radius = Math.hypot(
          e.offset.x + moonKm * (n.x - e.axis.x * along),
          e.offset.y + moonKm * (n.y - e.axis.y * along),
          e.offset.z + moonKm * (n.z - e.axis.z * along),
        )
        color = 3 * Math.round(clamp(radius / e.penumbraKm) * samples)
      }
      const incidence = Math.max(0, dot(normal, moon.sunDirectionEnu))
      const value =
        255 *
        tone *
        ((0.82 * 2 * incidence) / Math.max(0.001, z + incidence) + 0.18 * Math.sqrt(incidence))
      const i = 4 * (y * size + x)
      pixels[i] = value * 1.061 * (ramp?.[color] ?? 1)
      pixels[i + 1] = value * 1.035 * (ramp?.[color + 1] ?? 1)
      pixels[i + 2] = value * 0.997 * (ramp?.[color + 2] ?? 1)
      pixels[i + 3] = 255 * clamp(z2 * size * 0.25)
    }
  }
  return pixels
}
