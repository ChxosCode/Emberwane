import { enuDirectionToEcef, geodeticToEcef, type ObserverSite } from '../../astronomy/earth'
import { DEG, unrotate } from '../../astronomy/frames'
import { dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import { J2000_NOON_UTC_MS } from '../../astronomy/time'
import { auroraUtc, ease, evolution } from './evolution'
import {
  equatorwardLatitude,
  magneticCoordinates,
  magneticMidnight,
  magneticPosition,
  magneticUp,
} from './magnetic'
import type { AuroraFrame, AuroraSettings, Column } from './types'

const turn = 2 * Math.PI
const resolution = 3072
const step = turn / resolution

function axes(site: ObserverSite) {
  return [
    enuDirectionToEcef({ x: 1, y: 0, z: 0 }, site),
    enuDirectionToEcef({ x: 0, y: 1, z: 0 }, site),
    enuDirectionToEcef({ x: 0, y: 0, z: 1 }, site),
  ] as const
}

function translated(v: Vec3, direction: Vec3, distance: number) {
  return {
    x: v.x + distance * direction.x,
    y: v.y + distance * direction.y,
    z: v.z + distance * direction.z,
  }
}

// A returning fold has finite width. Taper its energy as the projected
// cross-section approaches zero rather than adding two bright faces at once.
// Evaluate in the plane normal to the field, including overhead views.
function resolved(strip: Column[], nominalKm: number, closed = false) {
  return strip.map((c, i) => {
    const end = strip.length - 1
    const next = i < end ? i + 1 : closed ? 1 : end
    const previous = i > 0 ? i - 1 : closed ? end - 1 : 0
    const span = subtract(strip[next]!.bottom, strip[previous]!.bottom)
    const { x, y, z } = c.bottom
    const axis = subtract(c.top, c.bottom)
    const normal = {
      x: y * axis.z - z * axis.y,
      y: z * axis.x - x * axis.z,
      z: x * axis.y - y * axis.x,
    }
    const coverage =
      Math.abs(dot(normal, span)) /
      Math.max(1e-6, magnitude(normal) * Math.max(nominalKm * 2, magnitude(span)))
    const gain = ease(coverage / 0.75)
    if (gain === 1) return c
    return { ...c, green: c.green * gain, violet: c.violet * gain, red: c.red * gain }
  })
}

type Profile = Pick<Column, 'along' | 'red' | 'green' | 'violet'>

/** One finite strip per sheet. Magnetic longitude indices are global, never
 * centered on a camera or rounded relative to a new observer. A circular arc
 * outside the distance fade may be omitted without cutting a visible fold. */
export function buildAurora(
  settings: AuroraSettings,
  site: ObserverSite,
  utcMs: number,
): AuroraFrame {
  if (settings.revision !== 1 || !Number.isFinite(utcMs))
    throw new RangeError('Invalid aurora revision or time')
  const instant =
    settings.phaseUtcMs === undefined
      ? auroraUtc(utcMs, settings.motion, settings.motionOriginUtcMs)
      : settings.phaseUtcMs +
        (utcMs - (settings.motionOriginUtcMs ?? J2000_NOON_UTC_MS)) * settings.motion
  const seconds = (instant - J2000_NOON_UTC_MS) * 0.001
  const { count, sheet, quiet, excitation, spread } = evolution(settings, seconds)
  const strips: Column[][] = []
  const frame = { strips, seconds, quiet, excitation }
  if (settings.enabled === false || !settings.brightness || settings.coverage === 0) return frame
  // Preserve the material coordinates used by both samplers. The green
  // onset (100) maps to the requested base and the top (420) to base+extent.
  const extent = settings.extentKm ?? 320
  const base = (settings.baseKm ?? 100) - extent / 16
  const height = (extent * 17) / 16
  const observer = geodeticToEcef(site)
  const basis = axes(site)
  // The dipole tangent is locally straight over the luminous interval.
  // Distance falloff models lost contrast in a distant, unresolved band.
  function column(strip: Column[], point: Vec3, axis: Vec3, p: Profile, gain: number) {
    const bottom = unrotate(subtract(point, observer), basis)
    const range = magnitude(bottom)
    const scale = (height * magnitude(point)) / dot(point, axis)
    const top = translated(bottom, unrotate(axis, basis), scale)
    const light =
      ((settings.thickness ?? 1) * gain * (1 - ease((range - 980) / 560))) /
      (1 + 0.0000022 * range * range)
    strip.push({
      bottom,
      top,
      along: p.along,
      green: p.green * light,
      red: p.red * light,
      violet: p.violet * light,
    })
  }
  const placement = settings.placement
  if (placement.kind === 'creative') {
    // Bend a freely aimed arc around a fixed geographic anchor. A synthetic
    // lean also works at the magnetic equator, where field lines are level.
    const [east, north, up] = axes(placement.anchor)
    const origin = geodeticToEcef({ ...placement.anchor, elevationM: base * 1000 })
    const lean = Math.tan((settings.inclinationDeg ?? 10) * DEG) / Math.tan(10 * DEG)
    const axis = translated(translated(up, east, -0.13 * lean), north, 0.11 * lean)
    for (let layer = 0; layer < count; layer++) {
      const sample = sheet(layer)
      const strip: Column[] = []
      const distance = placement.distanceKm * [1, 1.88, 0.55, 3.25][layer]!
      for (let i = -256; i <= 256; i++) {
        const angle = (i * 2.9) / 256
        const p = sample(angle / 10)
        const radius = distance * Math.exp(p.depth * (settings.form === 'corona' ? 1.6 : 1))
        const bearing =
          placement.bearingDeg * DEG + angle + 10 * p.twist + (layer === 3 ? Math.PI : 0)
        const offset = translated(
          translated(origin, east, radius * Math.sin(bearing)),
          north,
          radius * Math.cos(bearing),
        )
        const point = translated(offset, up, (-radius * radius) / (2 * 6470))
        column(strip, point, axis, p, 1 - ease((Math.abs(angle) - 2.13) / 0.72))
      }
      strips.push(resolved(strip, (distance * 2.9) / 256))
    }
    return frame
  }

  const { latitudeDeg, longitudeDeg } = magneticCoordinates(site)
  const pole = latitudeDeg < 0 ? -1 : 1
  const edge = equatorwardLatitude(settings.kp)
  if (Math.abs(latitudeDeg) < edge - 18) return frame
  const midnight = magneticMidnight(instant) * DEG
  const center = Math.round((longitudeDeg * DEG) / step)
  // Conservative half angle enclosing the contrast cutoff, plus the largest
  // longitudinal curl. At the poles evaluate the entire closed band.
  const radius = Math.cos(latitudeDeg * DEG)
  const half =
    radius <= 0.28 ? resolution / 2 : Math.ceil((Math.asin(0.28 / radius) + 0.085) / step)
  for (let layer = 0; layer < count; layer++) {
    const sample = sheet(layer)
    const strip: Column[] = []
    const offset = [1.75, 3.38, 0.46, 5.2][layer]! * spread
    for (let i = center - half; i <= center + half; i++) {
      const a = i * step
      const p = sample(a)
      const sector = 0.5 + 0.5 * Math.cos(a - midnight)
      // Contract the dayside, allow stronger activity farther from midnight.
      const lat = edge + offset + 1.7 * p.depth + 3.8 * (1 - sector)
      const point = magneticPosition(pole * lat, (a + p.twist) / DEG, base)
      column(strip, point, magneticUp(point), p, 0.1 + 0.9 * sector ** (2 - 0.14 * settings.kp))
    }
    if (strip.some((c) => c.green + c.red + c.violet > 0 && c.top.z > 0))
      strips.push(
        resolved(strip, step * 6470 * Math.cos((edge + offset) * DEG), half === resolution / 2),
      )
  }
  return frame
}
