import { DEG, enuToHorizontal, horizontalToEnu, wrapDegrees } from '../astronomy/frames'
import { add, magnitude } from '../astronomy/vector'
import { skyProjection } from '../observer/celestialGeometry'
import { minFov, maxFov, type View } from '../observer/view'
import type { Candidate, Viewport } from './types'

export const standardViewport = { width: 1280, height: 800 }

/** Fit in the observer's upright camera, including disk edges. Reframing
 * after rotation never changes the observation's identity or time. */
export function frameOpportunity(
  {
    targets: opening,
    framingTargets,
    aim,
    fov,
  }: Pick<Candidate, 'targets' | 'framingTargets' | 'aim' | 'fov'>,
  { width, height, insets = {} }: Viewport = standardViewport,
): View | null {
  const targets = framingTargets?.length ? [...opening, ...framingTargets] : opening
  const { left = 0, right = 0, top = 0, bottom = 0 } = insets
  if (
    !opening.length ||
    ![width, height, left, right, top, bottom, fov].every(Number.isFinite) ||
    Math.min(left, right, top, bottom) < 0 ||
    width <= left + right ||
    height <= top + bottom ||
    fov < minFov ||
    fov > maxFov
  )
    return null
  if (
    targets.some(
      (t) =>
        !Number.isFinite(t.azimuthDeg) ||
        !(t.altitudeDeg >= 0 && t.altitudeDeg <= 90) ||
        !((t.radiusDeg ?? 0) >= 0 && (t.radiusDeg ?? 0) < 90),
    )
  )
    return null
  const aspect = width / height
  const sum = targets.map(horizontalToEnu).reduce(add)
  if (magnitude(sum) < 1e-8) return null
  const mid = enuToHorizontal(sum)
  // At fov 90 projected coordinates are tangent-plane offsets. Fit a
  // rectangle inside the remaining screen, leaving a little breathing room.
  const cx = (left - right) / width,
    cy = (bottom - top) / height
  const margin = targets.length > 1 ? 0.73 : 0.87
  const sx = margin * (1 - (left + right) / width),
    sy = margin * (1 - (top + bottom) / height)
  const widest = Math.tan((maxFov * DEG) / 2)
  function fit(azimuth: number, altitude: number) {
    const v = {
      azimuth: wrapDegrees(azimuth),
      altitude: Math.max(0, Math.min(90, altitude)),
      fov: 90,
    }
    let loX = Infinity,
      loY = Infinity,
      hiX = -Infinity,
      hiY = -Infinity
    for (const target of targets) {
      const p = skyProjection(v, target, aspect)
      if (!p) return null
      const x = p.x * aspect,
        y = p.y
      // Bound any point within a disk by the maximum displacement of a
      // unit sightline in camera space, accounting for changes in depth.
      const d = 2 * Math.sin(((target.radiusDeg ?? 0) * DEG) / 2)
      const z = 1 / Math.hypot(1, x, y)
      if (z <= d) return null
      const dx = (d * (1 + Math.abs(x))) / (z - d),
        dy = (d * (1 + Math.abs(y))) / (z - d)
      loX = Math.min(loX, (x - dx) / aspect)
      hiX = Math.max(hiX, (x + dx) / aspect)
      loY = Math.min(loY, y - dy)
      hiY = Math.max(hiY, y + dy)
    }
    const scale = Math.tan((fov * DEG) / 2)
    // Offset the optical axis toward the available part of the frame.
    const w = (hiX - loX) / 2,
      h = (hiY - loY) / 2,
      ax = (hiX + loX) / 2,
      ay = (hiY + loY) / 2
    // On narrow phones the ideal margin can exceed the widest lens. Test
    // that lens against the actual clear rectangle before declining a shot.
    const minScale = Math.min(widest, Math.max(scale, w / sx, h / sy))
    const error = Math.max(
      (Math.abs(ax / minScale - cx) + w / minScale) / sx,
      (Math.abs(ay / minScale - cy) + h / minScale) / sy,
    )
    return {
      v: { ...v, fov: (2 * Math.atan(minScale)) / DEG },
      cost: minScale * (1 + Math.max(0, error - 1) + 0.02 * error),
      error,
    }
  }
  const preferred = aim ?? mid
  if (!Number.isFinite(preferred.azimuthDeg) || !Number.isFinite(preferred.altitudeDeg)) return null
  let best = fit(preferred.azimuthDeg, preferred.altitudeDeg)
  if (!best || best.error > 1 || ((cx || cy) && !aim)) {
    const center = fit(mid.azimuthDeg, mid.altitudeDeg)
    if (!best || (center && center.cost < best.cost)) best = center
    if (!best) return null
    for (const step of [
      24, 12, 6, 3, 1.5, 0.75, 0.375, 0.18, 0.09, 0.045, 0.022, 0.01, 0.005, 0.002,
    ]) {
      const at = best.v
      for (const x of [-step, 0, step])
        for (const y of [-step, 0, step]) {
          const option = fit(at.azimuth + x, at.altitude + y)
          if (option && option.cost < best.cost) best = option
        }
    }
  }
  if (!best || best.v.fov > maxFov || best.error * margin > 1) return null
  return best.v
}
