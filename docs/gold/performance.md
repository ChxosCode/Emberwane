# Gold C.5.1 — Performance assessment

[Gold tracker](README.md#progress-tracker) · [C.5 scope](gold-c.md#c5-performance) · [Verification](verification.md#performance-assessment)

## Reproduce the assessment

Run from the project root after [setting up Emberwane](reproducibility.md#install-and-verify). Use a root build with `VITE_BASE_PATH` unset. Keep the machine awake and other benchmarks, recordings, browser tests and profilers idle. Record the power source, display refresh rate and thermal conditions when comparing hardware. Do not change system settings for this check.

```sh
npm run bench:performance
```

The [runner](../../tools/release/performance/run.ts) builds the production app, checks its inventory, copies it into a new ignored `release-evidence/*-performance-*/artifact/dist/` directory and serves that copy on loopback. It uses the locked Playwright Chromium in disposable contexts. On macOS, the requested backend is ANGLE Metal. Check the actual renderer in the samples. The runner verifies the inventory again after sampling. The application, hosted build, scientific workers and public controls contain no benchmark code.

| Option                                                             | Use                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default                                                            | Three cold and warm pairs per network and viewport, three ordinary openings per density, one exploration journey, three workspace cycles and two real minutes to exercise the sustained recorder. |
| `--quick`                                                          | One pair per profile, one opening per density, one workspace cycle and one minute. Use for smoke testing.                                                                                         |
| `--only=startup`, `--only=sky`, `--only=workspaces`, `--only=soak` | Isolate a group. The report names the selection.                                                                                                                                                  |
| `--repeats=N`                                                      | Repeat each network pair and each ordinary opening 1–10 times.                                                                                                                                    |
| `--cycles=N`                                                       | Repeat the landscape and workspace journey 1–20 times on the same page.                                                                                                                           |
| `--minutes=N`                                                      | Observe the default Geminids at 1× for 1–60 uninterrupted wall-clock minutes.                                                                                                                     |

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
