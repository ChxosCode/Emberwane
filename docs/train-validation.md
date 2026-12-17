# Checking the Geminid train experiment

Run `npm run bench:trains` offline. The [benchmark](../src/simulation/trains/trains.bench.ts) asks how much vapor a modeled flight releases where a train was observed. A second comparison fixes the altitude interval for meteors with and without detected trains. A third holds the Chicago arrivals fixed to isolate fragmentation, composition, transport and numerical resolution.

**The main limitation is detection.** The observations constrain where and how long the camera saw emission. The model estimates vapor, then applies an experimental light response. An altitude overlap alone cannot establish a train's brightness, lifetime or probability of being seen.

## What the camera measured

[Cordonnier et al. (2024), sections 2 and 3.5, Table 3](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2024JA032643) describe the WiPT2 camera in New Mexico and matches to Global Meteor Network (GMN) trajectories. WiPT2 is sensitive into the near infrared and operated with the Moon down and Sun at least 15° below the horizon. All 238 catalogued Geminids ended below 93.5 km. Of these, 41 had a persistent train lasting at least one minute, six had shorter trains and 191 had no detected train. The 17.2% fraction applies to this survey selection. The simulator does not draw an independent 17.2% chance per arrival.

| Recorded minutes  | 1–2 | 2–5 | 5–10 | 10–15 | Over 15 |
| ----------------- | --: | --: | ---: | ----: | ------: |
| Persistent trains |  11 |  20 |    7 |     3 |       0 |
| Of which obscured |   0 |   1 |    0 |     1 |       0 |

Each count includes its obscured cases. For those cases the final recorded bin supplies only a lower bound on duration. An unobscured observation still gives an interval. No bin midpoint is treated as a measured lifetime. The median peak absolute magnitude and median flight-averaged speed were −1.09 and 34.84 km/s for the 41 parents, −0.59 and 34.80 km/s for the 191 non-detections.

### Six trains with heights

The [fixtures](../src/simulation/trains/fixtures.ts) include every persistent Geminid with a matched train altitude in the archive. The following table uses the suffix of the GMN trajectory ID. Each layer spans the published train endpoints. The vapor columns give model results at those bounds for the same initial photometric mass and two [breakup histories](fragmentation.md).

| GMN ID | Recorded minutes | Layer (km)  | Intact (mg) | Erosion (mg) |
| ------ | ---------------- | ----------- | ----------: | -----------: |
| ANhkC  | 5–10             | 85.93–98.14 |        2.68 |       142.44 |
| 21SyU  | 5–10             | 86.00–96.06 |        7.63 |        78.67 |
| ZhD17  | 2–5              | 84.62–92.35 |       18.91 |       103.34 |
| G2gEm  | 2–5              | 80.94–88.01 |       92.89 |        95.81 |
| BEkyy  | ≥10, obscured    | 86.01–94.78 |       38.50 |     1,247.28 |
| OpIow  | 5–10             | 85.21–94.50 |        1.61 |     1,106.97 |

BEkyy's meteor peaked at 68.96 km, well below its train. Moving both train edges inward or outward by their reported errors changes intact vapor from 38.50 mg to 9.39 or 100.70 mg. The corresponding inner interval for G2gEm collapses to zero. These are sensitivity bounds with simultaneous shifts. They carry no assumed error distribution or confidence level.

### Controls and peak residuals

In chronological order each parent gets the closest unused non-detection by Euclidean distance in initial speed (unit 1 km/s), radiant elevation (10°) and natural log mass (unit log ratio). This is a small, selected comparison. For example, the nearest available control for OpIow is only 609 mg against 2,540 mg. Weather, camera geometry, altitude and atmospheric composition can differ.

The first column of fractions below uses the six different measured intervals. The next two columns use the **same 85–95 km band** for every trajectory because the controls have no measured train. Values are medians of individual percentages of initial mass vaporized. The last two columns give median absolute errors in the parent meteor's height at peak and peak absolute magnitude.

| Thermal history | Measured interval | Parents, fixed | Controls, fixed | Peak height error (km) | Peak error (mag) |
| --------------- | ----------------: | -------------: | --------------: | ---------------------: | ---------------: |
| Intact          |             2.96% |          6.25% |           8.53% |                   9.82 |             0.17 |
| Pressure split  |             2.96% |          7.48% |          10.13% |                   7.87 |             0.46 |
| Sudden dust     |            34.13% |         39.60% |          41.29% |                   6.44 |             2.44 |
| Erosion         |            44.93% |         49.97% |          51.46% |                   3.88 |             0.79 |
| Combined        |            29.25% |         43.29% |          45.37% |                   4.14 |             1.06 |

The controls produce comparable or larger median vapor fractions in this band. Erosion reduces the median peak height error while increasing peak magnitude error against intact. These results give no reliable detection threshold or unique breakup history. A non-detection can occur in the presence of vapor.

## Reproducing the comparison

The [importer](import-trains.py) uses the [Cordonnier, Obenberger, Holmes & Taylor (2023a) tables](https://lda10g.alliance.unm.edu/~pasi/PTs/PT_tables/) from the LWA Data Archive and their [column descriptions](https://lda10g.alliance.unm.edu/~pasi/PTs/PT_tables/table_documentation.txt). Meteor data are from the [Global Meteor Network](https://globalmeteornetwork.org/data/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [Vida et al. (2021)](https://arxiv.org/abs/2107.12335) and the [GMN field definitions](https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf). The subset changes field names, converts kg to mg, pairs trajectories and adds survey summaries.

- Optional regeneration from the project root uses `python3 docs/import-trains.py` with the standard library. To work from local copies, append a directory containing `PT_meteors.csv`, `nonPT_meteors.csv`, `PT_altitudes.csv` and `meteor_shower_data.csv`. The script verifies SHA-256 hashes, GEM counts and duration bins. It joins train heights by `Event_id` and cross-checks the trajectory, duration bin and obscuration flag. Neither benchmark nor app downloads data. No image cubes are included.
- The importer checks `Beginning_UTC` against both Unix seconds and Julian date to within 1 ms across all 238 Geminids. The [study](../src/simulation/trains/study.ts) rechecks Julian dates for all 12 fixtures. It extends the WGS84 chord from beginning to end backward at ground-fixed `Vinit` to the 120 km entry shell, rounding only the shell epoch to integer UTC milliseconds. This ignores deceleration before first light and curvature of the trajectory. The meteor ID and WiPT2 frame label do not set the entry time.
- Each run starts with GMN's photometric mass and the same reference Thermal settings and [CI composition](composition-validation.md). GMN mass estimates and the simulated light curve both use 0.7% luminous efficiency. Peak magnitude is therefore a partially dependent comparison. No meteor-specific parameter fit was made.

[WiPT2 frame documentation](https://lda10g.alliance.unm.edu/~pasi/PTs/PT_images/data_documentation.txt) places each timestamp at readout completion. A five-second exposure spans approximately 6.5 to 1.5 seconds before that timestamp. The benchmark averages 100 midpoint samples over a synthetic exposure beginning at flight end. A two-second exponential afterglow has a mean of 0.36717 times its initial value, versus 0.36716 numerically. This checks timing only. Relating a simulated frame to a detection would also require instrument response, background, image motion, optical blur and a detection criterion.

## Chicago controls

The [composition study](composition-validation.md) uses the 110.734 mg arrival on December 14, 2026 at 08:01:26.533 UTC, seed 837294. We also take the 18,997.551 mg arrival at 08:06:06.654 UTC. These are synthetic entries. The following values are total vapor in mg released between 85 and 95 km, before any optical weighting.

| History                | Smaller entry | Larger entry |
| ---------------------- | ------------: | -----------: |
| Intact                 |        14.307 |       <0.001 |
| Timed split at +1.15 s |        14.307 |       <0.001 |
| Pressure split         |        14.471 |       <0.001 |
| Sudden dust            |        49.224 |     6,332.51 |
| Erosion                |        59.787 |     2,755.19 |
| Combined               |        53.119 |     1,107.68 |

For the smaller intact flight, setting only the sodium release preference to 0.5, 1 or 4 puts 37.46, 72.22 or 235.38 µg of Na in this band. Total vapor stays at 14.307 mg. The train response weights the whole altitude profile smoothly. The fixed band is a diagnostic cut only.

At 60 s after the smaller erosion flight ends, default shear gives about 1.12 km mean drift and 86.5 m RMS width σ. A uniform 30 m/s eastward wind gives 1.81 km drift. The earliest deposits are already older than 60 s. The benchmark bounds drift and diffusion using the youngest and oldest possible deposit ages and checks that still air gives zero drift. It samples in reverse and forward time with intervening changes of wind and requires identical replay.

## Numerical checks

The reference calculation bisects each descending branch at both layer edges and differences the [solid inventories](composition-physics.md). It counts transferred material only upon evaporation. This avoids using the train packet grid to check itself. Across the archive runs, the largest default grid error was 0.0072% of entry mass. The benchmark also checks that all element totals match the vaporized inventory and that dissipated energy agrees with integrated optical energy divided by the fixed efficiency.

For the smaller Chicago entry, each row reports maxima over the six histories at 0, 10, 60, 300 and 900 s after flight end. Layer mass uses the independent bisection reference. Received flux and centroid use a finer 25 m grid, default shear and extinction 0.2 mag per airmass. Packet spacing is a target before any coarsening for long or highly branched flights.

| Target spacing | Band error (mg) | Flux difference | Centroid separation |
| -------------- | --------------: | --------------: | ------------------: |
| 200 m          |         0.01827 |        0.01158% |              27.00″ |
| 100 m          |         0.00521 |        0.00282% |               6.57″ |
| 50 m           |         0.00105 |        0.00096% |               1.32″ |

One Node 26.13.1 run on Apple silicon used 466–985 packets (70,832–149,720 bytes of typed data) at 100 m. Median compilation took 0.34–0.76 ms and median sampling at 60 s took 0.26–0.63 ms across histories. Three warmups preceded 15 compiles and 40 samples per history. These figures exclude the flight solve, composition preparation, JavaScript object overhead, rendering and GPU cost. They describe a single selected event.
