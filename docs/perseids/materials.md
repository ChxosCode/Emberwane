# Perseid material comparisons

**Lower density moves the Thermal peak earlier and higher, while the model still spreads light over a much longer interval than Empirical.** The 365 kg/m³ case is an offline sensitivity test. The shared numerical reference remains 2,000 kg/m³. The survey leaves [PER v1 arrivals](arrivals.md) and [the frozen empirical fit](flights.md) unchanged.

[Full measurements](physical-results.json) · [GMN comparison inputs](physical-observations.json) · [Study code](../../tools/perseids/physical.ts)

## Same particles, different flight models

For each seed from 1 through 100, take one minute of crossings from 08:00 UTC on August 13, 2026 within 150 km of the upper shell above Chicago. Evaluate every entry under all four assumptions, including particles fainter than +6.5. The numerical bodies are intact spheres. Use the [GMN photometric convention](../photometry.md#calibration-conventions) of 0.7% of kinetic energy loss and 1,210 W at absolute magnitude zero. Only the bulk density changes between the Thermal cases.

| Median over 2,804 entries             | Empirical | Classical | Thermal | Thermal 365 |
| ------------------------------------- | --------: | --------: | ------: | ----------: |
| Peak absolute magnitude               |     +5.69 |     +6.81 |   +6.51 |       +6.45 |
| Peak height, km                       |    105.70 |     93.65 |  100.27 |      106.20 |
| Peak time after entry, ms             |     302.9 |     564.4 |   420.9 |       294.2 |
| Full width at half maximum, ms        |      51.7 |     255.3 |   227.3 |       216.7 |
| Recorded time at +6.5 or brighter, ms |      47.9 |         0 |       0 |        53.1 |
| Optical energy, J                     |     0.328 |     0.650 |   0.650 |       0.650 |
| Speed at peak, km/s                   |     59.88 |     58.09 |   59.35 |       59.33 |
| Along-track lag at peak, m            |         0 |     193.3 |    53.6 |        49.5 |
| Deceleration at peak, km/s²           |         0 |     17.45 |    5.38 |        5.79 |
| Final modeled speed, km/s             |     59.88 |     37.36 |   54.96 |       54.76 |

The absolute threshold applies at 100 km. Total time above it sums all recorded intervals. A particle that never reaches the threshold contributes zero. A clipped interval supplies a lower bound. Missing peaks and unavailable half-power widths are omitted separately for each metric. Empirical speed remains constant through extinction. For numerical motion, interpolate speed and distance at peak between compact solver knots. Lag measures the difference from continuing at the initial air-relative speed. Estimate deceleration over the bracketing step. The final numerical speed belongs to the solver cutoff.

Classical hit the mass floor 2,798 times and the speed floor six times. Both Thermal cases hit the mass floor for every entry. All Empirical particles reached onset. No integrations were incomplete. A time or step limit fails the study. All 2,804 half-power widths were available per model. Seventeen Classical +6.5 intervals were clipped at a trace boundary.

| Entries reaching +6.5    | Empirical | Classical | Thermal | Thermal 365 |
| ------------------------ | --------: | --------: | ------: | ----------: |
| Below 0.2 mg, n = 2,330  |     2,026 |       605 |     912 |         982 |
| At least 0.2 mg, n = 474 |       474 |       474 |     474 |         474 |
| Total                    |     2,500 |     1,079 |   1,386 |       1,456 |

All numerical threshold crossings in this sample also crossed the threshold under Empirical. These are intrinsic counts. The local shell sample and the optical threshold do not measure a human observer's sightings.

The [results](physical-results.json) also give **paired differences**, subtracting Empirical for each entry before taking quantiles. The median paired Thermal 365 peak shift is −0.018 km and +1.18 ms. Its median paired half-power width increases by 165.45 ms and its peak is 0.70 mag fainter. These medians can differ from subtracting the two columns above. The large number of small particles gives the assumed [faint-end behavior](flight-validation.md#faint-end-sensitivity) considerable influence.

## What changes the light curve?

The sensitivity grid uses three incident masses (0.022, 1 and 100 mg), a 50° descent and 60 km/s air-relative speed. A straight equatorial chord starts at 120 km. For the 1 mg case the density sweep gives the following results.

| Bulk density, kg/m³ | Classical peak km | Thermal peak km | Thermal peak ms | Thermal magnitude | Thermal half-power width ms |
| ------------------: | ----------------: | --------------: | --------------: | ----------------: | --------------------------: |
|                 200 |             96.80 |          103.35 |             363 |             +3.30 |                       228.7 |
|                 230 |             96.29 |          102.86 |             374 |             +3.31 |                       230.1 |
|                 365 |             94.61 |          101.23 |             410 |             +3.32 |                       233.3 |
|                 600 |             92.82 |           99.37 |             450 |             +3.32 |                       234.3 |
|                 900 |             91.34 |           97.94 |             481 |             +3.32 |                       233.8 |
|               2,000 |             88.37 |           95.11 |             543 |             +3.31 |                       233.2 |

At equal mass a sphere at 365 kg/m³ presents about 3.11 times the projected area of the reference. At a given air density and speed this increases drag and heat input. With fixed luminous efficiency, bodies that lose nearly all their kinetic energy emit nearly the same integrated optical energy. For 1 mg and 60 km/s that is about 12.6 J. The height and concentration of that emission can still vary.

Each remaining experiment starts from the 2,000 kg/m³ reference. Values below describe the 1 mg example.

- **Heat transfer.** Coefficients 0.3 and 0.7 put Thermal peaks at 92.40 and 96.92 km. The default is 0.5.
- **Heat of ablation.** Changing 6 MJ/kg to 4 or 8 MJ/kg gives Thermal peaks at 96.97 and 93.75 km. The evaporation law couples this change to vapor pressure.
- **Classical ablation.** Coefficients 0.005 and 0.020 s²/km² bracket the 0.010 reference and give peaks at 85.19 and 91.99 km.
- **Luminous efficiency.** Fixed 0.35% and 1.4% yield +4.07 and +2.56 at the same 95.11 km. Half-power width remains 233 ms in both cases. The alternative [CAMO photometry](../photometry.md#calibration-conventions) changes both the efficiency law and the passband. Every mass case leaves its validity range during the flight. The report carries an explicit extrapolation flag.
- **Internal heating.** A surface zone containing 10% of the mass yields 220 ms at half power, compared with 233 ms under uniform heating.
- **Erosion.** The [prescribed erosion settings](../../src/simulation/fragmentation/settings.ts) with 3,000 kg/m³ grains release 0.319 mg and produce +2.82 at 97.85 km with a 97.5 ms half-power width. The result depends on release timing, grain sizes and discretization. This single controlled scenario does not establish a natural breakup frequency.

## Comparing with measurements

### GMN brightness and elevation groups

The [source manifest](flight-sources.json) identifies the four monthly optical archives. [Global Meteor Network](https://globalmeteornetwork.org/data/) supplies them under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Emberwane filtered and grouped these records using the existing trajectory cuts. The [reducer](../../tools/perseids/physical.py) selects absolute peak magnitudes from −4 through below +2, elevations ≥15°, geocentric speeds 55.35–62.17 km/s and peak heights below 119.99 km. It divides each season into two-magnitude bins crossed with elevations of 15–30°, 30–45°, 45–60° and 60–90°. Shared edges belong to the higher bin.

Use the median initial speed and elevation in each group for a synthetic chord. Infer a comparison mass from the group's median magnitude using the [8B.3 proxy](flights.md#brightness-and-energy). The camera's peak height and duration never enter the solve. The table gives the unweighted median of the 12 modeled minus observed peak-height differences per year. Negative values mean the numerical body travels deeper.

| August | Records represented | Classical km | Thermal km | Thermal 365 km |
| ------ | ------------------: | -----------: | ---------: | -------------: |
| 2022   |              12,185 |       −18.39 |     −11.63 |          −5.50 |
| 2023   |              18,227 |       −19.01 |     −12.18 |          −5.98 |
| 2024   |              29,325 |       −19.47 |     −12.74 |          −6.62 |
| 2025   |              25,583 |       −18.27 |     −11.50 |          −5.30 |

This comparison gives a different result from the small-particle Chicago population. The cameras preferentially sample brighter meteors. The solver inputs represent groups of selected measurements, and the mass is conditional on brightness. The 2025 return already informed the empirical validation. Use these numbers to diagnose differences in atmospheric penetration only. They cannot establish the correct luminous efficiency or validate recorded duration against a fixed +6.5 interval.

### Published CAMO cases

[Buccongello et al., tables 5 and 13](https://arxiv.org/html/2312.00897v2) report a mean fitted Perseid bulk density of 365 ± 134 kg/m³ for five cases. Their fitted densities span 207–900 kg/m³ and masses span 2.4–7.5 mg. The [comparison](../../tools/perseids/physicalComparisons.ts) uses each fitted mass, speed and complementary zenith angle as incident conditions at our 120 km boundary. The Thermal peaks span 90.83–92.48 km at the reference density and 96.91–98.53 km at 365 kg/m³. These are predictions under intact flight assumptions. Their erosion-based fitted inputs are not direct material measurements.

[Vovk, Vida and Brown, section 3.1 and tables 6–7](https://arxiv.org/html/2506.21701v1) give mean densities of 227 and 347 kg/m³ from two simultaneous EMCCD and CAMO observations. The first event overlaps the earlier sample. Its inferred density depends strongly on the assumed erosion rate. The second shows a mismatch in early lag even when brightness is closely reproduced. The published fitted summaries used here supply no independent frame-by-frame residual test. Density, erosion, ablation and optical efficiency remain coupled uncertainties.

## Reproduce

From the project root, run the TypeScript benchmark with the checked-in summaries. No archive download is required.

```sh
npm run bench:perseids:materials
npm run bench:perseids:materials -- --verify
```

The default prints population medians and GMN comparisons. Verification recomputes the [complete study](physical-results.json) rounded to seven significant digits. Each population metric contains the available count, p10, median and p90, or just zero when unavailable. The comparison model order in the GMN and CAMO arrays is Classical, Thermal, Thermal 365.

To check the source reduction, place all four pinned August archives in one directory and run `python3 -B tools/perseids/physical.py --archive-dir /path/to/archives --verify`. Omit `--verify` to regenerate [the group summaries](physical-observations.json). Use `npm run bench:perseids:materials -- --write` only to deliberately regenerate the numerical results. Neither command changes the calibration or public material profiles.
