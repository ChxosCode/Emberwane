import {
  DEG,
  enuToHorizontal,
  horizontalToEnu,
  wrapDegrees,
  type Horizontal,
} from '../astronomy/frames'
import { add, dot, magnitude, subtract, type Vec3 } from '../astronomy/vector'
import { maxFov, minFov, type View } from './view'
import type { FlightSolution } from '../simulation/solutions'
import { previousUtc } from '../simulation/solutions/interpolation'
import type { FlightObserver } from '../simulation/flights/observer'
import { guideSegment } from './flights'

const normalize = (v: Vec3) => {
  const length = magnitude(v)
  return { x: v.x / length, y: v.y / length, z: v.z / length }
}
const ray = (view: View) =>
  horizontalToEnu({ azimuthDeg: view.azimuth, altitudeDeg: view.altitude })
const acos = (n: number) => Math.acos(Math.max(-1, Math.min(1, n)))
export function separation(a: Horizontal, b: Horizontal) {
  return acos(dot(horizontalToEnu(a), horizontalToEnu(b))) / DEG
}
export function skyProjection(view: View, direction: Horizontal, aspect: number) {
  const v = horizontalToEnu(direction)
  const depth = dot(v, ray(view))
  if (depth <= 0) return null
  const s = 1 / (depth * Math.tan((view.fov * DEG) / 2))
  const a = view.azimuth * DEG,
    b = view.altitude * DEG
  const x = (s * (v.x * Math.cos(a) - v.y * Math.sin(a))) / aspect
  const y = s * (v.z * Math.cos(b) - (v.x * Math.sin(a) + v.y * Math.cos(a)) * Math.sin(b))
  return { x, y }
}

/** Inverse of skyProjection in the stationary observation camera. The
 * normalized screen origin is at the center, with positive y pointing up. */
export function skyDirection(view: View, x: number, y: number, aspect: number) {
  const a = view.azimuth * DEG
  const b = view.altitude * DEG
  const size = Math.tan((view.fov * DEG) / 2)
  const across = x * aspect * size
  const forward = Math.cos(b) - y * size * Math.sin(b)
  return enuToHorizontal({
    x: forward * Math.sin(a) + across * Math.cos(a),
    y: forward * Math.cos(a) - across * Math.sin(a),
    z: Math.sin(b) + y * size * Math.cos(b),
  })
}

// Keep the azimuth path continuous near the zenith. At the pole roll and
// azimuth are coupled by this stationary, upright camera. Blend to the
// shortest yaw path there instead of letting the rig flip mid-turn.
export function skyTurn(from: View, to: View, t: number): View {
  if (t <= 0) return { ...from }
  if (t >= 1) return { ...to }
  const step = t * t * (3 - 2 * t)
  const a = ray(from),
    b = ray(to)
  const theta = acos(dot(a, b))
  const az = from.azimuth + (wrapDegrees(to.azimuth - from.azimuth + 180) - 180) * step
  const fov = from.fov + (to.fov - from.fov) * step
  if (Math.sin(theta) < 1e-5)
    return {
      azimuth: wrapDegrees(az),
      altitude: from.altitude + (to.altitude - from.altitude) * step,
      fov,
    }
  const u = Math.sin((1 - step) * theta),
    v = Math.sin(step * theta)
  const p = enuToHorizontal({ x: a.x * u + b.x * v, y: a.y * u + b.y * v, z: a.z * u + b.z * v })
  const mix = Math.max(0, Math.min(1, (90 - p.altitudeDeg) / 14))
  return {
    azimuth: wrapDegrees(
      az + (wrapDegrees(p.azimuthDeg - az + 180) - 180) * mix * mix * (3 - 2 * mix),
    ),
    altitude: p.altitudeDeg,
    fov,
  }
}

// Fit the projected footprint, retaining a margin for labels, the transport
// and the result card. Work in 3D so neither azimuth nor RA wrap matters.
export function fitSky(
  points: readonly Horizontal[],
  width: number,
  height: number,
  bottomFraction = 0.2,
  topFraction = 0.135,
) {
  const rays = points.filter((p) => p.altitudeDeg >= 0).map(horizontalToEnu)
  if (!rays.length) return null
  const aspect = width / Math.max(1, height)
  let lowest = 1,
    center = rays[0]!
  for (const a of rays)
    for (const b of rays) {
      const distance = dot(a, b)
      if (distance < lowest) {
        lowest = distance
        center = add(a, b)
      }
    }
  const mean = rays.reduce(add)
  if (magnitude(center) < 1e-6) center = magnitude(mean) > 1e-6 ? mean : rays[0]!
  // The pair midpoint covers a long, thin constellation better than an
  // average weighted toward dense knots of vertices. Also try the mean.
  function fit(c: Horizontal) {
    const azimuth = wrapDegrees(c.azimuthDeg),
      altitude = Math.min(90, Math.max(0, c.altitudeDeg))
    const view = { azimuth, altitude, fov: 90 }
    let extent = 0
    for (const r of rays) {
      const projected = skyProjection(view, enuToHorizontal(r), aspect)
      if (!projected) {
        extent = Infinity
        break
      }
      extent = Math.max(
        extent,
        Math.abs(projected.x) / 0.82,
        projected.y / (1 - 2 * topFraction),
        -projected.y / (1 - 2 * bottomFraction),
      )
    }
    const required = (2 * Math.atan(extent)) / DEG
    return { view: { ...view, fov: Math.max(8, Math.min(required, maxFov)) }, required }
  }
  let best = fit(enuToHorizontal(center))
  if (magnitude(mean) > 1e-6) {
    const alternative = fit(enuToHorizontal(mean))
    if (alternative.required < best.required) best = alternative
  }
  // The free area is asymmetric. Search in the two camera angles (no
  // roll), minimizing the required perspective field for those insets.
  // This runs only on the explicit Frame command, never on animation ticks.
  for (const step of [10, 5, 2, 1, 0.5, 0.25, 0.1]) {
    const origin = best.view
    for (const dx of [-step, 0, step])
      for (const dy of [-step, 0, step]) {
        const candidate = fit({
          azimuthDeg: origin.azimuth + dx,
          altitudeDeg: origin.altitude + dy,
        })
        if (candidate.required < best.required) best = candidate
      }
  }
  return { view: best.view, partial: best.required > maxFov || rays.length !== points.length }
}

export function flightTrace(solution: FlightSolution, observer: FlightObserver) {
  const first = solution.sampleMotion(solution.onsetMs)?.position
  const last = solution.system
    ? guideSegment(solution)?.end
    : (solution.sampleMotion(solution.endMs) ?? solution.sampleMotion(previousUtc(solution.endMs)))
        ?.position
  if (!first || !last) return null
  const a = observer.direction(first).enu,
    b = observer.direction(last).enu
  const back = subtract(a, b)
  if (magnitude(back) < 1e-8 || (a.z < 0 && b.z < 0)) return null
  return {
    start: enuToHorizontal(a),
    end: enuToHorizontal(b),
    direction: enuToHorizontal(normalize(back)),
  }
}

export function centerView(view: View, point: Horizontal): View {
  return {
    azimuth: point.altitudeDeg > 89.9999 ? view.azimuth : point.azimuthDeg,
    altitude: Math.max(0, point.altitudeDeg),
    fov: Math.max(minFov, view.fov),
  }
}
