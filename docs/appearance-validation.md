# Validating meteor appearance

Run `npm run bench:appearance` from the repository root. The [offline benchmark](../src/simulation/appearance/appearance.bench.ts) checks temporal integration, angular extent, optical normalization and replay. Run `npm test -- src/simulation/appearance/study.test.ts` for [detector and grouping checks](../src/simulation/appearance/study.test.ts). These comparisons hold the physical history fixed. They test the numerical camera model without inferring an actual meteor's physical width or an observer's visual persistence.

## Repeatable reference scenes

Use the Chicago example at 41.8781° N, 87.6298° W, 180 m, on 14 December 2026 with seed 837294 and atmospheric extinction 0.20 magnitudes per air mass. The study uses a level horizon and the reference material. [Breakup settings](fragmentation.md) apply to the 110.734 mg particle crossing the 120 km boundary at 08:01:26.533 UTC. Times below are measured from each particle’s own crossing. The focus is the intrinsic peak unless noted.

| Scene        | Setup                                                               | Visual check                                              |
| ------------ | ------------------------------------------------------------------- | --------------------------------------------------------- |
| Faint        | First local empirical flight after 08:00 UTC                        | Low contrast against the sky, no bright disk              |
| Intact       | Thermal, breakup disabled                                           | One instantaneous source, continuous motion streak        |
| Timed split  | Eight equal pieces at +1.15 s                                       | All eight coincide despite a jump in luminous power       |
| Sudden dust  | Standard dust release                                               | Brief intense flash with rapid changes during the shutter |
| Erosion      | Standard continuous erosion                                         | Several independently luminous groups                     |
| Late erosion | Same solution, +1.018 s                                             | Grain light persists behind the leader even when tracking |
| Combined     | Standard split followed by erosion                                  | Overlapping group histories and sudden releases           |
| Downstream   | Intact, observer at the ray's WGS 84 surface intersection           | Near-zero angular motion along the observer's sight line  |
| Low          | Intact, observer moved to 39° N at the same longitude and elevation | Shorter apparent track, greater attenuation               |

The downstream and low cases change only the observing geometry. They reuse the Chicago flight without regenerating the local population. The faint event has a different entry ID. The [material-color experiment](composition.md) uses Na 4× with the CI analogue, a 50% line limit and speed fade off.

## Temporal convergence

The reference uses independent midpoint sums at intervals no larger than 0.005 ms. Each branch gets its own bounds at birth and termination. Head and wake have separate grids so a slice cannot straddle the shutter's sharp edge. At each midpoint use the modeled branch position and power, apply inverse-square dilution and atmospheric loss, then multiply by the continuous temporal weight and step length. Instantaneous exposure instead samples each current source directly.

The benchmark checks the four presets and a 7.25 ms rectangular shutter with a 35% wake and 90 ms decay. It evaluates each scene at the focus, 2 ms before, 0.25, 16 and 39.125 ms after, 0.25 ms after onset, and 1 and 180 ms after the final physical sample. For branching solutions it adds the first structural event and offsets of 0.25, 1, 3 and 7.25 ms. Coincident timestamps count once within each comparison.

For each case add the absolute errors of the head and wake terms. This prevents cancellation. When the reference is at least 1% of the instantaneous received light at intrinsic peak, that error must stay below 1% of the reference exposure. Otherwise it must stay below 0.01% of the same instantaneous peak. These are engineering tolerances for the tested points. The 475 comparisons sample the histories and do not bound every possible user configuration.

| Observation exposure at focus | Legacy scalar | Adaptive scalar | 5 µs reference | Adaptive error |
| ----------------------------- | ------------: | --------------: | -------------: | -------------: |
| Intact                        |     0.6972600 |       0.6975543 |      0.6975562 |      −0.00027% |
| Timed split                   |     0.6947978 |       0.6950867 |      0.6950916 |      −0.00071% |
| Sudden dust                   |     0.3184808 |       0.3379007 |      0.3378838 |      +0.00499% |
| Erosion                       |     0.7597020 |       0.7598455 |      0.7598314 |      +0.00186% |
| Combined                      |     1.1249322 |       1.1252795 |      1.1252490 |      +0.00271% |

Values are linear intensity in zero-magnitude units before the display, without gain or camera clipping. **Legacy** means calling the integrator without settings, as in earlier studies. The legacy wake cuts off at 180 ms without rescaling. Adaptive exposure normalizes the finite wake, so even a constant source differs by about 0.043% for the default wake. The optical profile selector is a separate comparison. A change in optics at fixed exposure should leave these readings unchanged.

Across the sampled bright points the largest relative error was 0.03732%. Among fainter points the largest absolute error was 0.000200% of peak. A separate check on all six Chicago Thermal scene times compares the signed linear RGB sums for 16 ms and Observation against the corresponding 5 µs calculation. The largest channel difference was 0.12587% of the scalar reference flux. The denominator is scalar light so this test remains meaningful for a color with a weak or negative channel.

## Angular comparison

The [angular sampler](../src/simulation/appearance/diagnostics.ts) reports the distance from the fifth to the 95th percentile of the light along the projected path before optical blur. Values below are in arcminutes. A zero span can have nonzero brightness. It indicates coincident emission, while an absence of light gives no span.

| Scene        | Instantaneous |  1 ms |  16 ms | Tracked 16 ms | Observation |
| ------------ | ------------: | ----: | -----: | ------------: | ----------: |
| Faint        |         0.000 | 0.592 |  9.418 |         0.000 |      20.856 |
| Intact       |         0.000 | 0.772 | 12.338 |         0.000 |      34.869 |
| Timed split  |         0.000 | 0.742 | 12.545 |         0.000 |      34.744 |
| Sudden dust  |         0.009 | 0.679 |  1.603 |         0.010 |       1.613 |
| Erosion      |         1.107 | 1.258 | 11.554 |         0.864 |      29.143 |
| Late erosion |         3.090 | 3.559 | 12.540 |         3.236 |      39.100 |
| Combined     |         0.485 | 1.037 | 11.735 |         0.482 |      29.292 |
| Downstream   |         0.000 | 0.000 |  0.000 |         0.000 |       0.000 |
| Low          |         0.000 | 0.259 |  4.147 |         0.000 |      11.842 |

At 16 ms the timed split and late erosion have very similar spans. Instantaneous or tracked exposure separates the nearly point-like split from physically lagging grains. The 16 ms setting here is a backward-looking rectangular average ending at the playhead. The [video study](fragmentation-validation.md) instead uses centered shutter windows and a longitudinal aperture. Neither calculation establishes the recorded camera's actual exposure. A tracked reference can also move discontinuously when the leading group disappears.

## Spatial convergence

Project the endpoints of the last 1 ms at the timed split's peak onto a head-centered view with 541 CSS pixels of effective vertical height. At vertical FOV θ, the displacement is 541 × tan(angular span) / (2 × tan(θ / 2)). The result ranges from 0.049 CSS px at 108° to 3.847 CSS px at 2° and 7.695 CSS px at 1°. A single stationary point per millisecond could leave visible gaps at high magnification.

The benchmark sums the [swept profile](../src/simulation/appearance/optics.ts) across a complete detector grid at a subpixel offset. It tests 108°, 72°, 30°, 10°, 5°, 2° and 1°, each at device pixel ratios 1 and 2. With the default profile, a unit input summed to within 0.01% of one across the fourteen projections. The acceptance tolerance is 0.1%. The 40× column reports that linear sum scaled by the reference gain. A separate unit test integrates every interval in a 16 ms shutter ending 39.04 ms after the split, with the trajectory rotated across the detector. It compares one representative group against eight coincident tracks with one-eighth the light each, correcting for the selected 40× gain before comparing individual pixels.

These sums test linear accumulation in CPU double precision. They exclude the GPU's finite precision, display calibration, sky contrast, tone mapping, overlapping terrain and clipping at the viewport edges. Screen brightness and the width of saturated pixels can still change with gain. The 8-bit fallback also applies the display response per sample, so it cannot reproduce every overlap of the floating-point path.

## Sampling cost

One Node 26.13.1 run on the development MacBook Air measured the six Chicago Thermal scenes with the material-color experiment above. Each scene is sampled at 41 instants centered on the focus, in steps of 2 ms. After one forward pass, each of five reverse passes checks exact equality of the integrated head, wake, signed color sums and sample count. Timings cover only CPU exposure and color evaluation for one flight, excluding trajectory solving, the diagnostic plot, rendering and worker communication.

| Exposure      | Queries | Median (ms) | p95 (ms) |
| ------------- | ------: | ----------: | -------: |
| Legacy        |   1,230 |       0.135 |    0.676 |
| Observation   |   1,230 |       0.233 |    0.802 |
| Video         |   1,230 |       0.074 |    0.121 |
| Tracked video |   1,230 |       0.130 |    0.272 |

This benchmark is a deterministic numerical comparison, with timings dependent on machine and load. Use the application's actual browser tests to check shader compilation, the inspector's offset projection, annotations and interactions.

## Production rendering checks

The [browser scenarios](../e2e/appearance.spec.ts) compare actual WebGL crops at fixed UTC. The timed split projected at 1° and 16 ms must have a continuous bright streak over 80 CSS pixel rows at both 1× and 2× display density. Instantaneous and tracked views concentrate the same trajectories in fewer than 60 rows. Switching back to A and rewinding must restore the identical original pixels on that device. Separate checks cover shutter controls, the reference profile, late erosion and group markers, dust, combined breakups, zoom limits and touch.

Headless Chromium on Apple M5 with ANGLE Metal ran the production build at 1280 × 800 CSS pixels. The Combined trial used Enhanced, Na 4× material emission, a 16 ms shutter, a 1° field, camera follow and the Measure panel open during 0.25× looping. At both 1280 × 800 and 2560 × 1600 drawing resolutions, 30 seconds yielded 1,801 animation callbacks and a 16.7 ms 95th-percentile interval. A separate 85-second 1× Chicago run used Thermal, Experimental mixture, Mixed structures, Spectral, Refined and the All sky report. At display density 1 it yielded 5,101 callbacks and a 16.7 ms 95th-percentile interval. No preparation indicator reappeared after warmup in these samples.

These measurements describe frame scheduling under specific conditions. They do not measure presentation latency or guarantee performance on mobile devices or extreme custom fragmentation settings. Adjusting the shutter to track motion requires additional leader samples, and Measure also calculates a numerical profile on the CPU.
