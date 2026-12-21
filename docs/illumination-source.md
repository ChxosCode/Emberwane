# Meteor light before scattering

The [source sampler](../src/simulation/illumination/source.ts) reads one whole Thermal flight or thermal experiment at fractional UTC milliseconds. Observation samples each applied event independently at the same UTC. Flight and Recovery sample only the selected solution. It supplies the emitters for [atmospheric scattering](illumination-physics.md) and an independent estimate of direct illuminance at the observer. Neither quantity depends on where the camera is pointing.

## What a source represents

Each physical branch supplies an Earth-fixed position, velocity and intensity. The observer converts position to east, north and up in kilometers relative to the site. The sampler visits every branch of the whole event, including grain groups and remnants. Each [motion sample](../src/simulation/solutions/types.ts) already includes the group's multiplicity. Adding the leader's aggregate intensity or multiplying by the group count again would create extra light. Selecting a component for inspection leaves the emitting system intact.

Instantaneous light comes from the branch that owns the requested time. At an exclusive transfer the children take ownership of the exact boundary. For a finite shutter the retiring parent's contribution extends up to that instant, using the previous representable UTC as its left limit. Material transfer itself supplies no flash. The subsequent change in ablation and drag determines the light.

## From camera power to estimated illuminance

Emberwane's [photometric convention](photometry.md) gives each solution a zero-magnitude optical power P₀. The default is 1,210 W under the [GMN convention](https://arxiv.org/pdf/2107.12335#page=13). CAMO uses a different, 840 W reference. A sample with optical power P has dimensionless intensity I = P/P₀ at 100 km. This is the same intensity used in the existing trajectory and exposure samplers.

Camera magnitudes and visual magnitudes can differ. The experiment approximates the V magnitude as the camera magnitude plus an adjustable offset Δ. The default Δ = 0 assumes equal magnitudes. A positive offset makes the modeled visual signal fainter. The [sky model's V zero point](optics.md) is 2.54 × 10⁻⁶ lux for a magnitude-zero source, following [Crumey (2014), §1.3](https://arxiv.org/pdf/1405.4209#page=3). This conversion is an assumption about the passbands. The optical simulation cannot infer the absolute visual efficiency of a meteor from its RGB color.

For one source, let r be the observer distance in km, h its geometric elevation, k the [extinction](../src/simulation/visibility/atmosphere.ts) in magnitudes per air mass and X the air mass at h.

```text
E₁₀₀        = 2.54 × 10⁻⁶ × I × 10^(−0.4 Δ)                lux
E_normal    = E₁₀₀ × (100 / r)² × 10^(−0.4 k X(h))       lux
E_horizontal = E_normal × sin(h)                          lux
```

The magnitude convention already fixes the illuminance from a source at 100 km. Applying another geometric dilution factor of 1/(4π) here would change that calibration.

- **Optical power** sums the original branch powers in watts. Δ leaves that total unchanged.
- **Direct normal illuminance** sums contributions measured perpendicular to each incoming ray. For separated components it is a scalar sum over directions. A rigid detector with a fixed orientation would need a separate projection for each ray.
- **Direct horizontal illuminance** uses the projection for a level receiver at the observing site. It excludes the diffuse sky and reflection from surfaces. It is independent of the displayed landscape texture.
- **Source direction** is the spherical centroid of incoming directions weighted by unextinguished inverse-square illuminance. This keeps a source available for camera positioning even when terrain hides it. A dark sample has no direction.

The Earth, geometric horizon and ridgeline mask can block direct light. Each atmospheric source retains E₁₀₀, its original position and its emitted color. The two propagation legs through the atmosphere have their own distances, attenuation and Earth occlusion. Applying direct observer extinction to this source list would incorrectly attenuate the scattered light a second time.

Classic supplies a neutral source tint. Spectral uses the existing velocity-dependent model or the branch's [material emission](composition-light.md) at its actual emission time. Signed linear RGB channels preserve unit luminance even when the source color lies outside the display gamut. The scalar light calculation is independent of tint.

## Temporal response

An omitted or zero-duration shutter samples the instant. A finite shutter averages the source over the preceding duration in simulation time. With normalized age u from zero at the cursor to one at the oldest endpoint, the box shutter gives weight 1 and the tapered shutter gives 2(1 − u). Both integrate to one over the **entire** interval. A constant source present only during the most recent half therefore contributes 50% or 75% of its full signal, respectively.

The sampler clips each branch at its start, physical end and intrinsic peak. It uses Simpson quadrature on segments no wider than 4 ms or a quarter of the shutter, whichever is smaller. Steep or curved power changes trigger up to ten additional bisections, stopping at the precision of UTC. Adjacent segments share endpoint weights. Each resulting emitter carries its quadrature weight in E₁₀₀ and stays at its original spatial position. Receiver visibility is evaluated at these nodes. Very brief changes in terrain visibility between nodes can be missed.

The [short display wake](exposure.md), motion tracking, optical glare, display amplification and [relative train light](trains.md) do not radiate additional atmospheric light. All samples use the same simulation clock. Differential photon travel times, afterimages and human adaptation are outside this model. After the last emitting branch ends, only the selected shutter can keep its atmospheric contribution present.

## Checks

Run `npm test -- src/simulation/illumination/source.test.ts` for the Chicago peak, GMN and CAMO normalization, inverse-square dilution, efficiency, camera offset, mask and occultation, fragment ownership, color, exact replay and finite shutter checks. Independent 5 µs midpoint sums use the existing [observer magnitude function](../src/simulation/flights/observer.ts) to check the direct signal across a rapid split, sudden dust release and long exposure.
