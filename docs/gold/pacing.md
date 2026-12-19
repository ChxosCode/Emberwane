# Gold C.5.3 — Rendering and frame pacing

[Gold tracker](README.md#progress-tracker) · [Original measurements](performance.md#reference-results) · [Startup and resource loading](loading.md)

## Measured results

**The recurring Mountain Valley stall was mostly horizon processing.** In the paired runs, the median longest delay between browser frame opportunities fell from 58.7 to 27.8 ms at High. Total time until the new High view appeared stayed near 90 ms because decoding that panorama was still the longest part of the switch. Compact could display the new view sooner.

### Switching landscapes

The C.5.2 reference and C.5.3 candidate used the same Mac, Chromium 160 with ANGLE Metal, 1280 × 800 CSS pixels at DPR 2, and a paused Geminid sky. Three rounds alternated build order, with five trips per tier per round. Each cell below reports the median of 15 switches in milliseconds, previous → current.

| Destination     | Tier    | Mask processing | First new sky draw | Longest callback gap |
| --------------- | ------- | --------------: | -----------------: | -------------------: |
| Mountain Valley | High    |     48.3 → 20.7 |        89.6 → 89.5 |          58.7 → 27.8 |
| Mountain Valley | Compact |     48.2 → 20.6 |        65.6 → 34.1 |          58.5 → 27.4 |
| Open Prairie    | High    |      20.6 → 9.3 |      101.3 → 100.4 |          24.6 → 20.9 |
| Open Prairie    | Compact |      20.0 → 8.6 |        30.1 → 29.6 |          23.7 → 15.9 |

All 30 reference switches into the valley had a gap above 33.3 ms. One candidate switch reached 33.9 ms. Chrome reported five long tasks on the reference and zero on the candidate during those switches. The earlier [C.5.1 workspace journey](performance.md#repeated-edits-and-landscape-changes) included other activity. These comparisons isolate landscape changes.

Three changes account for the improvement.

- The [horizon summary](../../src/landscapes/obstruction.ts) now skips rows known to have the same coverage across eight adjacent columns. It still integrates each tree gap in the original order. This change alone reduced median High valley mask time from 50.6 to 28.2 ms in the initial trial.
- The shared [offline PNG writer](../../tools/landscapes/mask-png.mjs) reduces the valley mask by 261,476 bytes while preserving every decoded pixel. This helped both transfer and readback. In the next comparison it reduced median High valley canvas work from 17.2 to 13.8 ms.
- The [reader](../../src/observer/terrain.ts) packs the bits directly from each canvas strip. It eliminates a 6.38 MiB temporary valley array and a 2.84 MiB prairie array. In the same experiment the remaining High valley processing time outside canvas calls fell from 11.4 to 7.3 ms. Total graphics memory and energy consumption require separate qualification.

### Accelerated observation

The low-radiant Perseid view increased from **26.6 to 41.8 catalog submissions per second** at 3600×. The median run p95 interval dropped from 45.3 to 28.3 ms. All three reference windows had at least 19 gaps above 33.3 ms. The paired candidate windows had none. Both versions returned to 59.9 submissions per second at 1×. The candidate still draws fewer than 60 frames per second under this exceptional load.

These browser windows began between 02:25 and 02:31 UTC for the reference and around 02:19 UTC for the candidate. The clock continues while the test confirms the rate change. To remove that timing difference, three additional CPU trials sampled identical UTC instants with `bench:flights`. Median run p95 at 3600×, including retrieval and light integration, was as follows.

| Stream and site           | Reference |    C.5.3 |
| ------------------------- | --------: | -------: |
| Geminids · Chicago 08 UTC |   2.58 ms |  2.11 ms |
| Perseids · Chicago 02 UTC |  20.36 ms | 12.19 ms |
| Perseids · Chicago 08 UTC |   4.30 ms |  3.20 ms |
| Perseids · Equator 08 UTC |  15.93 ms |  9.10 ms |
| Perseids · 40° S 08 UTC   |  17.67 ms |  7.02 ms |

The [arrival generator](../arrivals.md#regional-queries-during-accelerated-playback) reuses only the common portion of the deterministic keys in each block. It skips tiles outside either padded projection disk. Physics, population rates, mass thresholds, exposure and the final intersection test remain unchanged. Exact comparisons with the original code matched 2,832 flights in 520 windows, 23,676 global arrivals and 15,448 regional arrivals across the same queries. Counts include repeat visits and overlapping regions.

When neither sunlight nor moonlight contributes to the sky background, two unchanged [lighting tables](../sky-rendering.md#from-observing-conditions-to-the-gpu) can stay on the GPU. Three paired 2.5-second runs of the dark Geminid sky at 60× eliminated all 302 repeated table uploads per run. Both versions stayed near 60 draws per second. The benefit here is less work. The Moon and Sun still move. The tests compare every stored word with a fresh evaluation after changes in lighting and observing conditions.

### Confirmation on the committed build

The isolated candidate run used ten trips per quality setting. None of its 40 switches produced a browser long task. For High valley switches the worst callback gap was 35.0 ms, and the median was 28.6 ms. A High switch can still take about 90 ms to show the new scene. The renderer continues to show the existing landscape and holds the observation until the replacement is ready.

Three additional accelerated visits produced 41.2–41.5 catalog draws/s. They covered 02:18:45–03:21:28, 02:16:23–03:19:33 and 02:18:33–03:21:42 UTC, respectively. One gap exceeded 33.3 ms across these three steady windows. Input to the next catalog draw ranged from 30.0 to 54.8 ms when selecting 3600× and from 13.8 to 18.4 ms when returning to 1×. Each visit resumed at 59.9 draws/s and produced zero draws after pause settled.

- **Opening Geminid.** Six desktop openings at DPR 1 and 2 each submitted 60 catalog draws in the crossing second. No crossing interval exceeded 19.4 ms. Three constrained touch openings also recorded 60 submissions during the crossing second. The separate 4 Mbps run verified that the late Milky Way upload waited through the crossing.
- **Exploration.** The featured Perseid, camera drag, zoom, Detailed sky with guides and magnified Moon recorded 59.9–60.2 submissions/s. Input to next draw p95 was 3.5 ms during the ordinary drag, 11.3 ms for wheel and keyboard movement, and 2.3 ms while dragging with guides. The later guided Perseids at 3600× reached 59.9 submissions/s with a 20.8 ms p95 interval. The 02 UTC case remains the more demanding one.
- **Remaining limits.** The browser measurements come from one Apple M5 MacBook Air with Chromium 160 and Metal. They measure submitted work. Physical phone speed, battery life, graphics memory pressure and native display presentation remain separate checks.

## Verification and evidence

Local candidate `b4349c5` was measured against the C.5.2 root build. Its 53 root files total 8,559,975 bytes. Both performance reports were regenerated from the raw samples and matched the originals. Their artifact digest matched the isolated release build. The separate Pages build contains 53 files totaling 8,560,295 bytes.

| Record under `release-evidence/`                 | Coverage                                                                                                                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `c53-20261219T2227/`                             | Paired experiments, build digests, fixed UTC timings and independent equivalence checks. Compare `matched.ndjson` groups `base` and `disk` for the reference and final renderer. |
| `2026-12-19T22-42-43.083Z-performance-321980b4/` | Forty landscape switches, three constrained openings, three accelerated visits and returns to pause.                                                                             |
| `2026-12-19T22-43-42.559Z-performance-19c93edd/` | Desktop openings, guided meteors, camera, guides, Moon, late survey, suspension and GPU sample.                                                                                  |
| `2026-12-19T22-45-35.335Z-release-db899824/`     | Full root verification including deterministic playback, science and visual checks.                                                                                              |
| `2026-12-19T23-07-43.222Z-pages-36840f79/`       | Local Pages validation.                                                                                                                                                          |
| `2026-12-19T23-08-11.051Z-browsers-86d44694/`    | Chromium, Firefox and WebKit on both distributions.                                                                                                                              |

Both generators reproduced the two horizon masks and all four WebP files. The release suite checked 42 stills, 35 sky controls and three clips. The deployed tester revision and tags remain unchanged. The [Gold tracker](README.md#deferred-checks) lists the outstanding human and device work.

## Reproduce the checks

Use a root production build on an idle machine with `VITE_BASE_PATH` unset. Run each command separately. Keep display density, browser version and GPU backend fixed when comparing builds.

```sh
npm run bench:performance -- --only=pacing --cycles=10 --repeats=3
npm run bench:performance -- --only=sky
npm run bench:flights
```

Open `performance.md` in the printed evidence directory. The [benchmark](performance.md#reproduce-the-assessment) also saves stage results, build hashes, environment and raw samples. Timing comparisons require a matching device. Behavior checks cover missing draws, clock continuity, correct landscape selection and settled idle.

- **Landscape switches.** The [switch probe](../../tools/release/performance/switches.ts) pauses the default observation, lowers the camera and selects Mountain Valley and Open Prairie in turn at High and Compact. Each cycle includes one round trip per tier. It uses the same 1280 × 800 viewport at DPR 2. The clock must remain fixed. The existing P09 journey still measures the full interface interaction during repeated workspace visits.
- **Accelerated playback.** The [Chicago stress case](../../tools/release/performance/lowRadiant.ts) starts the Empirical Perseids at 02:00 UTC on August 13, 2026, with seed 837294 and 0.022 mg minimum mass. The radiant is low and the search covers a wide part of the atmosphere. The test separates 1×, the change to 3600×, about one second of accelerated observation, the change back, settled 1× playback and pause. Compare steady rates independently of the short input transitions. The exact accelerated UTC windows depend on frame pacing and appear in the report.
- **Constrained opening.** The pacing group also runs untouched opening Geminids in a 390 × 844 touch viewport at DPR 2 with a 4× CPU slowdown. This still uses the desktop GPU. Physical phone checks remain deferred.
- **Ordinary sky.** The sky group measures desktop crossings at two pixel densities, a late Milky Way survey, the guided Perseid, camera movement, zoom, labels, the Moon and background suspension. The isolated GPU timer covers a separate workload.
- **Fixed simulation times.** The [flight benchmark](../../src/simulation/flights/flights.bench.ts) runs the same 60 simulated frame positions across the accelerated hour on each build. It includes retrieval and exposure integration. Browser layout, input and GPU work are measured separately.

### Reading the timings

During a landscape change the simulation intentionally holds the last observation. The switch measurement starts at the selector change and ends at the first catalog submission with the replacement landscape installed. A test callback measures how long the browser goes between frame opportunities during that hold. A browser long task and a missed frame are different signals. Several short tasks can delay a frame without meeting the long task threshold.

Mask time begins at the first draw of the decoded mask onto the strip canvas and includes readback, packing, summaries and verification. Decode measures the panorama bitmap promise, which can overlap the mask and include waiting for the main thread. Upload measures command submission through mipmap generation. Avoid adding these overlapping values. The first frame timestamp describes submission, without a GPU finish or readback that would disturb the timing.

Sky measurements count catalog submissions on the real observation clock. The interval p95 is the duration at or below which 95% of the complete intervals fell. The browser can present fewer frames. At 3600×, even a 60 Hz display advances one simulated minute per frame. Fast playback is useful for finding a time. Return to 1× and rewind to examine individual meteors.
