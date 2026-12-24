# Geminids seen by a reference observer

A meteor can be luminous in the sky, hard to notice against the background, or entirely outside someone's field of attention. [Sightings](../src/simulation/visibility/sightings.ts) keeps these cases separate. The browser always renders received light independently of the virtual observer's choices. Rotating the camera, zooming, rewinding or switching display gain leaves the statistics unchanged.

The [aurora field](aurora-controls.md#broad-directional-light) adds a time-dependent directional term to the background along a meteor's path. In automatic mode this can move the best contrast instant, change a detection or change the expected count. A manual limit bypasses this adjustment. The received peak and observer draw stay fixed. See the [matched Geminid example](aurora-controls.md#reproduce-the-geminid-comparison).

## Reading the timeline

The observer timeline uses the [empirical](flight-region.md) or [numerical](numerical-region.md) whole-horizon query. Both use the same observer seed and field. Examples on this page use Empirical. See the [population comparison](population.md) for all three models. Each event belongs to the minute containing its **emission peak**, even if it entered the atmosphere earlier or is easier to see a moment later. The mass filter applies only to generated meteors. The [150 km entry sample](arrivals.md) remains a separate way to explore the physical shower.

- A **candidate** has a nonzero chance of detection somewhere on its unblocked path, assuming the observer were watching that part of the sky. Chances vary widely. Even very faint events can appear here. Taller ticks reflect higher conditional probabilities. Pick a tick to inspect that flight at best contrast, which may occur just before or after its emission peak.
- **Expected detections** gives the sum of probabilities within a fixed circular field of radius 52.5°, centered 50° above the horizon at the selected azimuth. An event outside that field contributes zero. A fractional total describes an average over repeated observations of the same meteors.
- **Simulated detections** counts individual reports from one reference observer. A diamond identifies each report. Its default color is gold. An independent uniform draw is keyed by event ID, the perception model version and observer seed. A report occurs when that draw falls below the field probability. The simulation seed determines which meteors occur. Each meteor retains its observer draw when conditions or the sky model change. Changing the observer seed preserves the physical sky and the expected count.

A minute can contain paths entirely blocked by the horizon or landscape. In another minute, light can reach the site while remaining below the detection threshold. Only the latter has a **Brightest received** flight. If candidates exist but the observer reports none, **Sighting** searches ahead for a simulated detection at best contrast in this field. **Last meteor** instead recalls a qualifying event in the camera view.

In a [mixed observation](authored-meteors.md#combined-observation-in-9c4), a square marks an authored event. A replacement takes the original's observer draw, with a new probability evaluated on its applied solution. Each independent addition has its own draw. The generated row excludes replaced sources, even if their replacements have moved outside this minute. Each physical root contributes once. Overlapping independent meteors can produce two simulated detections even if a human sees one streak. Open **Detection breakdown** for contributions. The sky's observing site, conditions, obstruction and observer seed apply to both populations.

For example, the following query works independently of Vue, Three.js or a display. It uses a level horizon. The browser also [tests the panorama silhouette](../src/observer/terrain.ts), so it can yield fewer sightings.

```ts
import { defaultConditions } from './src/simulation/visibility/environment'
import { createSightings } from './src/simulation/visibility/sightings'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const query = createSightings(site, 837294)
const peaks = query(start, start + 60000, { ...defaultConditions, limit: 6.5 })
const candidates = peaks.filter((s) => s.probability > 0)
const expected = peaks.reduce((sum, s) => sum + s.referenceProbability, 0)
const seen = peaks.filter((s) => s.seen)
```

This minute has 79 candidates across the sky, 1.60 expected reports in the reference field and zero reports for observer seed 1. The earliest simulated second and the clock's playback speed do not affect the result. For long intervals, query successive half-open windows and discard completed summaries to keep memory bounded.

## One chance per flight

The [IMO Handbook, table 7.4](https://www.imo.net/files/books/Handbook_for_meteors_observers.pdf#page=151) relates perception probability to the difference between a stellar limiting magnitude and the meteor magnitude. The [lookup](../src/simulation/visibility/perception.ts) interpolates linearly in 0.2 mag bins, saturates at unity from +7.6 and tapers from the last faint measurement at −0.4 to zero at −0.6. This final taper is an assumption. At a difference of zero the probability is only 0.23%. Four magnitudes brighter gives 52%.

For a given direction the [optics model](optics.md) supplies a zenith-equivalent catalog limit L for that sky background. The geometric meteor magnitude m already includes range. With extinction coefficient k and optical air mass X, the received magnitude is m + kX. The threshold at the eye is L + k. Their difference is L − m − k(X − 1), which accounts for the relative loss of a low meteor without counting zenith extinction twice.

The [published field geometry and weights](https://www.imo.net/files/books/Handbook_for_meteors_observers.pdf#page=163) describe experienced observers under dark skies. The empirical probabilities already average over peripheral vision and a sample of real meteor motions. We apply no second angular weight, speed penalty or duration correction. Applying the curve to local sky backgrounds, especially in twilight or daylight, is an approximation. The 2C panchromatic magnitude proxy also substitutes for a visual magnitude. Observer fatigue, attention shifts, dynamic dark adaptation and wavelength-dependent visual sensitivity are outside this population model. The optional [fixed-gaze study](recovery.md) estimates a temporary deficit for one selected event without changing these reports.

## Numerical method and limits

Use the UTC second containing the intrinsic peak for solar and lunar positions throughout each assessment. The sky brightness is still sampled along the trajectory. Clip the straight Earth-fixed path at zero local altitude. The up component in local coordinates is linear, so a partially visible meteor can be found even if its intrinsic peak is below the horizon. An optional obstruction function tests each surviving direction.

The search samples the intrinsic peak, both edges of the available interval and 6–256 midpoints, targeting an average angular spacing of 0.25°. Successive half-step probes refine each optimum down to a step between 0.25 and 0.5 milliseconds for ordinary flights. This locates three potentially distinct instants.

1. `receivedMs` minimizes the magnitude reaching the observer.
2. `bestMs` maximizes contrast anywhere on the visible path, yielding `probability`.
3. `referenceMs` maximizes contrast inside the reference field, yielding `referenceProbability`.

A fully obscured flight returns infinite received magnitude and zero probabilities. Its timestamps default to the intrinsic peak. A path outside the field also defaults to that instant for `referenceMs`. The app additionally [refines potential terrain crossings](landscapes.md) on each straight branch. A point-only obstruction callback retains the original search. Sub-resolution gaps, extremely short clips and reference-field edges can still be missed. Large angular sweeps and long grazers have greater uncertainty. There is no accumulation of independent detection chances per time step.

## Calibration experiment

The [Phase B comparison](clear-sky.md#matched-replay) checks the Chicago automatic case and a Perseid control event by event in both atmosphere revisions.

Run `npm run bench:visibility` for the [reproducible experiment](../src/simulation/visibility/visibility.bench.ts). Each row covers 16 shower seeds from 837294 to 837309, each observed for 15 minutes. The observer faces north, with seed 1, no landscape, extinction 0.20 mag per air mass, moonless zenith brightness 21.7 mag/arcsec² and a minimum mass of 0.2 mg unless specified. The sky and activity evolve throughout each interval. Rates are per hour. The ± values are standard errors of the mean conditional rate across the 16 showers. They exclude uncertainty in the physical model and individual human variation.

The first two cases start at 08:22:30 UTC on December 14, 2026, centered on the [adopted flux peak](flux-source.md). Longitude is 96.653° W at elevation 180 m. The sites at 32.256° N and 27.744° S put the radiant near 90° and 30° respectively. The remaining cases use the Chicago geometry above, starting at 08:00 UTC unless marked otherwise. Limiting magnitude (LM) is shown at zenith at the midpoint. Manual LM stays uniform across the sky. The cutoff counts reference-field meteors reaching the stellar limit. Expected and seen apply the perception model.

| Scenario                             |    LM | Cutoff/h |  Expected/h | Seen/h | Mean reported magnitude¹ |
| ------------------------------------ | ----: | -------: | ----------: | -----: | -----------------------: |
| Zenith, manual                       |  6.50 |   1016.3 | 100.8 ± 4.3 |   98.5 |                    +2.63 |
| Radiant at 30°, manual               |  6.50 |    544.5 |  57.5 ± 2.2 |   54.8 |                    +2.57 |
| Chicago, manual                      |  6.50 |    988.5 |  95.3 ± 3.4 |   91.5 |                    +2.74 |
| Chicago, manual                      |  5.50 |    491.0 |  45.8 ± 2.3 |   46.8 |                    +1.77 |
| Chicago, manual                      |  4.50 |    229.0 |  21.9 ± 1.5 |   21.0 |                    +0.81 |
| Chicago, manual                      |  3.50 |    112.0 |  10.3 ± 1.0 |   10.0 |                    −0.10 |
| Chicago, automatic                   |  6.52 |    861.5 |  83.2 ± 3.2 |   81.3 |                    +2.57 |
| Extinction 0.50                      |  6.22 |    557.8 |  51.7 ± 2.3 |   51.0 |                    +2.42 |
| City, sky brightness 17              |  4.87 |    259.8 |  24.7 ± 1.6 |   23.5 |                    +0.98 |
| December 14, 2024                    |  5.43 |    273.0 |  25.3 ± 1.5 |   22.5 |                    +1.70 |
| Same 2024 events, moonlight disabled |  6.52 |    542.3 |  53.4 ± 2.2 |   52.3 |                    +2.61 |
| Twilight, 12:00 UTC                  |  5.60 |    290.0 |  29.9 ± 2.0 |   28.3 |                    +1.62 |
| Day, 16:00 UTC                       | −3.13 |      0.0 |   0.0 ± 0.0 |    0.0 |                        — |

¹ Probability-weighted mean of m + k(X − 1) at the best instant inside the field. The benchmark also reports the magnitude distribution. At zenith, 11.1% of expected reports are brighter than 0, 21.7% fall in [0, 2), 41.1% in [2, 4) and 26.1% are +4 or fainter. For the city case those shares are 26.9%, 43.1%, 26.5% and 3.5%. The city sky preferentially hides faint meteors.

Compare the two 2024 rows to isolate lunar interference. Comparing directly across years also changes activity and the generated events. The daytime sample has the radiant near the horizon and does not rule out bright daytime fireballs.

On the development MacBook Air with Node 26.13.1, a one-minute query took a median of 8.98 ms and a 95th percentile of 12.31 ms over these cases. This measures CPU queries with an open horizon. The benchmark excludes UI updates, rendering and worker message costs.

## Comparing against published activity

The near-zenith case gives **100.8 expected sightings per hour**. [Vida et al. 2022, table 2](https://arxiv.org/pdf/2206.11365#page=13) reports a combined video-equivalent ZHR of 128.2 ± 3.3 and visual database estimates of 134 ± 5 and 128 ± 4 for 2020 and 2021. The simulation is about 21% below that video equivalent. The nominal [IMO calendar](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=20) gives 150. These references differ in population assumptions. None supplies a multiplier for the generated arrivals.

One important difference is the number of additional meteors produced per magnitude, the population index r. The simulation measures the ratio of cumulative numbers with intrinsic peaks up to +3 and +2 for flights with any light above the horizon. In the zenith experiment r ≈ 2.05, consistent with 10^(0.7 / 2.25) from the [2B mass distribution](arrivals.md) and [2C brightness proxy](flight-model.md). [Vida et al., equations 48–49](https://arxiv.org/pdf/2206.11365#page=9) use a factor of 2.5 to relate the indices for flux scaling, giving r ≈ 1.91. The 2.25 coefficient in their limiting mass conversion serves a different purpose.

As a sensitivity check, the [IMO handbook, equation 7.75](https://www.imo.net/files/books/Handbook_for_meteors_observers.pdf#page=165) implies ZHR ≈ 37200 Q / ((10.65r − 12.15) (r − 1.3)^0.748). Holding nominal peak flux Q at 0.02004 km⁻² h⁻¹ gives about 132/h at r = 1.91 and 95/h at r = 2.05. This is large enough to explain much of the observed gap. The formula assumes a constant population index and a +6.5 absolute magnitude threshold. Our mass threshold, scatter, height distribution and bandpass proxy only approximate those conditions. The calculation is a diagnostic, and the simulated counts retain the original seeded flux. Future calibration should independently constrain the faint mass-to-light relation, then recheck the rate and magnitude distribution together.
