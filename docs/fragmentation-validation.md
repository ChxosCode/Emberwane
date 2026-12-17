# Fragmentation experiments and validation

Run the studies offline after installing the project dependencies.

```sh
npm run bench:fragmentation
npm run bench:fragmentation -- --short --exposure-ms=16.3 --blur-m=50
npm run bench:population -- --structure=mixed --profile=mixture --seconds=20 --seeds=2
npm run bench:numerical-sky -- --structure=mixed --profile=mixture --seconds=70
```

The [experiment](../src/simulation/fragmentation/fragmentation.bench.ts) first varies the breakup time, number of dust mass bins and number of erosion batches for the same Chicago entry. It checks mass and kinetic-to-optical energy accounting, then prints an event-by-event [video comparison](../src/simulation/fragmentation/observations.ts). The short option keeps the three featured development cases. Both whole-sky benchmarks default to `--structure=intact`. Other choices are `split`, `dust`, `erosion`, `combined` and `mixed`. The structural policy affects Thermal only. The population magnitude bins use total received light at the instant of best reference contrast, with the usual zenith extinction correction. Detection uses the [grouped source model](fragmentation-observer.md).

## Measured events

The bundled [Henych et al. measurements](observed-thermal.md) contain six development and eight reporting events. The input masses were inferred with different physical assumptions. The [importer](import-observations.py) preserves the original merged sample order and adds parallel station ordinals from individual source blocks. Track and light ordinals are local to their respective files. No frame is treated as an extra independent meteor. The published data provide the individual timestamps. They do not establish the exposure duration or the response function used here.

- Keep the original incident geometry, reference body, 0.7% efficiency and 1,210 W zero point. The intact case uses an unreachable time trigger, so all five predictions share the same analysis code. Hold the first measured height's time from the intact solution fixed for all comparisons. Each positional statistic uses its own distance origin at this shared time.
- Report the brightest measured frame and the intrinsic modeled maximum. A positive time error is late. A positive magnitude error is too faint. Peak refinement can move an intact maximum by a fraction of the 3E step. FWHM measures the connected half-power interval at the dominant peak. D90 covers the central 90% of intrinsic radiated energy. Both are intrinsic even when testing camera exposure.
- At each recorded light time, sum optical power within 1,500 m of the luminous leader. The default uses instantaneous samples. The optional exposure averages in linear units using midpoint slices of at most 0.5 ms in a centered box shutter. Convert to magnitudes only after averaging. The optional width applies uniformly to all stations. This is a sensitivity check. The simulated observer's atmospheric losses and 180 ms display wake do not enter the experiment.
- Report three distance residuals at the actual trajectory times. The leading luminous group, flux-weighted centroid and peak of a Gaussian-smoothed longitudinal intensity profile can move differently. For the latter, use 2 m spacing up to 1,500 m behind the leader, standard deviation 50 m by default and a five-standard-deviation kernel cutoff. `--blur-m` changes this assumed width. These are along-track proxies. The [published video modeling approach](https://arxiv.org/pdf/2512.14516#page=3) motivates the profile comparison.
- Never extrapolate motion after extinction. Coverage counts exclude the position anchor. Missing predictions withhold the corresponding channel RMS. Per-station light scores and the pooled light score are both shown. For example, the reference split and combined mechanisms each cover only 51 of 52 positions for reporting event `22c12277`, so all three position scores are unavailable for those predictions. No material or breakup law is fitted to the reporting set.

## Illustrative results

The [default scenarios](fragmentation.md) are fixed controls. Times and widths below are in milliseconds.

| Event    | Scenario    | Peak error | Modeled FWHM | Observed FWHM |    D90 | Magnitude RMS |
| -------- | ----------- | ---------: | -----------: | ------------: | -----: | ------------: |
| 22c13127 | Intact      |    +470.45 |       668.66 |         32.71 | 724.56 |          2.77 |
| 22c13127 | Sudden dust |      −9.65 |         7.28 |         32.71 | 684.36 |          2.62 |
| 22c13157 | Intact      |     +83.30 |       527.56 |        107.91 | 551.22 |          2.11 |
| 22c13157 | Combined    |    −225.44 |       100.89 |        107.91 | 442.16 |          2.04 |
| 22c13196 | Intact      |     +27.46 |       363.10 |        346.13 | 388.36 |          2.57 |
| 22c13196 | Sudden dust |    −280.36 |         8.10 |        346.13 | 417.66 |          2.54 |

The dust release for Geminid 22 (`22c13127`) tests the [published 93.5 km breakup and 7–90 µm size range](https://arxiv.org/pdf/2512.14516#page=10). Emberwane transfers a third of the mass **at onset**, whereas the paper estimates roughly a third of the original mass. The short predicted flash moves the peak closer in time but overshoots the narrowing. The duration of total energy release changes much less. For `22c13157` the closer width comes with a larger timing error. For `22c13196` the intact control already gives a close width. No single breakup prescription explains all three. Compare the full light curve, cadence and lag before interpreting a flare.

## Playback and replay

A 70-second CPU-only run at 60 sample instants per simulated second with Mixed structures and Experimental mixture, seed 837294, starting December 14, 2026 at 08:00 UTC produced the following timings on the development MacBook Air. This includes solving, sampling and direct exposure integration. It excludes worker messages, interface, graphics and the separate sighting calculation.

| Site          | First page | Later page p95 | Exposure p95 | CPU for 70 s | Cached knots | Largest page |
| ------------- | ---------: | -------------: | -----------: | -----------: | -----------: | -----------: |
| Chicago       |     831 ms |         245 ms |      1.61 ms |      16.90 s |    95.92 MiB |     8.96 MiB |
| Equator, 2° W |   2,750 ms |          67 ms |      0.80 ms |       6.68 s |    83.85 MiB |    11.90 MiB |
| Equator, 7° E |   2,470 ms |          68 ms |      0.44 ms |       4.57 s |    70.30 MiB |     9.01 MiB |

After 1,134 Chicago cache evictions, the initial exposure was reproduced exactly. Both grazing sites also reproduced the first exposure. The limits cover trajectory buffers only. The current working set, temporary integration storage, per-branch metadata, report data and rendering resources are additional.

A production Chromium run using the Apple M5 through ANGLE Metal at 1280 × 800, device scale 1, ran for 85 seconds at 1× after preparation. The Chicago mixed sky had All sky open throughout. An independent animation-frame callback counted 5,103 ticks with a 16.8 ms 95th-percentile interval. Neither minute report interrupted playback. No preparation notice was observed on a sampled frame. These timings apply to this configuration only. Applying erosion or combined release to every crossing is considerably more expensive. Expect longer preparation and possible buffering in those experimental cases.
