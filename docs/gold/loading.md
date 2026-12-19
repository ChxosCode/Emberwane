# Gold C.5.2 — Startup and resource loading

[Gold progress](README.md#progress-tracker) · [C.5 priorities](gold-c.md#c5-performance) · [C.5.1 reference](performance.md#reference-results)

## Results on the reference Mac

**Startup improved on all four profiles.** The largest gain came from reducing the size of the Open Prairie horizon data while preserving the original decoded pixels. Parallel decoding helped repeat visits. The two Flight scheduling experiments offered no reliable improvement, so the application retains its existing inspection sequence.

Candidate `9576f4b` ran on the Apple M5 MacBook Air with Chromium 160, Metal, Playwright 1.66.0 and Node 26.13.1. Three cold and warm pairs per profile used the same settings as [C.5.1](performance.md#opening-the-sky). Times below run from navigation to the first catalog submission with the changed camera angle. They are local measurements. The Compact profile emulates a touch viewport on the Mac.

| Landscape | Mbps | C.5.1 cold median | C.5.2 cold median | C.5.2 cold worst | C.5.2 warm median | C.5.2 warm worst |
| --------- | ---: | ----------------: | ----------------: | ---------------: | ----------------: | ---------------: |
| High      |   10 |           2.290 s |           2.185 s |          2.195 s |           0.184 s |          0.190 s |
| High      |    4 |           4.917 s |           4.693 s |          4.695 s |           0.185 s |          0.194 s |
| Compact   |   10 |           1.422 s |           1.324 s |          1.325 s |           0.123 s |          0.125 s |
| Compact   |    4 |           2.913 s |           2.692 s |          2.693 s |           0.115 s |          0.117 s |

The median margin at 4 Mbps on High grew from 83 ms to 307 ms. Before controls appeared, the 13 cold subresources totaled 2,072,234 encoded bytes on High and 1,118,164 on Compact. Both dropped by 102,207 bytes. Each visit loaded one panorama. With the Milky Way survey included, all 14 resources came from cache on the warm visits.

The 4 Mbps visit with no camera input received the delayed survey at 08:01:27 UTC. Its first texture upload occurred 7.983 seconds after the first catalog draw, beyond the protected crossing and wake samples. The crossing second included 60 catalog submissions with a largest gap of 26.2 ms.

The [matched viewport diagnostic](#how-to-repeat-the-measurements) yielded cold medians of 4.688 seconds on High and 2.692 seconds on Compact at 4 Mbps. At 10 Mbps those times were 2.195 and 1.328 seconds. Every change respected the selected tier. There is no temporary low resolution image or second download in the successful opening.

### Time from selection to Flight

| Route          | Visit  | Median initial feedback | Median complete view | Worst complete view |
| -------------- | ------ | ----------------------: | -------------------: | ------------------: |
| Guided Thermal | First  |                 16.8 ms |             554.5 ms |            568.4 ms |
| Guided Thermal | Repeat |                 21.0 ms |             550.4 ms |            551.2 ms |
| Live Empirical | First  |                 38.4 ms |              38.4 ms |             39.5 ms |
| Live Empirical | Repeat |                 13.7 ms |              19.1 ms |             20.3 ms |

The guided inspector script arrived in a median 15.1 ms on first use. The surrounding sky reply arrived 548.8 ms after the click. Loading code earlier would have little effect on this wait. These readings refine the measurement boundary. The difference from the older 813 ms figure does **not** represent a speedup.

## What changed

**A smaller scientific mask.** The [Open Prairie generator](../../tools/generate-prairie.mjs) verifies that each pixel has three equal color values. It stores one grayscale value and the original alpha channel in a standard PNG. This reduces the horizon file from 155,125 to 52,839 bytes. All 11,927,552 decoded RGBA bytes matched the original, including fully transparent pixels. Both panorama files, obstruction revision 1, the packed mask checksum and every terrain sample are unchanged. See [reproduction and provenance](../prairie-assets.md).

**Parallel decoding.** [Landscape loading](../../src/renderer/skyAssets.ts) starts bitmap decoding as soon as the panorama arrives. The observer still waits for the verified mask and catalog before showing the astronomical view. On a cold visit the mask generally finished first. On a warm visit, a cached image could previously wait for the mask to finish before decoding began. The loader releases unused bitmaps even if a mask fails or a canceled visit has a pending decode. The existing image fallback and the Compact retry on High allocation failure stay in place.

**Fictional stars on demand.** The [sky renderer](../../src/renderer/sky.ts) creates the demo geometry on the first fictional frame, preserving the original random sequence. Until then it avoids two arrays totaling 1,640,000 bytes. Repeated visits reuse that geometry and renderer disposal releases it. The initial switch to the fictional sky now includes that one-time cost. Filling the arrays directly reduced the median from 21.2 to 19.3 ms in eight paired local visits. A separate six-pair trial measured 15.8 ms with the previous eager setup. Direct demo startup remained comparable. The demo still loads the shared catalog and panorama, skips the survey and defers the horizon.

### Isolating the effects

Each column adds one change to the preceding build. The numbers are median milliseconds from navigation to a changed camera draw. Each profile had three cold and warm pairs. The order of the four builds alternated each round on the same Mac. The experimental builds preceded the final cancellation guard and direct array writes. Use the committed candidate results above for the final timings.

| Visit | Tier    | Mbps | Unchanged | Smaller mask | Parallel decode | Deferred demo |
| ----- | ------- | ---: | --------: | -----------: | --------------: | ------------: |
| Cold  | High    |   10 |     2,263 |        2,189 |           2,187 |         2,187 |
| Cold  | High    |    4 |     4,896 |        4,701 |           4,693 |         4,683 |
| Cold  | Compact |   10 |     1,405 |        1,345 |           1,341 |         1,336 |
| Cold  | Compact |    4 |     2,900 |        2,674 |           2,684 |         2,681 |
| Warm  | High    |   10 |       213 |          215 |             194 |           184 |
| Warm  | High    |    4 |       213 |          217 |             197 |           183 |
| Warm  | Compact |   10 |       144 |          143 |             122 |           120 |
| Warm  | Compact |    4 |       143 |          147 |             119 |           120 |

The mask accounted for most of the cold gain. Parallel decoding helped warm visits across all four profiles. Small changes of a few milliseconds varied between runs. The allocation saving is the strongest reason for delaying demo geometry.

### Experiments left out

**Stellar identifiers.** The names bundle accounted for 48,262 encoded bytes in the baseline preview. An offline trial stored the differences between successive HIP identifiers, then recovered the exact original CSV with all 8,870 rows. Gzip size for the CSV fell from 43,647 to 29,099 bytes. That difference represents about 29 ms of ideal transfer at 4 Mbps, before decoding and bundle costs. The additional format and maintenance cost were hard to justify. Names, search, ordering, licensing and synchronous lookups stay unchanged.

**Waiting for the peak.** A first guided visit started the interval containing entry at 08:01:26.533 UTC and superseded it when the calculated peak fell in the next second. Waiting for the peak eliminated those cancellations but raised median readiness from 568 to 601 ms across five alternating pairs. Completed discovery work can already help the next request. A canceled request alone does not establish wasted computation.

**Starting coverage in the selection handler.** Starting the same request before the next animation frame moved first-visit readiness from 568.5 to 568.3 ms and repeat readiness from 551.2 to 550.9 ms across eight alternating pairs. Those differences fall within normal variation. Both trials were removed. Flight keeps the existing scheduling, memory policy and complete sky requirement.

**Playback handoff.** An early diagnostic started before the progress dialog closed and counted part of the loading wait. The corrected probe starts at the Play click with the sky ready. In three runs per rate, the next second appeared in 301–304 ms at 1× and 2,902–2,905 ms at 0.1× with no observed coverage holds. The simulated distance to the boundary was 289 ms.

## Verification and local evidence

The reference, experiment and final measurements used the same encoded resources within each build. Use the per-file hashes to identify the measured artifact. Normal startup and tier comparisons are separate runs. Battery life, device temperature and physical phone speed remain open.

| Local record under `release-evidence/`          | Contents                                                                                                          |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `2026-12-19T21-31-58.853Z-performance-162fe847` | Original C.5.1 artifact with the new probes before changes.                                                       |
| `c52-comparison-20261219-2133`                  | Alternating experimental builds and raw samples. Use `playback.ndjson` for the corrected playback boundary check. |
| `2026-12-19T21-47-15.158Z-performance-540136b0` | Candidate loading study, 24 startup visits, 12 inspections and the delayed survey.                                |
| `2026-12-19T21-49-08.735Z-performance-a8cd11b4` | Candidate fixed viewport study, 24 visits.                                                                        |
| `2026-12-19T21-50-49.685Z-release-aac58c0c`     | Production release suite with scientific and visual comparisons.                                                  |
| `2026-12-19T22-12-26.787Z-pages-dc3ac0bc`       | Pages build, inventory, local delivery and browser checks.                                                        |
| `2026-12-19T22-12-55.669Z-browsers-869d133a`    | Chromium, Firefox and WebKit on both builds.                                                                      |

The matching root distribution contains 53 files totaling 8,819,739 bytes. Its SHA-256 inventory digest is `3a2b1a5693afadf0471d6c5b938594379184644dd01b331613380dd8b2c7c38c`. The Pages build contains 53 files totaling 8,820,059 bytes, digest `2d92d521ef075fca72a8902baee3a7f5669a8546895bce68c60f177c5975519b`. The [Gold release plan](README.md#progress-tracker) tracks the remaining work. No deployment is part of this assessment.

## How to repeat the measurements

Use a root production build with `VITE_BASE_PATH` unset. Keep other tests, recordings and profilers idle. Run the commands separately from the project root.

```sh
npm run bench:performance -- --only=loading
npm run bench:performance -- --only=tiers
npm run bench:performance -- --only=flight --repeats=5
```

Each run checks the distribution and saves an isolated copy, a summary, a Markdown report and the [raw samples](performance.md#reproduce-the-assessment) in a fresh local evidence directory. The first command covers normal Auto startup, guided and live inspections and an uninterrupted crossing on a slow connection. The second holds 1280 × 800 and DPR 1 fixed. It compares Auto with a fine pointer (High) and a coarse pointer (Compact). The third repeats the inspection checks on their own.

**Startup.** The [startup probe](../../tools/release/performance/startup.ts) uses 80 ms latency at 4 and 10 Mbps and a fresh browser context for each cold and warm pair. It checks the requested panorama and horizon, flags duplicate resource paths and verifies a 349° to 354° change in the submitted camera transform. No camera input is sent during the separate [late survey check](../../tools/release/performance/lateSurvey.ts). That check delivers the survey during the crossing, verifies that the transition waits, and checks the subsequent sky and featured prompt.

The resource list records completed same-origin requests through survey settlement. Encoded body sizes exclude headers. Warm cache hits can have full encoded sizes and zero network transfer. The horizon time includes decoding, readback and the synchronous mask check. Upload duration is the time spent submitting graphics commands through mipmap generation. GPU execution and physical display latency require separate measurements.

**Flight.** The [Flight probe](../../tools/release/performance/flight.ts) starts at the selection event. In each fresh context it opens the meteor, leaves it and repeats the same visit. The guided route opens **Explore → Inspect a Geminid** at the Thermal peak. The live route uses **Inspect featured Geminid** from the opening shower panel at the Empirical peak. Keep the existing [P10 workspace journey](../../tools/release/performance/workspaces.ts) for comparison. Its 813 ms reference includes the time the test driver spent locating and clicking a moving control.

The raw record separates initial feedback, script response, inspector mount, the selected peak with Play enabled, sky coverage, rendering and usable controls. A missing script time on repeat means the loaded module was reused. The guided sky needs a validated exposure for the calculated peak. The live Empirical sky has no such worker dependency. Worker times include scheduling and delivery. Do not add overlapping measurements. The readiness metric waits for both the catalog and meteor draw and the usable controls.

**Behavior to retain.** Browsing Explore by pointer or keyboard starts no guided preparation. Resolve any warning about edited work before loading the example. The progress dialog keeps Flight inaccessible until the sky is ready. The guided Thermal peak at 08:01:27.711 UTC is 289 ms before the next second of coverage. Check immediate playback at 1× and 0.1×, stepping in both directions, replay, failure recovery and restoration of the original sky. The opening Empirical peak remains 08:01:27.462 UTC.
