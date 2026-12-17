# Comparing Geminid populations

The [population benchmark](../src/simulation/visibility/population.bench.ts) runs offline from the project root. It uses the same 120 km [arrivals](arrivals.md), [empirical](flight-model.md), [classical](entry.md) and [thermal](thermal.md) models as Sky Map. All three use the same incoming particles. The two numerical models use fixed 0.7% luminous efficiency and 1,210 W for magnitude zero. The study keeps the original mass distribution and flux.

```sh
npm run bench:population -- --seconds=5
npm run bench:population
npm run bench:population -- --seeds=4
npm run bench:population -- --survey --seeds=2 --seconds=60
```

Add `--profile=variable` or `--profile=mixture` to use a different material for both numerical models. `--realization=N` changes the material draws for the same arrival IDs. The default is `--profile=reference --realization=0`. Region discovery and integration share the same profile and draw. For a direct paired comparison across profiles, see [the material study](material-study.md).

The first command provides a short functional check. The default covers the first Chicago minute from December 14, 2026 at 08:00 UTC, shower seed 837294, observer seed 1, minimum mass 0.2 mg. It includes automatic visibility, a uniform stellar limit of +6.5, haze (0.50 mag per air mass) and a bright city (17 mag/arcsec²). A **level horizon** replaces the app's landscape throughout. The browser can give different counts due to terrain.

`--seconds=N` sets the length of each observation. `--seeds=N` repeats it for N consecutive shower seeds starting at 837294. `--survey` uses two seeds by default and adds these cases. They take longer, especially for shallow grazers.

| Case                     | Geometry                                                 | Observer                              |
| ------------------------ | -------------------------------------------------------- | ------------------------------------- |
| Overhead and 30° radiant | 32.256° N or 27.744° S, 96.653° W, centered on 08:30 UTC | Manual limit +6.5                     |
| Near horizon             | Equator, 2° W at 08:00 UTC                               | Automatic, in daylight                |
| Moon                     | Chicago, December 14, 2024 at 08:00 UTC                  | Automatic with lunar light on and off |
| Twilight and day         | Chicago, 12:00 and 16:00 UTC                             | Automatic                             |

Each case reuses one trajectory for all its observing conditions and discards the trajectory buffers before moving to the next particle. Time or step limits abort the study with the affected model and ID. The numerical input count includes the conservative search margin. The [comparison code](../src/simulation/visibility/population.ts) asks two separate questions.

## How do the same arrivals change?

The physical sample contains all particles crossing above the local horizontal plane during the requested half-open UTC interval. A particle remains in this sample if its peak is later, if its empirical pulse is absent or if its detection probability is zero. The first table gives the 10th, 50th and 90th percentiles of each available measurement, pooling the seeds and interpolating linearly between ranks.

- `peakKm` and `peakMag` refer to intrinsic maximum light. `fwhmMs` is the full width at half maximum. An incomplete width is omitted.
- `startKm`, `stopKm` and `brightMs` use the first and last boundaries and total duration of intervals reaching **absolute +6.5 at 100 km**. A fainter solution contributes zero duration and no boundary heights. This threshold never filters the sky.
- `entryToEndS`, `finalMg` and `finalKmS` use the modeled terminal state. For Empirical the endpoint is extinction, speed is fixed and mass is unavailable. The numerical speed and mass cutoffs end the simulation at finite values. `opticalJ` is integrated emitted energy.
- `exits` counts outbound upper-shell crossings. `M ≤ −4` counts bright intrinsic peaks, independent of distance. A single sample cannot establish a fireball frequency.
- Peak time and magnitude shifts are numerical minus empirical for the **same IDs** with both peaks. A positive magnitude shift means fainter light. `minute shifts` counts these pairs whose peaks land in different UTC minutes.
- `shared / gained / lost` compares whole-flight candidate status with Empirical under the first condition, even if one model's peak falls outside the requested interval.

In the default minute, 1,572 particles cross above the horizon. Of these, 1,411 are below 5.7 mg, the smallest mass in our [observational comparison](observed-thermal.md). Thermal retains 56 empirical candidates, gains six and loses seven. Six pairs change peak minute. For example, the 08:00:59.111 crossing with ID ending in `2z03k5.4.16.0` peaks at 08:00:59.889 under Empirical and 08:01:00.026 under Thermal. This is why filtering numerical inputs by empirical detectability or empirical minute would bias the result.

| Default crossing sample, medians | Empirical | Classical | Thermal |
| -------------------------------- | --------: | --------: | ------: |
| Intrinsic peak height (km)       |     94.25 |     83.33 |   89.26 |
| Intrinsic peak magnitude         |    +5.387 |    +5.897 |  +5.479 |
| Half-maximum width (ms)          |     73.15 |     402.2 |   318.1 |
| Paired peak delay (ms)           |         — |     338.5 |   161.2 |
| Paired magnitude difference      |         — |    +0.448 |  +0.019 |

The median of paired differences can differ from the difference of the two group medians.

## What would a reference observer report?

The final table assigns each solution to the interval containing **its own intrinsic peak**. It includes earlier or initially concealed entries when relevant. Both the empirical and numerical regional queries contribute independently. Each solution is assessed over its whole flight. The [reference observer](sightings.md) watches the same field and uses a shared perception draw for a given ID across models.

| Default automatic, one minute | Candidates | Expected in field | Seen in field |
| ----------------------------- | ---------: | ----------------: | ------------: |
| Empirical                     |         63 |             1.277 |             0 |
| Classical                     |         48 |             0.775 |             0 |
| Thermal                       |         62 |             1.356 |             0 |

With the uniform +6.5 limit, Empirical recovers the earlier 79 candidates and 1.602 expected reports. Thermal gives 78 and 1.708. A candidate has a nonzero probability somewhere on its visible path. Only field probabilities contribute to the expected report count. The magnitude bins weight each reference-field magnitude by that probability, using the same differential extinction convention as `bench:visibility`. The population index estimate `r` divides counts of intrinsic peaks up to +3 by those up to +2 among flights with finite received light. Empty denominators are shown as a dash.

Counts pool all seeds. The hourly columns give means across equal-length simulations with the standard error of the mean when more than one seed is available. For `paired Δ/h` subtract each seed's empirical expected rate before computing the mean and its error. Short runs can have large sampling variation. These errors describe variation across simulated showers with fixed assumptions. They exclude material, photometric and human-perception uncertainties. Use the [measured Geminids](observed-thermal.md) to examine observational residuals before interpreting agreement between models.
