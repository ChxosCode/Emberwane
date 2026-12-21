import type { Horizontal } from '../../astronomy/frames'
import type { ObserverSite } from '../../astronomy/earth'
import type { Vec3 } from '../../astronomy/vector'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { buildAurora } from './curtains'
import { ease } from './evolution'
import { bottomKm, topKm, type AuroraSettings, type AuroraFrame, type Column } from './types'

// Columns wrap at north. Every meridian shares the same zenith sample.
export const auroraColumns = 180
export const auroraRows = 61
const w = auroraColumns,
  h = auroraRows,
  step = 500
const az = (Math.PI * 2) / w
const alt = (Math.PI * 0.5) / (h - 1)
const east = Float64Array.from({ length: w }, (_, i) => Math.sin(i * az))
const north = Float64Array.from({ length: w }, (_, i) => Math.cos(i * az))
const slope = Float64Array.from({ length: h }, (_, i) => Math.tan(i * alt))
export interface AuroraField {
  readonly luminance: Float32Array
  /** Horizontal illuminance from green, red and violet emission respectively. */
  readonly ambient: readonly [number, number, number]
}
export interface AuroraPair {
  readonly before: AuroraField
  readonly after: AuroraField
  readonly mix: number
}

// Illustrative V-equivalent conversion, revision 1. This is the common model
// for contrast and ambient response, independent of the display palette.
const greenUnit = 0.002,
  redUnit = 0.00055,
  violetUnit = 0.00032
const maximum = 0.03
const empty: AuroraField = { luminance: new Float32Array(w * h), ambient: [0, 0, 0] }

/** Rasterize ENU triangles directly in angle space. For a given meridian
 * (sin az, cos az, tan alt), all three signed edge tests are linear in tan alt.
 * Scan only the intersected rows. Barycentric ratios remain perspective correct,
 * including sheets seen from the back and overlapping folds. */
export function projectAurora(frame: AuroraFrame, extinction: number): AuroraField {
  if (!frame.strips.length) return empty
  const data = new Float32Array(w * h)
  const loss = new Float64Array(h),
    area = new Float64Array(h)
  for (let j = 1; j < h; j++) {
    loss[j] = transmission(extinctionMag((j * 90) / (h - 1), extinction))
    area[j] = az * alt * Math.cos(alt * j) * Math.sin(alt * j)
  }
  let g = 0,
    r = 0,
    v = 0
  const angle = (p: Vec3) => Math.atan2(p.x, p.y) / az
  function triangle(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    left: Column,
    right: Column,
    upper: boolean,
    last: boolean,
    aa: number,
    bb: number,
    cc: number,
  ) {
    if (a.z <= 0 && b.z <= 0 && c.z <= 0) return
    const ax = b.y * c.z - b.z * c.y,
      ay = b.z * c.x - b.x * c.z,
      az = b.x * c.y - b.y * c.x
    const bx = c.y * a.z - c.z * a.y,
      by = c.z * a.x - c.x * a.z,
      bz = c.x * a.y - c.y * a.x
    const cx = a.y * b.z - a.z * b.y,
      cy = a.z * b.x - a.x * b.z,
      cz = a.x * b.y - a.y * b.x
    const det = ax * a.x + ay * a.y + az * a.z
    if (!det) return
    const sign = det < 0 ? -1 : 1
    bb -= w * Math.round((bb - aa) / w)
    cc -= w * Math.round((cc - aa) / w)
    const lo = Math.min(aa, bb, cc),
      hi = Math.max(aa, bb, cc)
    const full = hi - lo >= w / 2
    const end = full ? w - 1 : Math.floor(hi + 1e-10)
    for (let k = full ? 0 : Math.ceil(lo - 1e-10); k <= end; k++) {
      const i = (k + w) % w
      const x = east[i]!,
        y = north[i]!
      const A = ax * x + ay * y,
        B = bx * x + by * y,
        C = cx * x + cy * y
      let low = 0,
        high = Infinity
      if (az * sign > 0) low = Math.max(low, -A / az)
      else if (az) high = Math.min(high, -A / az)
      else if (A * sign < 0) continue
      if (bz * sign > 0) low = Math.max(low, -B / bz)
      else if (bz) high = Math.min(high, -B / bz)
      else if (B * sign < 0) continue
      if (cz * sign > 0) low = Math.max(low, -C / cz)
      else if (cz) high = Math.min(high, -C / cz)
      else if (C * sign < 0) continue
      if (high < low) continue
      const top = Math.min(h - 1, Math.floor(Math.atan(high) / alt + 1e-9))
      for (let j = Math.max(1, Math.ceil(Math.atan(low) / alt - 1e-9)); j <= top; j++) {
        const z = slope[j]!
        const u = B + bz * z,
          t = C + cz * z
        const sum = A + az * z + u + t
        if (sum * sign <= 0) continue
        const along = upper ? 1 - t / sum : t / sum,
          up = upper ? 1 - u / sum : u / sum
        // The lower triangle owns the shared diagonal, each cell its left edge.
        if ((upper && along + up <= 1 + 1e-9) || (!last && along >= 1 - 1e-9)) continue
        const km = bottomKm + (topKm - bottomKm) * up
        const fade = ease((km - bottomKm) / 10) * (1 - ease((km - 333) / (topKm - 333))) * loss[j]!
        const green =
          (left.green + along * (right.green - left.green)) *
          greenUnit *
          ease((km - 96) / 4) *
          Math.exp(-Math.max(0, km - 100) / 30)
        const red =
          (left.red + along * (right.red - left.red)) *
          redUnit *
          ease((km - 140) / 63) *
          Math.exp(-(((km - 260) / 85) ** 2))
        const violet =
          (left.violet + along * (right.violet - left.violet)) *
          violetUnit *
          Math.exp(-(((km - 98) / 5) ** 2))
        const index = j * w + i
        const sumLight = green + red + violet
        if (!(sumLight > 0)) continue
        const scale = Math.min(fade, Math.max(0, maximum - data[index]!) / sumLight)
        data[index]! += sumLight * scale
        const weight = scale * area[j]!
        g += green * weight
        r += red * weight
        v += violet * weight
      }
    }
  }
  for (const strip of frame.strips) {
    if (strip.length < 2) continue
    let a = strip[0]!,
      ab = angle(a.bottom),
      at = angle(a.top)
    const z = strip[strip.length - 1]!.bottom
    const closed = Math.hypot(a.bottom.x - z.x, a.bottom.y - z.y) < 1e-6
    for (let j = 1; j < strip.length; j++) {
      const b = strip[j]!,
        bb = angle(b.bottom),
        bt = angle(b.top)
      const last = !closed && j === strip.length - 1
      if (a.green + a.red + a.violet + b.green + b.red + b.violet > 0) {
        triangle(a.bottom, a.top, b.bottom, a, b, false, last, ab, at, bb)
        triangle(b.top, b.bottom, a.top, a, b, true, last, bt, bb, at)
      }
      a = b
      ab = bb
      at = bt
    }
  }
  data.fill(data[(h - 1) * w]!, (h - 1) * w)
  return { luminance: data, ambient: [g, r, v] }
}

// A short rolling cache is shared by the observer, renderer and point readings.
// Worker requests have their own structured clone. No cache keys use camera or DPR.
const caches = new WeakMap<
  AuroraSettings,
  { site: ObserverSite; extinction: number; frames: Map<number, AuroraField> }
>()
export function auroraPair(
  settings: AuroraSettings,
  site: ObserverSite,
  utcMs: number,
  extinction: number,
): AuroraPair | null {
  if (!settings.enabled || !settings.brightness || settings.coverage === 0) return null
  let c = caches.get(settings)
  if (
    !c ||
    c.extinction !== extinction ||
    c.site.latitudeDeg !== site.latitudeDeg ||
    c.site.longitudeDeg !== site.longitudeDeg ||
    c.site.elevationM !== site.elevationM
  ) {
    c = { site, extinction, frames: new Map() }
    caches.set(settings, c)
  }
  const { frames } = c
  const tick = settings.motion === 0 ? 0 : Math.floor(utcMs / step) * step
  function get(t: number) {
    let f = frames.get(t)
    if (!f) {
      f = projectAurora(buildAurora(settings, site, t), extinction)
      if (frames.size >= 6) frames.delete(frames.keys().next().value!)
      frames.set(t, f)
    }
    return f
  }
  const before = get(tick)
  const after = settings.motion === 0 ? before : get(tick + step)
  return { before, after, mix: settings.motion === 0 ? 0 : (utcMs - tick) / step }
}

export function auroralLuminance(field: AuroraPair | null, dir: Horizontal) {
  if (!field || dir.altitudeDeg <= 0) return 0
  const x = ((((dir.azimuthDeg % 360) + 360) % 360) * w) / 360,
    y = Math.min(h - 1, (dir.altitudeDeg * (h - 1)) / 90)
  const i = Math.floor(x),
    j = Math.floor(y)
  function value(a: Float32Array) {
    const row = (k: number) => a[k * w + i]! * (1 - (x - i)) + a[k * w + ((i + 1) % w)]! * (x - i)
    return row(j) * (1 - (y - j)) + row(Math.min(j + 1, h - 1)) * (y - j)
  }
  const prev = value(field.before.luminance)
  return prev + field.mix * (value(field.after.luminance) - prev)
}
