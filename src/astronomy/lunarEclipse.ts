import { AstroTime, Body, GeoMoon, GeoVector, KM_PER_AU } from 'astronomy-engine'
import type { SkySnapshot } from './observation.ts'
import { J2000_NOON_UTC_MS, MS_PER_DAY, ttMinusUtcSeconds } from './time.ts'
import { dot, magnitude, subtract, type Vec3 } from './vector.ts'

const earthKm = 6378.137
export const moonKm = 1737.4
// Traditional eclipse semi-diameter at 1 AU. Ordinary solar rendering
// retains Emberwane's IAU nominal radius. See the 2015 Apr 04 NASA plate.
const solarKm = KM_PER_AU * Math.sin((959.63 * Math.PI) / (180 * 3600))
const minute = 60000

export type EclipseKind = 'penumbral' | 'partial' | 'total'

export interface EclipseEvent {
  id: string
  kind: EclipseKind
  peak: number
  p1: number
  u1: number | null
  u2: number | null
  u3: number | null
  u4: number | null
  p4: number
  coverage: number
}

interface Geometry {
  utcMs: number
  separationKm: number
  umbraKm: number
  penumbraKm: number
  nightside: boolean
  axis: Vec3
  offset: Vec3
}

export interface EclipseState extends Geometry {
  phase: 'clear' | EclipseKind
  /** Apparent disk area in the umbra, independent of ordinary lunar phase. */
  coverage: number
  /** Estimated incident light relative to this Moon without an eclipse. */
  light: number
}

// Same time policy as src/astronomy/ephemeris.ts. Published TD peaks are
// compared on this axis, independently of historical or extrapolated ΔT.
export function ttAt(utcMs: number) {
  if (!Number.isFinite(utcMs)) throw RangeError('A finite lunar eclipse time is required.')
  const offset = ttMinusUtcSeconds(utcMs)
  if (offset !== null) return utcMs + offset * 1000
  const time = new AstroTime((utcMs - J2000_NOON_UTC_MS) / MS_PER_DAY)
  return J2000_NOON_UTC_MS + time.tt * MS_PER_DAY
}

function scale(v: Vec3, factor: number): Vec3 {
  return { x: v.x * factor, y: v.y * factor, z: v.z * factor }
}

function geometry(utcMs: number): Geometry {
  const time = AstroTime.FromTerrestrialTime((ttAt(utcMs) - J2000_NOON_UTC_MS) / MS_PER_DAY)
  const moon = scale(GeoMoon(time), KM_PER_AU)
  const sun = GeoVector(Body.Sun, time, true)
  const axis = scale(sun, -1 / magnitude(sun))
  const along = dot(moon, axis)
  const offset = subtract(moon, scale(axis, along))
  const dm = magnitude(moon)
  const ds = magnitude(sun) * KM_PER_AU

  // Danjon, NASA Five Millennium Canon eqs. 1-5 and 1-6
  // https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html
  // Enlarge only the Moon's horizontal parallax. Convert both angular
  // radii into the same transverse km as the Moon's offset from the axis.
  const center = 1.01 * Math.asin(earthKm / dm) + Math.asin(earthKm / ds)
  const edge = Math.asin(solarKm / ds)
  return {
    utcMs,
    axis,
    offset,
    nightside: along > 0,
    separationKm: magnitude(offset),
    umbraKm: dm * Math.sin(center - edge),
    penumbraKm: dm * Math.sin(center + edge),
  }
}

// Fraction of a circular source covered by a circular occluder.
// The two sectors share a chord. atan2 retains the correct branch near
// internal tangency, including almost completely covered solar disks.
function covered(source: number, occulter: number, distance: number) {
  if (distance <= Math.abs(occulter - source)) return Math.min(1, (occulter / source) ** 2)
  if (distance >= occulter + source) return 0
  const x = (distance * distance + source * source - occulter * occulter) / (2 * distance)
  const h = Math.sqrt(Math.max(0, source * source - x * x))
  const sectors = source ** 2 * Math.atan2(h, x) + occulter ** 2 * Math.atan2(h, distance - x)
  return Math.max(0, Math.min(1, (sectors - distance * h) / (Math.PI * source ** 2)))
}

/** Fraction of the solar source reaching one point of the lunar disk.
 * Use the same residual in the integrated sky and weather ray weights.
 * Real atmospheric transmission varies between eclipses. */
export function illuminationAt(radiusKm: number, umbraKm: number, penumbraKm: number) {
  if (radiusKm >= penumbraKm) return 1
  const blocked = covered((penumbraKm - umbraKm) / 2, (penumbraKm + umbraKm) / 2, radiusKm)
  const indirect = 0.000006 + 0.0013 * Math.min(1, radiusKm / umbraKm) ** 6
  return 1 - blocked + blocked * indirect
}

function transmission({ umbraKm: u, penumbraKm: p, separationKm: d }: Geometry) {
  // Integrate over concentric rings of Earth's shadow. Weight each ring
  // by its exact intersection area with a uniform lunar disk. Resolve
  // each region independently, even for a sliver of penumbra at grazing.
  let inner = Math.max(0, d - moonKm)
  let area = 0
  let sum = 0
  const rings = 64
  for (const edge of [u, p]) {
    const end = Math.min(edge, d + moonKm)
    if (end <= inner) continue
    const start = inner
    for (let i = 1; i <= rings; i++) {
      const outer = start + ((end - start) * i) / rings
      const nextArea = covered(moonKm, outer, d)
      const r = (inner + outer) / 2
      sum += (nextArea - area) * illuminationAt(r, u, p)
      inner = outer
      area = nextArea
    }
  }
  return Math.min(1, sum + (1 - area))
}

function phaseAt(g: Geometry): EclipseState['phase'] {
  if (!g.nightside || g.separationKm >= g.penumbraKm + moonKm) return 'clear'
  if (g.separationKm >= g.umbraKm + moonKm) return 'penumbral'
  return g.separationKm <= g.umbraKm - moonKm ? 'total' : 'partial'
}

export function eclipseAt(utcMs: number): EclipseState {
  const g = geometry(utcMs)
  const phase = phaseAt(g)
  if (phase === 'clear') return { ...g, phase, coverage: 0, light: 1 }
  return {
    ...g,
    phase,
    coverage: covered(moonKm, g.umbraKm, g.separationKm),
    light: transmission(g),
  }
}

// The Moon must be near opposition even after allowing for observer
// parallax. The combined penumbra, lunar limb and site offset subtend
// less than three degrees at lunar distance. Reject all other dates
// using the phase the observer already computed. No event search here.
let last: EclipseState | undefined
export function eclipseFor(sky: Pick<SkySnapshot, 'utcMs'>, moon: { phaseDeg: number }) {
  if (moon.phaseDeg > 3) return null
  if (last?.utcMs !== sky.utcMs) last = eclipseAt(sky.utcMs)
  return last.phase === 'clear' ? null : last
}

/** Same physical shadow at every site. Rotate J2000 vectors to east,
 * up, south without subtracting the observer twice. Offset is measured
 * from Earth's shadow axis TO the center of the Moon in km. */
export function shadowFor(sky: SkySnapshot, state: EclipseState) {
  const [i, j, k] = sky.eciToEnu
  function world(v: Vec3) {
    return {
      x: v.x * i.x + v.y * j.x + v.z * k.x,
      y: v.x * i.z + v.y * j.z + v.z * k.z,
      z: -(v.x * i.y + v.y * j.y + v.z * k.y),
    }
  }
  return { axis: world(state.axis), offset: world(state.offset) }
}

// Minimize transverse distance on Emberwane's astronomical clock.
function greatest(estimate: number, halfSpan: number) {
  let lo = estimate - halfSpan
  let hi = estimate + halfSpan
  const ratio = (Math.sqrt(5) - 1) / 2
  let a = geometry(hi - ratio * (hi - lo))
  let b = geometry(lo + ratio * (hi - lo))
  while (hi - lo > 10) {
    if (a.separationKm < b.separationKm) {
      hi = b.utcMs
      b = a
      a = geometry(hi - ratio * (hi - lo))
    } else {
      lo = a.utcMs
      a = b
      b = geometry(lo + ratio * (hi - lo))
    }
  }
  return geometry(Math.round((hi + lo) / 2))
}

/** Given a candidate greatest eclipse (within 30 minutes), solve the
 * beginning and end of each phase independently. A moving lunar distance
 * changes both shadow radii even within a single eclipse. */
export function eventAt(peakUtcMs: number): EclipseEvent {
  return solveEvent(peakUtcMs, 30 * minute)
}

// Contact searches belong to the information card. A six-hour bracket on
// either side of an active instant includes greatest eclipse, even on
// the longest nights. Keep only one event, with an exclusive final contact.
let current: EclipseEvent | undefined
export function eventForActive(state: EclipseState): EclipseEvent {
  if (state.phase === 'clear') throw RangeError('No active eclipse.')
  if (!current || state.utcMs < current.p1 || state.utcMs >= current.p4)
    current = solveEvent(state.utcMs, 6 * 60 * minute)
  return current
}

function solveEvent(estimate: number, halfSpan: number): EclipseEvent {
  // Start the final minimization from a common minute, regardless of
  // which side of the eclipse was inspected first. This avoids tiny
  // floating point differences occasionally crossing a displayed second.
  const nearby = greatest(estimate, halfSpan)
  const center = greatest(Math.round(nearby.utcMs / minute) * minute, minute)
  const peak = center.utcMs
  const kind = phaseAt(center)
  if (kind === 'clear') throw RangeError('No lunar eclipse near the supplied time.')
  function contact(phase: EclipseKind, side: -1 | 1) {
    let inside = peak
    let outside = peak + side * 4 * 60 * minute
    while (Math.abs(outside - inside) > 1) {
      const mid = Math.floor((inside + outside) / 2)
      const g = geometry(mid)
      const radius = phase === 'penumbral' ? g.penumbraKm : g.umbraKm
      if (g.separationKm < radius + (phase === 'total' ? -moonKm : moonKm)) inside = mid
      else outside = mid
    }
    return side < 0 ? inside : outside
  }
  return {
    id: new Date(peak).toISOString().slice(0, 10),
    kind,
    peak,
    p1: contact('penumbral', -1),
    u1: kind === 'penumbral' ? null : contact('partial', -1),
    u2: kind === 'total' ? contact('total', -1) : null,
    u3: kind === 'total' ? contact('total', 1) : null,
    u4: kind === 'penumbral' ? null : contact('partial', 1),
    p4: contact('penumbral', 1),
    coverage: covered(moonKm, center.umbraKm, center.separationKm),
  }
}
