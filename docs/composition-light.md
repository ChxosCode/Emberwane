# From evaporation to material-driven light

The [material emission model](../src/simulation/emission/composition.ts) is an experiment on one selected Thermal solution. The [composition history](composition-physics.md) supplies the instantaneous vapor release by element. The flight still supplies the optical power, motion, transfer times and total evaporation. The [4A reference profiles](emission-science.md) remain available for direct comparison. Neither model changes the brightness used in the observer report.

## Effective line yields

Three independent group shapes describe the Na I feature near 589.2 nm, Mg I near 518.2 nm and the Fe I band from 526.9 to 544.1 nm. Their [wavelength grid](../src/simulation/emission/spectrum.ts) has 401 bins. Each shape has unit integrated area before conversion to XYZ. Let `yᵢ` denote the CIE 1931 photopic Y of that unit area. The remaining light uses 4A's smooth background, with D65 white chromaticity and Y = 1.

For a comparison at uniform release, choose fixed effective yields that make the CI analogue reproduce the [survey ratios](emission-validation.md). Use the following parameters throughout a flight, even after sodium depletion or an edit of the starting abundance.

| Quantity                    |   Sodium | Magnesium |   Iron |
| --------------------------- | -------: | --------: | -----: |
| Reference mass fraction fᵢ  | 0.005048 |    0.0958 | 0.1847 |
| Reference group strength aᵢ |     0.24 |         1 |   0.29 |

```text
Yref = Σ aᵢ yᵢ
qᵢ   = aᵢ / (fᵢ Yref)
```

This normalization is a design assumption. The reference meteorite and the spectral survey describe different samples. A measured spectral ratio cannot uniquely determine a meteoroid’s elemental mass fraction, and a released mass does not uniquely determine excited line emission. The assumed yields fold those uncertainties into a reproducible comparison. The same constants apply to all custom mixtures, including those with no magnesium.

## Accounting for drag light

Let `rᵢ` be the current release in mg/s of each tracked element, `v` the current speed in km/s, and `D` the solver’s total [mechanical dissipation](photometry.md) in watts. Since one milligram is 10⁻⁶ kg, `rᵢ v² / 2` in those units is a power in watts. Material still bound in a newly released fragment contributes no vapor. The untracked balance contributes no selected lines.

```text
uᵢ = qᵢ rᵢ v² / (2 D)
A  = Σ uᵢ yᵢ
F  = 1, or min(1, v / v_entry)² with the optional speed fade
L  = configured maximum line fraction × F
cᵢ = L uᵢ / max(1, A)
Ylines = Σ cᵢ yᵢ = L min(1, A)
```

The **line fraction** is a share of modeled photopic luminance. In the uniform CI control, A equals the ablation term's fraction of total mechanical dissipation. During early heating, appreciable drag power can coexist with negligible evaporation. The source then remains close to neutral even with the line control set to 100%. The line fraction also declines continuously as the tracked inventory vanishes. At zero dissipation the selected lines vanish. A rich metal mixture can instead reach the ceiling. Scaling all three groups together retains their ratios.

The resulting unit-Y spectrum is the sum of the three group shapes weighted by `cᵢ`, plus `1 − Ylines` times the neutral background. Only the diagnostics require a full wavelength array. The shutter combines precomputed signed RGB responses to the same four shapes. Each sample uses the speed at that time and the 120 km speed of the original entry, including the edited speed of a physical trial.

## Reading the signal

The plotted relative line signal is `P × cᵢ` for current broadband optical power P. It is the integrated group area above the modeled background on a relative scale. It is not calibrated spectral power in watts. The per-bin percentages in the Spectrum plot include the continuum and are normalized to the brightest bin, so reading a single bin yields a different number. If Mg has zero signal, a ratio to Mg is undefined. If P is zero, the line signals are zero and the source has no color even if mass is evaporating.

For a fragmented event, compute these quantities on each branch, then sum line signals at one UTC. The branch power, dissipation and release already include the representative particle count. Each combined signal is divided by total power only when a normalized spectrum or color is needed. The [exposure integrator](../src/simulation/flights/exposure.ts) evaluates the actual emitting branch at each historical midpoint. A retired parent keeps its original vapor history in the wake. The [observer](emission-rendering.md) applies attenuation, relative reddening and visibility to each ray before combining the received light.

## Check the eight-piece experiment

At the [Chicago timed breakup](fragmentation.md), use the CI analogue, set sodium release preference to 4, keep the other preferences at 1, set the line ceiling to 50% and disable the optional fade. These are illustrative predictions on the same simulated trajectory.

| Elapsed time (s)          | Na/Mg signal | Line share of Y | Emitted swatch | Exposure swatch |
| ------------------------- | -----------: | --------------: | -------------- | --------------- |
| 0.950                     |       0.8831 |           50.0% | `#A3C682`      | `#A6C680`       |
| 1.150                     |       0.1370 |           44.7% | `#59D28A`      | `#60D187`       |
| 1.150932 (intrinsic peak) |       0.1326 |           44.6% | `#59D28B`      | `#60D187`       |
| 1.200                     |       0.0147 |           40.8% | `#48D390`      | `#4DD38D`       |

At transfer the eight equal pieces have twice the parent's combined surface area. Both line signals and optical power double, with no reset in the ratio or instantaneous color. Earlier emission continues contributing to the exposure. In contrast, the uniform release control holds Na/Mg at 0.24 throughout the luminous flight whenever Mg is present.

Run `npm test -- src/simulation/emission/composition.test.ts` for reference ratios, drag, missing elements, dark controls, spectral integration, fragment inheritance, sub-millisecond shutter boundaries and replay. For reproducibility retain the arrival, the complete physical trial, composition settings, material emission version, line ceiling, optional speed fade and observing conditions.
