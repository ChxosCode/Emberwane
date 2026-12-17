# Perseid flight validation

**The frozen model passed all three primary magnitude groups.** It placed the median peak 0.62–1.07 km higher than observed and produced median durations 6.0–10.2% shorter. These results concern the geometry of camera-recorded meteors at a given brightness, initial speed and angle. They establish neither an absolute shower rate nor a measurement of each particle's optical efficiency.

[Calibration](flights.md) · [Frozen protocol](flight-protocol.json) · [Full report](flight-validation.json) · [Validation code](../../tools/perseids/validation.ts)

## Method

The [August 2025 GMN archive](https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_202508.txt) contains 30,338 PER candidates. The same trajectory cuts as in training accepted 27,246. Camera coverage excluded 110, convergence excluded 2,749, and physical checks excluded 233. The training command reads only 2022–2024. The protocol fixes the calibration SHA-256, three primary groups, eligibility, sampling and tolerances before the 2025 flight comparison.

Each comparison uses the observed peak absolute magnitude, elevation as an approximation to the entry angle, and ground-fixed initial speed. Invert the magnitude proxy to set a synthetic mass. The observed geocentric speed and inferred mass must lie within the calibration domain. Exclude peaks at or above 119.99 km. The mass is an input to a conditional comparison. It cannot independently validate the brightness conversion.

For each eligible row, run eight constant-speed trials with independent IDs on a standard equatorial test trajectory. Disable only peak magnitude scatter on a separate diagnostic definition. The measured heights and durations never drive the trials. Compare all eight complete descents against one observed record, so each observation has equal weight. An incomplete group of trials disqualifies a supported primary row from passing. Keep raw observed onset, F and duration, including high onsets.

The three primary groups contain 26,556 observations with angles of at least 15°. Of those, 973 were outside the calibration domain. The remaining **25,583 observations** yielded 204,664 complete synthetic descents. The tests require at least 100 matched observations in each group, differences of at most 2 km for each median height, 0.05 for median peak fraction and 20% for median duration.

## Observed and simulated medians

Pairs give observed / modeled values. Each group includes its lower magnitude boundary and excludes its upper boundary. F is the fraction of vertical descent before peak.

| Absolute magnitude | Matched |        Begin km |         Peak km |        End km |             F | Duration ms |
| ------------------ | ------: | --------------: | --------------: | ------------: | ------------: | ----------: |
| −4 to −2           |   5,571 | 110.25 / 111.09 |   94.60 / 95.67 | 89.47 / 90.44 | 0.758 / 0.755 |   520 / 467 |
| −2 to 0            |  16,605 | 108.83 / 109.48 | 100.10 / 100.80 | 95.43 / 95.99 | 0.660 / 0.647 |   340 / 319 |
| 0 to +2            |   3,407 | 109.05 / 109.61 | 103.57 / 104.19 | 99.08 / 99.61 | 0.567 / 0.548 |   280 / 263 |

The [report](flight-validation.json) lists inclusive p10, median and p90 for each metric in the order given by `metrics`. Errors are modeled minus observed medians, divided by the observed median for duration. The tables include separate angle groups beginning at 15°, 30°, 45° and 60°. The spread matters even where the medians pass. For instance, the −4 to −2 group has a central 80% duration interval of 320–900 ms in observations and 282–780 ms in the simulation.

### Where the model is less reliable

The following diagnostics can overlap. Their results did not change the fit.

| Selected observations                              | Matched | Observed / modeled median duration |
| -------------------------------------------------- | ------: | ---------------------------------: |
| Brighter than −4                                   |     335 |                       810 / 707 ms |
| +2 or fainter                                      |      23 |                       280 / 229 ms |
| Elevation below 15°                                |     302 |                     955 / 1,056 ms |
| Measured onset ≥119.99 km                          |     369 |                     1,020 / 597 ms |
| Primary groups with measured onset below 119.99 km |  25,318 |                       360 / 333 ms |

The high-onset subgroup has the largest discrepancy. Selecting on measured onset picks unusually long events. The simulation samples onset independently at the given brightness, speed and angle and also omits light above the entry boundary. The comparison cannot isolate the effect of the boundary alone. The faint sample is too small to validate the assumed +6.5 anchor. The shared mathematical pulse also omits multiple flares and deceleration.

## Full simulation with scatter

The production-form Empirical model uses the same fitted parameters with all scatter enabled. A separate test enumerates 20 seconds of global arrivals from August 13, 2026 at 08:00 UTC, seed 837294. The 21,511 physical crossings produced 21,425 complete descents, 43 grazing pulses and 43 dark crossings. These categories are independent of observer detection.

- Six sampled onsets entered the smooth transition and two would have exceeded the onset ceiling before it. The 2 km minimum span applied 882 times. The peak-fraction limits applied 414 times. These counts include the profiles of dark crossings.
- The 5% kinetic-energy ceiling reduced 118 peaks. Of these, 80 were below 5° and 38 were between 5° and 15°. No steeper flight reached the ceiling. The median reduction among affected flights was 0.542 mag, with the central 80% spanning 0.085–1.722 mag. This compares the guarded intensity with light after grazing attenuation.
- The report separates energy and clipping results by angle and sampled absolute magnitude before attenuation. Only three entries in this short run were nominally brighter than −4. It cannot establish a fireball rate.

## Regional discovery and replay

The conservative path bound uses the [shared stretched-ellipsoid construction](../flight-model.md#geometry-grazing-and-retrieval). For a 60 km minimum and 119.99 km maximum height, the sum of the two tangent lengths is 1,767.89 km. The declared 1,800 km covers both legs of a grazer. The 53 km/s lower speed used for discovery gives a 33,963 ms lookback and eight cached ten-second blocks.

The [discovery test](../../src/simulation/flights/perseidRegion.test.ts) independently scans a 48-second history and a fractional exposure interval from −0.125 through +3,020.75 ms relative to the same August start. Of 55,253 global crossings, 3,478 flights overlapped the interval. After geometric occlusion, the optimized query found exactly the expected records in Chicago (100), at the equator 123° W (4), at 42° S 23° W (1), at the north pole at 10 km elevation (160) and at the south pole (0).

The one southern flight is an outgoing grazer whose entry and peak were both hidden. It entered 11.284 seconds before the start. Tests also cover replay after cache eviction, mass filtering, peak-time assignment and [five seeded examples](../../src/simulation/flights/perseids.test.ts) including a dark crossing.

## Faint-end sensitivity

Run `npm run bench:visibility` to compare three choices for the last anchor using the same original entries, scatter and observer seed. The fixed case holds the preceding anchor's geometry. The adopted case uses a 60% span and F = 0.5. The short alternative uses a literal 40% span with F = 0.5, deliberately below the 5 km target floor for the adopted anchor. All retain the 2 km minimum individual span.

At Chicago at 08:00 UTC, eight seeds (837294–837301) and two minutes per seed gave 441 local entries whose adopted flight peaked at +2 or fainter. These same IDs supply each set of medians. Integrated energy uses the [empirical solution](../../src/simulation/solutions/index.ts) in the 1,210 W convention. Each model also runs a separate regional sighting query, assigning events by its own peak time. Field rates use the full candidate population and the default north-facing reference field with a manual +6.5 stellar limit.

| Geometry    | Duration ms | Peak height km | Optical J | Expected field sightings/h | Of which ≥+2 mag |
| ----------- | ----------: | -------------: | --------: | -------------------------: | ---------------: |
| Fixed       |      200.87 |        104.288 |    0.5211 |                     73.912 |           26.873 |
| Adopted 60% |      140.48 |        105.858 |    0.3519 |                     73.612 |           26.522 |
| Short 40%   |      109.02 |        106.537 |    0.2636 |                     73.473 |           26.356 |

The assumed geometry materially changes pulse duration and energy. The difference between expected field rates was under 0.5 per hour in this 16-minute sample. The [perception model](../sightings.md) has no separate duration penalty. This experiment cannot validate the faint geometry or establish a visual ZHR.

## Playback and search costs

These CPU measurements use Node 26.13.1 on Apple silicon. The [four sites and times](../../src/simulation/showers/perseidBench.ts) use August 13, 2026 UTC. `npm run bench:flights` samples at 60 frames per second of playback with seed 837294. The table reports the first 1× query, mean candidates per frame at 1×, and p95 frame cost in milliseconds after the first frame at each rate. The 1×, 60×, 600× and 3600× runs have 2,400, 360, 120 and 60 frames respectively.

| Location and UTC hour | Cold ms | Candidates |     1× |   60× |  600× |  3600× |
| --------------------- | ------: | ---------: | -----: | ----: | ----: | -----: |
| Chicago 02            |  22.714 |       6.36 |  0.135 | 4.477 | 4.768 | 22.173 |
| Chicago 08            |   4.264 |      10.73 |  0.136 | 1.894 | 2.402 |  4.438 |
| Equator 08            |  16.130 |       1.90 |  0.062 | 3.149 | 3.427 | 17.555 |
| 40° S 08              |  19.388 |       0.00 | <0.001 | 3.769 | 3.868 | 19.476 |

The measurements include light integration and omit GPU drawing and UI. At 3600× three cases exceed a 16.7 ms frame budget even before rendering. Profile the cost of searching the wider low-radiant region before public accelerated playback. Retain the grazing-flight checks when changing discovery bounds.

The separate retrieval test starts nine fresh queries ten seconds apart, requests the same exposure twice, seeks six hours forward and back from each start, then replays the original interval. All repeated queries reused the same objects. After cache eviction every serialized replay matched. Median repeat costs ranged from 0.0004 to 0.0039 ms. Median large-seek costs were 9.59, 19.83, 4.00 and 15.91 ms respectively.

`npm run bench:visibility` measures one-minute reports using the same conditions as the faint comparison. Candidate counts here include events with a positive detection probability anywhere in the sky. Expected reports sum probabilities in the reference field. Each timing sample includes eight cold and eight subsequent queries. The 95th percentile is the largest of the 16 measurements.

| Location and UTC hour | Candidates/min | Expected reports/h | Median ms | p95 ms |
| --------------------- | -------------: | -----------------: | --------: | -----: |
| Chicago 02            |           22.7 |             34.610 |     45.12 |  51.39 |
| Chicago 08            |           67.0 |             73.612 |     19.20 |  20.83 |
| Equator 08            |            0.8 |              0.643 |     32.63 |  36.06 |
| 40° S 08              |              0 |                  0 |     39.14 |  42.74 |

The underlying [GMN data](https://globalmeteornetwork.org/data/) are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Emberwane selected trajectories, calculated summary distributions and compared them with synthetic flights. See the [reproduction commands](flights.md#reproduce).
