# Milestone 7B.1 · Direct meteor visibility

**Explore → Compare landscapes** shows the same southern Geminid through two foregrounds. At 08:03:48.871 UTC on December 14, 2026 the head is visible above Open Prairie. In Mountain Valley the trees hide its entire recent history. Turning on meteor rendering there now produces the exact same image as the no-flight control.

The [7A.4 diagnosis](visual-roadmap.md#why-visibility-comes-first) identified light spreading out from behind a blocked ray into adjacent open rays. The correction applies before optical spreading. No trees, camera angles, event seeds, sighting probabilities or optical defaults changed.

## How the correction works

1. The [observer](../src/observer/useObserver.ts) passes the canonical [obstruction query](../src/landscapes/obstruction.ts) through to direct flight integration. This preserves its boundary search as well as its point test. The mask and its revision remain independent of the display texture quality.
2. The [shutter](../src/simulation/flights/shutter.ts) searches the active exposure interval of each physical branch for crossings. Both sides of each edge interrupt the original age grid, including openings between otherwise blocked samples. The direct-light search requests 0.00025 ms brackets, subject to representable UTC precision. The sighting search keeps its existing 0.01 ms default. A plain predicate without boundary information can test sampled rays only.
3. Visibility is evaluated at the direction of emission before tracking. The [integrator](../src/simulation/flights/exposure.ts) discards blocked contributions from both head and wake while retaining visible history at the original weight. A newly hidden head can still leave a visible wake. Instantaneous exposure tests the current ray only. Reference and Refined optics, ordinary background flights, selected replacements and the older fixed grid all use the same terrain rule.
4. The renderer spreads only the surviving direct light. The final filtered terrain pass stays in place. [Appearance](../src/simulation/appearance/diagnostics.ts) and [Emission](../src/simulation/emission/diagnostics.ts) use the same clipped intervals. Intrinsic light, scattered sky light, surface illumination and the separate persistent train model retain their own calculations. A missed sighting never switches off a visible ray.

## Verified controls

These measurements describe the archived valley at obstruction revision 1. [7D](panorama-production.md) repeats the test with the new full-turn valley, and the original mask remains a regression fixture.

V07 uses seed 837294 and event `GEM.1.v1.837294.stream.2z03km.2.7.1`. With 50 ms tapered exposure, 12% wake and 3.5% glare, the isolated valley pass emitted zero samples. The prairie pass retained all 115 samples and its original integrated weight of 2.30523055. The [browser test](../e2e/terrain-exposure.spec.ts) compares complete PNGs, including a return to the prairie at the same instant.

| Chromium profile | Valley pixels ≥ +10, before → after | Valley pixels ≥ +50, before → after | Prairie pixels ≥ +10, unchanged |
| ---------------- | ----------------------------------: | ----------------------------------: | ------------------------------: |
| Desktop          |                              77 → 0 |                               0 → 0 |                           1,006 |
| Retina           |                             257 → 0 |                               0 → 0 |                           3,425 |
| Portrait         |                             244 → 0 |                               0 → 0 |                           3,441 |
| Short landscape  |                             244 → 0 |                              25 → 0 |                           3,376 |

Counts use [7A.1 screen measurements](visual-baselines.md#what-the-numbers-mean). For every profile all four V07 treatments matched the sky-only PNG in the valley and their respective historical prairie PNGs in the open. The phone sizes are browser viewports on the same host.

The [time integration tests](../src/simulation/flights/terrain-exposure.test.ts) include an approximately 0.38 ms opening, its inverse and a narrow opening during the first millisecond after fragmentation. Against independent time steps of 1/1024 and 1/2048 ms the respective light checks pass within 0.6%. The visible wake behind a ridge agrees with a 1/64 ms time integral within 0.1%. These tolerances describe the fixtures.

## Which baseline to use

This page records 7B.1. For the subsequent optics change and current baseline, see [7B.2](meteor-glare.md). Both use the same terrain visibility algorithm.

- [7A.1](visual-7a1.csv) and [7A.3](visual-7a3.csv) preserve the historical results, including the leak.
- [7B.1](visual-7b1.csv) records the corrected 3.5% desktop control. The added columns identify the appearance version, glare fraction, landscape appearance revision and obstruction revision.
- `npm run baseline` records the live application's settings. `npm run study:visual` always uses the [fixed 7A lens](../tools/visual/variants.ts) as its control, with the current visibility algorithm. The viewer labels the live settings separately. The manifest identifies the control as `7A.1-refined-3.5` and visibility as `terrain-history-v1`. Changing the live default later cannot turn the 3.5% versus 1% comparison into two identical recipes.

The independent desktop study reproduced all 42 corrected frames. All 35 sky-only controls match 7A.1. The four changed images are V07-obscured and the three V15 views at −200, 0 and +100 ms. In V15 small groups of pixels dimmed where other background meteor rays were blocked. The off-axis fireball still lit the sky, exposed ridge and dark foreground by +10.80, +53.75 and +0.35 display levels at peak. At flight end plus 180 ms the V15 frame matched the sky. See [the original patch locations](visual-references.md#how-much-of-the-environment-changes).

## Playback cost

[Six production runs](visual-7b1-timing.csv) repeated the [7A.4 timing protocol](visual-roadmap.md#performance-and-release-checks) on the same Apple M5 with Chromium 160.0.8195.19 and ANGLE Metal. At 1280 × 800 CSS pixels the median catalog submission rate was 60.0/s during both the quiet sky and the opening meteor at both pixel densities. Median crossing p95 intervals were 17.5 ms at DPR 1 and 17.9 ms at DPR 2. The longest interval across all windows was 20.4 ms. The settled pause submitted zero catalog and meteor draws on every pass. These short checks meet the desktop budget. They measure browser submissions and leave sustained performance on mobile hardware unverified.

## Reproduce

```sh
npm test -- src/simulation/flights/terrain-exposure.test.ts src/simulation/flights/shutter.test.ts tools/visual
npm run test:e2e -- e2e/terrain-exposure.spec.ts e2e/landscape-replay.spec.ts e2e/illumination.spec.ts
npm run study:visual -- --stills --scenes V07 --profile landscape
npm run study:visual -- --stills
```

Open the generated `index.html`. Under V07 choose **obscured** and compare with **Matched sky**. The hash summaries in **How to read these comparisons** use desktop files only. Compare pixels within the same rendering environment before attributing differences to an optics change.
