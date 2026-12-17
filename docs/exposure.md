# Virtual shutter and angular diagnostics

Emberwane reconstructs an exposure from the physical flight at a requested UTC. It does not accumulate previous display frames. At 0.01× and 1× playback the same UTC has the same exposure, including after a rewind. Display gain, camera field of view and frame rate have no effect on the input light. See the [appearance study](appearance-validation.md) for numerical comparisons.

## Presets

| Exposure      | Shutter in simulation time | Shutter response       | Synthetic wake          |
| ------------- | -------------------------: | ---------------------- | ----------------------- |
| Observation   |                      50 ms | Linear taper           | 12% weight, 32 ms decay |
| Instantaneous |                       0 ms | Current positions only | None                    |
| High speed    |                       1 ms | Rectangular            | None                    |
| Video         |                      16 ms | Rectangular            | None                    |

The shutter always ends at the requested UTC. Use Instantaneous to see which emitting groups are physically separated at one instant. High speed and Video illustrate different degrees of motion blur. Observation adds an extra fading contribution from historical positions. This short display wake inherits the source color at the time of emission. It includes no calculation of excited gas, diffusion or persistent trains. Lagging [fragments](fragmentation-observer.md) can still contribute with the synthetic wake switched off.

## Weighting

Let age u be positive into the past, in milliseconds, T the shutter duration, d the wake decay time and f the selected wake fraction. For a nonzero shutter the weights per millisecond are

```text
Rectangular      (1 − f) / T                         for 0 ≤ u ≤ T
Tapered          (1 − f) × 2 × (1 − u/T) / T        for 0 ≤ u ≤ T
Wake             f × exp(−u/d) / [d × (1 − exp(−180/d))]   for 0 ≤ u ≤ 180
```

Choose one shutter and add the wake. A constant source present over the full interval retains its received intensity for every setting. Only the overlap of each track's lifetime with the exposure contributes. There is no renormalization for an emitter that has just appeared or faded, so a brief flash fills only part of a long exposure. At T = 0 the calculation reads the current sources directly, ignoring taper, wake and tracking.

The [adaptive sampler](../src/simulation/flights/shutter.ts) splits each track at birth, termination, peak and the shutter edge. The base interval is at most 1 ms during the shutter and at most T/8 for very short exposures. The wake alone uses intervals up to 2 ms or d/6, whichever is shorter. The sampler bisects an interval if its endpoint intensity difference exceeds 15% of the largest sampled intensity or the second difference exceeds 0.5%, or at a change of geometric visibility. It stops at ten subdivisions in depth or when absolute timestamp resolution prevents a distinct midpoint. This is a heuristic for the available light histories. It does not give a general error bound on arbitrary flashes.

Integrate the temporal weights exactly over each slice. Sample distance, intensity, atmospheric loss and [historical color](composition-light.md) at the midpoint. Temporal subdivision depends on the physical history and shutter. Switching between Classic and Spectral cannot change the scalar sum. A transfer parent ends on an open boundary. Its last nonempty slice takes the left limit while daughters own the transfer instant. Sweep endpoints belong to a single branch, ordered from older to younger, and never connect different groups. Geometry under the geometric horizon and Earth-blocked rays are rejected.

The application supplies an [appearance setting](../src/simulation/appearance/index.ts) to both optical profiles so comparisons use the same exposure. For reproducibility of older CPU studies, omitting exposure from [integrateFlight](../src/simulation/flights/exposure.ts) or omitting appearance from integrateFrame selects the original fixed 1 ms quadrature. That older calculation truncates the exponential without finite-window normalization. The two observation weights therefore differ slightly even for a constant source. The 180 ms history bound remains unchanged for all worker, query and playback paths.

## Terrain during exposure

The [direct-light integrator](../src/simulation/flights/exposure.ts) uses the canonical angular mask for ordinary and selected flights. It tests each historical ray before camera compensation or optical spreading. The [boundary search](../src/landscapes/obstruction.ts) supplies extra times on both sides of a terrain edge, even when a thin opening falls between regular samples. Head and wake weights keep their original ages. An obstruction at the cursor can leave an earlier, visible part of the wake in the exposure. Appearance and Emission use the same intervals. The foreground still covers the final image.

The mask affects direct light at the observer. The simulated observer's chance of detecting a flight never controls the renderer. Scattered sky light and the illumination of distant slopes use their own light paths. See [7B.1 validation](terrain-visibility.md).

## Meteor-relative exposure

In a stationary exposure each sample stays at its original direction. With tracking enabled, the selected event's historical directions rotate with its luminous leader. The shortest rotation maps the leader at the historical UTC to its present direction. Every simultaneous grain uses that same rotation, preserving relative separation. After termination the last physical direction remains the anchor while light history fades. A sharp change of leader can cause a discontinuity. The sampler suppresses a sweep endpoint if the guide displacement exceeds the physically plausible motion across the half-slice.

Range, extinction and the terrain test use the true observing direction before the rotation. The final landscape is also drawn over the image. This is an idealized way to stabilize one selected meteor. The surroundings stay in their original frame, without star trails, tracking delay or detector noise. Following a meteor with the interactive camera changes the framing between displayed frames. Meteor-relative exposure also compensates for angular motion _within_ one shutter interval.

## Measurements

The [diagnostic sampler](../src/simulation/appearance/diagnostics.ts) returns the reference intensity and a weighted angular profile before optical blur, local sky contrast, gain, pixel clipping or display response. Restricting it to one component narrows the measurement. Pass the entire flight as the optional tracking reference to keep the same coordinate origin as the other groups.

- **Instantaneous extent** spans the 5th to 95th percentiles of simultaneous received light. Eight coincident fragments have zero instantaneous extent. A missing source has no extent.
- **Exposure extent** uses the same percentiles after shutter and wake integration. Each small interval is treated as uniform along the angular segment between its endpoints. This resolves a short shutter more accurately than counting only midpoint positions. Real faint wings can extend far beyond this interval.
- **Mean lag** is the light-weighted mean signed angular offset of the midpoint rays from the leader. Positive angles point back toward entry. A straight Earth-fixed trajectory projects onto a great circle through the observer. Independent lateral trajectories would require a revised angular basis.
- **Wake fraction** is the share of the instantaneous exposure sum attributable to the synthetic exponential component. It need not equal the configured fraction during a changing light curve. With no received light, the fraction and mean lag are unavailable.

For the [timed Chicago breakup](fragmentation.md), the peak is just 0.932 ms after the split. The projection has zero instantaneous extent but about 0.209° across the central 90% of the 16 ms exposure. A tracked shutter collapses the coincident group back to one direction. At +1.018 s in the Erosion experiment, the 16 ms extent is also about 0.209° but the instantaneous spread is about 0.0515°. The independent grains remain spatially extended under tracking.

Run `npm test -- src/simulation/flights/shutter.test.ts` to check finite normalization, transfer ownership, sweep continuity, rapid dust release, camera compensation, masks and deterministic replay.
