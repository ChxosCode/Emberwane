# Checking atmospheric illumination

Run `npm run bench:illumination` offline. The [benchmark](../src/simulation/illumination/illumination.bench.ts) replays two existing Chicago arrivals and controlled variants. It asserts exact grid replay, independent terrain masking, null output for a dark interval or zero extinction, and bounds on the numerical errors below. These are synthetic numerical comparisons. They cannot establish the accuracy of the assumed visual passband, scattering profile or display response against a measured fireball.

## Chicago at peak

Use the [Chicago procedure](illumination.md) with seed 837294. The reference and 1 kg trial share the 08:01:26.533 UTC arrival. The other cases use the 08:06:06.654 arrival with intact, sudden dust or combined breakup. They all use the 3D reference material. Peak is the maximum intrinsic optical power of the entire event. No terrain mask is applied to these benchmark readings.

| Flight      | Peak UTC     |  Power (W) | V estimate | Direct normal (µlx) | Horizontal (µlx) |
| ----------- | ------------ | ---------: | ---------: | ------------------: | ---------------: |
| 110.734 mg  | 08:01:27.711 |      1,480 |      +0.37 |                1.80 |             1.23 |
| 18.998 g    | 08:06:08.100 |    252,860 |      −5.23 |              313.81 |           190.90 |
| 1 kg trial  | 08:01:28.297 | 11,438,000 |      −9.48 |              15,698 |            8,728 |
| Sudden dust | 08:06:07.403 |  1,785,400 |      −7.14 |               1,823 |            1,336 |
| Combined    | 08:06:07.760 |    549,780 |      −5.98 |              625.94 |           422.50 |

At **40° elevation**, a probe pointed to the opposite azimuth measures about 0.006%, 1.09% and 56.02% extra sky luminance respectively for the three intact cases against the same dark background. The UI's Look away example uses **33.8°** in the 1 kg case. Holding a direction fixed matters when comparing results.

At 40° elevation the 1 kg trial adds 172 µcd/m² opposite the source. Reuse this same signal with alternate Chicago backgrounds at 08:00 UTC. The dark rural case on December 14, 2026 brightens by 56.02%. An urban zenith of 17 mag/arcsec² reduces this to 0.77%. Under the December 14, 2024 Moon it gives 4.14%. Only the background calculation changes between these runs. The 2024 sky is a controlled comparison with the 2026 flight.

## Angular and temporal checks

The reference integrates optical depth on the physical chords. The fast probe approximates columns and uses fewer integration points. The rendering grid additionally interpolates a finite number of angular samples and groups nearby emitters. The following values are maximum absolute relative errors across the three intact peak geometries, seven elevations and nine azimuth offsets, including the horizon, zenith and near-forward directions.

| Atmosphere                        | Fast probe | Rendering grid |
| --------------------------------- | ---------: | -------------: |
| Clear, k = 0.12                   |     0.033% |         0.485% |
| Default, k = 0.20                 |     0.047% |         0.479% |
| Hazy, k = 0.45                    |     0.098% |         0.458% |
| All aerosols, directionality 0.85 |     0.014% |         2.950% |
| All molecules                     |     0.082% |         0.108% |

The separate 50 ms shutter run compares the field with a fast probe summing the individual weighted source samples at three directions and ten times per case. Maximum discrepancies for the five cases are under 0.5%. Both comparisons enforce a 5% error threshold on their specified samples. See [numerical limits](illumination-physics.md) for low emitters and very faint grazing rays.

The [source tests](../src/simulation/illumination/source.test.ts) also check independent 5 µs shutter sums. The [grid tests](../src/simulation/illumination/field.test.ts) include 1,152 ray checks over four atmospheric configurations. [Observer tests](../src/observer/flashPlot.test.ts) check maxima, masking and local A/B state. Run `npm run test:e2e -- e2e/illumination.spec.ts --workers=1` for the WebGL checks. The browser tests compare the same patch of sky with a fireball behind the camera, change gain without altering readings, replay identical pixels, and verify a dark trial, touch controls and the forced 8-bit fallback.

## Measured costs

On an Apple M5 with Node 26.13.1, 100 samples spaced 2 ms apart around peak followed ten warmups. A representative run took 0.73–0.87 ms median per source and grid calculation, including the 50 ms tapered shutter and all fragments. Individual 95th percentiles ranged from 0.90 to 2.49 ms. The 144 × 73 RGBA grid reuses 168,192 bytes of typed data. The timing excludes the initial flight solve, GPU upload, display, DOM and any graph calculations. See [separate WebGL timings](illumination-rendering.md) for the upload and rendering path.

The production build also ran the 1 kg trial in Physical mode at 1× in headless Chromium using ANGLE Metal. The camera faced away, the probe was pinned, the graph and controls were visible and the preview looped. At a 1280 × 800 CSS viewport, both 1× and 2× display density averaged about 60 animation callbacks per second over 18 seconds each. The 95th percentile interval was 16.7 ms. The sky preparation notice appeared on six callbacks per run. These callbacks include waiting frames, so they measure browser cadence rather than guaranteed simulation throughput on other devices.
