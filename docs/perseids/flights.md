# Perseid luminous flights

The original 8B.3 comparison uses a [frozen Empirical definition](../../src/simulation/showers/perseidDefinition.ts). It adds a single pulse of light to a [physical entry](arrivals.md) if the particle reaches its luminous region. The arrival seed, time, mass, direction and velocity stay fixed. The [public Perseid preset](observing.md) keeps this pulse and adds experimental Classical and Thermal comparisons.

[Training report](flight-fit.json) · [Generated parameters](../../src/simulation/flights/perseidCalibration.ts) · [Source manifest](flight-sources.json) · [Independent validation](flight-validation.md)

## Replay the Chicago crossing

Use the definition explicitly in each query. The example starts at 08:00 UTC on August 13, 2026 and uses the level horizon.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { createFlight } from './src/simulation/flights/model'
import { createFlightQuery } from './src/simulation/flights/region'
import { perseidDefinition as per } from './src/simulation/showers/perseidDefinition'
import { empiricalSolution } from './src/simulation/solutions'
import { defaultConditions } from './src/simulation/visibility/environment'
import { createSightings } from './src/simulation/visibility/sightings'
import { createFlightView } from './src/observer/flights'

const seed = 837294
const t = Date.UTC(2026, 7, 13, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entries = createArrivals(seed, per).between(t, t + 60_000, entryRegion(site, 150))
const first = entries[0]!
const flight = createFlight(first, per)!
const peak = empiricalSolution(first, per)!.sample(flight.peakMs)
const overlapping = createFlightQuery(site, seed, per)(flight.onsetMs, flight.endMs)
const exposure = createFlightView(site, seed, per).sample(flight.peakMs, 0.022, false)
const reports = createSightings(site, seed, undefined, per)(t, t + 60_000, defaultConditions)
```

The first entry, `PER.1.v1.837294.stream.2ydbk0.-41.0.0`, crosses the 120 km shell at 08:00:02.184 UTC. Its pulse begins 288.588 ms later at 106.588 km. Maximum light occurs 327.061 ms after entry at 104.801 km and absolute magnitude +5.501. The pulse ends 464.139 ms after entry at 98.438 km. Replay the same timestamps in any order.

The local minute contains 21 entries. All reach onset and 18 reach absolute magnitude +6.5 or brighter. `createFlight` and `empiricalSolution` can both return `null` for a dark crossing. The wider regional query returns candidates overlapping a closed exposure interval. Sightings cover a half-open interval of intrinsic peak times. Range, extinction, obstructions and the [observer model](../sightings.md) determine detection separately.

## Source observations

[Global Meteor Network](https://globalmeteornetwork.org/data/) supplied the monthly optical trajectories under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Emberwane filtered them, adjusted geometry for the entry boundary, estimated seasonal parameters and combined the results. See the [field definitions](https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf) and [network methodology](https://doi.org/10.1093/mnras/stab2008). Source dates, file names and SHA-256 digests are in the manifest.

| August | Accepted | Used for anchors | Begin ≥120 km | Peak ≥119.99 km |
| ------ | -------: | ---------------: | ------------: | --------------: |
| 2022   |   12,910 |           12,807 |           245 |               0 |
| 2023   |   19,502 |           19,169 |           431 |               1 |
| 2024   |   31,378 |           31,017 |           816 |               0 |
| Total  |   63,790 |           62,993 |         1,492 |               1 |

The [trajectory cuts](trajectories.md#selection-and-limitations) require the PER assignment, both endpoints in view, convergence ≥15°, physically ordered heights, positive mass, duration and speeds, and a valid elevation. The fitting subset also requires −6 ≤ M < +2, entry elevation ≥15° and a peak below the onset ceiling. The report retains the raw annual and combined distributions, including the sparse and extreme groups.

### Handling the upper boundary

The 120 km arrival shell preserves all 8B.2 IDs. The 119.99 km maximum onset keeps the light curve strictly after entry. In the training archives, 402 of 1,218 events brighter than −4 start at or above 120 km. Early light outside the shell is lost.

For measured beginning B, peak P and end E in km, set B* = min(B, 119.99) and recompute F* = (B* − P) / (B* − E). This retains P and E for the representable portion. Across 1,494 affected records with a representable peak, the median omitted vertical extent is 3.294 km and median change in F is −0.0176. The count differs from the ≥120 km count because the ceiling is 10 m lower and one observed peak is outside it. Keep observed durations intact for comparison.

At runtime the uppermost kilometer has a smooth transition. Above 118.99 km, an unbounded onset x becomes 119.99 − exp(118.99 − x) in km. Value and slope agree at the join. The minimum onset is 90 km. The end is at least 60 km above Earth and at least 2 km below onset. The sampled peak fraction stays between 0.10 and 0.93.

## Fitting the pulse

1. Calculate slant S = ln(sin 50° / sin(max(angle, 15°))). For each year, subtract the within-bin means of S, B*, E and F* in quarter-magnitude intervals from −4 to below +2. Regress the three centered geometric measurements on centered S. Remove the corresponding slant shifts before calculating medians. The fitted mean slopes are +4.1351 km, +5.11797 km and −0.03041. The actual trajectory retains its original angle.
2. Estimate a median anchor in [−6, −4) and in every one-magnitude interval from −4 to below +2. Average the annual estimates with equal weights. Interpolate between the resulting median magnitudes. Each anchor contains beginning and end heights, peak fraction and end scatter.
3. Within each brightness group, estimate onset, terminal and F scatter from the central 80% of quarter-magnitude residuals divided by 2.5631. Use the Pearson correlation of onset and terminal residuals. Interpolate all three additional quantities with the same weight as the heights. Independent keyed draws preserve the [shared pulse model](../flight-model.md).
4. Continue the two brightest anchors linearly to −6 and hold the geometry there for brighter events. The faintest fitted point is +1.23833. Only 71 accepted records reach +2 or fainter and none reach +4. At +6.5 retain the last fitted onset and scatter, reduce the typical vertical interval to 60% with a 5 km target floor (5.705 km here), and approach F = 0.5. Hold those parameters beyond +6.5. The [sensitivity comparison](flight-validation.md#faint-end-sensitivity) measures the effect of these assumptions.

### Why scatter varies with brightness

In each of three trials we estimated scatter from two seasons and compared it with the remaining season. Both variants use the terminal scatter for the appropriate magnitude. The mean absolute errors below average the six primary one-magnitude bins over three omitted seasons.

| Predicted statistic       | Pooled | By magnitude |
| ------------------------- | -----: | -----------: |
| Onset scatter, km         |  0.783 |        0.148 |
| Peak-fraction scatter     | 0.0172 |       0.0064 |
| Onset–end correlation     |  0.230 |        0.036 |
| Vertical span scatter, km |  0.953 |        0.182 |

All four errors declined in each omitted season. The span estimate uses the two variances and covariance before truncation. The correlation changes from −0.348 at M = −3.36 to +0.265 at M = +1.24. The optional table captures this trend. Definitions without it retain their pooled values.

### Brightness and energy

The [Vida et al. limiting-mass conversion, equation 49](https://arxiv.org/pdf/2206.11365#page=9), supplies a proxy for absolute peak magnitude at 100 km. Use M = 11.59 − 8.75 log₁₀(v) − 2.25 log₁₀(m) with air-relative speed in km/s and mass in grams. Fit the residual width using the central 80% divided by 2.7081 for a triangular distribution. The fitted scatter is 0.30583 mag. The existing population correction uses mass index 1.8. We apply no global offset from the archive's light-derived masses.

The existing constant-speed WGS 84 intersection geometry determines duration. Independently seeded smooth rise and fall shapes approximate a single peak. A 1,210 W zero point and 5% kinetic-energy ceiling limit unusually long bright pulses. These assumptions omit deceleration, individual flares and fragmentation. The model's supported input envelope is 0.022 mg–1 kg and 55.35–62.17 km/s geocentric. Accuracy varies within it. The reference material, intact structure and CI composition are inactive defaults. Empirical emission is neutral.

## Reproduce

The routine offline command is `npm run check:perseids`. It reconstructs the calibration from the archived annual summaries, verifies generated bytes and exercises the solver without monthly downloads. To regenerate independently, place the original files listed in the [manifest](flight-sources.json) in a local directory, preserving the filenames. The training and verification steps use separate seasons.

```sh
python3 -B tools/perseids/flights.py --archive-dir /path/to/archives --verify
npm run validate:perseids -- /path/to/archives
```

The first command reads August 2022–2024. Omit `--verify` to deliberately rebuild the fit and TypeScript calibration. The second reads August 2025 and compares the results with the archived report. Only `npm run validate:perseids -- --write /path/to/archives` replaces that report. A changed calibration must receive a new version and a new validation protocol before evaluation. The raw archives stay outside the repository and production app.
