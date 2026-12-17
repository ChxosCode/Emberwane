# Atmospheric trains

A train follows gas and energy left in the air by one [Thermal flight](thermal.md) or Thermal experiment. Its clock starts locally as the body passes each point. Emission can coexist with a luminous head, lagging grains and the short [display wake](exposure.md), then continue long after those sources vanish. The [model](../src/simulation/trains/index.ts) has no camera, rendering, playback or frame history.

The deformation and fading are **conditional experiments**. The model estimates where a train could form and how it would change under selected assumptions. It cannot tell whether the real meteor produced an observable train, how bright it looked to a person, or when an instrument lost it. The [WiPT2 study](train-validation.md) compares deposition with observed Geminid train heights and tests those limits.

## From flight to deposits

`compileTrain(composition, spacingM = 100)` reads the entire [element inventory](composition-physics.md), including the diagnostic tracks of remnants and grain groups. Each group already includes its multiplicity. For each short interval of **one** branch, it stores

```text
vaporᵢ [mg] = solidᵢ(start) − solidᵢ(end)
loss [J]    = ½ (M(start) v(start)² − M(end) v(end)²)
```

M is total solid mass in mg and v is air-relative speed in km/s. Their conversion factors cancel. The kinetic energy difference includes slowing and mass loss. It is a measure of energy removed from the moving solid, with no assumption that all of it turns to visible light.

Birth and terminal masses come from the exact branch endpoints. A transferring parent ends at the position and speed inherited by its daughters. Its remaining solid leaves no extra deposit. Zero-duration transfers contribute nothing. Escaping or stopped solids retain their residual inventory, and a numerical time or step limit sets `partial`. The emitted mass from every interval closes against `composition.budget.vaporizedMg`.

The compiler partitions each branch in equal time steps using entry speed to bound their length. Long or highly fragmented flights use a coarser grid to stay within 8,192 intervals across the event, retaining branch endpoints. It estimates the centroid of a release by weighting the two half-interval midpoints by the mass vaporized in each half. Pure drag uses the midpoint. This gives one deposition time and a corresponding linearly interpolated position and height. While a packet is forming, its dose and span grow in proportion to elapsed time. The endpoint follows the local chord up to the current time. The physical solver's curved distance-versus-time interpolation is more precise within that short interval.

The packed `Float64Array` has [19 columns](../src/simulation/trains/deposition.ts) per contributing packet. It records fractional UTC milliseconds, branch index, the original ray coordinates, geodetic endpoint information, energy and four vapor masses. Original positions are reconstructed on the common Earth-fixed ray. A record retains no trajectory samplers. `bytes` counts its typed array only. Changes to flight or composition require recompiling. Train parameters, observer, wind, gain and UTC do not.

`inBand(record, lowKm, highKm)` returns original vapor masses within a fixed altitude interval. It prorates packets at the edges assuming linear altitude and uniform release within the packet, including on ascent after a grazing pass. The 85–95 km comparison is independent of the emission settings.

## Two light components

[Cordonnier et al. (2024)](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2024JA032643) describe early afterglow, recombination and longer-lived emission. Their 160 well-characterized trains had weighted mean beginning, center and end heights of 93.2, 89.4 and 85.5 km. Those are population means across meteor sources. The default Gaussian response centered at 90 km with a 3.5 km standard deviation is a modeling choice.

[The light calculation](../src/simulation/trains/light.ts) combines a rapid response to energy loss and a delayed response to deposited metals. For a completed packet of age t in seconds, deposition height h in km, kinetic loss E in joules and vapor masses in mg,

```text
w(h) = exp(−½ ((h − centerKm) / spreadKm)²)
m    = 0.80 Fe / 0.1847 + 0.12 Na / 0.005048 + 0.08 Mg / 0.0958
A(t) = 0.00001 E w(h) afterglow exp(−t / afterglowS)
P(t) = 0.006 m w(h) persistent ozone (1 − exp(−t / riseS)) exp(−t / decayS)
```

Both signals are zero before release. The denominators normalize to the [CI analogue](composition-physics.md), so a milligram of unfractionated CI vapor gives m = 1. A packet with only untracked material has no delayed contribution. The weights, conversion factors and default time constants of 2 s, 6 s and 140 s are illustrative. The output uses a common relative light scale without a conversion to watts or magnitudes. A trial with zero optical efficiency at the head can still deposit energy and metals. Setting both train amplitudes to zero leaves the inventory intact.

Ozone scales the delayed amplitude. The decay control stays independent because [Cordonnier et al. (2025)](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2024EA003704) found no clear dependence of observed duration on ozone abundance. This approximation omits chemical kinetics, reactant depletion and a distinct recombination stage.

Colors use unit-luminance linear RGB from the [spectral integrator](emission-science.md). The early component uses an oxygen-green 557.7 nm basis. Delayed light mixes a broad 600 nm band inspired by the [FeO orange arc](https://doi.org/10.1093/mnras/staa3487), sodium at 589.2 nm and a smaller illustrative magnesium contribution at 518 nm. The Gaussian widths are 48 nm for the band and 1 nm for the narrow features. Neutral light supplies 32% of each mixture. These templates distinguish contributions visually. They cannot resolve individual lines or identify the actual emitting species at a given age.

`trainCurve(record, utcMs, settings)` sums A and P before observer losses. For repeated plot queries, `trainHistory(record, settings)` returns a function of UTC. It evaluates forming packets directly. At the last deposit it caches both sums plus the portion of the delayed signal still rising. From then on the same three exponentials propagate the totals in constant time.

## Transport and projection

Each endpoint moves from its own Earth-fixed position with the horizontal velocity at its birth height. East and north refer to its local geodetic axes. The [wind controls](../src/simulation/trains/settings.ts) specify m/s at 85, 90 and 95 km. A cubic smoothstep joins adjacent values, and the outer values continue above and below the controls. In still air the original ray stays fixed. The uniform east preset displaces a point by 1.8 km in 60 seconds. Shear bends the ray because different altitudes move in different directions.

Transport uses a straight displacement along the original tangent plane. Geodetic height can drift slightly over large distances. There is no vertical circulation, time-varying wind field or Earth-curvature correction to this displacement. Emission uses the original height. For constant effective diffusivity K in m²/s, a transverse Gaussian has

```text
σ(t) = √(radiusM² + 2 K t)
```

The default initial standard deviation is 15 m and K is 60 m²/s. [Leonid observations](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2003GL018312) show examples from molecular diffusion around 5–10 m²/s to mixing of several hundred m²/s. A single isotropic value is a sensitivity control. Increasing width spreads each segment's light across more sky while conserving its integral.

`sampleTrain(record, utcMs, settings, observer, extinction, blocked?)` [projects the moving endpoints](../src/simulation/trains/sample.ts) into observer east, north and up in km. A packet's representative point supplies its line of sight. Earth occlusion, negative elevation or the supplied horizon mask removes the packet from received light. Range R in km applies a factor (100/R)², then the same air-mass extinction and chromatic reddening as the head. Extremely small contributions below 10⁻³⁰ intrinsic units are omitted from projection. The approximation can switch an entire short interval on or off at the horizon.

## Reading the measurements

- `activeMg` is the cumulative vapor released so far across all altitudes. The mass remains in the ledger even when fully obscured or dark.
- `intrinsic` is emitted light at the reference distance before attenuation. `afterglow`, `persistent` and their sum `flux` are received in relative units. Every segment reports its integrated contribution.
- `centroid` averages unit sight lines by received light. `displacementM` averages displacement magnitudes with the same weights. `sigmaM` is the square root of the weighted mean variance.
- The [geometry calculation](../src/simulation/trains/measure.ts) selects packets intersecting the central 98% of received light in along-track order. Height limits use their original representative heights. `extentDeg` is a centered angular diameter including three widths beyond those endpoints. `lengthKm` sums the stretched path over the union of original intervals, counting overlapping fragment paths only once.
- `peakSurface` estimates relative light per square degree before camera optics. It samples the summed swept Gaussian field at nine weighted quantiles and the most concentrated individual packet. `brightest` is the best of those directions. Narrow local maxima between samples may be missed. With no received light the directions and height limits are null.

Run `npm test -- src/simulation/trains` for conservation, handoffs, formation, rewind, grazing, tracer chemistry, geometry and masking. Run `npm run bench:trains` for the [comparison and convergence study](train-validation.md).
