# Perseids · Annual activity and mass calibration

**[Watch or inspect the Perseids](observing.md)** in Explore. Choose **Perseids** in Sky Map for your own observation.

**PER v1 peaks at 140.00° J2000 solar longitude.** At maximum the model supplies 30.5 incoming meteoroids of at least 0.022 mg per 1,000 km² per hour, measured perpendicular to the stream. The independent 2025 return peaks at the same grid point with a lower rate of 23.34. A year-specific prediction would need more evidence.

Milestone 8B.1 supplies the [typed activity data](../../src/simulation/showers/perseidActivity.ts). Milestone 8B.2 adds [radiant and velocity measurements](kinematics.md) and [reproducible atmospheric crossings](arrivals.md). Milestone 8B.3 adds [empirical luminous flights](flights.md) and an [independent 2025 comparison](flight-validation.md). The public simulator still opens on the Geminids.

Milestone 8B.4 uses the same arrivals in a [numerical sky](numerical-sky.md). See [solver accuracy](numerics.md), [material sensitivity and observations](materials.md) and [fragmentation](numerical-sky.md#fragmentation). Empirical remains the default. Classical and Thermal are experimental.

[Measurements by longitude](activity.csv) · [Calibration and sensitivity results](summary.json) · [August 2022 trajectories](trajectories.md) · [Source manifest](../../tools/perseids/sources/manifest.json)

## Six seasons and their roles

![The 2021 outburst rises well above the annual maxima in five other seasons. All six plots use the same scale.](annual.svg)

The [IMO calendar](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=11) identifies shower 007 PER with comet 109P/Swift–Tuttle and gives a nominal ZHR of 100. ZHR describes a standardized visual observing situation. The simulator generates particles from physical flux. Geometry, luminosity, observing conditions and detection are later steps.

| Season | Role                     | Bins | Strongest bin, J2000 | Flux per 1,000 km² h | 95% interval |
| ------ | ------------------------ | ---: | -------------------: | -------------------: | -----------: |
| 2020   | Published reference year |  136 |              140.60° |                26.44 |  25.04–27.90 |
| 2021   | Outburst comparison      |  155 |              141.49° |                44.26 |  42.65–45.91 |
| 2022   | Shape                    |  300 |              140.02° |                17.98 |  17.22–18.77 |
| 2023   | Shape                    |  376 |              140.57° |                26.34 |  25.06–27.67 |
| 2024   | Shape                    |  414 |              140.76° |                28.49 |  27.43–29.58 |
| 2025   | Independent check        |  208 |              140.02° |                23.67 |  22.90–24.49 |

The table compares the largest individual archive bins after adjusting to a common mass limit. The intervals describe individual bins. They do not quantify uncertainty in a seasonal maximum or the fitted annual curve. Different bin durations, camera coverage and processing affect direct comparisons.

**Absolute scale.** [Vida et al. (2022), section 3 and Figure 10](https://arxiv.org/pdf/2206.11365#page=10) report a 2020 peak of 30.5 ± 1.1 per 1,000 km² h at 140.4° ± 0.2°, using a differential mass index of 1.8 and a population index of approximately 2.1. That value establishes the scale of PER v1. The downloadable 2020 product uses different assumptions, including a mass index of 1.75, population index 2.00 and a smaller minimum time–area product. Its largest bin is lower. We retain both measurements with their own conventions.

**Exceptional activity.** The later spike in 2021 is excluded from the annual fit. The published [outburst analysis](https://arxiv.org/pdf/2206.11365#page=10) also used its own limiting mass and sampling. The archive spike is useful for assessing what the annual model omits. It does not recur automatically each August.

## Deriving the annual shape

![Relative activity for the 2022, 2023 and 2024 training seasons and the smoothed median.](shape.svg)

1. The [reader](../../tools/perseids/flux.py) verifies the six pinned source hashes and metadata. It reads the time–area product (TAP) weighted solar longitude and the standard +6.5 magnitude flux with its adjacent confidence limits. The 2022–2025 releases place an additional uncorrected series before that column. A final boundary row contains no measurement.
2. Divide the archive rates by 1,000 to obtain km⁻² h⁻¹. Convert the quoted limiting mass from kg to mg. For a source mass limit m₀ and index s, multiply each rate and its limits by (0.022 / m₀)^(1−s). The archive limits are either 0.0220 or 0.0221 mg. The largest adjustment is 0.34%. This small extrapolation uses the archive index and leaves the instrument corrections intact.
3. Linearly interpolate the 2022–2024 seasons separately onto 89 points from 124° through 146° in steps of 0.25°. A missing bracket or a gap over 1° contributes no interpolated value. Require at least two seasons at every point. All three seasons cover all 89 points in the pinned release.
4. Divide each season by its own gridded maximum. Take the median across seasons at each point, then apply one centered smoothing pass with weights ¼, ½ and ¼. Keep the two measured endpoints unchanged. Rescale the smoothed curve to the published peak once and round the exported fluxes to eight decimal places.
5. Add zero endpoints at 114.094625° and 151.465110°, computed at 00:00 UTC on July 17 and August 25, 2026. This includes the calendar's last active day of August 24. The outer linear tapers are assumptions. Outside them the existing flux interpolator returns zero.

The peak of the fitted shape falls **0.40° earlier** than the paper's 2020 peak. We preserve that offset. The two nearby high points on the fitted curve do not establish a recurring double peak.

## Independent 2025 check

![2025 measurements and bin intervals compared with the fixed reference curve. The dashed tails are assumed.](validation.svg)

The 2025 values enter only after the [fit](../../tools/perseids/calibration.py) is complete. The comparison uses the 89 common grid points with equal weight, without moving the peak or adjusting the reference amplitude.

| Comparison                                                         |                 Result |
| ------------------------------------------------------------------ | ---------------------: |
| Model peak / 2025 gridded peak per 1,000 km² h                     |          30.50 / 23.34 |
| Model excess relative to the 2025 gridded peak                     |                  30.7% |
| Mean absolute error per 1,000 km² h                                |                   1.94 |
| Root mean square error per 1,000 km² h                             |                   3.18 |
| Mean absolute difference after dividing each curve by its own peak | 3.36 percentage points |

The largest individual archive bin of 23.67 falls between grid points. Interpolation explains the difference from 23.34. The final row isolates differences in shape. Most grid points lie away from the peak, so a modest average shape error can coexist with substantial peak disagreement.

An alternative using the median of the three training seasons’ absolute gridded peaks would give **24.60** per 1,000 km² h. With the archive index of 1.75 it would give **3.47** above 0.3 mg. The 2025 comparison did not determine which scale to adopt.

## Mass distribution

![Cumulative physical flux declines more steeply with a differential mass index of 1.8 than with 1.75. The published secondary estimate is shown separately.](mass.svg)

Use a single bounded power law with differential index s, minimum mass 0.022 mg and provisional maximum mass 1 kg. The [existing mass sampler](../../src/simulation/arrivals/sampling.ts) integrates the differential law between the chosen threshold and the cap. Both columns below keep the same peak flux at the minimum mass so that only the index changes.

| Minimum mass | s = 1.80 | s = 1.75 |
| -----------: | -------: | -------: |
|     0.022 mg |  30.5000 |  30.5000 |
|      0.05 mg |  15.8147 |  16.4774 |
|       0.1 mg |   9.0832 |   9.7975 |
|       0.2 mg |   5.2169 |   5.8256 |
|       0.3 mg |   3.7717 |   4.2980 |
|         1 mg |   1.4396 |   1.7422 |
|        10 mg |   0.2281 |   0.3098 |
|       100 mg |  0.03614 |  0.05504 |
|          1 g | 0.005708 | 0.009742 |

Rates are incoming particles per 1,000 km² h at the peak. Under the adopted law, 82.9% of particles fall below the Geminid cutoff of 0.2 mg. This fraction cannot be applied to visible meteor counts.

### Why the 0.3 mg values differ

At 0.3 mg the model gives 3.772 per 1,000 km² h, **19.4% below** the published reference of 4.68. The two calculations use different transformations of the same optical observations.

- **Mass integration.** With q = 1−s and upper cap U, the surviving fraction is (m^q − U^q) / (0.022^q − U^q), with masses in mg. Direct integration gives 3.772 above 0.3 mg.
- **Magnitude conversion.** [Equations 45–49 in Vida et al.](https://arxiv.org/pdf/2206.11365#page=9) give r = 10^((s−1)/2.5). Dividing 30.5 by r^(6.5−3.95) gives 4.659 using s = 1.8. That is within 0.45% of the printed 4.68. The limiting-mass relation uses 2.25 magnitudes per decade of mass at fixed speed. Combining those slopes produces a cumulative exponent of −0.72, compared with −0.80 from direct integration. Rounded reference values limit exact agreement.

Changing the cap from 100 g to 10 kg moves the predicted flux at 0.3 mg from 3.7716 to 3.7717 per 1,000 km² h. At 1 g the corresponding values are 0.00559 and 0.00573. The cap does not explain the discrepancy. No additional fireball population is inferred.

## Trajectories and the 120 km boundary

The [August 2022 trajectory analysis](trajectories.md) independently reproduced 12,910 qualifying records. Of these, 245 began at or above 120 km. None peaked there. The original boundary can omit early light, particularly for bright events. These camera-selected observations are a reference for the later flight calibration. They do not set the annual arrival rate.

## Reproduce and review

From the repository root, use Python 3.9 or later with the project’s existing Node dependencies.

```sh
npm run bake:perseids
npm run check:perseids
```

Both commands work offline. The first reads the six [source tables](../../tools/perseids/sources/) and produces the TypeScript data, grid CSV, diagnostic JSON and four figures. The second regenerates those seven artifacts in memory, compares exact bytes, exercises importer failure cases and independently reconstructs the fitted nodes in Vitest. It also checks the compact trajectory and kinematics reports and tests the arrival engine. To rerun the monthly analysis, use the same separately stored archive for the [trajectory](trajectories.md#reproduce) and [velocity](kinematics.md#reproduce) procedures.

The [grid CSV](activity.csv) lists rebased annual fluxes in km⁻² h⁻¹, annual fractions of peak, the training median before smoothing and the final flux. The [JSON results](summary.json) give bin counts, intervals, gap diagnostics, validation errors and fluxes at each mass threshold for three caps. A source checksum failure requires reviewing the new data and deliberately revising the manifest. Keep the original bytes for reproducing PER v1.

## Sources and credit

Emberwane redistributes the [Global Meteor Network annual flux tables](https://globalmeteornetwork.org/flux/csv/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source CSVs are unchanged. Emberwane converted units, interpolated, normalized, combined and smoothed the training data and produced the tables and figures here. The [manifest](../../tools/perseids/sources/manifest.json) records URLs, dates, assumptions and SHA-256 digests. See [Vida et al. (2021), network methodology](https://arxiv.org/abs/2107.12335) and [Vida et al. (2022), optical flux methodology](https://doi.org/10.1093/mnras/stac1766). GMN acknowledges NASA's Meteoroid Environment Office and the Western Meteor Physics Group under agreement 80NSSC21M0073.
