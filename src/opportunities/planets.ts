import { DEG, horizontalToEnu, wrapDegrees, type Horizontal } from '../astronomy/frames'
import { dot } from '../astronomy/vector'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import type { Candidate, Sample, Target } from './types'

function separation(a: Horizontal, b: Horizontal) {
  return Math.acos(Math.max(-1, Math.min(1, dot(horizontalToEnu(a), horizontalToEnu(b))))) / DEG
}

// In the upright sky, increasing azimuth is to the right. Near the zenith
// the apparent sideways direction depends too strongly on the framing.
function direction(from: Horizontal, to: Horizontal, span: number) {
  const rise = (to.altitudeDeg - from.altitudeDeg) / span
  const vertical = rise > 0 ? 'above' : 'below'
  if (Math.abs(rise) > 0.92) return vertical
  if (Math.max(from.altitudeDeg, to.altitudeDeg) > 80) return 'from'
  const side = wrapDegrees(to.azimuthDeg - from.azimuthDeg) < 180 ? 'right' : 'left'
  return Math.abs(rise) < 0.38 ? `to the ${side} of` : `${vertical} and ${side} of`
}

type Point = { target: Target; margin: number; received: number }

function group(points: Point[], moon?: Sample['moon']): Candidate | null {
  const targets = points.map((p) => p.target)
  if (moon) {
    const { altitudeDeg, azimuthDeg, diameterDeg } = moon
    targets.unshift({ name: 'Moon', altitudeDeg, azimuthDeg, radiusDeg: diameterDeg / 2 })
  }
  const widest = targets.length === 3 ? 15 : 10
  let separationDeg = 0
  for (const [i, a] of targets.entries()) {
    for (const b of targets.slice(i + 1)) {
      const angle = separation(a, b)
      if (angle > widest) return null
      separationDeg = Math.max(separationDeg, angle)
    }
  }
  const minAltitudeDeg = Math.min(...targets.map((p) => p.altitudeDeg))
  const minContrastMag = Math.min(...points.map((p) => p.margin))
  // Score the weakest sightline. Favor a crescent or a conspicuous point
  // to find first. Beyond comfortable margins, favor tighter arrangements.
  const ranked = [...points].sort((a, b) => a.received - b.received)
  const anchor = moon ? 1 - moon.fraction : Math.min(1, (1.5 - ranked[0]!.received) / 3)
  // Below 2° the framing stays at 4°. Reserve a small part of the
  // separation score for visibly closer encounters within that field.
  // Stop at half a degree so we never chase near-blends over a clear view.
  const compact = Math.min(1, (widest - separationDeg) / (widest - 2))
  const close = Math.max(0, Math.min(1, (2 - separationDeg) / 1.5))
  const quality =
    0.325 * compact +
    0.025 * close +
    0.25 * Math.min(1, minContrastMag / 6) +
    0.2 * Math.min(1, minAltitudeDeg / 30) +
    0.2 * Math.max(0, anchor)
  const first = moon ? targets[0]! : ranked[0]!.target
  const second = moon ? targets[1]! : ranked[1]!.target
  const third = ranked[2]?.target
  const title = third
    ? `${first.name}, ${second.name} and ${third.name}`
    : `${moon && moon.fraction < 0.48 ? 'Crescent ' : ''}${first.name} and ${second.name}`
  const cue = third
    ? `Start with ${first.name}, the brightest of the three. They span ${separationDeg.toFixed(1)}°.`
    : `Look for ${second.name} ${separationDeg.toFixed(1)}° ${direction(first, second, separationDeg)} ${moon ? 'the Moon' : first.name}.`
  return {
    family: moon ? 'moon-planet' : 'planets',
    key: targets.map((p) => p.name).join('-'),
    title,
    cue,
    quality,
    targets,
    fov: Math.max(4, 2 * separationDeg),
    metrics: {
      separationDeg,
      minAltitudeDeg,
      minContrastMag,
      ...(moon && { moonFraction: moon.fraction }),
    },
  }
}

/** Clear-sky arrangements at this instant, independent of display switches. */
export function planetCandidates(sample: Sample): Candidate[] {
  if (sample.sky.sun.altitudeDeg > -5) return []
  const { moon, planets, light } = sample
  const visible: Point[] = []
  const k = light.conditions.extinction
  for (const planet of planets) {
    const { name, altitudeDeg, azimuthDeg, magnitude, diameterDeg } = planet
    if (altitudeDeg < 8) continue
    // Leave room beyond both limbs. A near-contact needs a different model.
    if (separation(planet, moon) < (moon.diameterDeg + diameterDeg) / 2 + 0.2) continue
    const received = magnitude + extinctionMag(altitudeDeg, k)
    // The clear reference limit already includes one air mass.
    const margin = light.clearSample(planet).limit + k - received
    if (margin < 0.5) continue
    const target = { name, altitudeDeg, azimuthDeg, magnitude, radiusDeg: diameterDeg / 2 }
    visible.push({ target, margin, received })
  }

  const candidates: Candidate[] = []
  // A point blended with another planet is also a poor guide to the Moon
  // or a third planet, even if those two targets would be well separated.
  const distinct = visible.filter((a) =>
    visible.every((b) => a === b || separation(a.target, b.target) >= 0.12),
  )
  function add(candidate: Candidate | null) {
    if (candidate) candidates.push(candidate)
  }
  for (const [i, a] of distinct.entries()) {
    if (moon.altitudeDeg >= 8 && moon.fraction >= 0.03) add(group([a], moon))
    for (let j = i + 1; j < distinct.length; j++) {
      const b = distinct[j]!
      add(group([a, b]))
      for (const c of distinct.slice(j + 1)) add(group([a, b, c]))
    }
  }
  return candidates
}
