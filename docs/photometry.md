# From kinetic energy to a meteor light curve

The [photometry module](../src/simulation/photometry/index.ts) predicts intrinsic optical power in a specified instrumental band. A detector or an observer can sample the same source from a different range and through a different [optical atmosphere](optics.md). Neither observer conditions nor the renderer's display gain changes these physical diagnostics.

## Power and energy

For drag magnitude F, instantaneous air-relative speed v, and positive material-removal rate R, the mechanical power lost by the modeled body is D = Fv + Rv²/2. The [single-body equations](entry.md) and the thermal model determine those terms. `opticalSample(model, massKg, speedMS, dissipationW)` uses the full kinetic-loss convention from [Vida et al. (2018), equation 4](https://arxiv.org/pdf/1807.03213#page=3).

```text
P = τ(m,v) D
M = −2.5 log₁₀(P / P₀)
E = ∫ P dt
```

Here τ is a dimensionless fraction, P is optical power in watts, P₀ is the adopted zero-magnitude power, M is absolute magnitude at 100 km and E is optical energy in joules. `powerToMagnitude` maps zero watts to +∞. `magnitudeToPower` reverses the conversion. Both functions take the photometric convention as their second argument.

Light is a diagnostic of mechanical loss. The solver does not withdraw P a second time from the body's heat budget or add the body's entire thermal radiation to P. Energy carried by newly removed material is included in D. This treats its contribution to emission as instantaneous, an approximation when the gas has yet to interact locally. With fixed efficiency and a complete interval, an independent check is E = τ times the difference in kinetic energy across that interval. A varying efficiency requires evaluation at the evolving state throughout each integration step.

## Calibration conventions

The [versioned records](../src/simulation/photometry/efficiency.ts) keep the efficiency law and its spectral calibration together. Each includes the model ID, version, bandpass description, power zero point and source when applicable. For reproducibility, retain the complete record, including any user-selected efficiency and power scale.

| Export                                         | Efficiency                               |              Zero-magnitude power | Interpretation                                                                                                     |
| ---------------------------------------------- | ---------------------------------------- | --------------------------------: | ------------------------------------------------------------------------------------------------------------------ |
| `gmnPhotometry`                                | 0.007                                    |                           1,210 W | Constant baseline following the [GMN photometric mass convention](https://arxiv.org/pdf/2107.12335#page=13).       |
| `constantPhotometry(fraction, zeroMagnitudeW)` | 0 to 1                                   | User-selected, 1,210 W by default | Sensitivity experiments, including an exactly dark control.                                                        |
| `camoPhotometry`                               | Varies with instantaneous mass and speed |                             840 W | [CAMO image-intensified detector convention](https://arxiv.org/pdf/2310.12776#page=9) and the empirical law below. |

A constant convention has no prescribed mass or speed domain, so its extrapolation flag is always false. This makes no claim that a constant efficiency represents all real meteors. GMN photometric masses already depend on a light-to-mass assumption. They supply no independent verification of that same assumption.

### CAMO comparison

[Vida et al. (2024), section 3.1, equation 3](https://arxiv.org/pdf/2310.12776#page=11) fit a law for faint meteors in free molecular flow. The published expression takes natural logarithms, uses instantaneous speed in km/s and mass in kg, and predicts the logarithm of a **percentage**. We divide by 100 to recover a fraction.

```text
x = ln(speedMS / 1000)
y = ln(massKg × 10⁶)
τ = exp(−12.59 + 5.58 x − 0.17 x³ − 1.21 tanh(0.2 y)) / 100
```

For a 1 mg particle at 35 km/s, τ ≈ 0.0067625. Each optical sample reports `extrapolated` outside either of the following ranges from the [measurements in Table 1](https://arxiv.org/pdf/2310.12776#page=15).

- Instantaneous mass from 1.70 × 10⁻⁷ through 5.69 × 10⁻⁵ kg.
- Instantaneous speed from 13.03 through 68.90 km/s.

These are the individual coordinate extrema. Measurements are sparse within them, especially at some combinations of mass and speed. The authors report a median fit error of about 30%. A 110.73 mg Geminid therefore begins above the mass range and may cross into it later. This comparison does not establish a Geminid-specific calibration. The implementation evaluates the fit in the extrapolated region down to 1 km/s. Below that speed it linearly tapers its 1 km/s value toward zero to avoid the cubic's unphysical divergence. This safeguard is below the 2.5 km/s reference termination speed.

## Measuring a light curve

`analyzeLight(points, model, thresholdMag)` takes accepted samples with elapsed seconds, geometric altitude in meters, optical watts and cumulative optical joules. Samples must be in strictly increasing time order. Cumulative energy must be nondecreasing. The result summarizes the supplied interval, so use the physical termination reason to distinguish a complete flight from an integration stopped by a time or step budget.

- **Peak** uses the earliest brightest sample. For a strict interior maximum with both neighbors above or at half power and neighboring time steps within a factor of two, a local three-point quadratic estimates the vertex between samples. Altitude is interpolated along the corresponding step. Endpoint peaks and plateaus retain the sample. A fully dark trace has no peak.
- **Reference intervals** cover every continuous span at or brighter than the given absolute magnitude. Crossing times and heights use linear interpolation in watts, including the refined vertex. At the sharp boiling transition in the threshold model, `beforeJumpW` gives the left-hand power. This keeps the jump at the physical event time, prevents fitting a parabola across it and preserves the preceding step's energy. A single contact at the threshold can have zero duration. An interval already brighter than the threshold at the first sample or still brighter at the last is marked `clippedStart` or `clippedEnd`.
- **Full width at half maximum** uses the continuous half-power interval containing the primary peak. A clipped interval or missing peak gives `fwhmS = null`. This avoids treating a physical termination or a gap between distinct flashes as a measured width.
- **5% and 95% energy times** use the solver's cumulative optical joules, subtracting any initial offset. Between adjacent samples the algorithm interpolates power linearly and normalizes its integral to that step's recorded energy. It inverts that integral to find the time. A step with positive integrated energy but dark endpoints uses uniform deposition within that step. Zero total energy gives no energy times.

The [conversion tests](../src/simulation/photometry/efficiency.test.ts) include numerical reference points, unit conventions and extrapolation limits. The [curve tests](../src/simulation/photometry/lightCurve.test.ts) cover triangular and quadratic pulses, uneven sample spacing, clipped intervals, multiple peaks, darkness and invalid inputs. Run `npm test -- src/simulation/photometry` offline.
