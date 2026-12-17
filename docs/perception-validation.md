# Checking the fixed-gaze observer

Run `npm run bench:perception` offline. The [benchmark](../src/simulation/perception/perception.bench.ts) exercises exposure, recovery, glare, catalog thresholds and their computational costs. The Chicago cases are simulated. The numerical comparisons test the calculation. They cannot determine how long a particular person will take to recover.

## Inputs

The [Chicago flights](../src/simulation/illumination/examples.ts) use December 14, 2026, 41.8781° N, 87.6298° W, elevation 180 m, seed 837294 and the 3D reference material. The default extinction is 0.20 mag per air mass. The moonless zenith is set to 21.7 V mag/arcsec². The reference and the 1 kg trial share the entry at 08:01:26.533 UTC. The trial changes the initial mass to 1 kg as an extrapolation test. The 18.998 g entry at 08:06:06.654 UTC supplies the bright, sudden dust and combined examples.

The benchmark uses an open horizon with Earth occultation. The viewer also checks the landscape mask. A star near a tree or a setting fireball can therefore give different readings in the app. All measurements use a fixed local gaze. Facing the meteor means selecting its whole-event direction at intrinsic peak and holding that direction for the entire history. Facing away adds 180° of azimuth while preserving elevation. In the 1 kg trial this gives 112.44° of true angular separation at peak.

## Exposure and sensitivity

The following table uses the [default settings](../src/simulation/perception/types.ts), starting fully adapted. Exposure is the integral of the extra illuminance incident on a gaze-facing plane in µlx·s. It includes direct and scattered light. The two sensitivity columns give the maximum deficit during the flight and the residual deficit at its end, in magnitudes. Neither includes the instantaneous loss of contrast.

| Flight      | Facing | Exposure (µlx·s) | Maximum loss | Loss at end |
| ----------- | ------ | ---------------: | -----------: | ----------: |
| 110.734 mg  | Toward |            0.670 |     0.000090 |    0.000086 |
| 110.734 mg  | Away   |           0.0263 |     0.000004 |    0.000003 |
| 18.998 g    | Toward |           124.58 |       0.0170 |      0.0162 |
| 18.998 g    | Away   |            4.195 |      0.00057 |     0.00054 |
| 1 kg trial  | Toward |            7,013 |        0.860 |       0.801 |
| 1 kg trial  | Away   |           221.77 |       0.0302 |      0.0281 |
| Sudden dust | Toward |           115.34 |       0.0134 |      0.0127 |
| Combined    | Toward |           117.85 |       0.0148 |      0.0138 |

At the 1 kg intrinsic peak the deficit is 0.554 mag. The maximum comes later. The residual falls to 0.05 mag about 17.07 s after flight end. Facing away, the deficit never reaches 0.05 mag. A dash in the benchmark means there was no excursion above that criterion. The settings are illustrative. The 0.05 mag criterion is a reporting convention.

An independent time integration takes 4 ms midpoints and sums the individual direct beams and [positive-cosine quadrature of the full sky grid](surface-validation.md) at each instant. Across the three intact flights and both orientations, the largest relative error in total exposure was 0.812%. The difference for the peak-facing 1 kg trial was 0.057%. This comparison shares the source photometry and scattering model. It tests temporal sampling, interpolation and hemisphere integration. The benchmark requires both total and diffuse exposure errors below 5% for these cases.

## Controls

- Setting optical efficiency to zero leaves exposure and induced loss at zero. A fully masked beam leaves the 1 kg trial's scattered contribution of about 1,095 µlx·s. This mask is an artificial obstruction control. The model has no geometry for shadows cast into high air.
- Starting with a 2 mag deficit changes the observer's sensitivity history and leaves incident exposure unchanged. Setting the response strength to zero with no initial deficit isolates instantaneous contrast.
- Gaze offsets 5°, 15° and 30° above the trial's peak direction give approximate equivalent veiling luminances of 0.00626, 0.000674 and 0 cd/m² at peak. The zero at 30° is the chosen cut-off. The 1° core clamp also limits the on-axis result. Disabling glare leaves the exposure and delayed deficit unchanged.
- Repeated, out-of-order UTC reads must give identical states. The benchmark changes the display mode and multiplies the field's diagnostic gain by 10,000 while requiring identical catalog margins and counts.

## Reading the catalog comparison

The [stellar study](../src/simulation/perception/catalog.ts) uses the [8,870 HYG entries](catalog.md) through V = +6.5. Only catalog stars above the horizon, unobstructed by terrain or enabled solar and lunar disks, and within 52.5° of gaze are eligible for counts. The synthetic test star and decorative points contribute nothing. The camera and lens have no role in membership. A catalog target outside the cone still has a directional reading when unobstructed.

At each whole-second sky snapshot the study projects the stars and caches each local threshold. It subtracts the differential extinction k(X − 1) once. Each instantaneous measurement then samples the unamplified sky flash at that star and adds any modeled glare in that direction. All stars share the same residual deficit for this observer. Margin equals the resulting local catalog limit minus the star's V magnitude. Nonnegative margins count as above threshold. The renderer can give faint stars a smooth transition around zero. These threshold counts are separate from the seeded [meteor sighting report](sightings.md).

| 1 kg trial, facing peak | Baseline | After instant contrast | After sensitivity loss | HIP 112519 margin | HIP 760 margin | HIP 104756 margin |
| ----------------------- | -------: | ---------------------: | ---------------------: | ----------------: | -------------: | ----------------: |
| Before entry            |      929 |                    929 |                    929 |            +1.463 |         +0.226 |            +0.064 |
| Intrinsic peak          |      929 |                    492 |                    262 |            −0.425 |         −1.777 |            −1.766 |
| End + 1 ms              |      929 |                    929 |                    378 |            +0.663 |         −0.574 |            −0.736 |
| End + 1 s               |      929 |                    929 |                    611 |            +1.080 |         −0.157 |            −0.319 |
| End + 5 s               |      929 |                    929 |                    815 |            +1.347 |         +0.110 |            −0.052 |
| End + 15 s              |      929 |                    929 |                    867 |            +1.406 |         +0.169 |            +0.007 |
| End + 60 s              |      929 |                    929 |                    926 |            +1.460 |         +0.223 |            +0.061 |
| End + 300 s             |      936 |                    936 |                    936 |            +1.462 |         +0.224 |            +0.063 |

A separate check starts 1 ms after flight end and samples at 10 ms intervals. HIP 112519 is already above threshold on the first query. HIP 760 first clears the limit at about +1.98 s and HIP 104756 at about +13.32 s. Those times depend on both the star and the assumed response. The changing baseline after five minutes comes from the rotating sky. Catalog counts cannot establish the number of stars a person actually notices.

## Computational cost

One Apple M5 run under Node 26.13.1 gave these median timings after five warmups. Recompilation reused the cached atmospheric response along the trajectory. The post-flight reads use analytic decay.

| Operation                                      | Queries | Median (ms) |
| ---------------------------------------------- | ------: | ----------: |
| 1 kg history compilation                       |      30 |        1.69 |
| Combined breakup history compilation           |      20 |        4.09 |
| Out-of-order in-flight query                   |   1,000 |      0.0020 |
| Post-flight query                              |   1,000 |     0.00046 |
| New sky and catalog projection                 |      40 |        0.86 |
| Catalog with previously calculated peak field  |     150 |        0.26 |
| Catalog with cached directions during recovery |     150 |       0.026 |

These CPU figures exclude trajectory solving, initial sky-path preparation, rendering and UI work. The catalog timings exclude creation of the 4E atmospheric flash texture. Run the benchmark on the target machine for current measurements. Run `npm test -- src/simulation/perception` for the numerical and catalog tests.

## Interactive checks

Run `npm run test:e2e -- e2e/perception.spec.ts --workers=1` for the Chicago observer flows in Chromium. The tests center HIP 760, hide its annotation and compare a 12 × 12 pixel sample of the star in Adaptation and Reference on both rendering paths. Seeking across the entire stimulus and back to +1 s must reproduce identical pixels. Other checks cover camera independence, copying and switching observer slots, changing glare and starting state, invalid catalog IDs, synthetic test magnitude, time stepping and looping, 120× playback, and returning to the parked observation. The touch flow checks the star margin, conditions and the timeline down to 320 × 568.

On an Apple M5, a production preview in headless Chromium with ANGLE Metal ran the Chicago 1 kg trial in Adaptation mode. Each 18-second run looped the Flash window at 1× with the loss plot and inspector visible. The 1280 × 800 CSS viewport used first 1280 × 800 and then 2560 × 1600 drawing pixels. Both runs averaged approximately 60 animation callbacks per second. The 95th percentile intervals were 16.8 and 16.7 ms with no sky preparation notices. These are callback intervals for this one selected flight. See [isolated rendering measurements](perception-rendering.md) for GPU timings.

## Gold A.4 — Expensive observer updates

The Recovery edits section of `npm run bench:perception` times the Chicago Geminid, seed 837294, with a peak exposure field and 60-second chart. The slow trial uses 20 km/s, continuous erosion starting at zero, 100 kg/MJ, eight release batches and 16 mass bins. It retains 27.51 MiB of diagnostic knots. The table gives raw median CPU time in milliseconds on Node 26.13.1 and Apple silicon with the browser regression suite stopped. History and chart timings cover nine samples each, and catalog timings cover 30.

| Trial           | Tracks | History after gaze edit | Catalog | Loss chart | Star margin |
| --------------- | -----: | ----------------------: | ------: | ---------: | ----------: |
| Intact          |      1 |                    1.17 |    0.25 |       0.48 |        1.62 |
| Default erosion |     13 |                    2.80 |    0.43 |       0.33 |        2.26 |
| Slow entry      |    137 |                  170.01 |    2.93 |       0.80 |       56.12 |

The [study controller](../src/observer/useRecoveryHistory.ts) uses the same integration order for a continuous calculation and a calculation split over tasks. It targets eight milliseconds per task and merges repeated slider adjustments during expensive trials. Total CPU time includes work across all those turns. Browser input latency and GPU rendering require separate measurements. The [browser regression](../e2e/recovery-updates.spec.ts) checks the held cursor, previous readings, resumed playback and saved gaze.
