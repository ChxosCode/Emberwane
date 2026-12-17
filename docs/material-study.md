# Comparing material profiles across the sky

The [paired study](../src/simulation/visibility/materialStudy.ts) compares [3D reference, Variable density and Experimental mixture](materials.md). Choose a single flight model and preserve the incoming 120 km crossings across all three profiles. For model comparisons within one profile instead, use [bench:population](population.md). The [sensitivity and calibration studies](calibration.md) compare to measured video events.

## Running the study

```sh
npm run bench:materials
npm run bench:materials -- --seconds=60 --draws=2
npm run bench:materials -- --seconds=3 --survey --seeds=2 --draws=2
npm run bench:materials -- --classical --seconds=5
npm run bench:population -- --profile=mixture --realization=1 --seconds=5
npm run bench:numerical-sky -- --profile=mixture --seconds=70
```

The first command uses Thermal, a 10-second Chicago window beginning December 14, 2026 at 08:00 UTC, shower seed 837294, reference observer seed 1, a level horizon and two draws per variable profile. The reference material has only one realization. The app uses draw 0 and the landscape. Candidate counts can differ. Draw 1 holds the incoming particles fixed and assigns an additional independent set of material percentiles. Each draw pairs the same percentiles across profiles.

- `--seconds` controls the interval (1–3,600). `--seeds` controls consecutive arrival seeds (1–256). `--draws` sets the number of repeated material assignments per shower (1–256). The product determines the workload. Begin with short windows.
- `--classical` selects Classical drag and ablation for all three profiles. `--survey` adds a high radiant at 32.256° N, 96.653° W and a low one at 0°, 2° W. The low-radiant case can be sunlit. It also tests long histories for grazing meteors.
- For a single profile, `bench:population` and `bench:numerical-sky` accept `--profile=reference|variable|mixture` and a nonnegative `--realization`. The same parameters reach discovery and integration.

## Interpreting the results

1. **Physical comparisons** include crossings above the local horizontal plane during the interval. Pair by entry ID, including faint particles and those peaking later. An unmatched ID invalidates the study. Report the 10th, 50th and 90th percentiles of trial minus reference across all pairs for each family. The density column reports the actual trial values. Width pairs require both half-maximum widths. The table also counts gained or lost candidates and changes of UTC peak minute. Repeated counts include one copy per material draw.
2. **Sightings** include trajectories with intrinsic maxima in the requested interval, using each profile's own region search and peak. An earlier arrival can contribute. Assess the entire trajectory with the same observer draw and summarize counts per interval. For the paired change in expected reports, average the draws for each shower seed before computing the standard error across independent seeds. Material SD is the mean of within-seed sample standard deviations of expected reports. Neither measure captures systematic uncertainty in density, fragmentation or detection.
3. **Mass ranges** use the lightest and heaviest entries of the current video comparison sample, 5.7 and 430 mg. The middle group includes both boundaries. Arrival counts use crossing time. Detection candidates and expected reports use peak time. An in-range particle is not necessarily representative of the measured events.

## Reference experiment

In the 60-second Thermal case with one seed and two draws, each profile saw the same 1,572 incoming particles. There were 1,411 below the comparison range, 152 within it and nine above it. Averages over draws can give fractional candidate counts.

| Profile              | Mean candidates | Expected reports | Expected below 5.7 mg | Seen |
| -------------------- | --------------: | ---------------: | --------------------: | ---: |
| 3D reference         |              62 |           1.3559 |                0.2956 |    0 |
| Variable density     |              62 |           1.3540 |                0.2950 |    0 |
| Experimental mixture |            62.5 |           1.3650 |                0.2938 |    0 |

The mixture's porous family peaked a median 1.97 km higher and 56.7 ms earlier than the same particles under 3D reference. Compact particles peaked a median 0.95 km lower and 27.3 ms later. These short, paired simulation runs demonstrate sensitivity. They cannot establish real family abundances, a visual hourly rate or improved scientific accuracy.

The 70-second Thermal mixture CPU test used 10.69 s at Chicago, 6.05 s at the low radiant and 4.11 s at 7° E. Rewinding recovered the first exposure exactly at each site. Chicago evicted 562 traces and remained within the 96 MiB worker knot budget. The other sites retained up to 82.67 MiB of worker knots. This [benchmark](numerical-sky.md) excludes browser messaging, UI and rendering.

In the production app with the Experimental mixture selected, a separate 75-second Chicago run in headless Chromium used the Apple M5 Metal renderer through ANGLE at 1280 × 800 CSS pixels, device scale 1. With 1× playback and All sky open after initial preparation, an independent animation-frame callback recorded 4,501 ticks at a median and 95th-percentile interval of 16.7 ms. No preparation notice was present on a sampled frame. The two reports showed 1.37 and 1.44 expected sightings. The test measures browser animation cadence on that configuration. Display resolution, GPU, power mode and competing work can affect throughput.
