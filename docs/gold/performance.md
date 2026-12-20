# Gold C.5.1 — Performance assessment

[Gold tracker](README.md#progress-tracker) · [C.5 scope](gold-c.md#c5-performance) · [Verification](verification.md#performance-assessment)

**The default sky held 60 catalog submissions per second over 30 minutes.** The most useful follow-ups are the small startup margin at 4 Mbps, repeated long tasks on two transitions and memory peaks when swapping landscapes after a Train visit.

[Reference results](#reference-results) · [Next investigations](#what-to-investigate-next) · [Reproduce the assessment](#reproduce-the-assessment)

The [C.5.2 loading study](loading.md) extends this baseline with individual resources, matched panorama sizes, guided and live Flight timing and a delayed survey during the opening meteor.

The [C.5.3 frame pacing study](pacing.md) adds controlled landscape switches at both quality settings, a low radiant at 3600× and a touch viewport with slower CPU execution.

The [C.5.5 desktop qualification](qualification.md) repeats these measurements on the selected production build and adds separate checks for erosion, seeks and graphics recovery.

## Reference results

**December 19, 2026 · C.5.1.** The benchmark ran on an Apple M5 MacBook Air with Playwright 1.66.0, Chromium 160.0.8195.19, ANGLE Metal and Node 26.13.1. A clean local checkout of `fed33f1` produced 53 files totaling 8,921,802 bytes. The root inventory digest `87415f2108ec3ef018186b8a35c6d92afcd633fe66177c7634fbe08174a90775` matches the [C.4.5 root build](gold-c.md#c45-local-verification). These are local measurements. The Pages deployment and physical phones were outside the assessment.

```sh
npm run bench:performance -- --cycles=20 --minutes=30
```

Local record in `release-evidence/2026-12-19T20-31-01.502Z-performance-585179e2/`. Use the [instructions below](#reproduce-the-assessment) for an independent run. The numbers in this section describe this build and machine. They are a comparison point for future work.

### Opening the sky

All 12 cold visits and 12 warm visits reached the expected view. Each row reports the median of three visits in seconds. The cold survey column measures from navigation, including the initial load.

| Profile | Mbps | Cold first draw | Cold controls | Cold camera response | Warm camera response | Cold survey settled |
| ------- | ---: | --------------: | ------------: | -------------------: | -------------------: | ------------------: |
| High    |   10 |           2.268 |         2.288 |                2.290 |                0.221 |               4.542 |
| High    |    4 |           4.894 |         4.914 |                4.917 |                0.218 |               9.507 |
| Compact |   10 |           1.401 |         1.420 |                1.422 |                0.147 |               3.668 |
| Compact |    4 |           2.893 |         2.911 |                2.913 |                0.147 |               7.502 |

**High at 4 Mbps has the narrowest margin.** The median left 83 ms against the proposed five-second goal. All three visits were within 11 ms of each other. More repetitions under different conditions would help gauge the risk. Every cold visit had zero cache hits. All 14 measured resources on each repeat came from cache.

By the time the controls appeared, High had loaded 2,174,441 encoded subresource bytes and Compact had loaded 1,220,371. Open Prairie accounts for all 954,070 extra bytes. At 4 Mbps that difference alone represents about 1.91 seconds of ideal payload transfer. Median panorama decode at that speed was 118 ms and 42 ms respectively. The two profiles also differ in viewport, input and drawing resolution. Use a fixed viewport to isolate the visual and startup trade-off before changing the default.

The 1,937,691-byte survey stays off the initial loading path. At 4 Mbps on High it settled about 4.6 seconds after the controls. The featured peak is 7.462 seconds after the simulation begins. The two clocks have different origins. Keep the [crossing protection](../../src/observer/useGalaxy.ts) when testing late resources. The 10–14 shader compiles and 5–7 links per opening spent at most 0.2 ms in the instrumented API calls. This alone cannot establish the cost of first GPU use.

### Playing and exploring

Each of the six unthrottled visits submitted 60 catalog draws during the one-second Geminid crossing. No measured approach or crossing gap exceeded 21 ms. For the opening rows, p95 is the median of three window percentiles and the worst gap is the maximum across the three. Other rows are individual samples on the same exploration page.

| Workload                       | Catalog draws/s | Interval p95 | Worst gap |
| ------------------------------ | --------------: | -----------: | --------: |
| Opening crossing, DPR 1        |            60.0 |      18.5 ms |   19.5 ms |
| Opening crossing, DPR 2        |            60.0 |      18.3 ms |   18.8 ms |
| Guided Perseid                 |            60.1 |      18.4 ms |   19.1 ms |
| Camera drag                    |            60.1 |      18.3 ms |   20.2 ms |
| 3600× Perseids                 |            59.9 |      17.9 ms |   23.3 ms |
| Back at 1×                     |            59.9 |      18.2 ms |   19.7 ms |
| Detailed Milky Way with guides |            59.9 |      18.4 ms |   20.5 ms |
| Drag with guides               |            60.2 |      18.3 ms |   20.2 ms |
| Moon at 2°                     |            59.9 |      18.4 ms |   19.3 ms |

The 95th percentile delay from an input event to the next catalog draw was 3.9 ms during the camera drag, 15.1 ms for the wheel and keyboard sequence, and 3.2 ms during the guided drag. The short accelerated window took more time inside the frame callback, with p95 at 9.4 ms compared with 2.8 ms after settling at 1×. The separate GPU pass collected 119 valid results, median 1.6 ms and p95 4.8 ms. The returned times cover a different workload and cannot be added to the callback intervals.

### Repeated edits and landscape changes

Twenty cycles returned to the original paused observation. These timings end at the checked interface state and include the test driver's action. For example, the Train age and original clock updated before the next canvas draw in the step and restore samples. The timings below describe UI readiness. They cannot establish when the changed frame reached the display.

| User action                       | Median |  Worst | What stood out                                                           |
| --------------------------------- | -----: | -----: | ------------------------------------------------------------------------ |
| Switch to Mountain Valley         | 177 ms | 183 ms | One 51–63 ms main-thread task on every switch.                           |
| Return to Open Prairie            | 131 ms | 141 ms | No long tasks in these windows.                                          |
| Open guided Thermal Flight        | 813 ms | 814 ms | The median exposure reply took 523 ms. Canvas preparation lasted 530 ms. |
| Apply the 20 km/s trial           |  98 ms | 100 ms | Median worker round trip of 18 ms.                                       |
| Solve the 137-track trial         | 790 ms | 891 ms | Median worker round trip of 711 ms with 27.5 MiB of returned knots.      |
| Open Train                        |  61 ms |  78 ms | First visit took 78 ms.                                                  |
| Open Recovery                     | 329 ms | 368 ms | Includes study preparation for the same 137 tracks.                      |
| Show feedback while changing gaze |   3 ms |   4 ms | Previous readings were labeled while the update ran.                     |
| Apply the final gaze              | 365 ms | 375 ms | The selected Star margin study became current.                           |
| Return to Flight                  | 153 ms | 166 ms | One 92–96 ms main-thread task on every return.                           |
| Restore observation               |  38 ms |  40 ms | Original clock and paused controls recovered.                            |

The two repeatable long tasks deserve a trace before changing either path. The measurements identify **when** they occur. They cannot identify a specific function as the cause. Worker and canvas preparation overlap. They also contribute to end-to-end readiness.

After the cycles, starting a Thermal sky at 08:00 UTC took 1,066 ms through the observed ready state. During the next ten seconds at 1×, 12 exposure replies arrived, 600 catalog draws were submitted and the canvas reported no additional coverage wait. The displayed clock advanced nine whole seconds over the 10,003 ms sample. Sample boundaries and clock precision limit that comparison.

### Where memory goes

- The unvisited High prairie sky used about 127.3 MiB of tracked textures at DPR 2. Entering Train increased that estimate by about 31 MiB. The [Train target](../../src/renderer/trains.ts) can retain a full-resolution surface for reuse. Recovery reached 174.2 MiB. After each of the 20 returns the estimate was 158.6 MiB across 11 tracked textures, with one worker and 51.2 MiB of open ImageBitmaps.
- The first High landscape swap peaked at 212.3 MiB in tracked textures. The peak after visiting the editors reached 243.6 MiB. Decoded images separately reached an estimated 114.9 MiB during overlap. The panorama-only estimates in [landscape production](../panorama-production.md#validation-and-performance) cover a narrower set of allocations.
- Main-target heap on return ranged from 37.0 to 66.9 MiB. Backing storage ranged from 51.0 to 124.3 MiB. Neither grew on every visit. The stable texture count is encouraging. These samples cannot rule out small leaks or quantify total device pressure.
- Separately, `npm run bench:runtime -- --cycles=3` repeated the [A.4 trajectory check](gold-a.md#a44--memory-and-interaction-costs). Packed worker and playback data peaked at 111.97 MiB for either intact stream, 137.35 MiB for Geminid erosion and 120.45 MiB for Perseid erosion. The 41.47 MiB Geminid working set still fits the agreed current-and-next-second exception. Each workload ended all three visits at the same retained size. These are independent workloads.

### Thirty minutes on Open Prairie

**No progressive slowdown appeared in this run.** The visible Geminid sky submitted 108,069 catalog draws in 1,801.08 seconds, averaging 60.0 per second. The largest interval between consecutive submissions was 26.2 ms, including the boundaries between recorded minutes. There were zero intervals over 33.3 ms and no observed long tasks. The displayed clock advanced 1,801 whole seconds. No numerical waits occurred in this Empirical observation.

| Minutes | Draws/s | Median of minute p95 intervals | Largest gap | Tracked textures |
| ------- | ------: | -----------------------------: | ----------: | ---------------: |
| 1–5     |    60.0 |                        18.0 ms |     25.5 ms |        127.3 MiB |
| 13–17   |    60.0 |                        18.0 ms |     24.6 ms |        127.3 MiB |
| 26–30   |    60.0 |                        18.0 ms |     24.7 ms |        127.3 MiB |

Main-target heap samples fluctuated between 16.9 and 44.8 MiB. The main browser target spent a median of 12.3 seconds per minute executing tasks. A separate ten-second settled pause recorded 15 ms of main-target task time, zero observed draw calls and no clock advance. The synthetic pagehide held the displayed UTC for 2.5 seconds with zero draws, and the first 1.5 seconds after pageshow included 91 catalog draws.

This is a reference observation on one Mac. Repeated hardware trials, energy use, physical display pacing and extended numerical observation remain part of the later performance review.

### What to investigate next

| Phase and priority    | Evidence                                                                                                | First comparison                                                                                                                                                                                                                   | Preserve                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| C.5.2 · High          | High Open Prairie on 4 Mbps has about 83 ms to spare.                                                   | Fix viewport and DPR, then compare panorama transfer, decode and upload. Time optional demo initialization separately. Recheck cold and warm response and an untouched crossing with delayed survey completion.                    | High-quality default appearance, terrain and the full opening lead-in. |
| C.5.2 · High          | Guided Flight took about 813 ms even on repeated visits.                                                | Split workspace import, worker preparation, presentation and visible readiness. Compare opening a guided visit with selecting a live meteor.                                                                                       | Prompt feedback, correct solutions and parked observation.             |
| C.5.3 · High          | Every switch into Mountain Valley produced a long task.                                                 | Trace mask processing, image installation and GL upload separately. Compare the same view at High and Compact.                                                                                                                     | Horizon accuracy, visual continuity, fallback and recovery.            |
| C.5.3 · Medium        | Ordinary desktop camera and crossing samples were smooth. Accelerated playback used more callback time. | Recheck a demanding low-radiant Perseid time, the speed transition and a constrained device before considering quality changes.                                                                                                    | All generated arrivals, accurate exposure and continuous UTC.          |
| C.5.4 · High          | Recovery to Flight produced a 92–96 ms main-thread task in every cycle.                                 | Profile chart, component and renderer work during the same return with an intact and a 137-track meteor. Track both UI state and the next correct draw.                                                                            | Study restoration, cursor, valid readings and responsive input.        |
| C.5.4 · High          | The retained Train target and a later High panorama swap can overlap.                                   | Compare peak and steady resource counts with a fresh sky, and measure re-entry cost before changing retention. Test actual memory pressure and energy use on hardware.                                                             | Worker cache policy, repeatable playback and graphics recovery.        |
| C.5.5 · Qualification | The local reference covers one GPU and one engine.                                                      | Repeat on the selected candidate with other available native devices. Compare sustained Perseids, numerical playback, longer pause and real background behavior. Recheck [science and visuals](verification.md#read-the-evidence). | Document unsupported or deferred cases explicitly.                     |

### Performance targets for discussion

Keep the proposed targets in [C.5](gold-c.md#c5-performance). Use the following thresholds to trigger a closer look under matched conditions. Timing differences alone do not fail a general CI run.

- Use the first **changed** catalog draw for the three-second cold goal at 10 Mbps and five-second goal at 4 Mbps. Flag warm desktop visits at one second or more. Review individual misses as well as the median.
- On the 60 Hz reference, investigate a median rate below 58 submissions/s, median run p95 above 20 ms, or repeated gaps over 33.3 ms. Inspect the worst crossing even if aggregate timing looks good. Keep fast navigation and expensive trials separate from natural observation.
- Aim for camera feedback within 50 ms and an initial visible response to other controls within 100 ms. An expensive calculation can take longer to finish. Preserve the distinction between immediate feedback and applied results.
- Investigate increasing retained resources at equivalent points, persistent clock lag, or declining frame pacing. Keep settled idle free of continuous draws. Establish device-specific memory and energy expectations after hardware measurements. The 30 FPS phone target remains open.

## Reproduce the assessment

Run from the project root after [setting up Emberwane](reproducibility.md#install-and-verify). Use a root build with `VITE_BASE_PATH` unset. Keep the machine awake and other benchmarks, recordings, browser tests and profilers idle. Record the power source, display refresh rate and thermal conditions when comparing hardware. Do not change system settings for this check.

```sh
npm run bench:performance
```

The [runner](../../tools/release/performance/run.ts) builds the production app, checks its inventory, copies it into a new ignored `release-evidence/*-performance-*/artifact/dist/` directory and serves that copy on loopback. It uses the locked Playwright Chromium in disposable contexts. On macOS, the requested backend is ANGLE Metal. Check the actual renderer in the samples. The runner verifies the inventory again after sampling. The application, hosted build, scientific workers and public controls contain no benchmark code.

| Option                                                                                                                                 | Use                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default                                                                                                                                | Three cold and warm pairs per network and viewport, three ordinary openings per density, one exploration journey, three low-radiant runs and constrained openings, three landscape round trips at each tier, three workspace cycles and two real minutes to exercise the sustained recorder. |
| `--quick`                                                                                                                              | One pair per profile, one opening per density, one workspace cycle and one minute. Use for smoke testing.                                                                                                                                                                                    |
| `--only=startup`, `--only=sky`, `--only=workspaces`, `--only=soak`, `--only=loading`, `--only=flight`, `--only=tiers`, `--only=pacing` | Isolate a group. The report names the selection.                                                                                                                                                                                                                                             |
| `--repeats=N`                                                                                                                          | Repeat each network pair, opening, low-radiant run and Flight pair 1–10 times.                                                                                                                                                                                                               |
| `--cycles=N`                                                                                                                           | Repeat each landscape and workspace journey 1–20 times on its own page.                                                                                                                                                                                                                      |
| `--minutes=N`                                                                                                                          | Observe the default Geminids at 1× for 1–60 uninterrupted wall-clock minutes.                                                                                                                                                                                                                |

Explicit counts override the quick defaults. Pass options after the npm separator. Run the extended cases separately.

```sh
npm run bench:performance -- --only=workspaces --cycles=20
npm run bench:performance -- --only=soak --minutes=30
```

The printed evidence directory contains the following records.

- **performance.md** gives the measured timings and resource estimates. **measurements.json** preserves timestamps and individual results for further analysis. The runner saves samples as it progresses.
- **summary.md** and **manifest.json** record stage outcomes, the Git revision, working tree state, options, tool versions and artifact digest. A modified checkout records the base revision. Identify the actual build with the digest. Retain failed and interrupted attempts.
- **artifact/files.json** lists the exact files and sizes. Compare like builds under matched conditions. Run the existing [release checks](verification.md) separately for scientific replay, visual fidelity, production behavior and standalone guides.

A successful benchmark confirms that the selected measurements completed. Timings inform review. An interrupted sample, unexpected clock change, missing crossing or redraw during settled pause needs investigation before interpreting the numbers.

## What the journeys measure

| Case   | Workload and measurement boundary                                                                                                                                                                                                                                                                                                                                                                  |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P01–02 | [Startup](../../tools/release/performance/startup.ts) opens the default sky, submits a synthetic right arrow at the first laid-out Pause button and verifies that the catalog model-view matrix changes from 349° to 354°. Record navigation to first catalog submission, controls, changed submission and settled Milky Way separately.                                                           |
| P03–04 | [Ordinary openings](../../tools/release/performance/capture.ts) keep the HUD and all flights on. Alternate DPR 1 and 2 at 1280 × 800 CSS pixels. Sample seconds 1–5 and 7–8 after the first catalog draw. Require meteor submissions near the expected peak. Preserve [controlled visual comparisons](../visual-roadmap.md#performance-and-release-checks) for exact appearance and replay checks. |
| P05    | [Watch Perseids](../../tools/release/performance/observation.ts) through the featured crossing. Measure fast navigation at 3600× in the guided August sky and steady playback after returning to 1× separately. The earlier [02 UTC CPU test](../perseids/flight-validation.md) has different geometry and costs.                                                                                  |
| P06–08 | Drag the camera both ways, use wheel zoom and keyboard turns, pan with Detailed appearance and constellation labels enabled, and center the Moon at 2°. Check resulting control values and visible labels.                                                                                                                                                                                         |
| P09–11 | [Switch landscapes and inspect a Geminid](../../tools/release/performance/workspaces.ts). Visit Mountain Valley and return to Open Prairie. Apply a 20 km/s trial and verify the 137-track erosion case. Separate visible completion, worker delivery and the time the numerical sky spends waiting for trajectory coverage.                                                                       |
| P12–14 | Open and step Train, switch to Recovery and select Star margin. Separate feedback for a synthetic 43° gaze input from the completed 17° revision. Return through Flight, discard this scripted trial, and check the original paused UTC. Repeat on the same page.                                                                                                                                  |
| P15    | Keep the default observation visible with no input. Collect one-minute samples, including the minute boundary. Compare the displayed whole-second UTC change with elapsed wall time. Look for recurring gaps, clock stalls, memory trends and drift in the first, middle and last windows.                                                                                                         |
| P16    | Test the application's pagehide and pageshow handlers with synthetic events. Separately count draws and clock changes over ten seconds after a settled pause. Actual tab switching, system lock, native mobile input and energy use require hardware review.                                                                                                                                       |

### Interpreting the numbers

- **Network.** The local preview deliberately uses a one-hour cache lifetime. Each pair gets a fresh context followed by a second navigation in that context. Verify zero initial cache hits and actual warm reuse. Chromium simulates 80 ms latency and 10 or 4 Mbps on both desktop and 390 × 844 touch at DPR 2. The compact viewport runs on the Mac. Navigation timings include the entry document. Resource sizes count completed same-origin subresources, excluding HTML and blobs. A cached survey can finish before the controls appear. Compare transfer bytes separately from encoded sizes.
- **Frame pacing.** The [page probe](../../tools/release/performance/probe.ts) counts submissions of the 8,870-star catalog. Check this signature if the catalog or renderer changes. Intervals describe submitted work. A monitor can present fewer frames. Rates use the whole window. Percentiles use complete intervals between draws. The worst gap includes silence at either edge. Inspect rare hitches even when p95 looks good.
- **Latency.** Input to next draw is a proxy for feedback. Startup additionally verifies the changed view. Callback time measures wall time inside the animation callback containing the catalog draw. Workspace timings include scripted actions and waiting for observable state. Worker timings include queueing, computation and delivery. Received trajectory bytes count packed knots. Measure retained worker buffers separately with [bench:runtime](gold-a.md#a44--memory-and-interaction-costs).
- **GPU.** A separate [timer pass](../../tools/release/performance/gpu.ts) requests asynchronous queries over catalog-containing callbacks after the survey settles. Discard disjoint results. Leave unavailable timings unmeasured. Shader timings cover the CPU calls to compile and link. The driver may finish work later.
- **Resources.** Chromium task duration, heap and backing storage describe the main target. The resource probe tracks explicit WebGL 2D allocations, mip levels, framebuffer textures and deletes. Image estimates assume four bytes per pixel for decoded ImageBitmaps until close. These figures omit the swap chain, driver overhead, worker heaps and other allocations. Do not add them to infer total memory. Compare repeated visits at the same stage after warm-up, allowing for garbage collection.
- **Energy.** Idle draws and task duration help locate work. Battery drain, whole-device power, thermal throttling and display latency remain unmeasured. Record them separately on hardware with consistent display brightness, power source and browser. Keep the [deferred device checks](README.md#deferred-checks) open.
