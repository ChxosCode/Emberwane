# Phase C.5.5 · Cloud renderer qualification

**Short desktop assessment complete with limitations.** Continue to Phase D research with Balanced 448 as the provisional default. Linear 384 remains the performance challenger. Keep Detail 512 as a visual reference. The [earlier four-profile viewer](cloud-profiles.md) retains Smooth 384. This assessment covers the local cloud study only. No production rendering preference, scenario format or deployment changed.

The [D.1 study](cloud-direct.md) preserves this renderer as its comparison control.

## Review the finalists

Run `npm run study:clouds` and open [the qualification viewer](http://127.0.0.1:5196/?phase=c55). For a different port use `npm run study:clouds -- --port 0` and add `?phase=c55` to the printed address. Restart after editing the viewer. It serves a compiled snapshot on loopback.

- Press **S** for Balanced 448 and Linear 384 on the same sky. Under **Adjust → Compare**, pin one profile, swap sides, try a camera path or start a blind comparison. Weather, camera and time stay linked. Preferences last only until reload.
- Watch CL24's smaller tower while turning, CL04 at last light and CL07's auroral curtains behind the clouds. In CL31 compare the horizon at close zoom. Balanced softens some of the sampling patterns. There is still visible banding in shallow banks and some vertical texture in detached wisps.
- Try **Readings → Measure meteor** in CL06 and CL22. The computed cloudy peak can precede the clear one. A profile change preserves the readings. **M** returns to the scene's key instant, **R** replays, **T** isolates direct transmission and **B** returns to the selected profiles.

## Decision record

| Area                                         | Short assessment          | What the evidence supports                                                                                                                                       |
| -------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scientific readings and deterministic replay | Pass                      | Three distinct flights across four cases. Both rendered crossings returned to identical images after a three-hour seek and profile change.                       |
| Desktop observation                          | Pass for measured windows | Both profiles held 59.99–60.00 submissions/s. No continuous drawing during either settled pause.                                                                 |
| Resource lifetime and recovery               | Pass for two cycles       | Both landscapes, eight edits, split, forced byte precision, rotation, Clear and warmed returns. Fullscreen and forced WebGL recovery succeeded in three engines. |
| Interaction                                  | Review required           | Firefox had one slow first placement and one elevated replay p95. The reversed order run did not reproduce either.                                               |
| GPU efficiency                               | Review required           | Both missed the 6 ms objective at 1×. Neither consistently saved 20% across both densities.                                                                      |
| Long runs and phones                         | Pending                   | The full matrix and physical-device tests were explicitly deferred.                                                                                              |

A failed integrity assertion stops the affected check. Timing flags are preserved for review. A successful short run cannot confer long-duration or release qualification.

## What was measured

The local Apple M5 desktop used Chromium 160 with ANGLE Metal for GPU and playback measurements. Playwright WebKit 27.2 and Firefox 162 also ran the interaction journeys. The ordinary rendering path uses independent frames with [the selected optics and sampling](cloud-profiles.md#one-sky-four-ways-to-draw-it). The qualification route has the same weather field and measurements as the earlier viewer.

### Playback and graphics

The [playback runner](../tools/visual/clouds/qualifyPlayback.ts) measures completed sky submissions on a 1280 × 800 CSS viewport at 2× pixel density. It records every timestamp and simulation UTC, checks the entire run across checkpoint boundaries and compares early, middle and late thirds. GPU timers are off during uninterrupted playback. Separate half-second GPU windows revisit three representative simulation times after each 1× run. They cannot establish throttling or display refresh.

| Per profile             | Real duration in this run | Playback speed | Balanced p95 gap | Linear p95 gap |
| ----------------------- | ------------------------: | -------------: | ---------------: | -------------: |
| CL06 Moonlit Geminids   |                      60 s |             1× |          17.7 ms |        17.8 ms |
| CL02 Daylight           |                      15 s |             1× |          17.6 ms |        17.6 ms |
| CL07 Northern curtains  |                      15 s |             1× |          17.6 ms |        17.6 ms |
| CL28 Vanishing sunlight |                      15 s |            60× |          17.8 ms |        19.0 ms |
| Settled pause           |                      10 s |         Paused |       Zero draws |     Zero draws |

Across 12,600 draws the largest interval was 29.6 ms. No browser long task was reported in those windows. The maximum absolute difference between elapsed time and rate-adjusted sky time was under 3.3 ms. Use the [Gold desktop flags](gold/qualification.md) of 58 submissions/s, 20 ms p95, repeated gaps above 33.3 ms, 1.5 s clock drift and 50 ms camera response p95. Accelerated operation is a stress case.

The [timing sweep](../tools/visual/clouds/timeProfiles.ts) ran three matched rounds at each density for five stationary scenes and two live pans. The 168 windows include separate pacing runs. Entries below are milliseconds of added GPU cost over a matching clear sky. The lighting mean gives CL24, CL04 and the average of CL06 and CL22 equal weight. CL31 is an additional stress case. Compare within each density as workloads and GPU clocks can vary.

| Profile      | Lighting mean 1× / 2× | Worst stationary median 1× / 2× | Largest p95 difference 1× / 2× | Peak 2× solo textures |
| ------------ | --------------------: | ------------------------------: | -----------------------------: | --------------------: |
| Balanced 448 |           9.23 / 6.96 |                    10.97 / 8.19 |                   12.07 / 6.90 |             19.17 MiB |
| Linear 384   |           7.23 / 5.99 |                     8.91 / 7.35 |                   11.39 / 7.09 |             18.92 MiB |

The 2× lighting means reached the 7 ms intermediate objective. The [original stretch objectives](cloud-diagnostics.md#what-to-tackle-next) remain open. Differences between whole-frame percentiles do not measure an isolated pass. Linear's mean savings were 21.7% at 1× and 13.9% at 2×. Only CL22 at 1× cleared the paired variability check. Keep the Performance label unassigned. The texture estimates exclude driver memory and shared optical tables. Larger displays can exceed 20 MiB as seen in C.5.4.5.

### Edits and recovery

Each engine completed two [interaction cycles](../tools/visual/clouds/interactionJourney.ts), with two live one-second crossing windows per profile overall. These include a three-hour round trip, changed camera and profile, a seed and preset change, layer edits, eight regions, switching landscapes, portrait and landscape resize, forced 8-bit clouds, Clear, and 10× and 600× acceleration. The tests compare warmed buffer, texture, bitmap, program and worker counts. The graphics check restores a paused edited split view after forced context loss and compares the pixels and state. The pagehide and pageshow checks use synthetic events. Phone rotation, real backgrounding and lock remain untested.

| Engine                | Camera p95 | First placement |  Repeat | First submission after restore request |
| --------------------- | ---------: | --------------: | ------: | -------------------------------------: |
| Chromium              |    15.1 ms |         50.6 ms | 33.5 ms |                               133.7 ms |
| WebKit                |      17 ms |           64 ms |   33 ms |                                 122 ms |
| Firefox               |      17 ms |        1,205 ms |   32 ms |                                 221 ms |
| Firefox, Linear first |      16 ms |           76 ms |   33 ms |                                 224 ms |

Placement includes the settling frames. The initial edit increased tracked programs from nine to eleven on all three engines. The first Firefox CL06 replay had a p95 gap of 27 ms. With Linear first, all four Firefox replay windows were at or below 18 ms. A later launch may benefit from warm caches. Keep the original evidence and investigate on cold launches before changing shader preparation. Firefox logged a microtask ordering warning, a deprecated debug renderer query and the intentional context loss. The harness uses an isolated temporary Firefox home on macOS.

One additional 31.25 MiB texture appeared on the first nighttime run. A separate clear-sky control at 2560 × 1600 reproduced the same increase from +2 s to +7.991 s with zero cloud textures. It stayed allocated over rewind and repeat, consistent with the [meteor accumulation target](../src/renderer/flights.ts). Cloud payload stayed flat. This check explains the observed step without ruling out smaller or long-term leaks.

### Science and visual evidence

The [scientific check](../tools/visual/clouds/qualityScience.ts) repeats the same finite-distance calculation across profiles and a six-hour excursion. CL06 and CL22 use one Geminid under two weather conditions. Their cloudy peak shifts remained −3.25 and −78.15625 ms. Independent Watch Geminids and Watch Perseids flights with a controlled drifting cloud had shifts of +0.3125 and −124.3125 ms. These two additional cases use CPU calculations, with no historical weather claim. A finer sweep changed peak time by at most 0.025 ms and magnitude by less than 0.000064. All 120 uniform paths and 480 procedural sightlines passed. The maximum transmission change between sample counts was 0.263 percentage points.

The [gallery](../tools/visual/clouds/qualificationGallery.ts) compares 206 pairs plus ten Detail key images. The 422 lossless images include exact meteor bookmarks. At normal playback the short clips use 10 samples/s or 20 for crossings and flashes. CL03 compresses 20 seconds of wind into two seconds and CL28 compresses 30 minutes into two seconds. Quarter speed slows those same timelines. Use stepping to examine peaks separated by less than a display interval. The offline gallery is independent of the live benchmarks.

## Repeat or extend

Start the study server first. From the repository root, use a fresh evidence directory per attempt. The [runner](../tools/visual/clouds/qualifyClouds.ts) executes the CPU, GPU, playback, browser and visual jobs serially and then verifies the report. Add `--url http://127.0.0.1:<port>/` if using a different server port.

```sh
npm run qualify:clouds -- --quick --out release-evidence/c55-short
```

Open `index.html` in the output folder. The [offline verifier](../tools/visual/clouds/reportQualification.ts) recomputes metrics and checks capture hashes. To repeat the optional Firefox diagnostic and include it alongside the original evidence, run the following against that same assessment.

```sh
npm run qualify:cloud-interaction -- --engine firefox --cycles 2 --linear-first --out release-evidence/c55-short/firefox-reverse
npm run report:cloud-qualification -- --out release-evidence/c55-short
```

**Full-duration work remains pending.** The explicit `--full` option with a fresh directory selects 30 minutes of Balanced nighttime observation, ten matched minutes of Linear, five minutes per profile each of daylight and aurora, a one-minute sunset and a one-minute pause per profile. It also requests four GPU rounds, 20 interaction cycles in Chromium, two in each additional browser and longer visual recordings. Check the first ten matched minutes and late Balanced performance separately. Keep physical phones pending until there is a separately approved, reachable build. Production and mobile readiness require their own evidence.
