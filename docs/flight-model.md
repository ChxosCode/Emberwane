# Geminid luminous flight

The [flight model](../src/simulation/flights/model.ts) turns one immutable [2B crossing](arrivals.md) into a single empirical pulse. `createFlight(entry)` returns a flight or `null` if the path misses the luminous region. The model never draws random values from the arrival generator. The event ID independently seeds the peak residual, heights and pulse shape. Changing a camera, site, playback rate or exposure cannot change the intrinsic flight.

For another [shower definition](showers.md), pass it to `createFlight(entry, shower)` or `empiricalSolution(entry, shower)`. Resolve the calibration using the entry’s population. A missing calibration or a mismatched shower raises an error. A supported dark crossing still returns `null`. The data and validation results below apply specifically to the Geminid preset.

## Data and calibration

The [calibration](../src/simulation/flights/calibration.ts) uses summary statistics derived from the Global Meteor Network's [December 2020](https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_202012.txt) and [December 2021](https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_202112.txt) trajectories. These are observed optical endpoints. The broader height envelopes in [Vida et al. 2022, equations 5–6](https://arxiv.org/pdf/2206.11365#page=3) cover about 99% of observations and would systematically overstate typical durations.

To reproduce the summaries, read the semicolon-separated [GMN columns](https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf). Keep GEM records with both ends in camera coverage, convergence angle ≥15°, positive mass and duration, 0° < elevation ≤90° and strictly ordered positive heights. Use the medians within each peak absolute magnitude bin. The height fraction F is (begin − peak) / (begin − end). In this sample, 5,453 records from 2020 and 9,257 from 2021 passed the cuts.

The optional [reference script](reference-flights.py) prints yearly counts, the 2020–21 calibration medians and the observed 2022 comparison groups. Run it from the project root in zsh or Bash with Python 3.8+ and its standard library. It also accepts local paths in place of URLs. The app and tests work offline without the script.

```sh
python3 docs/reference-flights.py https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_{2020,2021,2022}12.txt
```

| Peak magnitude | Count | Median magnitude | Begin km | Peak km | End km |     F | Duration s |
| -------------- | ----: | ---------------: | -------: | ------: | -----: | ----: | ---------: |
| −20 to <−2     |   770 |            −2.43 |    96.96 |   82.21 |  74.48 | 0.660 |      0.765 |
| −2 to <0       | 7,294 |            −0.73 |    96.61 |   86.83 |  81.85 | 0.648 |      0.520 |
| 0 to <+2       | 6,337 |            +0.64 |    96.06 |   89.75 |  85.40 | 0.587 |      0.360 |
| +2 to <+4      |   302 |            +2.27 |    96.91 |   92.42 |  87.82 | 0.471 |      0.310 |
| +4 or fainter  |     5 |            +4.38 |    97.73 |   94.57 |  90.62 | 0.514 |      0.250 |

The calibration bins omit two extreme peak values below −20. The overall summary retains all 14,710 records.

Interpolate the beginning height, terminal height and F between these median magnitudes. Derive the peak altitude using F. Independent medians need not describe any one observed event. At both extremes, assumed anchors at −6 and +6.5 bound the extrapolation. **Only five records constrain the faintest bin.** Many simulated particles belong there. The model cannot reliably predict individual faint flashes or fireballs. Camera thresholds, response and trajectory cuts bias the archive. [High-sensitivity CAMO work](https://www.sciencedirect.com/science/article/pii/S0019103523004864) illustrates why detailed small-particle physics also requires deceleration and wake measurements.

The observed central 80% spans about 5.5 km in onset height and 0.38 in F. This motivates approximate Gaussian widths of 2.15 km and 0.14. The terminal scatter varies from 1.6 to 7 km with magnitude. A shared residual gives onset and terminal heights an assumed correlation of 0.3. Shallow entries tend to begin and end higher. For instance, in the −2 to 0 group median beginning height changes from 96.35 km at 60–90° elevation to 99.10 km below 30°. The model shifts heights upward with log slant path, using 65° as the reference angle and limiting the adjustment below 15°. The slopes, correlation and truncations are approximations. The geometry still uses the true entry angle.

## Brightness and energy

[Equation 49 of Vida et al.](https://arxiv.org/pdf/2206.11365#page=9) supplies a limiting-mass conversion. We adapt it as an approximate panchromatic peak magnitude at a 100 km range. With initial atmosphere-relative speed v in km/s and mass m in **grams**,

```text
M = 11.59 − 8.75 log10(v) − 2.25 log10(m)
I = 10^(−0.4 M)
```

The GMN photometric masses assume 0.7% luminous efficiency and are derived from light output. They cannot independently verify that conversion. For the 0 to +2 bin, the central 80% width of observed magnitude minus the proxy was about 0.84 mag. We adopt 0.35 mag scatter with a bounded triangular distribution, without fitting the sample's mean residual into the faint population.

Symmetric scatter alone would increase bright counts. For the 2B mass law with index 1.7, untruncated cumulative counts at fixed speed scale as exp(k M), where k = 0.7 ln(10) / 2.25. Add ΔM = a(U−V) + b with independent uniform draws, a = √6 × 0.35 and b = 2 ln(sinh(ka/2)/(ka/2)) / k. This gives E[exp(−k ΔM)] = 1 in the interior of the power law. Mass cutoffs, partial grazers and the energy guard can still alter the tails.

`intensityAt(flight, utcMs)` returns linear intensity relative to a zero-magnitude meteor at 100 km. Each shoulder uses a cubic smoothstep raised to its own seeded power between 1 and 2.8. Darkness is zero intensity and positive infinite magnitude. These phenomenological shoulders integrate to at most half the luminous duration times peak intensity. Using [Vida et al. 2018's CAMS reference of 1,210 W](https://doi.org/10.1093/mnras/sty1841) as a scale check, we cap that upper bound at 5% of initial kinetic energy. The cap is a conservative modeling choice for unusually long paths, independent of any future ablation or luminous-efficiency solver.

## Geometry, grazing and retrieval

The constant-velocity path starts at the original Earth-fixed entry position. `positionAt(flight, utcMs)` uses elapsed seconds and the rotating-frame 2B velocity in km/s. It clamps outside the interval from entry to extinction. All flight timestamps are absolute, fractional UTC milliseconds. No extra Earth rotation is applied.

Intersect the line with the expanded WGS 84 ellipsoids from [2A](astronomy.md). A normal crossing ends at the first inbound extinction shell. A shallow path that misses this shell fades by the outbound onset-shell crossing. If the path never reaches the nominal peak, its closest approach in onset-shell coordinates sets peak time and limits intensity according to penetration depth. The outward branch is an approximation. A tangent that only touches the onset layer remains dark. Earth intersection cannot occur on a luminous segment because the minimum terminal shell is 58 km high.

For retrieval, stretch the polar axis by (a + 58) / (b + 58) for WGS 84 semiaxes a and b in km. The 58 km shell becomes a sphere of radius 6,436.137 km. Stretching increases lengths, and the 120 km and maximum 108 km onset shells fit inside radii of 6,498.35 and 6,486.31 km respectively. The sum of the two tangent lengths to the inner sphere is below 1,705 km. The exported 1,800 km limit provides a margin.

## Independent comparison

The [tests](../src/simulation/flights/model.test.ts) check against the [December 2022 archive](https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_202212.txt) held out from the calibration, using the same filters. The comparison uses four groups with 14,571 objects out of 14,615 accepted records, spanning −10 to below +4. For each group we synthesize 2,000 flights at its median angle, with a mass giving its median magnitude before scatter at 35.6 km/s. This tests conditional geometry. A prediction of the distribution of detected counts would also need an instrument model.

| Observed group | Median peak height, observed / model | Median duration, observed / model |
| -------------- | -----------------------------------: | --------------------------------: |
| −10 to <−2     |                     81.76 / 82.95 km |                      850 / 722 ms |
| −2 to <0       |                     86.51 / 87.41 km |                      520 / 477 ms |
| 0 to <+2       |                     89.49 / 90.00 km |                      370 / 359 ms |
| +2 to <+4      |                     91.82 / 92.57 km |                      280 / 289 ms |

Regression tolerances are 2 km for median heights, 0.05 for median F and 20% for median durations. They allow for single representative input angles and speeds, the constant-speed simplification and differences in observing conditions. The largest duration discrepancy here is in the brightest bin. Uncertainty for individual events remains unquantified.

The trajectory summaries are derived from [GMN data](https://globalmeteornetwork.org/data/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [network methodology](https://arxiv.org/abs/2107.12335) and [data acknowledgements](flux-source.md#data-credit).
