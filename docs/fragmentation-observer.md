# Observing a fragmented flight

The incoming particle at 120 km owns one identity. An event with multiple descendants gets one place on the all-sky timeline, one opportunity to be reported and one selection target. The observer can still inspect a single branch. Each branch's sampled intensity includes its multiplicity, even when it represents many identical particles.

## Light and perceived brightness

For each emitting branch, take its motion and optical output at the requested UTC. Let `I` be power divided by the photometric zero point, `r` distance in km, `k` the extinction coefficient, and `X` the air mass at that branch's altitude in the observer's sky.

- **Intrinsic intensity** sums the simultaneous I values. The event's intrinsic peak controls its reporting minute. Two peaks at separate times do not add as if simultaneous.
- **Geometric intensity** sums `I × (100 / r)²` from Earth-clear branches. Local entries use this quantity at the intrinsic peak to rank brightness.
- **Received intensity** sums `I × (100 / r)² × 10^(−0.4 k X)` above the local horizontal plane after rejecting each obstructed component. The [instantaneous magnitude](../src/simulation/flights/observer.ts) is −2.5 times the base-10 logarithm of this sum. The All sky brightness jump seeks the maximum of that received sum across the event.

Two coincident equal sources give a 0.753 magnitude brightening relative to one. A faint visible component can still contribute while the leading body lies behind the ridge. A completely hidden or dark group has no finite received magnitude. The leading luminous body supplies event geometry and motion readouts. For a wholly dark trial, geometry follows the leading solid. Coincident components can have different physical temperatures and diameters.

## One detection decision

For [contrast and detection](../src/simulation/visibility/sightings.ts) place a circular **0.1° radius** aperture at each visible source. Sum transmitted light from neighbors within that angular radius. Use the background at the aperture center to compute contrast. Retain the best contrast across centers and times. For the reference observer, first exclude light outside its field, including sources just outside a field boundary.

The aperture is an experimental approximation. It is fixed in angle, independent of zoom, display gain, playback speed, pixel count and camera orientation. Overlapping apertures represent alternative apparent features. They contribute only their maximum contrast. The [perception rule](sightings.md) then makes a single comparison with the stable observer draw keyed by the original arrival. Increasing the number of identical coincident representatives gives no extra independent chances.

The search considers the whole event. Its regular sampling grid is supplemented by branch births, individual peaks, midpoints, ends, both sides of transfers and horizontal crossings on each path. A refinement pass locates nearby maxima. The search remains numerical. Very brief gaps in a terrain mask or field boundary, or a sudden change of grouping close to 0.1°, can affect the estimate. A failed trigger on an otherwise intact flight uses the original search.

## Rendering and replay

The [shutter and wake](exposure.md) integrate each track separately. A parent stops at a transfer, while its earlier light can persist in the chosen exposure window. Daughters own the transfer instant. Clipped slices can include a fraction of a millisecond. The default 50 ms shutter and immediate wake apply to the individual sources. Grain lag is physical and can persist beyond the synthetic wake. The optional [persistent train](trains.md) uses vapor deposited by all branches, including those whose heads have already disappeared.

The [renderer](../src/renderer/flights.ts) grows reusable buffers for the contributing intervals. Each contribution has its own direction, distance and attenuation. The foreground masks light at its projected location. As in the intact model, the CPU horizon test uses the nearest terrain alpha value and the GPU display uses filtered textures. Appearance can differ near individual branches of a tree. The Reference halo and 8-bit fallback response depend on per-source brightness. Refined optics use fixed normalized weights. Photometric readouts and visibility use linear light before any screen effects.

A selected event replaces its background counterpart once for the full exposure. For recent recall and clicking, the camera must contain a sufficiently bright projected source. Light outside the viewport is excluded from these interaction apertures. The [trajectory guide](../src/observer/flights.ts) covers the collinear paths out to the farthest endpoint, even if a shorter fragment outlives the leader. Framing clips each path at the local horizon. A directed ejection model would require a different framing algorithm.

## Reading the curves

The [flight graph](../src/observer/plot.ts) includes branch peaks and samples either side of release times. Fragment separation shows the event's leading-to-trailing span, or the selected body's distance behind the leader. Vaporized mass excludes solid mass passed on to descendants. With one emitting group or an individual body the pressure graph reports ρv² in kPa, using Γ = 1 for the current material assumptions. The whole-event pressure is unavailable when several groups coexist. Select one component to examine its local conditions.

Run `npm test -- src/simulation/flights/fragmentation-observer.test.ts src/observer/fragmentation-view.test.ts` for fractional transfer and wake coverage, representative weighting, detector and field grouping, partial occlusion, no-op behavior, component framing, chart discontinuities and exact compact/diagnostic agreement.
