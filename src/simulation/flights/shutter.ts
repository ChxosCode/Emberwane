import { DEG, enuToHorizontal } from '../../astronomy/frames'
import { dot, magnitude, type Vec3 } from '../../astronomy/vector'
import type { ExposureSettings } from '../appearance'
import { redden } from '../emission'
import type { EmissionSource } from '../emission/composition'
import type { FlightSolution, MotionSample } from '../solutions'
import { previousUtc } from '../solutions/interpolation'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import type { Obstruction } from '../visibility/sightings'
import { beamFraction, type DirectBeam } from './transmission'
import type { LightSample, SkyFlight } from './exposure'
import { intensityAt, positionAt, type Flight } from './model'
import { receivedIntensity, type FlightObserver } from './observer'

export const LIGHT_HISTORY_MS = 180
type Source = SkyFlight | FlightSolution
export type ShutterTrack =
  | Flight
  | {
      readonly endMs: number
      readonly peakMs: number
      sampleMotion(utcMs: number): MotionSample | null
    }

interface Ray {
  at: number
  enu: Vec3
  intensity: number
  velocity: Vec3 | undefined
  visible: boolean
  beam?: number
}

/** A branch that transfers its material has an exclusive end. When clipping
 * a finite interval, sample the last representable instant on its own side. */
function rayAt(
  track: ShutterTrack,
  observer: FlightObserver,
  at: number,
  leftLimit: boolean,
  blocked?: Obstruction,
): Ray | null {
  let position: Vec3, intensity: number, velocity: Vec3 | undefined
  if ('sampleMotion' in track) {
    let state = track.sampleMotion(at)
    if (!state && leftLimit && at === track.endMs) {
      at = previousUtc(at)
      state = track.sampleMotion(at)
    }
    if (!state) return null
    position = state.position
    intensity = state.intensity
    velocity = state.velocity
  } else {
    position = positionAt(track, at)
    intensity = intensityAt(track, at)
  }
  const { enu, occluded } = observer.direction(position)
  const visible = !occluded && enu.z >= 0 && !blocked?.(enuToHorizontal(enu))
  return { at, enu, intensity, velocity, visible }
}

/** A narrow opening can lie between all three samples of a slice. Find
 * both sides of each crossing once per physical branch, then interrupt
 * the shared age grid without restarting the shutter or wake at the edge.
 * A point-only predicate still gates each ray separately. */
export function terrainSliceEnd(
  track: ShutterTrack,
  observer: FlightObserver,
  utcMs: number,
  youngest: number,
  oldest: number,
  blocked?: Obstruction,
) {
  if (!blocked?.crossings) return
  let cuts: number[] | undefined
  blocked.crossings(
    utcMs - oldest,
    utcMs - youngest,
    (at) => {
      const ray = rayAt(track, observer, at, true)
      return ray && enuToHorizontal(ray.enu)
    },
    (at) => {
      const age = utcMs - at
      if (age > youngest && age < oldest) (cuts ??= []).push(age)
    },
    0.00025, // About one representable UTC step at the 2026 epoch, in ms.
  )
  if (!cuts) return
  const ages = cuts.sort((a, b) => a - b)
  let index = 0
  return (age: number, end: number) => {
    while (index < ages.length && ages[index]! <= age) index++
    return index < ages.length ? Math.min(end, ages[index]!) : end
  }
}

/** The anchor remains at the last physical position during the fading wake. */
export function leaderAt(source: Source, observer: FlightObserver, utcMs: number) {
  return rayAt(source, observer, Math.min(utcMs, source.endMs), true)?.enu
}

function scale(a: Vec3, k: number) {
  return { x: a.x * k, y: a.y * k, z: a.z * k }
}
function cross(a: Vec3, b: Vec3) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

/** Rotate each historical ray by the minimum rotation that aligns that
 * instant's leader with the current one. All simultaneous sources share the rotation.
 * Physical distance, extinction and color are sampled before this transform. */
function camera(source: Source, observer: FlightObserver, utcMs: number) {
  const anchor = leaderAt(source, observer, utcMs)
  if (!anchor || !magnitude(anchor)) return
  const dest = scale(anchor, 1 / magnitude(anchor))
  const history = new Map<number, Vec3>()
  const guide = (ms: number) => {
    const prior = history.get(ms)
    if (prior) return prior
    const position = leaderAt(source, observer, ms)
    if (position) history.set(ms, position)
    return position
  }
  function rotate(p: Vec3, aim: Vec3) {
    const length = magnitude(aim)
    if (!length) return p
    const src = scale(aim, 1 / length)
    const axis = cross(src, dest)
    const denom = 1 + dot(src, dest)
    if (denom < 1e-10) return p
    const u = cross(axis, p),
      v = cross(axis, u)
    return { x: p.x + u.x + v.x / denom, y: p.y + u.y + v.y / denom, z: p.z + u.z + v.z / denom }
  }
  return (ray: Ray, mid: Ray, center?: Vec3) => {
    if (!('system' in source && source.system)) return scale(dest, magnitude(ray.enu))
    const aim = guide(ray.at)
    if (!aim) return ray.enu
    if (center) {
      // The leading group can disappear in this slice. Never stretch the
      // surviving grain's image across a discontinuous pointing change.
      const origin = guide(mid.at)
      const limit = ((Math.abs(ray.at - mid.at) * source.entry.relativeKmS) / 1000) * 1.1 + 1e-6
      if (origin && Math.hypot(aim.x - origin.x, aim.y - origin.y, aim.z - origin.z) > limit)
        return center
    }
    return rotate(ray.enu, aim)
  }
}

function validate({ shutterMs, taper, decayMs, wake, tracking }: ExposureSettings) {
  if (!(
    shutterMs >= 0 &&
    shutterMs <= LIGHT_HISTORY_MS &&
    decayMs >= 5 &&
    decayMs <= 100 &&
    wake >= 0 &&
    wake <= 0.6 &&
    typeof taper === 'boolean' &&
    typeof tracking === 'boolean'
  ))
    throw new RangeError('Invalid simulated exposure settings')
}

/** Integrate a finite, trailing shutter in simulation time. Zero duration
 * means instantaneous light only, even if an earlier wake control is set. */
export function integrateShutter(
  source: Source,
  observer: FlightObserver,
  utcMs: number,
  emit: LightSample,
  extinction: number,
  emission: EmissionSource | null | undefined,
  settings: ExposureSettings,
  trackingReference?: FlightSolution,
  blocked?: Obstruction,
  directBeam?: DirectBeam,
) {
  validate(settings)
  const { shutterMs, taper, wake, decayMs, tracking } = settings
  const duration = shutterMs && wake ? LIGHT_HISTORY_MS : shutterMs
  if (utcMs < source.onsetMs || utcMs > source.endMs + duration) return
  const trackCamera =
    tracking && shutterMs ? camera(trackingReference ?? source, observer, utcMs) : undefined
  const normalization = wake ? wake / -Math.expm1(-LIGHT_HISTORY_MS / decayMs) : 0
  const entryKmS = source.entry.relativeKmS

  // Adjacent slices reuse endpoint rays. Test the untracked direction at
  // the actual time of each contribution, including the fading wake.
  function fraction(ray: Ray) {
    if (!directBeam || !ray.visible) return 1
    return (ray.beam ??= beamFraction(directBeam, ray.enu, ray.at))
  }

  function contribute(mid: Ray, head: number, tail: number, id?: string, first?: Ray, last?: Ray) {
    if (!mid.visible || !mid.intensity) return
    const range = magnitude(mid.enu)
    if (!range) return
    const loss =
      extinction === 0
        ? 0
        : extinctionMag(Math.asin(Math.min(1, mid.enu.z / range)) / DEG, extinction)
    const flux =
      receivedIntensity(mid.intensity, range) *
      (loss === 0 ? 1 : transmission(loss)) *
      fraction(mid)
    if (!flux) return
    const color = emission
      ? redden(
          'colorAt' in emission
            ? emission.colorAt(mid.at, id)
            : emission.color(mid.velocity ? magnitude(mid.velocity) : entryKmS, entryKmS),
          loss,
        )
      : undefined
    const center = trackCamera ? trackCamera(mid, mid) : mid.enu
    // At a remaining sub-resolution horizon crossing, limit the segment
    // to its visible half. Never extend it into a blocked direction.
    const start =
      first &&
      (first.visible ? (trackCamera ? trackCamera(first, mid, center) : first.enu) : center)
    const end =
      last && (last.visible ? (trackCamera ? trackCamera(last, mid, center) : last.enu) : center)
    emit(center, flux * head, flux * tail, flux, color, start, end, mid.enu)
  }
  function integrate(track: ShutterTrack, onset: number, id?: string) {
    if (utcMs < onset || utcMs > track.endMs + duration) return
    if (!duration) {
      const state = rayAt(track, observer, utcMs, false, blocked)
      if (state) contribute(state, 1, 0, id)
      return
    }
    const youngest = Math.max(0, utcMs - track.endMs)
    const oldest = Math.min(duration, utcMs - onset)
    if (oldest <= youngest) return
    const clip = terrainSliceEnd(track, observer, utcMs, youngest, oldest, blocked)
    const sample = (age: number) =>
      rayAt(track, observer, Math.min(track.endMs, Math.max(onset, utcMs - age)), true, blocked)
    // Keep intrinsic subdivision independent of emission color. Refine
    // steep cloud edges too, before spreading a single flux over the slice.
    function changingBeam(recent: Ray, mid: Ray, old: Ray) {
      if (!directBeam) return false
      const x = fraction(recent),
        y = fraction(mid),
        z = fraction(old)
      return Math.abs(x - z) > 0.06 || Math.abs(x - 2 * y + z) > 0.01
    }
    function slice(a: number, b: number, recent: Ray, old: Ray, depth: number) {
      const half = (a + b) / 2
      const mid = sample(half)
      if (!mid) return
      const x = recent.intensity,
        y = mid.intensity,
        z = old.intensity
      const max = Math.max(x, y, z)
      if (!max || !(recent.visible || mid.visible || old.visible)) return
      if (
        depth < 10 &&
        recent.at > mid.at &&
        mid.at > old.at &&
        (recent.visible !== old.visible ||
          mid.visible !== old.visible ||
          Math.abs(x - z) > 0.15 * max ||
          Math.abs(x - 2 * y + z) > 0.005 * max ||
          changingBeam(recent, mid, old))
      ) {
        slice(a, half, recent, mid, depth + 1)
        slice(half, b, mid, old, depth + 1)
        return
      }
      const head =
        a < shutterMs
          ? (1 - wake) * ((b - a) / shutterMs) * (taper ? 2 - (a + b) / shutterMs : 1)
          : 0
      const tail = wake ? normalization * (Math.exp(-a / decayMs) - Math.exp(-b / decayMs)) : 0
      contribute(mid, head, tail, id, old, recent)
    }
    const peak = utcMs - track.peakMs
    const headStep = Math.min(1, shutterMs / 8)
    const tailStep = Math.min(2, decayMs / 6)
    let recent = sample(youngest)
    for (let a = youngest, b = a; a < oldest; a = b) {
      // Return to a shared age grid after a partial endpoint or peak.
      // This lets different grain groups reuse the same pointing history.
      const step = a < shutterMs ? headStep : tailStep
      const base = a < shutterMs ? 0 : shutterMs
      b = Math.min(oldest, base + (Math.floor((a - base) / step + 1e-10) + 1) * step)
      if (a < peak) b = Math.min(b, peak)
      if (a < shutterMs) b = Math.min(b, shutterMs)
      if (clip) b = clip(a, b)
      if (!(b > a)) break
      const old = sample(b)
      if (recent && old) slice(a, b, recent, old, 0)
      recent = old
    }
  }
  if ('sampleMotion' in source && source.system) {
    for (const track of source.system.branches) integrate(track, track.startMs, track.id)
  } else integrate(source, source.onsetMs, 'branchId' in source ? source.branchId : undefined)
}
