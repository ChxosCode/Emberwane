import { ecefToGeodetic } from '../../astronomy/earth'
import { dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import { elements, sumInventory, type CompositionModel, type Inventory } from '../composition'
import { scale } from '../physics/path'
import type { TrainRecord } from './types'

/** Distances from entry and heights in km. All times are fractional UTC
 * milliseconds. Consecutive rows need not belong to the same branch. */
export const field = {
  branch: 0,
  start: 1,
  end: 2,
  utc: 3,
  d0: 4,
  h0: 5,
  lat0: 6,
  lon0: 7,
  d1: 8,
  h1: 9,
  lat1: 10,
  lon1: 11,
  center: 12,
  height: 13,
  energyJ: 14,
  sodium: 15,
  magnesium: 16,
  iron: 17,
  other: 18,
} as const
export const stride = 19
const budget = 8192
export const emptyInventory = () => ({ sodium: 0, magnesium: 0, iron: 0, other: 0 })

/** Intersect the inbound ray at the requested endpoints before any wind
 * displacement. This also works on a rising branch of a grazing flight. */
export function inBand(record: TrainRecord, lowKm: number, highKm: number): Inventory {
  if (!(Number.isFinite(lowKm) && Number.isFinite(highKm) && highKm > lowKm))
    throw new RangeError('Expected an increasing altitude interval')
  const result = emptyInventory()
  const a = record.deposits
  for (let i = 0; i < a.length; i += stride) {
    const start = a[i + field.h0]!,
      end = a[i + field.h1]!
    const lo = Math.min(start, end),
      hi = Math.max(start, end)
    if (hi < lowKm || lo >= highKm) continue
    const fraction = hi === lo ? 1 : (Math.min(hi, highKm) - Math.max(lo, lowKm)) / (hi - lo)
    for (const name of elements) result[name] += fraction * a[i + field[name]]!
  }
  return result
}

/** Compile spatial packets once, independently of site, camera, gain,
 * atmospheric transport and the active timeline window. */
export function compileTrain(model: CompositionModel, spacingM = 100): TrainRecord {
  if (!(spacingM > 0 && Number.isFinite(spacingM)))
    throw new RangeError('Expected positive packet spacing')
  const { solution, branches } = model
  const { entry } = solution
  const speed = magnitude(entry.velocityEcefKmS)
  const axis = scale(entry.velocityEcefKmS, 1 / speed)
  const distance = (p: Vec3) => dot(subtract(p, entry.positionEcefKm), axis)
  const sumMs = branches.reduce((n, b) => n + (b.endMs - b.startMs), 0)
  // An unusually long or heavily fragmented flight gets a coarser uniform
  // time grid. Retain all branch endpoints so no mass ever leaves the budget.
  const step = Math.max(spacingM / speed, sumMs / (budget - branches.length))
  const rows: number[][] = []
  const depositedMg = emptyInventory()
  let energyJ = 0
  const motions = new Map(solution.system?.branches.map((b) => [b.id, b]))
  // At each handoff a fragment or grain inherits the exact mechanical
  // state. Prefer it to a remnant which can itself retire at that UTC.
  const children = new Map(
    branches
      .filter((b) => b.parentId && b.termination !== 'split' && b.termination !== 'release')
      .map((b) => [b.parentId, motions.get(b.id)]),
  )

  for (const [index, b] of branches.entries()) {
    const track = motions.get(b.id) ?? solution
    const child = children.get(b.id)
    const duration = b.endMs - b.startMs
    // Instantaneous structural transitions do not ablate matter.
    if (duration === 0) continue
    const count = Math.max(1, Math.ceil(duration / step))
    function boundary(t: number, solid: Inventory) {
      const state = track.sampleMotion(t) ?? child?.sampleMotion(t)
      if (!state) throw new RangeError('Missing train deposition boundary')
      const p = state.position
      const geo = ecefToGeodetic(p)
      return {
        t,
        solid,
        d: distance(p),
        geo,
        joules: 0.5 * sumInventory(solid) * dot(state.velocity, state.velocity),
      }
    }
    let a = boundary(b.startMs, b.initialMg)
    for (let j = 1; j <= count; j++) {
      const end = j === count ? b.endMs : b.startMs + (duration * j) / count
      const z = boundary(end, end === b.endMs ? b.terminalMg : b.sample(end)!.solidMg)
      const released = emptyInventory()
      for (const name of elements) {
        const mass = Math.max(0, a.solid[name] - z.solid[name])
        released[name] = mass
        depositedMg[name] += mass
      }
      // With mg and km/s, the kinetic-energy difference is already in J.
      const energy = Math.max(0, a.joules - z.joules)
      energyJ += energy
      const mass = sumInventory(released)
      if (mass || energy) {
        // Two equal-time halves approximate the first moment of release
        // without requiring an integration step from the fluid model.
        const middle = a.t + (end - a.t) / 2
        const half = b.sample(middle)
        const recent =
          half && mass
            ? Math.min(1, Math.max(0, (sumInventory(half.solidMg) - sumInventory(z.solid)) / mass))
            : 0.5
        const u = 0.25 + 0.5 * recent
        const h0 = a.geo.elevationM / 1000,
          h1 = z.geo.elevationM / 1000
        rows.push([
          index,
          a.t,
          end,
          a.t + (end - a.t) * u,
          a.d,
          h0,
          a.geo.latitudeDeg,
          a.geo.longitudeDeg,
          z.d,
          h1,
          z.geo.latitudeDeg,
          z.geo.longitudeDeg,
          a.d + (z.d - a.d) * u,
          h0 + (h1 - h0) * u,
          energy,
          released.sodium,
          released.magnesium,
          released.iron,
          released.other,
        ])
      }
      a = z
    }
  }
  // Sorting once makes percentile and union queries linear even for
  // overlapping grain groups. Branch IDs keep their original ownership.
  rows.sort((a, b) => a[field.d0]! - b[field.d0]!)
  const deposits = new Float64Array(rows.length * stride)
  rows.forEach((row, i) => deposits.set(row, i * stride))
  return {
    entryId: entry.id,
    entryMs: entry.utcMs,
    endMs: solution.endMs,
    count: rows.length,
    bytes: deposits.byteLength,
    depositedMg: Object.freeze(depositedMg),
    energyJ,
    partial: solution.termination === 'time-limit' || solution.termination === 'step-limit',
    originEcefKm: entry.positionEcefKm,
    directionEcef: axis,
    branchIds: branches.map((b) => b.id),
    deposits,
  }
}
