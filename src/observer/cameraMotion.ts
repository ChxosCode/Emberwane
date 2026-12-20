import { separation, skyTurn } from './celestialGeometry'
import { wrap, type View } from './view'

type Transition = {
  origin: View
  target: View
  frame?: number
  pause?: () => (() => void) | undefined
  arrived: (() => void) | undefined
}

// A sky turn follows a spherical arc. The short Flight entrance keeps the
// original shortest yaw and eases all three axes together.
function flightTurn(from: View, to: View, t: number): View {
  const dx = wrap(to.azimuth - from.azimuth + 180) - 180
  const fraction = t * t * (3 - 2 * t)
  return {
    azimuth: wrap(from.azimuth + dx * fraction),
    altitude: from.altitude + (to.altitude - from.altitude) * fraction,
    fov: from.fov + (to.fov - from.fov) * fraction,
  }
}

export function createCameraMotion(view: View, reduced: () => boolean) {
  let active: Transition | null = null

  function cancel() {
    if (active?.frame !== undefined) cancelAnimationFrame(active.frame)
    active = null
  }
  function finish() {
    const motion = active
    if (!motion) return
    cancel()
    Object.assign(view, motion.target)
    motion.arrived?.()
  }

  function start(from: View, motion: Transition, duration: number, turn: typeof skyTurn) {
    cancel()
    active = motion
    if (reduced()) return finish()
    let started = performance.now()
    let heldAt: number | undefined
    function resume() {
      if (heldAt === undefined || active !== motion) return
      started += performance.now() - heldAt
      heldAt = undefined
      motion.frame = requestAnimationFrame(advance)
    }
    motion.pause = () => {
      if (heldAt !== undefined || active !== motion) return
      heldAt = performance.now()
      if (motion.frame !== undefined) cancelAnimationFrame(motion.frame)
      return resume
    }
    function advance(now: number) {
      if (motion !== active || heldAt !== undefined) return
      const t = Math.max(0, (now - started) / duration)
      if (t >= 1) return finish()
      Object.assign(view, turn(from, motion.target, t))
      motion.frame = requestAnimationFrame(advance)
    }
    advance(started)
  }

  // Redirect from the displayed orientation, but keep the last settled sky
  // as the single return point for an uninterrupted chain of destinations.
  function point(to: View, arrived?: () => void) {
    const from = { ...view }
    const origin = active?.origin ?? from
    const angle = separation(
      { azimuthDeg: from.azimuth, altitudeDeg: from.altitude },
      { azimuthDeg: to.azimuth, altitudeDeg: to.altitude },
    )
    start(from, { origin, target: { ...to }, arrived }, 300 + (400 * angle) / 180, skyTurn)
    return origin
  }
  function enterFlight(from: View) {
    start(from, { origin: from, target: { ...view }, arrived: undefined }, 240, flightTurn)
  }
  function pause() {
    return active?.pause?.()
  }
  return { point, enterFlight, finish, cancel, pause }
}
