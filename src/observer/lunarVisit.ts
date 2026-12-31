import { ref, watch } from 'vue'
import {
  DEG,
  enuToHorizontal,
  horizontalToEnu,
  wrapDegrees,
  type Horizontal,
} from '../astronomy/frames'
import { smoothFraction } from './diskScale'
import { lunarAt } from '../astronomy/lunar'
import { observeAt } from '../astronomy/observation'
import type { Opportunity, Viewport } from '../opportunities/types'
import type { Environment } from '../simulation/visibility/environment'
import type { PreviewRect, View } from './view'

// When the visible part of totality would pass in under three seconds,
// let the observer see up to five simulated minutes at the slower rate.
// Use displayed contacts, including a moonrise or moonset during totality.
const slowRate = 60
function slowWindow(item: Opportunity) {
  const { playback, eclipse } = item
  if (!playback || !eclipse) return
  const { event } = eclipse
  if (event.u2 === null || event.u3 === null) return
  const first = Math.max(Math.ceil(event.u2 / 1000) * 1000, playback.startUtcMs ?? item.utcMs)
  const last = Math.min(Math.ceil(event.u3 / 1000) * 1000, playback.endUtcMs)
  if (last <= first || last - first >= 3000 * playback.speed) return
  const duration = Math.min(300000, last - first)
  const center = Math.round(event.peak / 1000) * 1000
  const start = Math.max(first, Math.min(center - duration / 2, last - duration))
  return { start, end: start + duration, duration }
}

export function eclipseRate(item: Opportunity, utcMs: number) {
  const slow = slowWindow(item)
  return slow && utcMs >= slow.start && utcMs < slow.end ? slowRate : (item.playback?.speed ?? 1)
}

export function watchDurationMs(item: Opportunity) {
  if (!item.playback) return 0
  const { endUtcMs, speed, startUtcMs = item.utcMs } = item.playback
  const slow = slowWindow(item)?.duration ?? 0
  return (endUtcMs - startUtcMs - slow) / speed + slow / slowRate
}

/** Playback has already evaluated this frame at the previous speed.
 * Convert only the part beyond a rate boundary to the new speed. Even
 * delayed frames can span both changes without introducing time drift. */
export function pacedUtc(item: Opportunity, from: number, proposed: number) {
  const slow = slowWindow(item)
  if (!slow || proposed < slow.start || from >= slow.end || proposed <= from) return proposed
  const normal = item.playback!.speed
  const advanced =
    from < slow.start ? slow.start + (proposed - slow.start) * (slowRate / normal) : proposed
  return advanced <= slow.end ? advanced : slow.end + (advanced - slow.end) * (normal / slowRate)
}

export const lunarCloseFov = 3

export function lunarWideFov(viewport: Viewport) {
  // The available preview can cross square as a caption wraps. Keep the
  // prairie in tall views without changing the lens abruptly at that point.
  const aspect = viewport.height / Math.max(1, viewport.width)
  return 72 + 22 * smoothFraction(aspect - 1)
}

/** Project the Moon into the available rectangle of an upright camera.
 * At wide angles favor the upper part of the sky and let it drift either
 * side of the opening. At high magnification follow the disk center.
 * No dependence on frame history, so seeks and replays agree. */
export function lunarAim(
  moon: Horizontal,
  anchor: Horizontal | undefined,
  fov: number,
  { width, height, insets = {} }: Viewport,
): View {
  const { left = 0, top = 0, bottom = 0, right = 0 } = insets
  const scale = Math.tan((fov / 2) * DEG)
  const wide = Math.min(1, Math.max(0, (fov - 10) / 62))
  const upper = Math.min(top, height * 0.45)
  const free = Math.max(height * 0.1, height - upper - bottom)
  const y = (1 - (2 * (upper + free * (0.5 - 0.3 * wide))) / height) * scale
  const alt = Math.max(0, moon.altitudeDeg) * DEG
  // Stay close to the original bearing while there is room. Using a
  // bounded sine also keeps crossings of north continuous.
  const room = (Math.max(0, width - left - right) / height) * scale * 0.42
  const delta = (moon.azimuthDeg - (anchor?.azimuthDeg ?? moon.azimuthDeg)) * DEG
  const drift = room * wide * Math.tanh((Math.sin(delta) * Math.cos(alt)) / Math.max(room, 1e-6))
  const x = ((left - right) / height) * scale + drift
  const horizontal = x / (Math.hypot(1, x, y) * Math.max(Math.cos(alt), 1e-6))
  const yaw = Math.asin(Math.max(-0.95, Math.min(0.95, horizontal)))
  const elevation = Math.atan2(Math.sin(alt), Math.cos(alt) * Math.cos(yaw)) - Math.atan(y)
  return {
    azimuth: wrapDegrees(moon.azimuthDeg - yaw / DEG),
    altitude: Math.max(0, Math.min(90, elevation / DEG)),
    fov,
  }
}

export function eclipseAim(item: Opportunity, utcMs: number, close: boolean, viewport: Viewport) {
  const moon = lunarAt(observeAt({ site: item.site, epochUtcMs: utcMs }, 0))
  // On a short preview, a low Moon needs less vertical sky above it.
  // Use the opening altitude so the lens stays fixed while scrubbing.
  const anchor = item.targets[0]
  const short = smoothFraction((460 - viewport.height) / 180)
  const low = smoothFraction((48 - (anchor?.altitudeDeg ?? 48)) / 32)
  const wide = lunarWideFov(viewport) - 20 * short * low
  return lunarAim(moon, anchor, close ? lunarCloseFov : wide, viewport)
}

// The upright camera cannot aim below 0°. If the dock reaches the horizon,
// shift the projection center just far enough to show the visible limb.
// A full-size offset preserves the focal length, horizon and hit testing.
function liftHorizon(moon: Horizontal, view: View, { height, insets }: Viewport) {
  const bottom = insets?.bottom ?? 0
  if (view.altitude > 0 || bottom <= 0) return 0
  const focal = height / (2 * Math.tan((view.fov * DEG) / 2))
  const radius = Math.max(14, focal * Math.tan(0.3 * DEG))
  const y = height / 2 - focal * Math.tan(Math.max(0, moon.altitudeDeg) * DEG)
  return Math.max(0, y + radius + 8 - (height - bottom))
}

export function eclipseRect(
  item: Opportunity,
  utcMs: number,
  view: View,
  viewport: Viewport,
): PreviewRect {
  const { width, height } = viewport
  const offset =
    view.altitude > 0
      ? 0
      : liftHorizon(lunarAt(observeAt({ site: item.site, epochUtcMs: utcMs }, 0)), view, viewport)
  return { width, height, left: 0, top: -offset }
}

/** The live disk moves between one-second sky samples. Interpolate the
 * same two directions for close-up tracking, caching the next direction
 * only for slow playback. Wide fields do not need subsecond adjustments. */
function moonMotion() {
  let sample: Environment['sky'] | undefined
  let from: ReturnType<typeof horizontalToEnu>
  let to: ReturnType<typeof horizontalToEnu>
  return ({ sky, moon }: Environment, utcMs: number) => {
    if (sky !== sample) {
      sample = sky
      from = horizontalToEnu(moon)
      to = horizontalToEnu(lunarAt(observeAt({ site: sky.site, epochUtcMs: sky.utcMs }, 1)))
    }
    const f = Math.min(1, Math.max(0, (utcMs - sky.utcMs) / 1000))
    return enuToHorizontal({
      x: from.x + (to.x - from.x) * f,
      y: from.y + (to.y - from.y) * f,
      z: from.z + (to.z - from.z) * f,
    })
  }
}

export function lunarCamera(view: View, initial: Viewport, invalidate: () => void) {
  let viewport = initial
  const following = ref(false)
  const motion = moonMotion()
  let aiming = false
  let projection: PreviewRect | null = null
  // Compass, directional buttons, numeric camera edits, keyboard and
  // pointer panning all change the same two coordinates. Zoom alone does
  // not release tracking and a resize never reacquires a released target.
  watch(
    [() => view.azimuth, () => view.altitude],
    () => {
      if (!aiming) following.value = false
    },
    { flush: 'sync' },
  )

  function sample(item: Opportunity, env: Environment, utcMs: number, interpolate: boolean) {
    if (!following.value || !env.conditions.moonlight) {
      const changed = !!projection
      projection = null
      return changed
    }
    const moon = interpolate && view.fov <= 10 ? motion(env, utcMs) : env.moon
    const target = lunarAim(moon, item.targets[0], view.fov, viewport)
    const offset = liftHorizon(moon, target, viewport)
    const shifted = offset !== -(projection?.top ?? 0)
    const { width, height } = viewport
    if (shifted || (projection && (projection.width !== width || projection.height !== height)))
      projection = offset ? { left: 0, top: -offset, width, height } : null
    if (target.azimuth === view.azimuth && target.altitude === view.altitude) return shifted
    aiming = true
    try {
      Object.assign(view, target)
    } finally {
      aiming = false
    }
    return true
  }

  function setViewport(width: number, height: number, insets?: Viewport['insets']) {
    if (!(width > 0 && height > 0)) return
    if (
      viewport.width === width &&
      viewport.height === height &&
      viewport.insets?.left === insets?.left &&
      viewport.insets?.right === insets?.right &&
      viewport.insets?.top === insets?.top &&
      viewport.insets?.bottom === insets?.bottom
    )
      return
    const automatic = following.value && view.fov === lunarWideFov(viewport)
    viewport = { width, height, ...(insets && { insets: { ...insets } }) }
    if (automatic) view.fov = lunarWideFov(viewport)
    if (following.value) invalidate()
  }
  return {
    following,
    sample,
    setViewport,
    wide: () => lunarWideFov(viewport),
    rect: () => (following.value ? projection : null),
  }
}
