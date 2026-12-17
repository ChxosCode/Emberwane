# Gold A — Engineering quality and reliability

[Gold MVP release plan and progress](README.md) · [Review findings and reproduction steps](review.md) · [Next phase · Gold B](gold-b.md)

**Gold A complete · December 16, 2026.** Candidate `266386e` passed engineering verification. Public release remains blocked. [Verification procedure](verification.md) · [Candidate record](#verified-gold-a-candidate)

The observer should always be able to tell which meteor is selected, which settings produced a result, what instant the sky represents and what will happen to edited work on exit. Gold A protects those guarantees when resources fail, work overlaps or the user changes direction.

| Work                                                                                   | Priority | Effort       | Outcome                                                              |
| -------------------------------------------------------------------------------------- | -------- | ------------ | -------------------------------------------------------------------- |
| [A.1 Source control and reproducibility](#a1-source-control-and-reproducibility)       | Critical | Small–medium | A recoverable baseline before any structural changes.                |
| [A.2 Architecture and state integrity](#a2-architecture-and-state-integrity)           | Critical | Large        | Consistent navigation, time and restoration across workspaces.       |
| [A.3 Resource loading and failure recovery](#a3-resource-loading-and-failure-recovery) | Critical | Medium–large | A usable opening sky and recoverable loading failures.               |
| [A.4 Computational and runtime reliability](#a4-computational-and-runtime-reliability) | High     | Medium–large | Trustworthy results through cancellation, failure and sustained use. |
| [A.5 Testing and release verification](#a5-testing-and-release-verification)           | High     | Medium       | A repeatable way to verify a candidate from a clean checkout.        |

## Engineering approach

Retain the [existing architecture](../architecture.md), strict TypeScript, Vue 3, Vite, Three.js, WebGL 2, GLSL and the five direct runtime dependencies. Preserve the framework-independent simulation, deterministic queries, [versioned shower definitions](../showers.md), workers, bundled data and client-side operation. Keep the current scientific and visual references available throughout.

For each confirmed defect, first capture the smallest failing behavior in a test. Fix it at the responsible boundary, rerun the relevant checks and compare the result with A.1. Each subdivision should leave a working application. Record outcomes in the [progress log](README.md#progress-log) as work proceeds.

### Decisions to review

- **Baseline verified.** The local and private GitHub copies share the annotated `pre-gold` tag. See [setup and recovery](reproducibility.md).
- **Restoration implemented.** The single edited-meteor slot retains the original comparison baseline, requested settings and independent successful Thermal and physical trial inputs. [Restore behavior](../inspection.md#restore-last-experiment).
- **First frame implemented.** The survey follows the first usable sky. Featured crossings have a protected interval, and the settled image is compared with A.1.
- **Verification.** Separate public production checks from development fixtures. Keep research re-derivation and hardware-dependent comparisons reproducible without requiring all of them for every edit.

## A.1 Source control and reproducibility

[Setup and recovery guide](reproducibility.md) · [Pre-Gold reference manifest](pre-gold/manifest.json) · [Desktop measurements](pre-gold/measurements.csv)

**Objective.** Make today's working simulator recoverable before touching application behavior. At review time the local repository had no tracked files, commit or remote. The [lockfile](../../package-lock.json), [ignore rules](../../.gitignore) and [line-ending rules](../../.gitattributes) already exist.

### Establish the baseline

1. Review the candidate files for credentials, private material, unrelated files, duplicate outputs and provenance. Include application code, shaders, runtime assets, tests, tooling, documentation, lockfile, calibration inputs and generated scientific data used at runtime.
2. Exclude installed dependencies, build output, temporary test results, local configuration and large visual captures. Preserve the exact bytes needed by the scientific checks, particularly the six pinned source tables and generated reference files.
3. Create the initial local revision after review. Record its identity, baseline tag and instructions for recovering it. Confirm the reference from a separate clean checkout. Distinguish a local recovery point from an independent backup.
4. Document the reference environment. Use Node 26.13.1 from [`.nvmrc`](../../.nvmrc), npm 11.20.0, Python 3.9+ for the Perseid checks and the Chromium installation matching the locked Playwright version. Verify that tools rely on declared dependencies.

### Prove a clean checkout

Run these commands from a clean checkout. Use `CI=1` so Playwright starts its own server. See the [verification record](reproducibility.md#verification-record) for the known daylight test difference between the tag and `main`.

```sh
npm ci
npx playwright install chromium --only-shell
npm run check
npm run check:perseids
CI=1 npm run test:e2e -- --workers=3
```

Serve the resulting `dist/` in isolation and exercise the public opening and both guided showers. Keep the [raw trajectory reproduction](../perseids/flights.md#reproduce) and [Milky Way source processing](../milky-way.md) documented separately. A normal release should build using the reviewed local inputs without reacquiring research archives or original astronomical imagery.

### Capture current references

Use `npm run baseline -- --stills` and the [visual baseline protocol](../visual-baselines.md). The historical 7G.2 measurements predate the [Mountain Valley correction](../panorama-production.md). Preserve them and create a distinct reference for the current landscapes.

Record source revision, browser, renderer, viewport, pixel density, quality tier, landscape and mask revisions, optics, seed, model, UTC, camera, measurements and image hashes. Keep a compact manifest and evidence location with the project. Store large captures separately. Compare exact hashes only under matched conditions.

### A.1 completion

- [x] A reviewed local revision and recoverable baseline tag identify the working source. The independent clone resolved `pre-gold` to `560c5de0124eb2e6c029cdfa90f7d0b4754b16d6`.
- [x] A clean checkout installs from the lockfile, builds and runs with no hidden local inputs.
- [x] Engineering and scientific checks passed in both independent clones. Both public presets opened from the isolated production build. The corrected follow-up passed all 229 browser tests. See the [original test result and correction](reproducibility.md#install-and-verify).
- [x] Scientific reference cases and the current visual manifest are recorded alongside the reproduction procedure. All 77 images and the measurement CSV matched the 8B.5 capture.
- [x] Recovered the [private backup](https://github.com/ChxosCode/Emberwane) independently and verified the annotated tag, commit, tree, locked install and production build.

## A.2 Architecture and state integrity

**Objective.** Resolve the confirmed [time and experiment defects](review.md#session-integrity) and make the same user action yield the same state regardless of the route taken.

### Assign responsibility by behavior

| Owner               | Responsibility                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| Observation session | Shower, site, configured UTC start, seed, model, conditions, active landscape and layers.           |
| Inspection session  | Selected entry, suspended observation, playback, entry changes and the destination of each exit.    |
| Train and Recovery  | Temporary study windows, camera, rate, target, observer settings and study-specific data.           |
| Experiment history  | Meaningful edits, compatibility, confirmation, the single restore record and restoration semantics. |
| Application shell   | Presentation, panel layout, focus and gestures. Delegate scientific state changes to the observer.  |

Trace the responsibilities currently shared by [App.vue](../../src/App.vue), [useObserver](../../src/observer/useObserver.ts), [landscape changes](../../src/observer/useLandscape.ts) and [experiment history](../../src/observer/experimentHistory.ts). Review duplicate computations, reactive watchers, cleanup, error propagation, dead paths and types at these boundaries. Extract a responsibility only when it makes a concrete transition simpler to test or fixes a demonstrated problem. File length alone is a poor reason to refactor.

### Keep time and settings distinct

Separate the configured observation start, the currently displayed absolute UTC, the [playback clock's origin](../../src/observer/playback.ts) and the study's temporary time range. Recovery may require samples before the configured start. Preserve that capability without editing the date or time shown the next time Sky Map opens. Test a crossing near midnight as well as the guided Geminid.

| Input state | Proposed handling                                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Draft       | Preserve incomplete or invalid text for correction. Exclude it from calculations and from replacement of valid saved work.                     |
| Requested   | Associate valid inputs with the pending or failed calculation. Preserve the user's intent if they choose to save and leave.                    |
| Applied     | Bind measurements, replay and dependent studies to the matching successful solution. Label any retained earlier result with its actual inputs. |

Make the dirty check, confirmation, saved record and restore action agree. Preserve the single in-memory experiment slot. Rebuild derived results through the [solution interface](../../src/observer/useSolutions.ts). Hold dependent actions until a matching result is available. If a requested change cannot be preserved, explain that before replacing earlier work. Test pending, failed, retried, reverted and subsequently undone edits.

### Transition contract

| User action or interruption       | Behavior to verify                                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inspect a meteor                  | Suspend the original observation once. Switching entries preserves that return point.                                                                  |
| Return to observation             | Restore the suspended UTC, view, zoom, playback, conditions, layers and landscape.                                                                     |
| Continue from here                | Keep the inspected UTC, direction and conditions, paused at the original zoom. Preserve the configured observation start.                              |
| Enter or leave Train or Recovery  | Keep local time ranges and camera changes within the study. Restore the appropriate Flight state or exit directly with the same destination semantics. |
| Launch, switch or leave examples  | Suspend the original sky and its saved work once. Switching examples preserves the same bookmark. Leaving restores it.                                 |
| Open or cancel settings           | Start from the visible sky and its configured time. Hold playback during editing. Cancel restores the prior play state and visit.                      |
| Apply a new sky                   | Protect work in both skies. Commit only after landscape success. Center an above-horizon radiant while retaining zoom, otherwise retain pointing.      |
| Fail or cancel a landscape change | Keep the original sky, valid resources and settings draft. A late reply cannot replace them.                                                           |
| Restore an experiment             | Check event and calibration compatibility. Restore valid inputs and studies, recalculate and pause at a valid saved time.                              |
| Cancel or supersede work          | Discard late replies, deferred camera moves and stale requests to enter another workspace.                                                             |
| Hide the page or lose graphics    | Preserve the last presented instant. Resume only after all independent holds release and only if previously playing.                                   |

### A.2 completion

- [x] Direct and indirect Recovery exits keep the configured start and intended current UTC. Marker and midnight tests preserve the navigation boundary.
- [x] Saved work survives cancellation. Confirmed replacement and restoration preserve the exact valid settings promised to the user.
- [x] Automated tests cover the transition table, including overlapping holds, interrupted work and both showers.
- [x] [Session ownership](../architecture.md#gold-a2--session-ownership) is documented. Reference event identities, times and the visual baseline match A.1.

### A.2 regression evidence

The [original review](review.md#session-integrity) recorded the first two defects. The deeper investigation found four more. Against the A.1 production build, seven regression cases failed across those six defects. The three control paths passed. All ten passed against the corrected build. The Thermal replacement has separate pending and failed cases.

| Reproduction                                                                                | Verified outcome                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Thermal replacement](../../e2e/experiment-restoration.spec.ts) while Empirical is selected | Cancel keeps the edit. Accept and restore request the same CAMO setting once. A required calculation failure offers retry and suppresses success feedback.                                                                                   |
| [Shutter-only edit](../../e2e/experiment-restoration.spec.ts) inherited by a second meteor  | A 16 ms edit survives restoration through Flight or Observation and a later exit. Undoing it clears the edit.                                                                                                                                |
| [Failed physical trial](../../src/observer/useSolutions.test.ts) after a valid one          | After repeated failures, Retry uses 322 mg. Revert recovers 316 mg with its own breakup. Warm and cold Thermal cases keep the intended previous options.                                                                                     |
| [Recovery exit](../../e2e/perception.spec.ts) at the guided Geminid peak                    | Both Continue paths reopen settings at 08:01:26 UTC. At the peak, observation displays 08:01:27 UTC.                                                                                                                                         |
| [Earlier marker](../../e2e/observer.spec.ts) at 07:59:49 in an 08:00 sky                    | The earlier cursor is available while needed. Crossing the configured start restores the 08:00 floor. [Local](../../src/observer/entries.test.ts) and [all-sky](../../src/observer/skyBuffer.test.ts) results use the same bounded interval. |
| [Failed guided landscape change](../../e2e/landscape-replay.spec.ts) at 10×                 | The original instant survives a blocking failure, Cancel, or Retry followed by Leave example. Live quality changes stay nonblocking.                                                                                                         |

Additional checks cover [midnight and overlapping holds](../../src/observer/observationTime.test.ts), [3600× navigation and pre-flight visits](../../src/observer/examples.test.ts), [graphics interruption](../../src/observer/useLandscape.test.ts), swapping edited entries with an invalid draft and browsing the scattered-light graph without replacing saved work.

### A.2 verification

The development checks passed lint, formatting, strict type checking, production build and 942 Vitest tests. The focused Perseid checks verified seven offline artifacts, the calibration fit, 23 Python tests and 237 overlapping Vitest cases. The independent Playwright checkout passed all 239 tests in one run. The 10 local production checks covered both showers, replay, landscapes, workers, Train and Recovery.

Both [reference events](reproducibility.md#scientific-references) matched their stored IDs, crossing times, masses, air-relative speeds and six model peak times. On the matched A.1 desktop renderer all 42 scene images, 35 sky controls and the measurement CSV were byte-identical. The checks used Chromium with desktop, portrait and short landscape layouts. The development server still logged ResizeObserver notifications. Production smoke checks saw only WebGL readback warnings during captures. Physical devices, assistive technology and the hosted environment remain for later phases.

## A.3 Resource loading and failure recovery

**Objective.** Give every essential failure an actionable recovery path and keep optional detail off the critical path to the first usable sky.

### A.3.1 — Getting to the first frame

The [initial page](../../index.html) handles missing startup files before Vue mounts. The production build marks its entry and required styles, and the guard waits for those styles to load before starting. At eight seconds it acknowledges a delay. At 30 seconds it offers a manual reload while a slow response can still succeed. A missing file offers recovery immediately. The [production tests](../../e2e-production/boot.spec.ts) also exercise empty files and disabled scripting.

The real canvas must support WebGL 2 and textures at least 4,096 pixels wide before heavy assets are requested. High can fall back to Compact once on allocation failure. The [graphics checks](../../src/renderer/graphics.ts) use separate texture, viewport, renderbuffer and area limits. Newly allocated framebuffers must be bound and complete. The application explains shader, memory, compatibility and draw failures separately.

### A.3.2 — Validating the sky

The [catalog](../catalog.md#runtime-integrity) requires the exact 8,870-star revision. The [horizon](../panorama-production.md#horizon-integrity) requires both a verified PNG and the registered packed obstruction checksum. A.2 accepted a plausible 100-star catalog and a partial blank strip in the horizon. Both now prevent astronomical observation. A temporary read exception can reuse one verified image. Invalid content is reacquired. A failed replacement leaves the prior scene and settings intact.

The direct demo uses the shared catalog and panorama. It defers the horizon until the first astronomical destination and skips the survey. A.2 advanced 13 simulated seconds during a 1.25-second wait at 10× behind the horizon error. The [new regression](../../e2e/terrain-resources.spec.ts) checks the independent clock hold, retry, cancellation and the handoff to settings.

### A.3.3 — Cold opening measurements

Each row compares one fresh local Chromium context on A.2 (`c2df6ee`) and one on A.3. Build the candidate, then run `node tools/bench-startup.mjs`. The optional argument is a separate production build directory. The [probe](../../tools/bench-startup.mjs) samples the first UTC and the first laid-out Pause control after the scene draw. Encoded subresource bytes include completed requests by that point and exclude HTML and headers. The final column is the time of the settled survey draw, including its transition. All times are relative to navigation.

| Viewport and connection | A.2 controls | A.3 controls | A.2 transfer | A.3 transfer | A.3 survey settled |
| ----------------------- | -----------: | -----------: | -----------: | -----------: | -----------------: |
| 1280 × 800 local        |      0.277 s |      0.290 s |      4.07 MB |      2.14 MB |            1.905 s |
| 1280 × 800 at 10 Mbps   |      3.736 s |      2.234 s |      4.07 MB |      2.14 MB |            4.526 s |
| 390 × 844 at 4 Mbps     |      6.702 s |      2.778 s |      3.12 MB |      1.18 MB |            7.361 s |

Both throttled profiles used 80 ms latency. All six openings first reported 08:01:20.000 UTC. The 1,937,691-byte survey still arrives when enabled. The local sample was 13 ms slower to show controls. The two throttled samples reached controls earlier and completed full detail later. This comparison uses the same in-page measurement on both builds. The [earlier review](review.md#performance-evidence) used separate browser timings. These samples establish neither physical device performance nor timing budgets.

The [600 ms blend](../milky-way.md) uses visible time. Tests cover the default Geminid, both shower guides, Moonlit Geminids, a deferred survey near the crossing, reduced motion, paused redraws with meteor layers off, transport failure and GPU recovery. The settled desktop capture matched all 42 scenes, 35 sky controls and the [measurement CSV](pre-gold/measurements.csv) byte for byte. Both scientific references and all six model peak instants matched [the manifest](pre-gold/manifest.json).

### A.3.4 — Interruption and return

A workspace request owns its destination and return action through retries. A failed guided launch restores the parked observation and saved experiment. An unopened Train or Recovery study returns to the exact Flight cursor, settings, panel and prior playback intent. Successful study exits keep the A.2 behavior. After a second failure the visitor can explicitly reload and discard session work. Retry never refreshes the page.

The [production suite](../../e2e-production/boot.spec.ts) passed 18 cases against hashed files, including repeated missing modules, shared styles, preservation of a 321 mg experiment, restoration of a playing 10× sky and deliberate refresh. The ten public production checks passed on desktop and phone layouts. They verified 39 delivered files, both showers, selection and replay, terrain obstruction, workers, Train and Recovery. The production console logged only screenshot-related WebGL readback warnings. Actual hosted updates remain a Gold D rehearsal.

### A.3.5 — Ownership and repeatability

[Lifecycle tests](../../src/observer/useSkyLifecycle.test.ts) exercise unmount during construction and repeated context replacement. The [graphics probes](../../e2e/graphics-resources.spec.ts) cover a context lost during catalog loading and three restorations on a 2× canvas followed by resize and a landscape change. Rebuilding the renderer releases the previous Three.js listeners and objects while retaining the committed bitmap and CPU data. Three cycles of failed uploads, successful retries and returns left exactly one live panorama bitmap and one panorama texture after each settled operation. This check counts the owned resources. Longer-running worker and whole-process memory measurements belong to A.4.

### A.3 completion

- [x] Missing scripts and styles have an independent recovery path. Unsupported graphics stop before heavy downloads.
- [x] Optional detail leaves the entire opening lead-in available.
- [x] Invalid resources can be replaced across startup, demo, settings, live switching and graphics recovery.
- [x] Missing workspaces offer a tested route back. Reload is a separate informed choice.
- [x] Resource disposal and all regression checks passed on the isolated candidate.

### A.3 verification

On December 16, 2026, `npm run check` passed lint, formatting, 957 Vitest tests in 139 files, strict type checking and the production build. The rebuilt files matched all 39 hashes from the production smoke check. The Perseid checks verified the offline data, 23 Python cases and 239 overlapping Vitest tests. The stellar, survey, survey shader and panorama checks passed.

The first full development pass caught a focus regression after the demo horizon dialog. The application now rechecks focus after the destination module settles. All 256 Playwright cases then passed together in the isolated checkout using `CI=1 npm run test:e2e -- --workers=3`. Run `npx playwright test -c playwright.production.config.ts` after building to reproduce the 18 production failure checks. The [architecture notes](../architecture.md#gold-a3--startup-and-resource-lifetime) cover ownership across retries.

The development server recorded ten ResizeObserver loop notifications. These remain for Gold C alongside real device and browser testing. The local retired-file tests simulate an interrupted update. Gold D still needs two hosted versions and verification of the startup policy.

## A.4 Computational and runtime reliability

**Objective.** Protect the connection between physical inputs, the result on screen and dependent studies under load, cancellation and failure.

Keep the [physics worker](../../src/observer/physics.worker.ts) for individual trajectories and experiments. Keep the [visibility worker](../../src/observer/visibility.worker.ts) for shared sky coverage, ranking and reports. Review the handoff between the [message protocol](../../src/observer/skyProtocol.ts), [sky service](../../src/observer/skyService.ts) and [sky buffer](../../src/observer/skyBuffer.ts) against the [controlled failure cases](review.md#worker-responses).

### Calculation guarantees

1. Match each reply to its live request and configuration. Check the applicable event, shower revision, model, inputs, terrain and time range.
2. Ignore canceled work, old worker replies and progress from superseded jobs.
3. Keep a retained result visibly tied to the actual applied settings. Prevent actions that require a newer result from using an older one.
4. Validate the complete reply and construct replacement data in temporary storage. Reject malformed trajectories, missing references and incomplete responses without partially changing a shared cache.
5. Clear the pending state on completion, cancellation or failure. Offer recovery for stalled work. During a restart, preserve unrelated live requests sharing the worker.
6. Retry the intended configuration. A later edit supersedes an earlier retry.
7. Publish a successful result and its associated state together. The clock, sky, chart, statistics and available actions should agree.

Apply these checks to individual solutions, exposure windows, local rankings and all-sky reports. Exercise synchronous worker creation and dispatch failure as well as errors received later.

### Stress and memory checks

| Scenario                                                     | Expected result                                                                                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Switch models rapidly or edit a trial repeatedly             | Latest valid request wins. A deliberate model selection stays selected when a trial completes.                                             |
| Seek during numerical preparation                            | Only the requested interval appears. Waiting does not advance the observer past the event.                                                 |
| Change showers, conditions or terrain during a search        | Obsolete reports and navigation are retired. Compatible physical traces remain reusable.                                                   |
| Lose graphics while replacing a landscape                    | Recover one valid scene. Dispose abandoned resources and ignore stale completions.                                                         |
| Hide the page during a confirmation or a worker stall        | Preserve independent clock holds, the visible wait time and prior playback preference.                                                     |
| Leave Recovery while recalculating                           | Preserve observation configuration, the study and its cursor relative to flight end.                                                       |
| Inject malformed or incomplete data                          | Reject the whole replacement, retain valid cache entries, clear the wait and allow retry.                                                  |
| Run exceptional fragmentation, erosion and long observations | Bound retained memory and remain responsive, or surface an actionable limitation.                                                          |
| Resize to unusual aspect ratios                              | Respect texture and render-target limits on each axis as well as total pixel count. Test allocation failure during resize and restoration. |

Inventory retained memory by owner, including decoded images, GPU resources, diagnostic traces, worker caches, messages copied between threads and the active playback buffer. Quantify the cost of the current and following pages when they exceed the history budget. Measure repeated visits and disposal after warm-up before changing cache sizes or quality tiers. Use the [existing memory measurements](review.md#performance-evidence) as starting points. Physical device qualification belongs to Gold C.

### Scientific reference cases

Use the [versioning rules](../showers.md#versioning-rules) and compare the same seed, UTC, location, shower revision, conditions and model choices. Pin exact identities, event order and discrete outcomes. Record justified tolerances for floating-point quantities. Compare rendered images only under matched conditions.

| Reference                                              | What to retain                                                                                                                                                          |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Geminids](../../src/observer/examples.ts)             | Chicago, December 14, 2026, seed 837294. Entry `GEM.1.v1.837294.stream.2z03k8.1.11.0` crosses at 08:01:26.533 UTC. Guided Thermal inspection peaks at 08:01:27.711 UTC. |
| [Perseids](../perseids/observing.md#the-pegasus-event) | Chicago, August 13, 2026, same seed. Entry `PER.1.v1.837294.stream.2ydbn2.-38.-4.1` crosses at 08:18:21.488 UTC. The Empirical peak is 08:18:22.000 UTC.                |
| Physical solutions                                     | Compare incoming parameters and empirical, Classical and Thermal trajectories, peaks and termination. Exercise material changes, fragmentation and exposure replay.     |
| Observer consequences                                  | Compare visibility, terrain obstruction, illumination, persistent trains and recovery before and after seeking, interrupted work and restoration.                       |

### A.4.1–A.4.3 — Calculation and recovery evidence

Both workers retain their original roles. The [ownership guide](../architecture.md#gold-a4--calculation-ownership-and-publication) covers response checks, caches and scheduling. These fault injections exercise the receiving code. They do not establish that the normal solvers produced damaged data.

| A.3 reproduction or stress case                                                                                                            | Verified A.4 behavior                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A 222 mg solution carried the live 333 mg serial. A GMN result replaced a CAMO request. A nonfinite row produced invalid flight times.     | [Flight tests](../../src/observer/useSolutions.test.ts) reject inconsistent data before cache insertion, activation or successful-input updates. A deliberately selected comparison stays selected.                                                                                         |
| Invalid second trace, duplicate entry, missing trajectory, wrong model or wrong material.                                                  | [Exposure tests](../../src/observer/skyIntegrity.test.ts) leave the previous pages and byte accounting intact. A valid empty page succeeds. Discovery may include a crossing exactly at the right edge for exposure continuity. Each report owns only peaks strictly before the right edge. |
| Wrong seed or conditions, missing totals, malformed candidate, invalid viewing time or foreign ranking ID.                                 | Reports and rankings fail independently. The local winner resolves against the trusted list. A [failed visit](../../src/observer/useSkyReport.test.ts) can repeat the exact minute and direction.                                                                                           |
| A repeated 50% progress signal prevented the 30-second stall prompt. A surviving operation resumed with its previous timer and percentage. | Only strictly increasing progress extends the wait. Restart preserves priority, retires the old owner and resets the timer and percentage. Hidden time is excluded.                                                                                                                         |
| Expensive discovery delayed cancellation and fresh playback.                                                                               | [Discovery parity](../../src/simulation/flights/numericalScheduling.test.ts) and [queue tests](../../src/observer/skyScheduler.test.ts) cover cancellation, interleaving, promotion and fairness.                                                                                           |

The cold Chicago Classical Perseid report at 02:00 UTC on August 13, 2026 used seed 837294, reference material, intact structure, 0.2 mg and a level horizon. In three isolated Node runs before and after discovery checkpoints, the median first worker turn fell from 552.4 ms to 14.35 ms. Total CPU time was about 1.03 seconds in both cases and the five candidates agreed. The longest post-change turn had a median of 26.69 ms. The 14 ms target is cooperative. A solve already in progress can take longer. Run `npm run bench:numerical-sky -- --perseids --classical --minimum=0.2 --seconds=1 --reports` to inspect current numerical work, including the first and longest slices. The benchmark excludes actual worker messaging and rendering.

### A.4.4 — Memory and interaction costs

Run `npm run bench:runtime -- --cycles=3` for the [playback benchmark](../../src/observer/skyRuntime.bench.ts). Each cycle starts at 08:00 UTC in Chicago on the reference date with seed 837294. Thermal uses the reference material, 0.2 mg for Geminids and 0.022 mg for Perseids. The benchmark preserves the worker cache, resets the client buffer between visits and checks identical sampled playback on each pass. It clones only missing trajectories, validates them and counts distinct packed knot data across shared pages. The elapsed time includes 70 simulated seconds of intact playback or 10 seconds of erosion per visit, plus lookahead.

| Shower and breakup | Largest second | Current and next | All playback | Worker + playback | Peak with incoming copy | Combined at end of each of three passes |
| ------------------ | -------------: | ---------------: | -----------: | ----------------: | ----------------------: | --------------------------------------: |
| Geminids, intact   |           5.46 |             7.75 |        16.00 |            111.97 |                  114.36 |                                  111.20 |
| Perseids, intact   |           3.77 |             5.13 |        15.97 |            111.97 |                  113.59 |                                  111.75 |
| Geminids, erosion  |          30.08 |            41.47 |        41.47 |            137.35 |                  137.35 |                                  134.00 |
| Perseids, erosion  |          16.38 |            24.76 |        24.76 |            120.45 |                  120.45 |                                  111.76 |

All sizes are MiB. Peaks in different columns can occur at different times. Incoming overlap counts the worker, prior playback data and newly cloned knots before publication. A paused step into cached coverage now releases oversized prior history even when no new page is requested. No mass cutoff, solver, fragment count or material is changed to fit the history budget.

| Additional owner | What remains in memory                                                                                                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Worker           | Up to 96 MiB of knots or 8,192 traces, plus up to 32,768 timing records, 16 reports, discovery blocks, queued jobs and solver scratch space.                                                                                                                                               |
| Playback         | A 16 MiB history target. The current and following seconds take priority even above the target. Up to three seconds of lookahead are requested when space allows.                                                                                                                          |
| Flight           | Up to 16 diagnostic cache entries or 16 MiB of diagnostic knots. Active solutions can outlive eviction. A trial is separate. The diagnostic buffer is transferred to the main thread.                                                                                                      |
| Recovery         | Applied history and any work in progress for the active observer. The [update controller](../../src/observer/useRecoveryHistory.ts) holds study time, coalesces expensive slider edits for 120 ms and targets 8 ms slices. Session records retain inputs and relative time only.           |
| Graphics         | The decoded active landscape, replacement candidate, survey and lunar data are separate from numerical memory. The renderer owns textures and viewport-dependent targets. See [A.3](#a3-resource-loading-and-failure-recovery) and the [panorama measurements](../panorama-production.md). |

Run `npm run bench:perception` to separate the cost of history, catalog projection, loss and Star margin charts. The [Recovery browser case](../../e2e/recovery-updates.spec.ts) uses 137 tracks and 27.51 MiB of diagnostic knots at 20 km/s. At 11 km/s the same zero-time continuous erosion rule with 100 kg/MJ, eight release batches and 16 mass bins reaches the existing 384,000-step limit. [Reducing only mass bins to eight](../../e2e/solver-limits.spec.ts) succeeds at the same UTC. Emberwane explains that choice and preserves the previous settings.

Run `npm run bench:runtime -- --sustained` for a continuous 300-second intact observation of each shower. Geminids evicted 7,166 worker traces with a 111.98 MiB combined peak. Perseids evicted 8,053 with a 111.96 MiB peak. The worker stayed within 96 MiB in both runs. Checks count typed array bytes once per owner and assert that any playback excess is explained by the two protected seconds.

With the browser suite stopped, a single Node pass measured p95 validation and publication costs of 1.13 and 0.92 ms for intact Geminids and Perseids, and 7.65 and 4.83 ms for erosion. The full three-pass run shared the machine with browser tests and reached 33.62 ms for Geminid erosion. These figures exclude the initial structured clone. On the 137-track study, median raw history and Star margin work took 170.01 and 56.12 ms separately. The UI spreads those operations over multiple turns. A single turn can exceed its target, especially under contention.

These checks cover owned numerical buffers and specific interactions. They do not measure total browser heap, GPU driver allocations, user-device memory pressure or guaranteed frame latency. Physical devices remain in Gold C.

### A.4.5 — Scientific verification

The [replay regression](../../src/observer/goldReplay.test.ts) reads the A.1 manifest without rewriting it. Both showers retain their seed, exact entry identities, masses, speeds, crossing UTC and six model peaks. Cold, cached, canceled and forcibly evicted numerical exposures recover the same sampled light and order. The diagnostic handoff preserves visibility, physical flash, train flux and observer exposure. An additional local check validated 279 diagnostic trajectories across 38 Geminids and 55 Perseids, covering Classical, two-zone CAMO and fragmented Thermal cases.

The development checks passed lint, formatting, strict TypeScript, the production build and 1,017 Vitest cases across 146 files. The offline Perseid checks verified seven artifacts, the fit from 63,790 trajectories, 23 Python cases and 250 overlapping Vitest tests. Numerical sky, solution, fragmentation and perception benchmarks completed for the applicable models. The star, survey, shader and panorama checks passed.

The isolated Chromium run passed 258 of 260 cases on its first pass. Two new fault injectors ran after the client had consumed the valid reply. The tests now intercept the message before delivery and assert that the corruption occurred. Both passed against the production files and on the isolated development rerun with `--last-failed`. There were no application changes between these passes.

All 18 production failure cases and ten public smoke checks passed. The 41 files served matched the build byte for byte. All 77 reference images and the measurement CSV matched A.1 on the same desktop renderer. The production console showed only screenshot readback warnings. The development server logged 16 ResizeObserver loop notifications. These remain on the Gold C device and layout review.

### A.4 completion

- [x] Invalid responses leave no partial state or stranded request. Cancellation, replacement and retry pass across both workers.
- [x] Memory owners, budgets and exceptional working sets are documented. Stress runs show bounded retention after warm-up.
- [x] Both showers reproduce their reference events, solutions and dependent studies through interruption and replay.
- [x] No scientific or visual reference changes were required.

## A.5 Testing and release verification

**Objective.** Turn the checks used throughout A.1–A.4 into one documented, repeatable verification process. Preserve existing specialized research and benchmark commands.

### Four levels

| Level                             | When                                                           | Coverage                                                                                                                                                                                                                    |
| --------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Development                    | During implementation                                          | `npm run check` runs lint, formatting checks, Vitest, strict type checking and a production build.                                                                                                                          |
| 2. Integration                    | At the end of every Gold A subdivision                         | Run the full development browser suite with `npm run test:e2e`. Cover transitions, work protection, graphics lifecycle, worker cancellation, recovery and responsive behavior.                                              |
| 3. Science and visual comparisons | When relevant implementations change and before closing Gold A | Verify data and calibration, numerical accuracy, deterministic replay, representative performance, asset integrity and matched images against A.1.                                                                          |
| 4. Release candidate              | Before distribution                                            | Build from a clean revision and test the exact files intended for release. Inspect bundle contents, downloads, missing resources, interrupted startup and retired modules. Record the identity of the candidate for Gold D. |

The [current Playwright configuration](../../playwright.config.ts) uses Vite development. Keep the [synthetic shower](../../e2e/shower.spec.ts), [Perseid fixture](../../e2e/perseids.spec.ts) and [visual stage](../../e2e/terrain-exposure.spec.ts) tests in that environment. Production checks should enter through the public application. Keep fixture and capture routes out of the shipped build.

The production suite should cover the default opening, both guided showers, a custom map, the fictional demo, replay, the inspector, a physical edit and restore, Train, Recovery, both landscapes and Help. Include interrupted requests and a tab that spans two builds. Confirm the artifact excludes research archives, local settings and test tools. Check the four guides in their downloaded form, including relative links. Gold B owns content repairs. Record any open guide defects and verify the repairs again before release.

### A.5.1–A.5.4 — Verification procedure

Use [the verification guide](verification.md) to run individual checks or qualify a committed revision. The [runner](../../tools/release/check.ts) starts from an isolated checkout and saves evidence locally. A diagnostic run never overwrites its predecessor. The [release tests](../../tools/release/verifier.test.ts) cover an invalid inventory, missing stages, unreviewed resources, filtered tests, skipped cases and the difference between failed engineering and known downstream blockers.

| Original concern                                            | Regression evidence                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A.1 source recovery and hidden inputs                       | Locked install in a fresh clone, exact checkout and lock digests, clean tree after verification and an independently built earlier version.                                                                                                                                                                  |
| A.2 observation timing, session preservation and navigation | [Earlier history and timing cases](#a2-regression-evidence) plus [public production journeys](../../e2e-production/journeys.spec.ts).                                                                                                                                                                        |
| A.3 startup, graphics and retired files                     | [Production startup](../../e2e-production/boot.spec.ts), [asset interruption](../../e2e/lifecycle.spec.ts), [graphics recovery](../../e2e/graphics-resources.spec.ts), [terrain replacement](../../e2e/terrain-resources.spec.ts) and [real old-tab checks](../../e2e-upgrade/retired.spec.ts).              |
| A.4 science, cancellation and resource pressure             | [Worker contracts](../../src/observer/skyIntegrity.test.ts), [search continuation](../../src/observer/useSkyReport.test.ts), [Recovery updates](../../e2e/recovery-updates.spec.ts), [physical limits](../../e2e/solver-limits.spec.ts) and the [runtime benchmark](../../src/observer/skyRuntime.bench.ts). |
| Unreviewed scientific or rendering drift                    | [Fixed numerical readings](../../src/observer/goldReplay.test.ts), [image comparator](../../tools/release/visual.ts) and [negative controls](../../tools/release/visual.test.ts).                                                                                                                            |
| Unusable standalone downloads                               | [Guide checks](../../tools/release/guides.ts) and four actual workspace downloads. [Gold B](gold-b.md) owns the 49 known relative references.                                                                                                                                                                |

The downstream numerical reference was recorded from `65a5f24` for the two original Chicago observations over Open Prairie. It checks received magnitudes and reference probabilities within 1e-8 absolute, with exact seeded decisions. Exposure light, peak flash, train flux after 60 seconds, and Recovery dose and deficit after five seconds use relative tolerance 1e-7. This extends the original six model peak checks. The pre-Gold manifest and measurement CSV remain unchanged.

### Verified Gold A candidate

The annotated tag `gold-a-complete` identifies the exact implementation verified in one clean run of `npm run check:release`. To reproduce it from a checkout with the verification tools, run `npm run check:release -- --ref gold-a-complete`. The later progress record changes documentation only.

| Identifier                            | Value                                                                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Candidate                             | [266386eb0b8e06aeda8a764c1f8ffeee8d04f373](https://github.com/ChxosCode/Emberwane/commit/266386eb0b8e06aeda8a764c1f8ffeee8d04f373) |
| Source tree                           | `81a521d0eb1fafcccf21b7f6f9ecf9bd50e81eaf`                                                                                         |
| Distribution SHA-256                  | `0e6eb5722c5f90bb46d429617534c1a0a2ec2080b7c58685afaa10bbf37352cf`                                                                 |
| Distribution                          | 41 regular files, 8,458,051 bytes. All served bytes, media types and final hashes checked.                                         |
| Run directory on the verification Mac | `release-evidence/2026-12-17T04-58-50.741Z-release-755cb6be/`                                                                      |
| Toolchain                             | macOS arm64, Node 26.13.1, npm 11.20.0, Python 3.9.6, Playwright 1.66.0 and Chromium 160.0.8195.19                                 |
| Outcome                               | Engineering passed. Release blocked, exit 2. No deployment.                                                                        |

The first candidate, `801d3e1`, exposed a Recovery issue when switching observers took multiple frames. Verification stopped and the first attempt remains under `release-evidence/2026-12-17T04-51-40.146Z-release-4385399d/`. The [137-track regression](../../e2e/recovery-updates.spec.ts) reproduced the disappearing chart popover. The fix keeps the timeline mounted and withholds unavailable readings. The original and slow cases passed twice in diagnostics. The corrected candidate then passed the entire engineering sequence without filtered reruns.

- 1,040 Vitest cases in 149 files, 23 Python tests, all 260 development browser cases, 28 production tests and five actual two-version scenarios passed. The old A.3 client encountered recorded 404 responses for Flight, Train, Recovery and both deferred workers. Explicit reload fetched the replacement files.
- Both guided meteor identities, six model peaks and fixed downstream readings passed. All 42 stills, 35 sky controls and measurements matched the pre-Gold reference on Apple M5 Metal. The recorded clips for V02, V04 and V08 decoded successfully. Human motion review remains with Gold C.
- Cold controls appeared at 291 ms locally, 2,213 ms on the 10 Mbps desktop profile and 2,815 ms on the 4 Mbps phone profile. These are individual local samples. Combined worker and playback trajectory data peaked at 137.35 MiB during the repeated workloads. The development server logged 17 ResizeObserver notifications for the Gold C layout review.
- All four contextual downloads matched the distributed bytes. The one failed check identified 49 known standalone relative links across 40 destinations, with no new failures. Gold B owns 21 occurrences in Numerical sky, 16 in Inspection, eight in Recovery and four in Trains.
- [Gold B](gold-b.md) retains first-time usability and guide repairs. [Gold C](gold-c.md) retains device, accessibility, motion and performance qualification. [Gold D](gold-d.md) retains security, attribution, actual hosting, rollback and release authorization.

### A.5 completion

- [x] All four levels have a documented procedure that another developer can repeat. The clean build and public workflows have been exercised.
- [x] Every confirmed Gold A defect has a regression test. Development and production coverage are clearly separated.
- [x] Scientific and visual comparisons expose unreviewed changes. Manual and hardware checks have explicit outcomes or outstanding owners.
- [x] Asset and guide validation reports broken targets. Outstanding content work is linked to Gold B and remains visible in the launch decision.
- [x] Verification evidence is retained with the candidate. The owner can review what passed, what remains and what changed.

## Scope limits and handoff

Gold A can change technical failure messages and recovery controls. Leave navigation redesign and general copy to [Gold B](gold-b.md), visual polish and physical device budgets to [Gold C](gold-c.md), and hosted configuration, notices and deployment to [Gold D](gold-d.md).

Avoid wholesale component rewrites, a new global state or event framework, a new test framework, arbitrary coverage quotas, permanent experiment storage, analytics, backend work and renderer migration. Defer cosmetic renames and repetitive benchmark-script cleanup unless they obstruct verification.

All five checklists were reviewed against the [original findings](review.md). The [release tracker](README.md#progress-tracker) records the handoff. Gold B remains a separate discussion.
