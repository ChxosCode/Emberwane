# Gold C.5.5 — Desktop performance qualification

[Gold tracker](README.md#progress-tracker) · [Repeat the checks](verification.md#performance-qualification) · [C.5.1 reference](performance.md) · [Device checks](device-journeys.md#coverage)

**Candidate `55d7dcf` · December 19, 2026.** The reference machine was an Apple M5 MacBook Air on AC power with macOS 27.2.1, Node 26.13.1, Playwright 1.66.0 and Chromium 160.0.8195.19 using ANGLE Metal. The timing runs used local production files. Timestamps count sky submissions to WebGL. Measuring displayed frames, battery life or thermal throttling requires separate hardware evidence.

**In progress.** The reference observation passed. The separate Perseids, erosion, seek and graphics recovery checks are pending.

## Sustained observation

The default Geminids sky submitted 108,074 catalog draws over 30 minutes at 1×. The clock advanced within one displayed second of elapsed time. The difference was 161 ms using whole-second UTC readings. The ten-second settled pause recorded zero draws and no clock movement.

| Window         | Submissions/s | Interval p95 | Longest gap |
| -------------- | ------------: | -----------: | ----------: |
| Minutes 1–5    |         60.00 |      18.3 ms |     24.2 ms |
| Minutes 13–17  |         60.00 |      18.3 ms |     22.9 ms |
| Minutes 26–30  |         60.00 |      18.2 ms |     24.4 ms |
| All 30 minutes |         60.00 |      18.3 ms |     24.4 ms |

Combining the raw timestamps across minute boundaries showed no gaps over 33.3 ms. No browser long tasks were recorded. Tracked textures stayed at 127.3 MiB while the sampled main browser heap ranged from 16.5 to 43.9 MiB.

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

## Verification and local evidence

The clean source run passed 1,247 unit tests in 176 files, 422 development cases, 45 packaged cases, five upgrade cases, the scientific reference and runtime checks, 23 Python tests and visual comparison of 42 stills, 35 controls and three clips. The Pages-path build passed its four packaged tests. Playwright Chromium, Firefox 162 and WebKit 27.2 each passed eight cases across the two mounts. No browser suite reported a ResizeObserver diagnostic.

The benchmark copy matched all 53 root files (8,560,203 bytes). SHA-256 inventories follow.

- Root and timing build `afc84c8b7dfead41cae487ee59abd952333fbf4bad93946cfa504007cb32d8d2`
- Pages build `ebadb5dfb7c2ce90a9708891b3751e2ce3cb62bef2a0f9c3bd9c4ed1d0679404`

Local evidence is retained under the ignored `release-evidence/` directory. Use the [verification commands](verification.md#performance-qualification) for a new candidate.

| Report                | Directory                                       |
| --------------------- | ----------------------------------------------- |
| Clean release         | `2026-12-19T23-22-47.676Z-release-1f60906a`     |
| Pages path            | `2026-12-19T23-44-33.940Z-pages-11b74a00`       |
| Cross-browser         | `2026-12-19T23-45-01.246Z-browsers-a58f6312`    |
| Extended measurements | `2026-12-19T23-46-00.463Z-performance-a16e6c47` |
