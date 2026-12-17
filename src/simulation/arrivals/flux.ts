/** J2000 solar longitude in degrees, flux per km² of stream cross-section per hour.
 * Use strictly increasing, unwrapped angles (e.g. 355, 360, 365) over at most one orbit.
 */
export interface FluxProfile {
  readonly nodes: readonly (readonly [longitudeDeg: number, flux: number])[]
}

/** Validate once when loading a shower. Sampling then requires only a binary search. */
export function validateFlux({ nodes }: FluxProfile): void {
  if (nodes.length < 2) throw new RangeError('A flux profile needs at least two nodes')
  let previous = -Infinity
  for (const [longitude, flux] of nodes) {
    if (!Number.isFinite(longitude) || longitude <= previous) {
      throw new RangeError('Flux longitudes must be finite and strictly increasing')
    }
    if (!Number.isFinite(flux) || flux < 0) {
      throw new RangeError('Flux must be finite and nonnegative')
    }
    previous = longitude
  }
  const first = nodes[0]!
  const last = nodes[nodes.length - 1]!
  const span = last[0] - first[0]
  if (span > 360 || (span === 360 && first[1] !== last[1])) {
    throw new RangeError(
      'A flux profile may cover one orbit, with equal flux at coincident endpoints',
    )
  }
}

/** Piecewise linear interpolation within the tabulated arc, zero elsewhere. */
export function fluxAt({ nodes }: FluxProfile, longitudeDeg: number): number {
  if (!Number.isFinite(longitudeDeg)) throw new RangeError('Expected finite solar longitude')
  let lo = 0
  let hi = nodes.length - 1
  const start = nodes[0]![0]
  const delta = (longitudeDeg - start) % 360
  const longitude = start + (delta < 0 ? delta + 360 : delta)
  if (longitude > nodes[hi]![0]) return 0
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    if (longitude < nodes[mid]![0]) hi = mid
    else lo = mid
  }
  const [left, a] = nodes[lo]!
  const [right, b] = nodes[hi]!
  const t = (longitude - left) / (right - left)
  return (1 - t) * a + t * b
}

// Derived from Global Meteor Network 2020 and 2021 annual GEM flux tables (CC BY 4.0).
// Normalized to the published ≥0.2 mg peak, Vida et al. 2022. The two zero
// endpoints are model assumptions. See docs/flux-source.md for derivation.
export const geminidFlux: FluxProfile = {
  nodes: [
    [251.46, 0],
    [256.25, 0.00054959],
    [256.5, 0.0006005],
    [256.75, 0.00076015],
    [257, 0.00078433],
    [257.25, 0.00082448],
    [257.5, 0.00091904],
    [257.75, 0.00129281],
    [258, 0.00145392],
    [258.25, 0.00131766],
    [258.5, 0.00131932],
    [258.75, 0.0019151],
    [259, 0.00227778],
    [259.25, 0.00253437],
    [259.5, 0.00290038],
    [259.75, 0.00365945],
    [260, 0.00429024],
    [260.25, 0.00543324],
    [260.5, 0.00613421],
    [260.75, 0.0070612],
    [261, 0.00881474],
    [261.25, 0.01111613],
    [261.5, 0.01435763],
    [261.75, 0.01811494],
    [261.98, 0.02004],
    [262.25, 0.01756395],
    [262.5, 0.0121369],
    [262.75, 0.00619826],
    [263, 0.00358675],
    [263.25, 0.00210951],
    [263.5, 0.00126136],
    [263.75, 0.00073834],
    [264, 0.00049746],
    [264.25, 0.00036246],
    [264.5, 0.00028805],
    [264.75, 0.0002512],
    [265, 0.0001994],
    [265.25, 0.00016954],
    [268.74, 0],
  ],
}
