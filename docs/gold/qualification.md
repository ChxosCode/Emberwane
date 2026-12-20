# Gold C.5.5 — Desktop performance qualification

[Gold tracker](README.md#progress-tracker) · [Repeat the checks](verification.md#performance-qualification) · [C.5.1 reference](performance.md) · [Device checks](device-journeys.md#coverage)

**Candidate `55d7dcf` · December 19, 2026.** The reference machine was an Apple M5 MacBook Air on AC power with macOS 27.2.1, Node 26.13.1, Playwright 1.66.0 and Chromium 160.0.8195.19 using ANGLE Metal. The timing runs used local production files. Timestamps count sky submissions to WebGL. Measuring displayed frames, battery life or thermal throttling requires separate hardware evidence.

**Desktop qualification passed.** Both showers sustained 60 submissions per second on the reference Mac. Startup met every target. The primary remaining performance risk is the delay when seeking through a [Thermal erosion sky](#thermal-erosion-and-graphics-recovery).

The acceptance thresholds apply to ordinary observation. The [qualification checks](../../tools/release/performance/qualification.ts) flag individual startup misses, camera p95 over 50 ms, initial Flight or Recovery feedback over 100 ms, rates below 58 submissions/s, p95 intervals over 20 ms and repeated gaps over 33.3 ms. They also flag clock divergence over 1.5 s and changes to warm prairie texture or worker counts. Erosion, 3600× and CPU slowdown have separate stress measurements.

## Sustained observation

The default Geminids sky submitted 108,074 catalog draws over 30 minutes at 1×. The clock advanced within one displayed second of elapsed time. The difference was 161 ms using whole-second UTC readings. The ten-second settled pause recorded zero draws and no clock movement.

| Window         | Submissions/s | Interval p95 | Longest gap |
| -------------- | ------------: | -----------: | ----------: |
| Minutes 1–5    |         60.00 |      18.3 ms |     24.2 ms |
| Minutes 13–17  |         60.00 |      18.3 ms |     22.9 ms |
| Minutes 26–30  |         60.00 |      18.2 ms |     24.4 ms |
| All 30 minutes |         60.00 |      18.3 ms |     24.4 ms |

Combining the raw timestamps across minute boundaries showed no gaps over 33.3 ms. No browser long tasks were recorded. Tracked textures stayed at 127.3 MiB while the sampled main browser heap ranged from 16.5 to 43.9 MiB.

A separate five-minute Watch Perseids visit at 1× held 60.00 submissions/s. The p95 interval was 18.8 ms, the largest gap 28.7 ms and the difference between clock and elapsed time 110 ms. One minute paused produced no draws or clock advance.

## Startup and interaction

All 12 cold visits and 12 warm visits met the [startup targets](performance.md#performance-targets-for-discussion). The action was a five-degree camera turn. Each cell gives the median time from navigation until the changed sky was drawn across three visits, followed by the slowest visit.

| Profile                   |     10 Mbps cold |      4 Mbps cold | 10 Mbps warm |  4 Mbps warm |
| ------------------------- | ---------------: | ---------------: | -----------: | -----------: |
| High, 1280 × 800, DPR 1   | 2,199 / 2,204 ms | 4,707 / 4,724 ms | 193 / 200 ms | 191 / 194 ms |
| Compact, 390 × 844, DPR 2 | 1,332 / 1,343 ms | 2,706 / 2,709 ms | 116 / 120 ms | 117 / 125 ms |

The narrowest margin was 276 ms on High at 4 Mbps. The [C.5.1](performance.md#opening-the-sky) median of 4,917 ms fell to 4,707 ms. The delayed survey stayed out of the opening crossing. Each of the six ordinary visits and three compact visits under 4× CPU slowdown recorded 60 submissions during the peak second. The touch viewport still uses the Mac GPU.

- Continuous dragging took 4.0 ms at p95 from input to the next catalog submission. Wheel and keyboard inputs took 10.7 ms at p95. The desktop goal is 50 ms.
- All 12 Flight selections provided feedback within 38.1 ms. Guided first visits took about 585 ms to become usable. Live first visits took about 38 ms.
- Recovery acknowledged the new gaze within 3.8 ms across 20 trials. Applying the replacement history took a median 369 ms. Only the initial response is subject to the 100 ms goal.
- Nineteen returns to the original sky finished in 37–40 ms. Cycle 18 took 288 ms including automation waits. The browser recorded 47 ms of task time and no long task during that action. Check for recurrence if the delay becomes noticeable. This sample cannot identify the cause.

## Stress and resource use

The 80 isolated switches recorded zero browser long tasks. On High, median time to the first new draw was 99 ms for Open Prairie and 88 ms for Mountain Valley. On Compact it was 28 and 34 ms respectively. The largest gap between animation callbacks was 32.9 ms. The previous [paired valley study](pacing.md#switching-landscapes) recorded a median longest gap of 27.8 ms on High. This run recorded 28.5 ms.

In a separate 20-cycle session, each round visited both landscapes, edited a Thermal flight, solved a 137-track erosion case, stepped Train, revised Recovery and restored the paused observation. On cycles 2–20, the same Open Prairie checkpoint always had 10 tracked textures totaling 127.3 MiB and one worker. Mountain Valley held 144.1 MiB. Each landscape swap peaked at 212.3 MiB, down from 243.6 MiB before the [C.5.4 Train change](gold-c.md#c54-light-pass). Measure at the next landscape change because the restored observation controls can appear before the last Train texture is released.

Main browser heap at the prairie checkpoint ranged from 23.4 to 58.3 MiB and backing storage from 43.4 to 128.1 MiB. The separate worker benchmark recorded a maximum 137.35 MiB of combined packed trajectories for Geminids erosion. Each of the four shower and structure combinations ended at the same packed size across its three repeats. Different counters cover different resources and moments. These observations cannot establish a total memory ceiling or rule out small leaks.

The low-radiant Perseids reached a median 42.4 submissions/s at 3600× and recovered to 59.9/s at 1×. The [C.5.3 comparison](pacing.md#measured-results) measured 41.8/s at 3600×. Accelerated navigation is a stress case. Intact Thermal playback submitted 600 draws in ten seconds without waiting for trajectory coverage.

### Thermal erosion and graphics recovery

[The recovery probe](../../tools/release/performance/recovery.ts) opened the Geminids on December 14, 2026 at 08:00 UTC with Thermal and erosion enabled. During one wall minute at 1×, the sky submitted 59.83 draws/s with a 17.5 ms p95 interval. Three waits for trajectory coverage totaled 242 ms. One reached 192 ms, matching the longest gap between submissions. The displayed clock advanced 59 whole seconds.

| Paused destination relative to 08:00:59 UTC | Click to last observed draw at the covered destination |
| ------------------------------------------- | -----------------------------------------------------: |
| +10 s                                       |                                               3,470 ms |
| +20 s                                       |                                               3,722 ms |
| +10 s on rewind                             |                                                  42 ms |
| Original time                               |                                               1,905 ms |

After returning to the starting cursor, the test forced WebGL context loss and restoration. The first catalog submission followed the restore request by 37 ms. The paused UTC, camera direction, field of view and a central 140 × 130 CSS pixel sky crop matched before the seeks, after rewind and after restoration. The settings still showed Thermal and erosion.

**Follow-up.** Preserve the distinction between acknowledgment and completed work. The slowest ten-second step needed 3.72 seconds for coverage. A future numerical performance pass should measure worker queue time, solution cost and retained coverage around the destination before changing the memory policy. These four seeks demonstrate a real wait and correct recovery. They do not establish a latency distribution.

## Scope and handoff

This completes the local desktop portion of C.5.5. Keep the phone target of 30 FPS, real tab and lock transitions, battery use, thermal behavior and device memory pressure open for [physical testing](device-journeys.md#coverage). Synthetic lifecycle events passed on desktop. The browser matrix checks functionality across engines. Only Chromium was timed. The tester deployment, [motion review](gold-c.md#motion-review), [deferred checks](README.md#deferred-checks) and release decision remain separate.

## Verification and local evidence

The clean source run passed 1,247 unit tests in 176 files, 422 development cases, 45 packaged cases, five upgrade cases, the scientific reference and runtime checks, 23 Python tests and visual comparison of 42 stills, 35 controls and three clips. The Pages-path build passed its four packaged tests. Playwright Chromium, Firefox 162 and WebKit 27.2 each passed eight cases across the two mounts. No browser suite reported a ResizeObserver diagnostic.

The tooling follow-up `dc97901` passed `npm run check` with 1,253 unit tests, including six new qualification tests. Its root output matched the tested application byte for byte. All 19 qualification stages passed. A separate negative check paired the release with an older performance run and correctly stopped before launching a browser.

The benchmark copy matched all 53 root files (8,560,203 bytes). SHA-256 inventories follow.

- Root and timing build `afc84c8b7dfead41cae487ee59abd952333fbf4bad93946cfa504007cb32d8d2`
- Pages build `ebadb5dfb7c2ce90a9708891b3751e2ce3cb62bef2a0f9c3bd9c4ed1d0679404`

Local evidence is retained under the ignored `release-evidence/` directory. Use the [verification commands](verification.md#performance-qualification) for a new candidate.

| Report                | Directory                                         |
| --------------------- | ------------------------------------------------- |
| Clean release         | `2026-12-19T23-22-47.676Z-release-1f60906a`       |
| Pages path            | `2026-12-19T23-44-33.940Z-pages-11b74a00`         |
| Cross-browser         | `2026-12-19T23-45-01.246Z-browsers-a58f6312`      |
| Extended measurements | `2026-12-19T23-46-00.463Z-performance-a16e6c47`   |
| Desktop qualification | `2026-12-20T00-23-35.179Z-qualification-18f5792d` |
