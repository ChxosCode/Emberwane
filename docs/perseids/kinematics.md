# Perseid directions and speeds

At the drift reference, the [PER v1 model](../../src/simulation/showers/perseids.ts) points to **RA 48.79028°, declination +58.08807°** in J2000 coordinates. Its mean geocentric speed is **58.680 km/s**. Individual particles arrive from a distribution of directions around that moving center.

[Velocity analysis](kinematics.json) · [Activity and mass](README.md) · [Query and replay](arrivals.md)

## Motion through the season

Let Δ be the signed difference between J2000 solar longitude and 140.10°, wrapped into [−180°, 180°). The [Moorhead, Clements & Vida fit, equations 5–7 and Table 1](https://arxiv.org/pdf/2205.15423#page=8) gives the following means.

| Quantity                        | Mean                  |
| ------------------------------- | --------------------- |
| Sun-relative ecliptic longitude | 283.531° + 0.068 Δ    |
| Ecliptic latitude               | 38.362° − 0.059 Δ     |
| Geocentric speed                | 58.680 − 0.011 Δ km/s |

The [shared sampler](../../src/simulation/arrivals/kinematics.ts) adds back the Sun's longitude and rotates into the J2000 equatorial frame. The resulting unit vector points toward the source. Travel is in the opposite direction. The [activity fit](README.md) peaks at 140.00°. The 140.10° origin belongs to the drift fit, while 140.40° locates the published [2020 flux maximum](https://arxiv.org/pdf/2206.11365#page=10).

The nominal fit covers nine days. To check extrapolation, compare the mean at 00:00 UTC on selected 2026 dates with the rounded [IMO guide, Table 6](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=26). Separation is the angle between unit vectors on the sky.

| Date      | Model RA, Dec   | Guide RA, Dec | Separation |
| --------- | --------------- | ------------- | ---------: |
| July 20   | 17.53°, +51.13° | 11°, +52°     |      4.15° |
| July 25   | 23.33°, +52.78° | 22°, +53°     |      0.83° |
| August 5  | 37.26°, +56.08° | 37°, +56°     |      0.17° |
| August 10 | 44.18°, +57.36° | 45°, +57°     |      0.57° |
| August 15 | 51.48°, +58.46° | 51°, +58°     |      0.53° |
| August 20 | 59.13°, +59.36° | 57°, +58°     |      1.75° |
| August 25 | 67.10°, +60.00° | 63°, +58°     |      2.91° |

August 25 is the exclusive season endpoint in 2026. The larger differences at the edges illustrate the uncertainty in extending the peak fit. The calendar is an observing guide. It does not set particle directions. On August 13 the [constellation lookup](../../src/astronomy/constellations.ts) places the mean in Cassiopeia at 02:00 UTC and Camelopardalis at 08:00 UTC. The shower keeps its historical name throughout.

## Individual radiants

[Tables 2–3](https://arxiv.org/pdf/2205.15423#page=9) give a two-component Rayleigh fit to 1,445 Perseids. Use the 0.77° scale with probability 0.61 and the 1.53° scale with probability 0.39. Both describe the same physical population. A uniform bearing rotates the direction on the sphere. PER v1 holds this distribution constant, including on the peak night for which the authors estimate a tighter median of 0.93°.

For scale σ, the unbounded probability outside radius r is exp(−r² / (2σ²)). Combining the two tails puts 5.74% beyond the Geminids' 3° bound and about 0.45 per million beyond 8°. Condition each component on r ≤ 8° before sampling to keep the spatial query finite without accumulating events on the edge.

| Fraction enclosed | Bounded mixture | 100,000 seeded draws |
| ----------------: | --------------: | -------------------: |
|               50% |          1.139° |               1.139° |
|               75% |          1.746° |               1.743° |
|               90% |          2.548° |               2.552° |
|               95% |          3.104° |               3.102° |
|               99% |          4.141° |               4.134° |

The [distribution checks](../../src/simulation/showers/perseids.test.ts) draw from the incoming stream before geographic filtering. They recover separation from the sampled vectors and test eight bearing sectors. A particular ground site preferentially intercepts directions with higher incidence.

## Choosing a speed spread

The paper's ±0.036 km/s describes uncertainty in the fitted intercept. For event variation, the [offline analysis](../../tools/perseids/kinematics.py) subtracts the drifting mean from each [GMN geocentric speed](https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf) (`Vgeo`). It calculates the median residual and a robust spread of 1.4826 times the median absolute deviation around that median.

Start with the [August 2022 trajectory selection](trajectories.md). Use |Δ| < 4.437° for the nominal nine days at 0.986°/day. Following the [paper's quality criteria](https://arxiv.org/pdf/2205.15423#page=2), also require median fit error ≤60 arcseconds, reported uncertainty in `Vavg` ≤1 km/s, and radiant uncertainty ≤0.25°. Approximate the latter by adding σRA × cos(Dec) and σDec in quadrature. The archive uses its own PER membership assignments. These cuts give an independent comparison with the earlier fit.

| Selection                          |  Count | Median residual km/s | Robust spread km/s |
| ---------------------------------- | -----: | -------------------: | -----------------: |
| All accepted                       | 12,910 |               +0.113 |              1.054 |
| Nine-day window                    |  8,688 |               +0.154 |              1.009 |
| Additional quality cuts            |  3,202 |               +0.198 |              0.814 |
| Quality and at least four stations |  1,441 |               +0.091 |              0.731 |
| Quality and 0 < σVgeo ≤ 0.20 km/s  |  2,496 |               +0.187 |              0.737 |
| Quality and 0 < σVgeo ≤ 0.05 km/s  |  1,051 |               +0.272 |              0.623 |

The last three selections overlap. Nineteen quality records report zero speed uncertainty and are excluded from positive-uncertainty subsets. Brighter records also differ. Among the 791 brighter than −2 absolute magnitude, the robust spread is 0.619 km/s. Among the 378 from 0 to below +2 it is 1.392 km/s. Only seven are fainter than or equal to +2.

**PER v1 uses 0.80 km/s** as a rounded observational proxy and retains the published center. Measurement error, atmospheric deceleration and optical selection can all contribute to observed scatter. The [report](kinematics.json) compares three choices against all 3,202 quality observations without recentering.

|     Assumed σ | Seasonal geocentric bounds | Within ±1σ | Outside ±4σ |
| ------------: | -------------------------: | ---------: | ----------: |
|     0.60 km/s |         56.155–61.366 km/s |      1,643 |         107 |
| **0.80 km/s** |     **55.355–62.166 km/s** |  **2,060** |      **41** |
|     1.00 km/s |         54.555–62.966 km/s |      2,345 |          17 |

Bounds use the extreme means at the flux endpoints plus the sampling margin. For later model declarations, allow **55.35–62.17 km/s** to include the ten-second block lead-in. The sampler uses a component of a Gaussian pair conditioned on radius ≤4σ, yielding bounded residuals. The 41 observations beyond the adopted limit highlight the limits of this approximation.

Speed residuals correlate with latitude residuals (Pearson r = −0.396), longitude residuals projected onto the local parallel (−0.163) and absolute magnitude (−0.254). PER v1 samples speed, angle and mass independently, so these relationships are absent from the model. Further work would need to distinguish intrinsic structure from measurement and selection effects.

## Reproduce

Run `npm run check:perseids` for the offline checks. To repeat the complete velocity analysis, supply the same [GMN archive](https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_202208.txt) used for the [trajectory reference](trajectories.md#reproduce).

```sh
python3 -B tools/perseids/kinematics.py --verify docs/perseids/kinematics.json \
  /path/to/traj_summary_monthly_202208.txt
```

Omit `--verify` and its report path to print JSON, or use `--json path` to write a separate report. The tool checks the pinned SHA-256 and selection counts. A changed archive requires review before updating the reference. [Global Meteor Network](https://globalmeteornetwork.org/data/) supplied the measurements under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Emberwane filtered the records, removed the fitted drift and calculated the summaries.
