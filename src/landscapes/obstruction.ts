import { DEG, type Horizontal } from '../astronomy/frames'
import type { Obstruction } from '../simulation/visibility/sightings'
import {
  bearingU,
  elevationAt,
  horizontalSpan,
  horizonV,
  maskV,
  type LandscapeProjection,
} from './projection'

export const obstructionAlphaThreshold = 128

/** Only values and typed arrays cross the worker boundary. Raw byte masks
 * remain supported for synthetic controls and CPU-only observation studies. */
export interface Terrain {
  readonly width: number
  readonly height: number
  readonly alpha: Uint8Array
  readonly packed?: boolean
  readonly projection?: LandscapeProjection
  readonly centerAzimuthDeg?: number
  readonly stats?: { readonly openFraction: number; readonly highestDeg: number }
  readonly columns?: { readonly firstOpen: Float32Array; readonly top: Float32Array }
}

function opaque(mask: Terrain, index: number) {
  return mask.packed
    ? !!(mask.alpha[index >>> 3]! & (1 << (index & 7)))
    : mask.alpha[index]! >= obstructionAlphaThreshold
}

/** Compute the solid angle of every blocked interval. A highest-elevation
 * profile alone would fill all the clear openings between branches. */
function summarize(mask: Terrain) {
  const { width, height, projection = 'valley' } = mask
  const top = new Float32Array(width)
  const firstOpen = new Float32Array(width)
  const bottom = Math.floor(horizonV(projection) * height)
  // On a byte-aligned mask each byte covers the same eight columns in
  // every row. A repeated byte cannot start or end an interval in any of
  // those columns. Reuse the change rows, keeping the original summation
  // order. Raw masks and partial final bytes still visit every row.
  const changes = mask.packed && width % 8 === 0 ? new Uint32Array(height + 1) : null
  let count = height - bottom + 1
  let blocked = 0
  let highestDeg = 0
  for (let x = 0; x < width; x++) {
    if (changes && x % 8 === 0) {
      count = 0
      let previous = -1 // Always include the first row, even for a clear horizon.
      for (let y = bottom; y < height; y++) {
        const byte = mask.alpha[((height - 1 - y) * width + x) >>> 3]!
        if (byte !== previous) changes[count++] = y
        previous = byte
      }
      changes[count++] = height // Close any interval reaching the top.
    }
    const u = (x + 0.5) / width
    let dark = false
    let floor = 0
    let lowest = Infinity
    let highest = 0
    for (let i = 0; i < count; i++) {
      const y = changes ? changes[i]! : bottom + i
      const covered = y < height && opaque(mask, (height - 1 - y) * width + x)
      if (!covered && lowest === Infinity) lowest = y
      if (dark === covered) continue
      const altitude = Math.max(0, elevationAt(projection, u, y / height))
      if (covered) floor = altitude
      else {
        blocked += Math.sin(altitude * DEG) - Math.sin(floor * DEG)
        highest = y
        highestDeg = Math.max(highestDeg, altitude)
      }
      dark = covered
    }
    // Bound the warped projection across the entire column. Every
    // direction above top is clear, every one below firstOpen is solid.
    const a = x / width,
      b = (x + 1) / width
    top[x] = Math.max(
      0,
      elevationAt(projection, a, highest / height),
      elevationAt(projection, b, highest / height),
    )
    firstOpen[x] = Math.max(
      0,
      Math.min(
        elevationAt(projection, a, lowest / height),
        elevationAt(projection, b, lowest / height),
      ),
    )
  }
  return {
    stats: { openFraction: Math.max(0, 1 - blocked / width), highestDeg },
    columns: { firstOpen, top },
  }
}

export function terrainFromAlpha(
  width: number,
  height: number,
  alpha: Uint8Array,
  projection: LandscapeProjection = 'valley',
  centerAzimuthDeg = 0,
) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    alpha.length !== width * height
  )
    throw new RangeError('Landscape mask dimensions do not match its samples')
  // The scientific rule is binary, even when rendering uses filtered alpha.
  const bits = new Uint8Array(Math.ceil(alpha.length / 8))
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i]! >= obstructionAlphaThreshold) bits[i >>> 3] = bits[i >>> 3]! | (1 << (i & 7))
  }
  return terrainFromBits(width, height, bits, projection, centerAzimuthDeg)
}

/** A contiguous bit per sample in row order, starting at the low bit. */
export function terrainFromBits(
  width: number,
  height: number,
  bits: Uint8Array,
  projection: LandscapeProjection,
  centerAzimuthDeg: number,
) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    bits.length !== Math.ceil((width * height) / 8)
  )
    throw new RangeError('Landscape mask dimensions do not match its bits')
  if (!Number.isFinite(centerAzimuthDeg)) throw new RangeError('Invalid panorama heading')
  const mask = { width, height, alpha: bits, packed: true, projection, centerAzimuthDeg }
  return { ...mask, ...summarize(mask) }
}

export const clearHorizon = terrainFromAlpha(1, 1, Uint8Array.of(0))

export function terrainBlocks(mask: Terrain, { azimuthDeg, altitudeDeg }: Horizontal) {
  if (altitudeDeg < 0) return true
  const projection = mask.projection ?? 'valley'
  const u = bearingU(projection, azimuthDeg, mask.centerAzimuthDeg)
  const v = maskV(projection, u, altitudeDeg)
  if (v >= 1) return false
  return opaque(
    mask,
    (mask.height - 1 - Math.floor(v * mask.height)) * mask.width + Math.floor(u * mask.width),
  )
}

/** Highest obstruction within bins centered at north, then clockwise.
 * This overview is never sampled as a physical mask. */
export function horizonProfile(mask: Terrain, bins = 120): number[] {
  if (!Number.isInteger(bins) || bins < 1) throw new RangeError('Invalid horizon bin count')
  const span = horizontalSpan(mask.projection ?? 'valley')
  const { top } = mask.columns ?? summarize(mask).columns
  const stride = (mask.width * (360 / span)) / bins
  const north = bearingU(mask.projection ?? 'valley', 0, mask.centerAzimuthDeg) * mask.width
  return Array.from({ length: bins }, (_, i) => {
    let height = 0
    const mid = north + i * stride
    for (let x = Math.floor(mid - stride / 2); x < mid + stride / 2; x++) {
      height = Math.max(height, top[((x % mask.width) + mask.width) % mask.width]!)
    }
    return height
  })
}

const queries = new WeakMap<Terrain, Obstruction>()

/** Stable identity per mask for the observer's cached star projection.
 * Construct the evaluator independently on either side of a worker. */
export function obstructionFor(mask: Terrain): Obstruction {
  const previous = queries.get(mask)
  if (previous) return previous
  const blocked: Obstruction = (d) => terrainBlocks(mask, d)
  const { columns, stats } =
    mask.columns && mask.stats ? { columns: mask.columns, stats: mask.stats } : summarize(mask)
  if (stats.highestDeg > 0) blocked.crossings = boundarySampler(mask, columns, blocked)
  queries.set(mask, blocked)
  return blocked
}

/** A straight flight branch maps to a great-circle segment. Above the
 * horizon its minimum elevation is at an endpoint. Check only columns
 * that can intersect terrain, then bisect their visibility transitions. */
function boundarySampler(
  mask: Terrain,
  columns: NonNullable<Terrain['columns']>,
  blocked: Obstruction,
): NonNullable<Obstruction['crossings']> {
  const { width, height, projection = 'valley' } = mask
  const ceiling = elevationAt(projection, 0, 1)
  // A long grazer can pass through hundreds of adjacent texels above an
  // opening. Reject a uniform patch before tracing individual pixel edges.
  function mixed(left: number, right: number, first: number, last: number) {
    const initial =
      first < height && opaque(mask, (height - 1 - first) * width + ((left + width) % width))
    for (let y = first; y <= last; y++) {
      const row = (height - 1 - y) * width
      for (let x = left; x <= right; x++) {
        const solid = y < height && opaque(mask, row + ((x + width) % width))
        if (solid !== initial) return true
      }
    }
    return false
  }

  function nearBoundary(a: Horizontal, b: Horizontal) {
    const low = Math.min(a.altitudeDeg, b.altitudeDeg)
    const high = Math.max(a.altitudeDeg, b.altitudeDeg)
    if (high < 0 || low >= ceiling) return false
    const widthDeg = Math.abs(((b.azimuthDeg - a.azimuthDeg + 540) % 360) - 180)
    // Split broad arcs before scanning individual mask columns. The
    // length of an arc is bounded by |Δaltitude| + |Δazimuth|, so its
    // elevation can exceed the higher endpoint by at most |Δazimuth|.
    if (widthDeg > 1) return true
    const upper = high + widthDeg
    // Use the same operations as point queries: adding an increment to x0
    // can round to the wrong side of a pixel boundary near north.
    const u0 = bearingU(projection, a.azimuthDeg, mask.centerAzimuthDeg)
    const u1 = bearingU(projection, b.azimuthDeg, mask.centerAzimuthDeg)
    const x0 = u0 * width
    const x1 = u1 * width - Math.round(u1 - u0) * width
    const left = Math.floor(Math.min(x0, x1))
    const right = Math.floor(Math.max(x0, x1))
    let open = false,
      dark = false
    for (let x = left; x <= right; x++) {
      const col = (x + width) % width
      // Include float32 rounding in the envelope bounds.
      if (low <= columns.top[col]! + 1e-5) dark = true
      if (upper >= columns.firstOpen[col]! - 1e-5) open = true
      if (dark && open) break
    }
    if (!dark || !open) return false
    if (low < 0) return true

    // Matching endpoint colors are insufficient. A ray passing through
    // the corner of an open texel may enter and leave in under 1 ms.
    const first = Math.floor(
      height * Math.min(maskV(projection, u0, low), maskV(projection, u1, low)),
    )
    const last = Math.floor(
      height * Math.max(maskV(projection, u0, upper), maskV(projection, u1, upper)),
    )
    if (left === right && first === last) return false
    return last - first > 8 || mixed(left, right, first, last)
  }

  return (start, stop, direction, visit, precisionMs = 0.01) => {
    if (!(precisionMs > 0)) throw new RangeError('Invalid crossing precision')
    function walk(lo: number, hi: number, a: Horizontal, b: Horizontal) {
      if (!nearBoundary(a, b)) return
      const mid = (lo + hi) / 2
      if (hi - lo <= precisionMs || mid === lo || mid === hi) {
        if (blocked(a) === blocked(b)) return
        // Include both sides. Even while one branch is hidden, others may
        // contribute to a fragmented meteor's best combined light.
        visit(lo)
        visit(hi)
        return
      }
      const point = direction(mid)
      if (!point) return
      walk(lo, mid, a, point)
      walk(mid, hi, point, b)
    }
    if (!(stop > start)) return
    const a = direction(start),
      b = direction(stop)
    if (a && b) walk(start, stop, a, b)
  }
}
