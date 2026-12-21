# Milestone 9 — Scenarios and Aurora

[Product direction](roadmap.md#9-scenarios-and-aurora) · [Feature backlog](feature-backlog.md) · [9A architecture](scenario-architecture.md) · [Gold release tracker](gold/README.md)

**December 21, 2026 · 9F ready for review.** Prototype B was approved in [9E](#9e-verification). Review [9F](#9f-verification) in the [local viewer](aurora.md). The ordinary sky still starts with the aurora disabled. Named scenario saves remain explicit. The local feature branch `codex/m9-scenarios-and-aurora` starts at `d252506` on `main`. Gold D remains deferred until production release preparation begins.

## What success looks like

Open directly into the Geminids over Open Prairie. Choose Mountain Valley and an auroral display. Watch a faint meteor cross a bright curtain, then inspect why it was difficult to see. Change its mass and breakup, apply it to the sky and add a second fireball. Set the opening a few seconds before the pair arrive.

A friend can open that night from a file, watch both flashes light the valley, rewind, turn away from the meteors and see the valley respond again. They can soften the aurora to study the original meteor or save a personal variation. The creator can resume an unfinished study privately.

This is the [Observe, Discover and Create](roadmap.md#three-ways-to-enjoy-one-sky) test for M9. Keep the familiar sky available without requiring a project, account or mode selection.

## Progress

| Phase                                                                                                   | Status   | Evidence needed to finish                                                                                                                  |
| ------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [9A · Scenario architecture and simulation state](scenario-architecture.md)                             | Complete | [9A.5 verified](#9a5-verification) capture, activation and replay for both showers, including previously unseen crossings.                 |
| [9B · Scenario library and persistence](#9b-scenario-library-and-persistence)                           | Complete | [9B.6 verified](#9b6-verification) independent workspaces, portable scenarios, failed imports and compatibility with the 9B.4 application. |
| [9C · Authored meteors and experiment application](#9c-authored-meteors-and-experiment-application)     | Complete | [9C.6 verified](#9c6-verification) authored replay, configuration changes, overlap, resource bounds and upgrade from 9C.4.                 |
| [9D · Multi-event playback and illumination](#9d-multi-event-playback-and-illumination)                 | Complete | [Verified](#9d-verification) off-camera lighting, direct seeks, overlap and recovery across both landscapes.                               |
| [9E · Aurora visual research and artistic direction](#9e-aurora-visual-research-and-artistic-direction) | Complete | [Prototype B approved](#9e-verification) for its folded geometry, overhead perspective and moving depth.                                   |
| [9F · Aurora simulation and rendering](#9f-aurora-simulation-and-rendering)                             | Review   | [Native rendering verified](#9f-verification). Review geographic placement, motion and depth alongside the 9E references.                  |
| [9G · Aurora controls and environmental interaction](#9g-aurora-controls-and-environmental-interaction) | Planned  | Demonstrate simulated effects on visibility and terrain. Show that appearance-only changes preserve readings.                              |
| [9H · Scenario composition and sharing experience](#9h-scenario-composition-and-sharing-experience)     | Planned  | Compose, preview, exchange and remix a night across desktop and phone layouts.                                                             |
| [9I · Integration, optimization and qualification](#9i-integration-optimization-and-qualification)      | Planned  | Pass the complete replay exercise, existing Gold regressions and the agreed performance and accessibility checks.                          |

Use this table for delivery status. Record each material decision, verification result, revision and remaining issue in the [progress log](#progress-log). The [roadmap](roadmap.md) owns product direction and the [backlog](feature-backlog.md) retains ideas beyond the agreed scope.

### 9A.1 verification

The [state inventory](scenario-state.md) records current behavior and the [remaining gaps](scenario-state.md#gaps-for-later-steps). The focused runs passed 208 Vitest cases across 16 files and 31 Chromium cases across six suites. The browser run used the existing Emberwane Vite server on IPv6 loopback. The commands below use the project's default server configuration.

`npm run check` passed all 1,256 tests in 176 files, lint, formatting, dependency notices, type checking and the production build. The root inventory matched all 53 files in the [Gold C.5.5 build](gold/qualification.md#verification-and-local-evidence). Local documentation links and anchors passed verification. Changes are confined to tests and documentation.

```sh
npm test -- src/observer/{examples,setupDraft,observationTime,playbackHolds,goldReplay,perseidExamples,useStars,useLandscape,recovery,recoveryUpdates,entries,useSolutions,skyIntegrity,skyService,skyBuffer}.test.ts src/simulation/visibility/sightings.test.ts
npm run test:e2e -- --workers=2 e2e/galaxy-example.spec.ts e2e/numerical.spec.ts e2e/stellar-observation.spec.ts e2e/prairie-motion.spec.ts e2e/experiment-restoration.spec.ts e2e/guided.spec.ts
```

### 9A.2 verification

On the 9A.1 baseline `2aef454`, all 20 scenario tests passed. [Reference replay](../src/scenarios/replay.test.ts) reconstructs both guided skies from plain data, matches the seeded entries and reproduces all six model peaks. [Validation and compatibility](../src/scenarios/scenario.test.ts) cover frozen values, invalid fields, unavailable models, horizon changes, artwork updates and changes confined to one solver. [Time tests](../src/scenarios/time.test.ts) cover earlier openings, absolute UTC, signed offsets and repeated resolution.

```sh
npm test -- src/scenarios
npm run check
```

The development suite passed 1,276 tests across 179 files, lint, formatting, dependency notices, strict typing and production build. The final inventory matched all 53 files in [Gold C.5.5](gold/qualification.md#verification-and-local-evidence). An initial direct export let the bundler inline the generator token. Reading it through a function restored the original build while keeping one source of truth for entry IDs.

### 9A.3 verification

The [observer tests](../src/observer/scenarioCapture.test.ts) cover both reference skies, camera movement, requested motion, independent openings, private drafts, graphics recovery, incomplete landscape switches, guided module retries and incompatible scientific definitions. [Example tests](../src/observer/examples.test.ts) compare capture with **Back to observation** through Flight, Train and Recovery, including a private trial, an earlier cursor and a pending numerical seek. The [test harness](../src/observer/observerTestHarness.ts) drives the real observer with controlled frames, graphics and worker replies.

The focused run passed 120 Vitest cases across 13 files. All 67 Chromium development cases passed on the existing IPv6 loopback server. These browser journeys exercise the existing controls and transitions. The capture operation itself is internal and tested in Vitest. Use the normal local server configuration to repeat the browser run.

```sh
npm test -- src/scenarios src/observer/{scenarioCapture,examples,useStars,useLandscape,observationTime,playbackHolds,cameraMotion,setupDraft,goldReplay,useSkyLifecycle}.test.ts
npm run test:e2e -- --workers=2 e2e/galaxy-example.spec.ts e2e/numerical.spec.ts e2e/stellar-observation.spec.ts e2e/prairie-motion.spec.ts e2e/experiment-restoration.spec.ts e2e/guided.spec.ts e2e/landscape-replay.spec.ts e2e/workspace-continuity.spec.ts e2e/camera.spec.ts e2e/graphics-resources.spec.ts e2e/sky-resilience.spec.ts
npm run check
npm run check:production
```

The development suite passed 1,291 tests across 180 files, lint, formatting, dependency notices, strict typing and production build. All 45 packaged Chromium cases passed across seven files with zero ResizeObserver events. Distribution checks verified all four standalone guide downloads and the final root inventory `76f4a2e87f9e7068ecbfc25aa0ff824c3e461cf5d6f7ed874dbc67e99d3cf6d4`.

The application now includes the synchronous scenario constructor and validator. Relative to [9A.2](#9a2-verification), the 53-file root distribution grew from 8,560,203 to 8,568,297 bytes. Summed JavaScript sizes after gzip grew by 2,823 bytes. The extra code runs on request. No new textures, guides or other assets were added.

### 9A.4 verification

On the `d188816` baseline, 189 focused Vitest cases passed across 18 files. The full development check passed all 1,329 tests across 185 files, lint, formatting, dependency notices, strict typing and build. The first Chromium run passed 85 of 86 development cases. After isolating the label rasterization described below, the complete rerun passed all 86 with no retries or skips. The run used the existing Vite server on IPv6 loopback. The commands below use the default server configuration.

All 45 packaged Chromium cases passed with zero ResizeObserver events. The four guide downloads and distribution hashes also passed. The 53-file root inventory was 8,576,707 bytes, up 8,410 bytes from 9A.3. Summed gzipped JavaScript grew by 2,810 bytes. Styles differed only in generated scope identifiers. The test fixture is absent from the package. The verified SHA-256 inventory digest was `acab203a8d2f35bc2f76793c30534c05cdf6e2d6467f3ed9801b3d7828914a98`.

The [observer tests](../src/observer/scenarioActivation.test.ts) open both showers, verify exact openings and rollback, and protect private work behind a guide. The [display checks](../src/observer/scenarioPresentation.test.ts) verify local motion preferences and later recapture. Separate suites exercise [preparation and Compact fallback](../src/observer/prepareOpening.test.ts), [worker cancellation and page transfer](../src/observer/scenarioCoverage.test.ts) and [reversible texture swaps](../src/renderer/renderer.test.ts).

The [Chromium scenarios](../e2e/scenario-activation.spec.ts) use a separate [development fixture](../e2e/fixtures/scenario.ts) to drive the real component, renderer and workers. A paused Thermal opening at 60× matched the original meteor pixels and remained inspectable. A rejected draw after upload restored the old sky pixels without another panorama download. The existing prairie graphics recovery check now compares the sky beneath the timestamp and verifies the label separately. Investigation located a two-pixel rasterization difference on the rounded label edge despite identical layout.

[Three landscape round trips](../e2e/scenario-resources.spec.ts) at 1280 × 720, DPR 1, retained nine tracked textures at each destination. Tracked texture storage was 90.94 MiB on Open Prairie and 107.70 MiB on Mountain Valley. It peaked at 175.94 MiB while both panoramas were resident. The separate decoded bitmap estimate peaked at 114.94 MiB. Each return matched the starting texture and bitmap counts in bytes. These are local Chromium measurements, excluding driver and worker memory. The Gold C.5.5 timing run used different drawing dimensions.

```sh
npm test -- src/scenarios src/observer/{scenarioActivation,scenarioCapture,scenarioCoverage,scenarioPresentation,prepareOpening,examples,observationTime,playbackHolds,skyBuffer,skyIntegrity,skyService,useLandscape,useStars,useSkyLifecycle}.test.ts src/renderer/renderer.test.ts
npm run test:e2e -- --workers=2 e2e/galaxy-example.spec.ts e2e/numerical.spec.ts e2e/stellar-observation.spec.ts e2e/prairie-motion.spec.ts e2e/experiment-restoration.spec.ts e2e/guided.spec.ts e2e/landscape-replay.spec.ts e2e/workspace-continuity.spec.ts e2e/camera.spec.ts e2e/graphics-resources.spec.ts e2e/sky-resilience.spec.ts e2e/scenario-activation.spec.ts e2e/scenario-resources.spec.ts e2e/work-protection.spec.ts e2e/terrain-resources.spec.ts
npm run check
npm run check:production
```

### 9A.5 verification

**Passed locally on `c309167`.** The [replay command and acceptance criteria](scenario-architecture.md#deterministic-replay-in-9a5) cover 12 focused Vitest cases and 12 live browser journeys. The source and lockfile were recorded and the input hash matched at completion. No scientific references or shipping code changed.

| Playwright engine      | Journeys | Result                                              |
| ---------------------- | -------: | --------------------------------------------------- |
| Chromium 160.0.8195.19 |        6 | Both showers under Empirical, Classical and Thermal |
| Firefox 162.0          |        3 | Both Empirical guides and the Thermal Geminid       |
| WebKit 27.2            |        3 | Both Empirical guides and the Thermal Geminid       |

Each journey recovered the intended entry through Last meteor after the off-camera pass. All direct and replayed peak images matched within their respective engines. The six shared comparisons with Chromium agreed on the displayed scientific readings. The [reference table](scenario-state.md#two-known-crossings) records the event IDs and peak times. Camera position and working UTC were checked independently of the preserved opening.

`npm run check` passed 1,344 tests across 188 files, lint, formatting, dependency notices, strict type checking and the production build. All 53 files (8,576,707 bytes) matched the [9A.4 distribution](#9a4-verification) byte for byte. `npm run check:production` passed all 45 packaged Chromium cases and the final integrity check. The local report is in `release-evidence/2026-12-20T03-24-48.328Z-production-71d2b142/summary.md`.

The first run of the broader Chromium selection listed under 9A.4 passed 85 of 86 cases. The [Camera test](../e2e/camera.spec.ts) read 1× after closing Camera with 10× selected. Six diagnostic runs and five isolated repeats preserved 10×. The unchanged selection then passed all 86 cases with no skips or retries. The initial mismatch remains unexplained. The original failure and successful rerun are retained locally in `release-evidence/m9a5-fzC79K/`.

Run `npm run check:replay` to produce a fresh report. The verified local evidence is under `release-evidence/2026-12-20T03-18-51.497Z-replay-2b1fbe55/`. Start with `summary.md` and `replay.md`. An earlier attempt under `release-evidence/2026-12-20T03-12-12.538Z-replay-15596bbe/` stopped during cleanup after Firefox. macOS created a temporary Documents folder with a delete restriction. The driver now prepares the folder before launching Firefox and retires the profile after the engine loop. The historical Gold browser suite also passed its 24 cases against the retained Gold builds after this correction.

### 9B.1 verification

**Storage verified locally on `98373c3`.** The [repository](scenario-storage.md) has no live observer or renderer integration. `npm run check:storage` passed all 30 cases, ten each in Playwright Chromium 160.0.8195.19, Firefox 162.0 and WebKit 27.2. The input fingerprint matched at completion. See `release-evidence/2026-12-20T03-58-14.312Z-storage-22a07abc/summary.md` locally.

The same Geminid and Perseid definitions survived a connection close and page reload, including fractional time and the relative opening rule. Two tabs racing to replace a record produced one accepted write. Aborted promotions and deletions left the original records intact. A blocked upgrade could not apply late. The suite simulated quota and access errors and checked the saved sky independently of unreadable private work. Full browser restarts, physical devices and file transfer remain unverified for persistence.

The full `npm run check` passed 1,355 Vitest cases in 190 files, lint, formatting, license verification, strict types and the build. The 53 files (8,576,707 bytes) were identical to [9A.5](#9a5-verification). All 45 packaged Chromium cases and the final distribution check passed in `npm run check:production`. See `release-evidence/2026-12-20T03-59-49.274Z-production-b6f7010d/summary.md`.

After sharing the isolated development fixture runner with the new storage check, `npm run check:replay` passed the 12 focused unit cases, 12 live browser journeys and six comparisons of event identity and displayed readings. See `release-evidence/2026-12-20T03-58-28.523Z-replay-6ac8db71/replay.md` for measurements.

### 9B.2 verification

**Local implementation `7369682` · final test revision `0a81758`.** [Explore and My scenarios](scenario-storage.md#saving-and-opening-a-sky) support explicit saving, a preserved opening, independent copies and management. Automatic recovery is still planned. The [library journeys](../e2e/scenario-library.spec.ts) include a full Chromium restart using a disposable persistent profile. The saved sky opens paused at 08:01:24 UTC. After 3.462 simulated seconds the original Geminid can be inspected at its 08:01:27.462 peak.

The first integration run exposed a Flight toolbar overlap at increased text spacing. Tighter gaps and button padding kept all tools accessible at 1180, 1260, 1420 and 1500 px. Editing during that run also caused live reloads. The run was stopped and restarted on the fixed revision. Playwright now uses a separate Vite cache when starting its own server, so a local server on IPv6 can keep running.

Two subsequent integration attempts each passed 439 of 440 cases. The erosion example was still preparing when the first attempt hit a five-second test limit. The test now waits for the numerical sky using the existing 15-second readiness budget and verifies the restored model and breakup. All nine concurrent inspection repeats passed. The second attempt sampled a peak label 18 px apart across graphics recovery. The test now measures the label after the same two-frame draw on each side. Six repeats passed with exact geometry and pixel checks. Neither test adjustment changes runtime behavior.

All four automated checks below passed on the final test revision. The development check passed 1,364 Vitest cases in 191 files, formatting, lint, notices, strict typing and the production build. One numerical test timed out while browser runs shared the machine. The successful run used the release suite's four-worker setting with the same assertions and time limits. `npm run test:accessibility` passed 48 development and four packaged tests, including scans of the library controls and forms.

| Check                       | Result                                                                       | Local evidence                                                              |
| --------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check:storage`     | 30 cases in Chromium, Firefox and WebKit                                     | `release-evidence/2026-12-20T05-27-12.067Z-storage-9d7404d4/summary.md`     |
| `npm run check:integration` | 440 cases in 85 files, no resize diagnostics                                 | `release-evidence/2026-12-20T05-27-27.057Z-integration-e3cd4ad4/summary.md` |
| `npm run check:replay`      | 12 unit cases, 12 browser journeys and six matching cross-engine comparisons | `release-evidence/2026-12-20T05-22-26.063Z-replay-32c7750c/summary.md`      |
| `npm run check:production`  | 49 packaged Chromium cases and distribution integrity                        | `release-evidence/2026-12-20T05-20-05.664Z-production-777c8727/summary.md`  |

### 9B.2 startup comparison

Compare [9B.1](#9b1-verification) with the new packaged sky in a fresh Chromium 160 profile at 1280 × 800 and DPR 1. Pause when available and wait for network idle. Counts use uncompressed resource bodies. The gzip estimate compresses each script or stylesheet independently.

| Metric                                        |      9B.1 |      9B.2 |
| --------------------------------------------- | --------: | --------: |
| Startup requests                              |        15 |        16 |
| Startup bytes                                 | 5,271,594 | 5,287,542 |
| Initial JS and CSS bytes                      | 1,548,338 | 1,564,207 |
| Initial JS and CSS estimated gzip bytes       |   483,224 |   489,281 |
| Library requests / IndexedDB opens on startup |     0 / 0 |     0 / 0 |
| Distribution bytes                            | 8,576,707 | 8,616,275 |

The shared registry accounts for the additional request. The dedicated library script and stylesheet total 23,411 bytes and load on demand. The [packaged tests](../e2e-production/boot.spec.ts) cover unavailable code and stylesheet recovery. The 56-file inventory digest is `9f73b8daf5d10ccbc818b929cb8a80ad3adec56ddb585d3b047d00b85abf0683`. These measurements do not establish a startup time or qualify physical devices.

### 9B.3a verification

**Local implementation `00d2a06`.** The [private workspace contracts](scenario-storage.md#workspace-contracts-in-9b3a) support Observation, Flight, Train and Recovery. The [storage tests](../e2e-storage/storage.spec.ts) use real IndexedDB with typed fixtures. The live app still requires explicit scenario saves. These checks cover the stored representation and ownership rules. They do not establish automatic capture or a working Resume action.

Two tabs with identical skies could previously match the same unnamed checkpoint. First save now requires the live visit's own issued session to promote that checkpoint. Tests cover separate acquisitions, simultaneous resumes, a write released while pending, original and duplicate identities, failed transfers, rollback, independent scientific revisions, and a version 1 record unchanged through read and rejected update.

| Check                                    | Result                                                                                                | Local evidence                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,382 tests across 194 files, lint, formatting, dependency notices, strict types and production build | `release-evidence/b3-development.log`                                       |
| `npm run check:storage`                  | 45 cases, 15 per engine across Chromium, Firefox and WebKit                                           | `release-evidence/2026-12-20T06-59-49.950Z-storage-4304825b/summary.md`     |
| `npm run check:integration`              | 440 Chromium tests in 85 files, no resize errors                                                      | `release-evidence/2026-12-20T06-44-25.244Z-integration-407974ac/summary.md` |
| `npm run test:accessibility`             | 48 development and four packaged journeys                                                             | `release-evidence/b3-accessibility.log`                                     |
| `npm run check:production`               | 49 cases, no library or database access at startup, final file integrity matched                      | `release-evidence/2026-12-20T07-00-08.660Z-production-529d47bd/summary.md`  |
| `npm run check:replay`                   | 12 focused unit cases, 12 live journeys and six matching cross-engine comparisons                     | `release-evidence/2026-12-20T07-02-27.427Z-replay-65d4f5ef/summary.md`      |

The initial split of shared validation inputs added two startup requests. Grouping shared simulation dependencies and separating the Flight chart limit kept the library and its IndexedDB adapter deferred. Compared with [9B.2](#9b2-startup-comparison), the entry HTML now references nine initial JS and CSS files instead of ten. Their uncompressed size fell from 1,564,207 to 1,563,920 bytes. The full distribution grew from 8,616,275 to 8,630,589 bytes across 55 files. These are file measurements. Physical device performance remains unqualified.

### 9B.3b verification

**Local implementation `64dbfe0`.** [Live workspace capture](scenario-storage.md#live-workspace-capture-in-9b3b) returns an independent, validated version 2 snapshot. It keeps the entire staged settings form, including inactive shower choices and invalid text. Observation, Flight and the active study retain separate positions. Automatic saving, reconstruction and Resume work remain planned.

The [observer tests](../src/observer/workspaceCapture.test.ts) cover the twelve UTC examples, an intermediate camera turn, earlier rewind bounds, pending and failed trial inputs, both edited meteors and repeated capture. The [mounted browser journeys](../e2e/workspace-capture.spec.ts) check staged location and shower settings, the graph window, Flight and study cursors, uncommitted text and a compact camera. They require focus to stay in place and no IndexedDB access.

Two initial test expectations were corrected. The working clock advances between the backdrop's whole-second samples. The camera test now checks the actual presented 200 ms offset. Returning from Train remounts Flight with its usual default graph. The nested journey selects velocity before Train and mass before Recovery, then verifies the graph actually displayed before each transition.

| Check                                    | Result                                                                                                  | Local evidence                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,410 cases in 198 files, lint, formatting, notices, strict types and production build                  | `release-evidence/b3b-development.log`                                      |
| `npm run check:integration`              | 444 Chromium cases in 86 files, no resize errors                                                        | `release-evidence/2026-12-20T08-50-08.984Z-integration-26ad979a/summary.md` |
| `npm run test:accessibility`             | 48 development and four packaged journeys                                                               | `release-evidence/b3b-accessibility.log`                                    |
| `npm run check:storage`                  | 45 IndexedDB cases across Chromium, Firefox and WebKit                                                  | `release-evidence/2026-12-20T09-08-19.263Z-storage-ca26f858/summary.md`     |
| `npm run check:production`               | 49 packaged browser cases including deferred loading and startup, final hashes matched                  | `release-evidence/2026-12-20T09-08-42.125Z-production-2e4480f2/summary.md`  |
| `npm run check:replay`                   | 12 unit cases, 12 live journeys and six cross-engine comparisons with matching entries and measurements | `release-evidence/2026-12-20T09-11-07.537Z-replay-790f1ccc/summary.md`      |

The deferred validator is shared by the library and workspace capture. Compared with [9B.3a](#9b3a-verification), initial JS and CSS stayed at nine files, growing from 1,563,920 to 1,571,838 uncompressed bytes. The estimated gzip size, compressing each file separately, went from 488,414 to 490,953 bytes. The distribution comprises 56 files and 8,639,924 bytes. These file measurements do not qualify device performance.

### 9B.3c verification

**Local implementation `538ef8c` and follow-up `729eb8c`.** [Workspace reconstruction](scenario-storage.md#workspace-reconstruction-in-9b3c) restores a supplied snapshot to a ready observation. The app rebuilds the selected destination paused and keeps the shared opening separate. No background writes or public **Resume work** controls are active.

The [observer checks](../src/observer/workspaceRestore.test.ts) cover three guided skies, pre-start rewind, legacy records, exact sightings, incompatible private inputs, late responses, interrupted graphics and rollback. The browser checks reload a fresh app with the test runner retaining the snapshot in memory.

- [Observation](../e2e/workspace-observation.spec.ts) returns to the witnessed meteor at 08:01:27.837 UTC while the featured Geminid still opens at 08:01:27.462 UTC. A compact screen keeps the selected constellation visible. A valley inspection returns to the prairie.
- [Flight](../e2e/workspace-flight.spec.ts) restores the graph window and swaps two edited meteors. An unsuccessful 322 mg request is attempted once on restore, with the successful 316 mg settings available for recovery.
- [Studies](../e2e/workspace-studies.spec.ts) recover Train and Recovery readings and distinct return positions. A missing target leaves the earlier sky intact.
- [Drafts](../e2e/workspace-drafts.spec.ts) survive reload, another capture and a temporary guided visit. The controls retain the committed and invalid values separately.

The first integration run was stopped to correct how temporary visits retained drafts and how a changed landscape affected the parked sighting. A clean run on the follow-up commit supersedes that attempt. Ordinary in-tab experiment swaps continue to leave invalid text behind.

| Check                                    | Result                                                                                 | Local evidence                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,443 cases in 201 files, lint, formatting, notices, strict types and production build | `release-evidence/b3c-verified-development.log`                             |
| `npm run check:integration`              | 456 Chromium cases in 90 files, no resize errors                                       | `release-evidence/2026-12-20T17-16-59.369Z-integration-92b77755/summary.md` |
| `npm run test:accessibility`             | 48 development and four packaged journeys                                              | `release-evidence/b3c-verified-accessibility.log`                           |
| `npm run check:storage`                  | 45 IndexedDB cases across Chromium, Firefox and WebKit                                 | `release-evidence/2026-12-20T17-08-14.474Z-storage-fedc33f3/summary.md`     |
| `npm run check:production`               | 49 packaged browser cases, all guide links and final hashes verified                   | `release-evidence/2026-12-20T17-10-09.320Z-production-596d503d/summary.md`  |
| `npm run check:replay`                   | 12 focused unit cases, 12 browser journeys and six matching cross-engine comparisons   | `release-evidence/2026-12-20T17-12-21.565Z-replay-cc85a755/summary.md`      |

The reconstruction module loads only on request. Vite groups shared controls with the registry after reserving the Three.js modules. Compared with [9B.3b](#9b3b-verification), startup changed from nine JS and CSS files to eight. Their combined size grew from 1,571,838 to 1,581,908 bytes, or from 490,953 to 493,981 bytes when compressing each file separately with gzip. The production build contains 56 files totaling 8,661,077 bytes. These are file sizes. Browser restart with a live checkpoint and physical device testing remain separate checks.

### 9B.3d verification

**Local implementation `5f8ed95`.** [Automatic checkpoints](scenario-storage.md#automatic-checkpointing-in-9b3d) retain edits in the browser separately from saved scenarios. The first qualifying edit can claim an empty slot. A later tab cannot claim the same slot by opening the sky. Explicit naming moves owned work or starts a separate copy. No new recovery controls are active.

The [scheduler tests](../src/observer/checkpointScheduler.test.ts) simulate 101 edits over ten seconds. They request three captures at 5,000, 10,000 and 10,700 ms, leaving no timer running. The [control tests](../src/observer/checkpointSignals.test.ts) check passive sky and inspector draws, guide setup, undo and camera movement. [Ownership tests](../src/observer/automaticCheckpoints.test.ts) cover stale writes, parking, quota, conflicts, correction, transfer, deletion and cleanup. The [browser journeys](../e2e/workspace-checkpoints.spec.ts) also check invalid fields, visibility, Train and Recovery settings, two tabs and transfer of an edited Flight.

| Check                                    | Result                                                                                 | Local evidence                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,477 cases in 204 files, lint, formatting, notices, strict types and production build | `release-evidence/b3d-verified-development.log`                             |
| `npm run check:integration`              | 464 Chromium cases across 91 files, no resize errors                                   | `release-evidence/2026-12-20T18-32-14.853Z-integration-c651e37a/summary.md` |
| `npm run test:accessibility`             | 48 development and four packaged journeys                                              | `release-evidence/b3d-verified-accessibility.log`                           |
| `npm run check:storage`                  | 45 IndexedDB cases across Chromium, Firefox and WebKit                                 | `release-evidence/2026-12-20T18-23-35.551Z-storage-8a0dd819/summary.md`     |
| `npm run check:production`               | 49 packaged browser cases, guide checks and final file hashes                          | `release-evidence/2026-12-20T18-25-21.919Z-production-3c2d1ebf/summary.md`  |
| `npm run check:replay`                   | 12 focused unit cases, 12 browser journeys and six matching cross-engine comparisons   | `release-evidence/2026-12-20T18-27-35.950Z-replay-e79ac34a/summary.md`      |

**Local measurements.** The Chromium run opened no database during 30 seconds of passive viewing, including an example. Three edits in 300 ms produced one commit and the next 62 seconds of playback produced no more writes under a controlled clock. On the real clock, a 316 mg Flight checkpoint serialized to 5,311 UTF-8 JSON bytes. Its IndexedDB transaction took 1.3 ms from start to completion, excluding capture and debounce. The JSON length is a payload estimate. Across 30 warm Recovery captures, median capture time was 0.40 ms and the 95th percentile was 0.90 ms, excluding storage and debounce. See the checkpoint annotations in the integration report’s `integration.json`. These measurements describe this run on the local browser. They exclude any guarantee of a final write on shutdown.

Startup still uses eight JS and CSS files. Their combined size changed from 1,581,908 bytes in [9B.3c](#9b3c-verification) to 1,591,843 bytes, or from 493,981 to 497,672 bytes when compressing each file separately with gzip. The packaged startup check verifies that an edit can load the private store while the library interface and reconstruction module stay deferred. Durability after a full browser restart belongs to 9B.3f.

### 9B.3e verification

**Local implementation `38ad05f` with guard fixes in `2085cb9` and `3340867`.** [Resume work](scenario-storage.md#resume-work-in-9b3e) connects Explore and My scenarios to the private writer. Startup remains the live sky. The library distinguishes the saved opening from the paused autosave. Local save time and simulated UTC have separate labels.

[Resume journeys](../e2e/workspace-resume.spec.ts) exercise all four destinations through the ordinary app, including an unnamed invalid draft, an edited Flight and portrait and short landscape study layouts. They cover confirmed discard, cancellation during a delayed module import, rechecking after another tab changes the work, quota retry, incompatible work and salvaging a live study after external deletion. The [competing tab journeys](../e2e/workspace-conflicts.spec.ts) check separate copies, deciding later, protecting the current visit and rejecting stale replacement consent.

The [handoff tests](../src/observer/resumeWorkspace.test.ts) keep an older Perseid investigation linked to a newer Geminid definition without losing the working opening. They cover failed graphics verification and a late session issued after cancellation. The [packaged accessibility checks](../e2e-production/accessibility.spec.ts) cover the new autosave preview, unnamed row, keyboard activation and discard confirmation.

The first accessibility run exposed an unnecessary warning after a keyboard user corrected a draft. A temporary inspector transition now remains pending. A subsequent integration run identified another duplicate prompt when applying a custom sky. Both guided switches and permanent replacements now use the existing experiment warning when an autosave conflict refers to that same trial. The [two-sky journey](../e2e/public-showers.spec.ts) verifies cancellation, failed terrain loading and a single successful retry.

During testing, an inactive parent prevented pointer cancellation of a slow restore. The native dialog now retains input while it holds the rest of the interface. The study test uses both existing return rules. Recovery within the Flight interval carries the cursor across, while a later Train returns to the parked Flight position.

| Check                                    | Result                                                                                 | Local evidence                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,505 cases in 206 files, lint, formatting, notices, strict types and production build | `release-evidence/b3e-candidate-development.log`                            |
| `npm run check:integration`              | 479 Chromium cases across 93 files, no resize errors                                   | `release-evidence/2026-12-20T20-56-49.663Z-integration-06712437/summary.md` |
| `npm run test:accessibility`             | 48 development and five packaged journeys                                              | `release-evidence/b3e-candidate-accessibility.log`                          |
| `npm run check:storage`                  | 54 IndexedDB cases across Chromium, Firefox and WebKit                                 | `release-evidence/2026-12-20T20-29-15.048Z-storage-0d9a494c/summary.md`     |
| `npm run check:production`               | 50 packaged browser cases, guide checks and final file hashes                          | `release-evidence/2026-12-20T20-31-19.765Z-production-b12452c2/summary.md`  |
| `npm run check:replay`                   | 12 focused unit cases, 12 browser journeys and six matching cross-engine comparisons   | `release-evidence/2026-12-20T20-33-44.735Z-replay-3f2ff941/summary.md`      |

A run on the same revision recorded long stalls and Chromium network changes. Its report is in `release-evidence/2026-12-20T20-03-28.047Z-integration-dbc248f0/`. All 13 affected cases and the related Train layout variant passed in a focused rerun with one worker and retries disabled. See `release-evidence/b3e-affected.log`.

A second full run caught an independent timing issue in the [camera test](../e2e/motion.spec.ts). It read the camera before Reopen finished. Test-only commit `fc8f2ec` waits for both dialogs to close before checking the same angles and zoom. Six focused repetitions passed. The clean integration report uses this commit. All other reports use the identical application code on `3340867`.

The initial eight JS and CSS files total 1,610,130 bytes, or 503,026 bytes when compressed separately with gzip. Discovery and the library remain deferred. The new recovery journeys cover page reloads in Chromium. Full process restart of live work and wider durability qualification remain in 9B.3f. The compact checks use simulated browser viewports.

### 9B.3f verification

**9B.3 complete.** Local implementation `e41139b` and report checks `ddcc521`. [Workspace durability](scenario-storage.md#workspace-durability-in-9b3f) now runs against a fresh production build. Twelve journeys closed and relaunched Chromium 22 times. Every test used a disposable profile, the ordinary interface and real IndexedDB. Each new browser started in Observation. Resume reopened work paused. Observation, Flight, Train and Recovery all preserved a subsequent edit through a second restart.

- **Observation.** Both **Last meteor** and the `I` shortcut returned to the faint Geminid at 08:01:27.837 UTC (+6.93 mag). Featured inspection retained the separate 08:01:27.462 UTC peak (+0.82 mag). The camera stayed framed on Gemini in a compact viewport. An invalid latitude survived the switch from portrait to short landscape without changing the applied sky. Escape recovered the staged value, and closing settings removed the drafts.
- **Flight.** Open used seed 37. Resume used 837294. Before and after the restart the 316 mg Perseid peaked at 08:18:22.244 UTC, with 17,819 W emitted and −2.92 mag received. An invalid −1 mg draft retained the applied 710 mg trial. A separate case swapped two edited Geminids across successive restarts.
- **Studies.** Reopening Train reproduced 313 m of mean drift at +10.010 s. The **East** button lost its selected state because the [control](../src/components/TrainControls.vue) compared array identity. It now matches the three restored wind vectors by value. A custom edit clears the preset and **Still** gives 0 m after the next restart. Recovery retained both observers and the target. A one-step target edit changed B’s effective margin from +0.106 to +0.096 mag with unchanged sensitivity loss. Both study return rules passed.
- **Failures.** A failed 322 mg edit retried once on Resume and retained the last successful 316 mg settings. Failure to rebuild an already applied solution left the visitor’s sky intact. Two tabs resumed the same revision and preserved separate 710 mg and 880 mg trials. Aborting a later transaction after request success kept the prior 316 mg checkpoint without reporting a successful save.

| Check                                    | Result                                                                                 | Local evidence                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,512 cases in 207 files, lint, formatting, strict types, notices and production build | `release-evidence/b3f-verified-development.log`                               |
| `npm run check:durability`               | 12 journeys, 22 restarts, no retries or resize errors                                  | `release-evidence/2026-12-20T21-38-03.669Z-durability-145ee524/durability.md` |
| `npm run check:storage`                  | 54 IndexedDB cases in Chromium, Firefox and WebKit                                     | `release-evidence/2026-12-20T21-37-41.604Z-storage-d70bfa6b/summary.md`       |
| `npm run test:accessibility`             | 48 development and five packaged journeys                                              | `release-evidence/b3f-candidate-accessibility.log`                            |
| `npm run check:production`               | 50 packaged cases, standalone guides and final file hashes                             | `release-evidence/2026-12-20T21-35-54.430Z-production-d294d4bf/summary.md`    |
| `npm run check:replay`                   | 12 focused unit cases, 12 browser journeys and six matching cross-engine comparisons   | `release-evidence/2026-12-20T21-38-53.762Z-replay-cc023d6c/summary.md`        |
| `npm run check:integration`              | 479 Chromium cases in 93 files, no retries or resize errors                            | `release-evidence/2026-12-20T21-43-58.729Z-integration-a19b019e/summary.md`   |

The accessibility run used the same application as the final qualification. The follow-up only changed the durability evidence and its tests. The packaged production and durability reports have identical inventories of 56 files and 8,704,212 bytes. Initial JS and CSS remained at eight files and 1,610,130 bytes (503,031 bytes compressed individually with gzip).

**Storage measurements.** Each Flight copy had its own named definition and checkpoint. Explore timing runs from its first click after relaunch to the enabled suggestion. The My scenarios measurement starts at that button’s click and ends when all Resume buttons are enabled. The two local runs used identical packaged files under different machine loads. Values are individual samples in run order.

| Flight studies | Explore (ms) | My scenarios (ms) | Checkpoints (UTF-8 JSON bytes) |
| -------------: | -----------: | ----------------: | -----------------------------: |
|              1 |   9.5 / 23.7 |        19.1 / 8.1 |                          5,341 |
|             25 |  11.9 / 28.9 |       22.2 / 13.7 |                        133,525 |
|            100 |  24.9 / 35.4 |       22.6 / 39.8 |                        534,100 |

The [directory](../src/persistence/workspaceListing.ts) still reads every workspace and its parent. Keep this approach at the measured scale. Remeasure if studies grow materially. The first run is in `release-evidence/2026-12-20T21-31-36.826Z-durability-9859475f/durability.md`. The final run recorded one Observation transaction at 0.9 ms, zero writes in 62 seconds of resumed playback and one on pause. Checkpoint sizes ranged from 2,029 bytes for the framed Observation to 9,002 bytes for the two experiments. Transaction times exclude debounce and capture. JSON sizes exclude database overhead.

Coverage applies to committed work on normal Chromium exit with the same profile and origin. Compact layouts used simulated viewports. Pending writes during shutdown, browser eviction and physical devices remain outside this evidence. The first cross-engine file tests follow in 9B.4. Broader transfer qualification remains in 9B.6.

### 9B.4 verification

**Local implementation `a170c42`.** [Portable scenario files](scenario-storage.md#portable-scenario-files-in-9b4) connect a reviewed saved sky to an independent observation in another browser. Each version 1 file carries its type, file version, reviewed title and saved definition. The [reader](../src/scenarios/file.ts) enforces a 64 KiB limit, requires UTF-8 and rejects unknown or duplicate fields before accepting a compatible scenario. The file preview shows coordinates, elevation and the creator’s opening. The stored record and the working sky can differ. Review pins the selected version. Saving a recipient’s variation always gives it a new identity.

[Packaged transfer tests](../e2e-transfer/transfer.spec.ts) exported six files while a separate 316 mg experiment was present. Each downloaded object matched the entire expected public definition. The files ranged from 1,566 to 1,592 bytes. All twelve fresh imports matched the original file digest, opening UTC, camera, entry ID, emission peak and displayed measurements. The Empirical Geminid over Open Prairie peaked at 08:01:27.462 UTC (+0.82 mag) and the Empirical Perseid over Mountain Valley at 08:18:22.000 UTC (−1.24 mag). Both matched in all three engines. The full transfer report includes the six examples.

[File interactions](../e2e/scenario-files.spec.ts) cover rejection, interrupted reads, storage denial, an occupied unnamed slot, matching names, changes in another tab, draft and experiment protection, terrain failure and cancellation, relative openings, guided visits and fast numerical autoplay. A parked sky retains its own opening when saved from a guide. The [accessibility journey](../e2e-production/accessibility.spec.ts) checks location disclosure, validation, keyboard focus and cancellation across compact viewports.

| Check                                    | Result                                                                                 | Local evidence                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,539 cases in 210 files, lint, formatting, strict types, notices and production build | `release-evidence/b4-verified-development.log`                              |
| `npm run check:transfer`                 | Six exports and twelve matching imports across Chromium, Firefox and WebKit            | `release-evidence/2026-12-20T22-36-48.962Z-transfer-5231cbf0/transfer.md`   |
| `npm run check:storage`                  | 54 IndexedDB cases in three engines                                                    | `release-evidence/2026-12-20T22-37-54.955Z-storage-3f6a948a/summary.md`     |
| `npm run test:accessibility`             | 48 development and six packaged journeys                                               | `release-evidence/b4-verified-accessibility.log`                            |
| `npm run check:production`               | 51 packaged cases, guide checks and final hashes                                       | `release-evidence/2026-12-20T22-39-51.634Z-production-c02a1d31/summary.md`  |
| `npm run check:durability`               | 12 journeys and 22 full Chromium restarts                                              | `release-evidence/2026-12-20T22-42-12.193Z-durability-94d73347/summary.md`  |
| `npm run check:replay`                   | 12 focused unit cases, 12 browser journeys and six matching cross-engine comparisons   | `release-evidence/2026-12-20T22-44-29.636Z-replay-c6a84746/summary.md`      |
| `npm run check:integration`              | 489 Chromium journeys in 94 files, no retries or resize errors                         | `release-evidence/2026-12-20T22-49-08.619Z-integration-e7ac41ba/summary.md` |

Production, durability and transfer tested the same 56 files and 8,724,361 bytes. The eight initial JS and CSS files grew by 3,699 bytes from 9B.3f to 1,613,829 bytes. Their individually gzipped total grew by 1,088 bytes to 504,119. File review and decoding load with My scenarios. No new dependencies or storage changes were needed.

These checks use local builds, Playwright engines and simulated compact viewports. Physical devices, wider upgrade coverage and publication are separate. Alternate-site previews stay in 9H.

### 9B.5 verification

**Local implementation `bab57ce`, with navigation refinements in `2640042` and verified commit `8f58b8e`.** The [recovery workflow](scenario-storage.md#workflow-integration-and-recovery-in-9b5) puts an unavailable autosave beside the named sky or under Unnamed sky. A healthy saved sky can still be opened or exported. **Keep work** has focus on both screens. Permanent removal requires a second decision and applies only to the exact record reviewed. Existing versions of the local database, checkpoint and scenario file remain unchanged.

[Storage tests](../e2e-storage/storage.spec.ts) cover a 1 ms crossing mismatch that passes lightweight discovery, a record changed without a new revision, a competing tab, a changed parent, rollback and unidentifiable values. [Interface checks](../e2e/unavailable-work.spec.ts) exercise the newer-library warning, safe defaults, cancellation, stale decisions, a separate imported copy and touch rotation. [Replacement checks](../e2e/workspace-protection.spec.ts) cover pending text, parked work, a failed private save and retry, keyboard focus and accelerated playback.

[Restart journeys](../e2e-durability/unavailable.spec.ts) changed one real checkpoint at a time in disposable profiles. The named case kept the healthy sky and an unrelated study. The unnamed case retained a live 420 mg experiment, made no replacement write on page hide, then reopened a later 880 mg edit from a new checkpoint. Discarding an autosave never implied clearing the library.

The first accessibility run caught a false warning after a keyboard user corrected an invalid mass, stepped through Train and left the guide. A pending capture was still associated with a screen transition. The corrected guard consults live and parked drafts separately from pending applied changes. Both keyboard paths passed twice before the full rerun. The early attempt is in `release-evidence/b5-verified-accessibility.log`. The replay run for that earlier revision was stopped. A full integration pass on `2640042` still reported six failures. Guided viewing comparisons and an unchanged restart produced unnecessary warnings. A shower-change test expected to discard live invalid seeds without confirmation. A shortcut test could press Compare before the opening dialog closed. The final revision distinguishes guide exits and restarts from replacement. The tests now cancel and verify both drafts before allowing a shower change, and wait for an enabled Compare control outside the launch dialog. The original integration report is in `release-evidence/2026-12-20T23-56-58.760Z-integration-fe7b8964/`. All 16 focused repetitions passed in `release-evidence/b5-routes-repeated.log`. The table uses fresh runs on `8f58b8e`.

| Check                                    | Result                                                                                 | Local evidence                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,563 cases in 212 files, lint, formatting, strict types, notices and production build | `release-evidence/b5-checked-development.log`                                 |
| `npm run test:accessibility`             | 48 development and seven packaged journeys                                             | `release-evidence/b5-checked-accessibility.log`                               |
| `npm run check:storage`                  | 66 IndexedDB cases across Chromium, Firefox and WebKit                                 | `release-evidence/2026-12-21T00-46-57.022Z-storage-efee2c31/summary.md`       |
| `npm run check:durability`               | 14 packaged journeys with 26 Chromium restarts                                         | `release-evidence/2026-12-21T00-44-18.387Z-durability-a40a0997/durability.md` |
| `npm run check:production`               | 52 cases, standalone guides and final file hashes                                      | `release-evidence/2026-12-21T00-47-14.336Z-production-b4da6b53/summary.md`    |
| `npm run check:transfer`                 | Six exports and twelve matching imports across three engines                           | `release-evidence/2026-12-21T00-49-46.989Z-transfer-b3c64812/transfer.md`     |
| `npm run check:replay`                   | 12 focused unit cases, 12 browser journeys and six matched comparisons                 | `release-evidence/2026-12-21T00-51-02.915Z-replay-4104f03d/summary.md`        |
| `npm run check:integration`              | 502 Chromium cases in 96 files, no retries or resize errors                            | `release-evidence/2026-12-21T00-20-33.954Z-integration-3677a751/summary.md`   |

The production, durability and transfer inventories match at 56 files and 8,742,954 bytes. The eight initial JS and CSS files total 1,622,825 bytes, or 506,580 bytes compressed individually with gzip. The resumed observation made zero writes during 62 seconds of controlled playback and one on pause. Phone checks used simulated viewports. Wider persistence and upgrade qualification belong to 9B.6.

### 9B.6 verification

**9B complete.** Local implementation `b5ed83d`, historical validation and file integrity in `e8ce81b`, verified candidate `0e8085d`. The [qualification command](scenario-storage.md#persistence-qualification-in-9b6) combines the storage and replay fixtures with one packaged candidate for file exchange, durability, failure recovery and an application update. The [report checks](../tools/release/persistenceResults.ts) require every expected journey, launch count, file and measurement. The browser tests ran without retries or resize errors in the final qualification.

- **Exchange and privacy.** [Eight real downloads](../e2e-transfer/transfer.spec.ts) produced 22 matching imports. All three engines received both showers under Empirical, Classical and Thermal. Firefox and WebKit also exported to both other engines. Each original file matched the reviewed public title and saved sky byte for byte. The source included a private 316 mg trial, a changed observer seed and an invalid draft. One case also kept a Recovery comparison. The downloaded site retained its exact latitude, longitude and elevation.
- **Ownership and restarts.** The [recipient](../e2e-persistence/recipient.spec.ts) saved a variation of the Empirical Perseid, edited a private 710 mg trial and restarted. Open restored the original opening. Resume recovered the trial paused at 08:18:22.277 UTC with 39,570 W emitted and −3.81 mag received. All three engines agreed and exported identical variations. At a different port the same Chromium profile started with an empty library. An explicit file transfer left the original library and checkpoint intact.
- **Preserving work.** All [24 invalid inputs](../e2e-persistence/rejection.spec.ts) left the named sky, private study, unnamed checkpoint, invalid seed draft, camera and time intact. Chromium also recovered after a delayed read, cancellation and a failed landscape load. A compatible file opened with storage denied.
- **Upgrading.** The [historical writer](../e2e-persistence/upgrade.spec.ts) at `a170c42` created a saved seed of 37 and a private Flight under seed 837294. Through the update at the same origin, Open and Resume left the stored records unchanged. The −1 mg draft still had an applied 316 mg trial at 08:18:22.244 UTC, 17,819 W and −2.92 mag. A 710 mg edit persisted through a second restart. The historical file opened independently at an empty origin. The version 1 checkpoint case remains a separate synthetic storage test.

| Check                                    | Result                                                                                                          | Local evidence                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,567 cases in 213 files, lint, formatting, strict types, notices and production build                          | `release-evidence/b6-final-development.log`                                     |
| `npm run check:persistence`              | 8 exports and 22 matching imports, 14 durability and 10 additional packaged journeys, 34 total process restarts | `release-evidence/2026-12-21T01-34-14.426Z-persistence-c14d7bfc/summary.md`     |
| Included storage and replay fixtures     | 66 IndexedDB cases, 12 scientific unit cases, 12 browser replays and six matched comparisons                    | `release-evidence/2026-12-21T01-34-14.426Z-persistence-c14d7bfc/persistence.md` |
| `npm run test:accessibility`             | 48 development and seven packaged journeys                                                                      | `release-evidence/b6-checked-accessibility.log`                                 |
| `npm run check:production`               | 52 cases, four standalone guides and matching file hashes                                                       | `release-evidence/2026-12-21T01-33-42.795Z-production-0b8adc19/summary.md`      |
| `npm run check:integration`              | 502 Chromium cases in 96 files, no retries or resize errors                                                     | `release-evidence/2026-12-21T02-00-54.783Z-integration-1e070242/summary.md`     |

**Evidence and limits.** The rebuilt 9B.4 client matched the archived 56 files and 8,724,361 bytes. The candidate matched 9B.5 at 56 files and 8,742,954 bytes. The changes are confined to verification and documentation. No dependencies, database, checkpoint, portable format or simulation revisions changed. The tests use isolated Playwright profiles and normal exits after committed writes. Native devices, eviction, forced termination and deployment remain separate.

An early WebKit export reported one ResizeObserver notification while changing landscapes. It did not recur across 13 repeated exports, 80 landscape changes or final verification. The original trace remains under `release-evidence/matrix-WXRsDN/export-webkit/`. Diagnostics remain enabled. The initial combined run was stopped to validate historical guides against their own sources. The next attempt detected development paths in the historical package because the Vite fixture left development mode active. The runner now restores its environment and explicitly builds production clients. See `release-evidence/b6-verified-persistence.log` and `release-evidence/b6-checked-persistence.log` for the earlier attempts.

In the first full Chromium run a draft test used the availability of Leave example to infer that a Perseid sky was ready to capture. Capture correctly declined during the change. The [test](../e2e/workspace-drafts.spec.ts) now waits for capture to identify the expected shower on entry and return. Commit `4888d16` changed only this test. Twelve focused repetitions across three workers passed before the complete rerun. See `release-evidence/b6-repeated-drafts.log` and the first attempt in `release-evidence/2026-12-21T01-37-27.233Z-integration-7bde2802/`.

### 9C.1 verification

**Internal contract complete on `c7ab3c1`.** The [authored meteor model](authored-meteors.md) resolves an experiment from its own generated source. A replacement suppresses one exact crossing. A duplicate has a separate event ID and observer draw, inherits the physical realization and leaves the replacement claim alone. The [Flight projection](../src/observer/authoredMeteor.ts) requires a verified whole trial with matching inputs and explicit draft status. It neither changes the working sky nor expands the current file or checkpoint formats.

The [identity fixtures](../src/scenarios/meteors/identity.test.ts) reproduce both showers through JSON and worker data copies. The original and its duplicates match in material, empirical light profile, breakup, solver samples and energy budget. Branches have distinct IDs. Tests move a replacement to a new minute, change the seed and restore it, keep a dark event, and retain a Perseid below a new observer’s horizon in a winter Geminid sky. Replaying the 9B.6 reference Perseid one minute later preserved the original readings.

|  Trial | Original emission peak UTC | Rescheduled peak UTC | Emitted power | Received magnitude |
| -----: | -------------------------- | -------------------- | ------------: | -----------------: |
| 316 mg | 08:18:22.244               | 08:19:22.244         |      17,819 W |          −2.92 mag |
| 710 mg | 08:18:22.277               | 08:19:22.277         |      39,570 W |          −3.81 mag |

The [validation cases](../src/scenarios/meteors/validation.test.ts) reject competing replacements, duplicate IDs, stale scientific revisions, malformed source references and injected private data. [Observer tests](../src/observer/authoredMeteor.test.ts) reject superseded or failed edits, compare the whole trial while a fragment is selected and reconstruct the same material color. These are in-memory checks. The packaged browser checks below exercise the existing observation, workspace and file workflows.

| Check                                    | Result                                                                                                                                                                                         | Local evidence                                                              |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,588 tests in 216 files, lint, formatting, strict types, notices and production build                                                                                                         | `release-evidence/9c1-verified-development.log`                             |
| `npm run check:science`                  | Perseid checks, Gold references and material benchmarks                                                                                                                                        | `release-evidence/2026-12-21T03-01-47.393Z-science-1536bf4c/summary.md`     |
| `npm run check:persistence`              | 8 exports, 22 imports, 34 process restarts, 66 storage cases, 24 invalid inputs and the 9B.4 upgrade. Replay includes 20 focused unit cases, 12 browser journeys and six matching comparisons. | `release-evidence/2026-12-21T03-02-13.086Z-persistence-c8271d62/summary.md` |
| `npm run check:production`               | 52 packaged cases and four standalone guides                                                                                                                                                   | `release-evidence/2026-12-21T03-12-35.859Z-production-72b6c178/summary.md`  |
| `npm run check:integration`              | 502 Chromium cases in 96 files without retries or resize errors                                                                                                                                | `release-evidence/2026-12-21T03-14-57.780Z-integration-19b9b279/summary.md` |

The initial distribution check caught an extra 133-byte module after extracting the shared ID allocator. Keeping it in the existing lazy storage bundle restored the reviewed 56-file inventory. The two final packaged inventories match at 8,743,564 bytes. Initial JS and CSS remain at eight files and total 1,624,007 bytes, or 506,978 bytes compressed individually with gzip, 398 bytes above 9B.6. No dependencies or storage revisions changed. [Apply to sky](#9c-authored-meteors-and-experiment-application) is next.

### 9C.2 verification

**Experiment application and restoration complete.** [Apply to sky](authored-meteors.md#apply-to-sky-in-9c2) changes the working observation, keeps Flight paused and preserves the explicit save boundary. New meteors replace the original crossing by default. Independent additions can enter simultaneously, five seconds later or ten seconds later. The chronological list in Explore keeps dark and hidden events accessible. [The review](../src/components/MeteorDialog.vue) includes the whole meteor, the optical choice and a comparison of the brightest received light where available.

The [observer checks](../src/observer/authoredSky.test.ts) cover both showers, a selected fragment, material emission, identity through seeks, cancellation, failure, superseded work and cache reuse. The [scenario checks](../src/persistence/authored.test.ts) reject mismatched references, unsupported revisions and incomplete file downloads. The [development journeys](../e2e/authored.spec.ts) cover Undo, a seed change with an invisible meteor, reinspection under a different shower, preparation and storage failures, compact rotation and Last meteor after replay.

A [packaged Chromium test](../e2e-production/authored.spec.ts) used a disposable persistent profile. After two process restarts, Open recovered the saved 316 mg Perseid. Resume opened its 880 mg private trial. Reset returned to the working sky’s applied 710 mg version. The original named record was unchanged. Ordinary version 1 file exchange remains independent. A local authored sky cannot be exported yet.

| Check                                    | Result                                                                                                                                         | Local evidence                                                              |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,596 tests in 218 files, lint, formatting, strict types, notices and production build                                                         | `release-evidence/9c2-checked-development.log`                              |
| `npm run check:production`               | 53 packaged Chromium cases, including the two authored restarts, and four standalone guides                                                    | `release-evidence/2026-12-21T04-11-20.257Z-production-8c6972a6/summary.md`  |
| `npm run test:accessibility`             | 48 development and seven packaged cases                                                                                                        | `release-evidence/9c2-checked-accessibility.log`                            |
| `npm run check:science`                  | Perseids, Gold references and material benchmarks                                                                                              | `release-evidence/2026-12-21T04-15-33.378Z-science-015372e2/summary.md`     |
| `npm run check:persistence`              | 66 storage cases, 34 process restarts, upgrade from 9B.4, eight plain-sky exports and 22 imports, 20 focused unit cases and 12 browser replays | `release-evidence/2026-12-21T04-15-58.930Z-persistence-cb509830/summary.md` |
| `npm run check:integration`              | 510 Chromium cases in 97 files without retries or resize errors, including eight authored journeys                                             | `release-evidence/2026-12-21T04-26-19.443Z-integration-b7fbbffa/summary.md` |

**Scope and measurements.** Candidate `10b4b5c` keeps the eight initial scripts and styles, totaling 1,647,997 bytes or 514,602 bytes compressed individually with gzip. The reviewed build contains 58 files totaling 8,787,521 bytes. The two new dialog files load on demand. A focused axe scan found no violations in the review at 1280 × 800, 390 × 844 and 568 × 320 or the list at 390 × 844. Layouts were simulated. Cross-engine transfer covers the existing plain-sky files. Physical devices and hosted deployment are separate.

A local sample of 30 diagnostic solves used both guide entries, 316 mg, 250 g and 1 kg, with intact, split, dust, erosion and combined structures. Active breakup used a 0.2 s trigger. Trajectory buffers ranged from 136,512 to 1,291,360 bytes (`release-evidence/9c2-sample.json`). The initial 32-event and 32 MiB per-sky guards are provisional. They limit retained solver data. Total application memory also includes other resources. Full authored reporting, portable exchange, overlap performance and environmental illumination remain in later steps.

### 9C.3 verification

**Scheduling, duplication and relocation complete on `78d363f`.** [Edit or duplicate a meteor](authored-meteors.md#scheduling-and-placement-in-9c3) from Explore. Schedule the entry at fixed UTC or signed seconds from the configured start. Preview a move over the observer, by bearing and distance or by geographic coordinates. Confirm to change the working sky. The observer stays paused. The named save remains separate.

The [geometry tests](../src/scenarios/meteors/placement.test.ts) cover both showers, pole and longitude boundaries, shallow entry, replay, malformed placement and legacy records. The [schedule tests](../src/observer/meteorSchedule.test.ts) cover clock conversion, negative offsets, leap day, midnight and invalid fields. [Observer checks](../src/observer/authoredSky.test.ts) exercise stale proposals, recovery of private Flight, Train and Recovery inputs, undo, cancellation and retry. A start change recomputes only shifted events. The [browser journeys](../e2e/authored.spec.ts) include a fixed copy and a relative replacement, a change of observing site, compact rotation, an interrupted preview and overlapping copies.

The [packaged restart test](../e2e-production/authored.spec.ts) moved a 316 mg Geminid to 42.2° N, 88.1° W, scheduled it at +9.321 seconds and saved the observation. After separate process restarts, Open restored the applied meteor at 08:01:35.321 UTC and Resume retained the 710 mg private trial at its shifted cursor. Updating that trial preserved its placement, schedule and the earlier named save.

| Check                                    | Result                                                                                                                                             | Evidence                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,608 tests in 220 files, lint, formatting, strict types, notices and production build                                                             | Local precommit run                                                         |
| `npm run check:production`               | 54 packaged Chromium cases in eight files, four standalone guides and verified distribution                                                        | `release-evidence/2026-12-21T05-10-51.796Z-production-5f01484c/summary.md`  |
| `npm run test:accessibility`             | 48 development and seven packaged cases                                                                                                            | Local Playwright run                                                        |
| `npm run check:science`                  | Perseids, Gold references and material benchmarks                                                                                                  | `release-evidence/2026-12-21T05-15-29.338Z-science-0b5fddc4/summary.md`     |
| `npm run check:persistence`              | 66 storage cases, 34 restarts, 24 rejected inputs, 9B.4 upgrade, eight plain-sky exports, 22 imports, 20 focused unit cases and 12 browser replays | `release-evidence/2026-12-21T05-15-56.016Z-persistence-c6701922/summary.md` |
| `npm run check:integration`              | 513 Chromium cases across 97 files, including 11 authored journeys, with zero retries and zero resize errors                                       | `release-evidence/2026-12-21T05-26-24.932Z-integration-684d79e3/summary.md` |

**Additional local checks.** Chromium covered 1280 × 800, 390 × 844, 320 × 568 and 568 × 320. WebKit and Firefox each confirmed a copy above the observing site at −0.329 s, a compact layout change and Watch. The previews agreed on 08:01:26.928 UTC, −1.70 mag and 84.0° altitude at brightest received light. Focused axe scans reported no violations in the checked editor and list states. Phone layouts were simulated. Native hardware and hosted deployment remain separate.

**Cost of a changed start.** An isolated Chromium profile held 32 independent 316 mg Geminids with sudden dust release after 0.2 s, spaced five seconds apart. A change of start to 08:02:30 UTC shifted the last entry to 08:05:05. A local diagnostic measured 1.27 s from the first worker request through the last termination, with one active calculation at a time. This is a single timing sample. The 32-event and 32 MiB trajectory limits remain provisional. Simultaneous rendering and combined lighting still belong to 9D.

**Distribution.** The 58 reviewed files total 8,813,039 bytes. The same eight initial scripts and styles total 1,655,295 bytes or 516,979 bytes compressed individually with gzip, an increase of 2,377 compressed bytes from 9C.2. No dependency, IndexedDB schema or portable file changes. Authored skies remain local until 9C.5.

### 9C.4 verification

**Observation integration and scientific reporting complete on `329f987`.** [Combined observation](authored-meteors.md#combined-observation-in-9c4) now covers Local entries, marker history, geometric ranking, All sky, the source breakdown, Find, reference sightings and Flight navigation. A replacement suppresses its generated source independently of the current reporting window. The mass cut applies to the generated stream. Private trials stay separate until applied.

**Chicago example.** Start the default observation at 08:01:20 UTC on December 14, 2026. Use Open Prairie, Empirical Geminids, the 0.2 mg cut, simulation seed 837294 and observer seed 1. Replacing the featured crossing with an intact 316 mg trial gives 23 generated and one authored local entry. The [browser tests](../e2e/authored-observation.spec.ts) verify these results for the opening minute.

| Population          | Candidates | Expected in field | Simulated in field |
| ------------------- | ---------: | ----------------: | -----------------: |
| Remaining generated |         72 |              0.59 |                  0 |
| Applied trial       |          1 |              0.98 |                  1 |
| Combined            |         73 |              1.57 |                  1 |

The entry is at 08:01:26.533 UTC, emission peaks at 08:01:27.772, best contrast occurs at 08:01:27.776 and brightest received light reaches −0.77 mag at 08:01:27.779. A [packaged Chromium restart](../e2e-production/authored.spec.ts) reproduced both picker lists in order, the breakdown, the reference sighting and the received maximum. The original generated-only minute still has 73 candidates, 1.42 expected and one simulated sighting.

The [report tests](../src/observer/authoredReports.test.ts) cover a Perseid in December, a Geminid stream outside its season, observer draws, distance, hidden and dark flights, peak boundaries, fragments and zero-probability winners. [Cancellation](../src/observer/useSkyReport.test.ts) covers a changed authored collection during assessment with identical replacement claims. [Picking](../src/observer/inspectionView.test.ts) compares each meteor's nearest sample before breaking ties by brightness and identity.

| Check                                    | Result                                                                                                                                                     | Evidence                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,618 tests in 221 files, lint, formatting, strict types, notices and production build                                                                     | Local precommit run                                                         |
| `npm run check:production`               | 55 packaged Chromium cases in eight files and four standalone guides                                                                                       | `release-evidence/2026-12-21T07-21-06.619Z-production-4de741d0/summary.md`  |
| `npm run test:accessibility`             | 48 development and seven packaged cases                                                                                                                    | Local Playwright run                                                        |
| `npm run check:science`                  | Perseids, Gold references and material benchmarks                                                                                                          | `release-evidence/2026-12-21T07-25-46.408Z-science-f49ae888/summary.md`     |
| `npm run check:persistence`              | 66 storage cases, 34 process restarts, 24 rejected inputs, 9B.4 upgrade, eight plain-sky exports, 22 imports, 20 focused unit cases and 12 browser replays | `release-evidence/2026-12-21T07-26-12.506Z-persistence-1e58f18e/summary.md` |
| `npm run check:integration`              | 519 Chromium cases across 98 files including six new observation journeys, no retries or resize errors                                                     | `release-evidence/2026-12-21T07-36-37.044Z-integration-2708a10c/summary.md` |

**Picking correction.** The first integration run on `2677798` passed 517 of 519 cases. Two [existing inspection cases](../e2e/inspection.spec.ts) caught a 58 ms regression. Clicking the right event opened a different instant from the one the observer had witnessed. The fix uses minimum distance to choose a meteor and its brightest qualifying sample inside the hit radius to open Flight. Both original assertions still require 08:00:51.968 UTC. The first report remains in `release-evidence/2026-12-21T07-02-21.570Z-integration-95b1e78f/summary.md`.

**Rendered checks.** Chromium, Firefox and WebKit agreed on all three breakdown rows and the received maximum. Focused axe scans of the activity panel found no violations at desktop, 390 × 844, 320 × 568 and 568 × 320 sizes. Chromium also preserved the square and diamond under forced colors. These are browser simulations. Physical devices and hosted deployment remain separate.

**Local measurements.** A warmed Node diagnostic combined 73 generated candidates with 32 prepared independent 316 mg Geminids, 1.1 seconds apart in one minute. Eleven new assessment passes had median CPU times of 4.86 ms intact and 11.59 ms with sudden dust at 0.2 s. Across 101 repeat reads the corresponding medians were 0.033 and 0.024 ms. This excludes trajectory preparation, rendering and browser scheduling. The UI checks its time budget between assessments. Individual complex assessments can exceed that budget.

**Distribution.** The reviewed 58 files total 8,823,780 bytes. Initial JS and CSS use eight files totaling 1,664,031 bytes or 519,169 bytes compressed individually with gzip, 2,190 compressed bytes above 9C.3. Pure reporting and response validation share the existing science bundle. Storage versions and dependencies are unchanged. Authored file exchange is still planned for 9C.5. Lighting from multiple sources belongs to 9D.

### 9C.5 verification

**Scenario integration and authored meteor management complete on `c0d72c8`.** [Manage and share](authored-meteors.md#manage-and-share-in-9c5) covers optional public names, chronology, hidden events and inclusion in portable files. The library distinguishes the saved collection from the private working copy. Generated-only files remain at version 1. The database layout and checkpoint versions are unchanged.

**Winter pair.** Each [exporting browser](../e2e-transfer/transfer.spec.ts) saved a named 316 mg Geminid replacement and an independent addition over 42.2° N, 88.1° W, scheduled 120.125 seconds after the start. A later 880 mg trial stayed private. Chromium, Firefox and WebKit each opened all three files. Every opening reproduced the [first minute from 9C.4](#9c4-verification), the original authored identity, 1.57 expected and one simulated sighting, best contrast at 08:01:27.776 UTC and −0.77 mag at 08:01:27.779 UTC. Each recipient saved a variation and reopened the unchanged download.

**Summer lights.** A [packaged Chromium restart](../e2e-production/authored.spec.ts) kept three versions of one Perseid. The reviewed export contained the saved 316 mg event. Opening it and saving an independent copy retained the original ID. After another restart this copy still showed 316 mg. Resume restored the original private 880 mg trial on a 710 mg working sky. Resetting the trial returned to 710 mg and left both named records intact.

**Failure and access.** [Browser coverage](../e2e/authored-files.spec.ts) includes a failed second event, cancellation, retry, separate protections for the edited guide and parked original, and a full 32-event imported sky with IndexedDB denied. The invalid duplicate identity was rejected before activation. Keyboard focus, renaming, undo, long text, compact layouts and original and relocated coordinates were checked. Focused axe scans covered the manager, rename and file review. Playwright viewports simulate phone layouts. Physical devices and publication remain separate.

| Check                                    | Result                                                                                                                                                                 | Evidence                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,624 tests across 222 files, lint, formatting, strict types, notices and build                                                                                        | Local precommit run                                                         |
| `npm run check:production`               | 55 packaged Chromium cases in eight files and four standalone guides                                                                                                   | `release-evidence/2026-12-21T08-19-54.637Z-production-c99b5cf3/summary.md`  |
| `npm run test:accessibility`             | 48 development and seven packaged cases                                                                                                                                | Local Playwright run                                                        |
| `npm run check:science`                  | Perseids, Gold references and material benchmarks                                                                                                                      | `release-evidence/2026-12-21T08-24-29.785Z-science-45e4285f/summary.md`     |
| `npm run check:persistence`              | 11 exports and 31 imports including nine authored reads, 66 storage cases, 34 restarts, 24 rejected inputs, 9B.4 upgrade, 20 focused unit cases and 12 browser replays | `release-evidence/2026-12-21T08-56-03.183Z-persistence-14351c47/summary.md` |
| `npm run check:integration`              | 523 Chromium cases in 99 files, no retries or resize errors                                                                                                            | `release-evidence/2026-12-21T08-25-53.058Z-integration-dd838b1a/summary.md` |

**WebKit investigation.** The first persistence run recorded one ResizeObserver notification in the generated-only Thermal Perseid export at 1280 × 800. The trace places it during the switch to Mountain Valley, before review. The authored WebKit export passed. Eight instrumented landscape switches and six additional runs of the original journey did not reproduce the notification. The complete suite passed on the same commit with the original zero-event requirement. The cause remains unconfirmed. Retain the [resize diagnostics](gold/verification.md#resize-diagnostics) and the first report in `release-evidence/2026-12-21T08-24-55.308Z-persistence-85bfd694/summary.md`.

**Evidence correction.** The first complete pass on `c0d72c8` verified the bytes of all 11 downloads. The last integrity message still said eight in `release-evidence/2026-12-21T08-44-14.466Z-persistence-b6181bf0/summary.md`. Commit `de549c4` changed just that message to use the actual inventory count. The persistence run in the table used the corrected reporter with the same application bytes.

**Limits.** A local Node check using the [32-event test inputs](../src/scenarios/authoredFile.test.ts) with a 120-character title, 48-code-point names, 64-character ID tokens, relocated entries, fractional settings, breakup, composition and appearance produced 84,412 UTF-8 bytes. The trajectory buffers totaled 12,853,760 bytes. These are measurements of one demanding example. Version 2 supports 128 KiB. Tests include an exact-limit file with a BOM, a one-byte overflow, escaped duplicate keys and mixed source revisions. The independent limits of 32 meteors and 32 MiB of retained trajectories still apply.

**Distribution.** The 59 reviewed files total 8,836,030 bytes. Eight initial scripts and styles total 1,666,674 bytes or 520,108 bytes compressed individually with gzip, 939 compressed bytes above 9C.4. A deferred module shares descriptions between the collection and file review. No new dependencies.

### 9C.6 verification

**9C complete on local commit `4c90cc3`.** [Authored verification](authored-meteors.md#determinism-and-verification-in-9c6) uses fixed scientific expectations from `ed26d10`, ten portable reference skies, live observation and the packaged application. This is the baseline for direct meteor light before 9D. No solver, renderer, runtime setting or storage format changed.

| Check                                    | Result                                                                                                                                              | Evidence                                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run check` with four Vitest workers | 1,644 tests in 224 files, lint, formatting, strict types, notices and production build                                                              | Local precommit run                                                         |
| `npm run check:authored`                 | 101 focused tests in 12 files, 16 visual replays, eight cross-engine comparisons, three packaged journeys and the 9C.4 upgrade                      | `release-evidence/2026-12-21T15-16-32.689Z-authored-c18976d6/summary.md`    |
| `npm run check:science`                  | Perseids, Gold references and material benchmarks                                                                                                   | `release-evidence/2026-12-21T15-18-20.540Z-science-c9aba0fc/summary.md`     |
| `npm run check:production`               | 55 packaged Chromium cases across eight files and four standalone guides                                                                            | `release-evidence/2026-12-21T15-18-46.127Z-production-f8c707ae/summary.md`  |
| `npm run test:accessibility`             | 48 development and seven packaged cases                                                                                                             | Local Playwright run                                                        |
| `npm run check:persistence`              | 11 downloads and 31 matching imports, 66 storage cases, 34 restarts, 24 rejected inputs, 9B.4 upgrade, 20 focused unit cases and 12 browser replays | `release-evidence/2026-12-21T15-23-30.439Z-persistence-015a288b/summary.md` |
| `npm run check:integration`              | 523 development cases across 99 files, no retries or resize errors                                                                                  | `release-evidence/2026-12-21T15-34-34.775Z-integration-4651e571/summary.md` |

**Reproduction.** The [reference tests](../src/observer/authoredDeterminism.test.ts) compare controlled 30, 60 and 120 Hz playback, irregular intervals, reverse seeks, breakup and wake boundaries. The two A03 copies had the same 97.61% field probability and different outcomes with seed 7. Changing only the observer seed to 1 yielded two sightings. Selecting one copy preserved both light contributions. A [live observer test](../src/observer/authoredSky.test.ts) followed two simultaneous meteors from different showers. Both reached the renderer even when the camera saw neither. Rewinding recovered each from its own direction.

**Browser evidence.** [Direct and recovered images](../e2e-authored/visual.spec.ts) matched in 16 pairs of observation crops and 15 pairs of Flight crops. A07 deliberately remained hidden by terrain and matched the background control. A04 had ten active tracks out of 15. All three engines showed 9,264 W at 08:01:27.531 UTC for the combined event and 1,708 W at 08:01:27.653 UTC for the selected fragment. A05 changed color while retaining the 4,162 W power reading from A01. Cross-engine checks compare scientific readings. Image equality applies only within the same engine and rendering settings.

**Continuity.** The [mixed sky](../e2e-authored/lifecycle.spec.ts) returned from an August Perseid observation in Mountain Valley at 64° N, 22° W with another seed, start and mass cut to its December Geminids over Open Prairie. The entries, candidate order, detection totals and brightest received result matched. The [upgrade journey](../e2e-authored/upgrade.spec.ts) loaded the real 9C.4 build from `329f987` and the current build at the same origin. Open retained a saved 316 mg Perseid. Resume recovered a private 880 mg experiment with a 710 mg applied baseline. The exported variation carried the 710 mg meteor and relocated sibling into a fresh context without exposing the trial.

**Resource bounds.** A10 used 6,043,392 bytes of trajectory buffers. Three Chromium visits to that collection took 1.01–1.04 seconds each from the file review handoff through opening. Only one authored calculation worker was active at a time. All 103 observed workers had terminated at the recovery checkpoint. The original 32 events survived a WebGL interruption and a failed replacement. Four demanding breakup histories used 28,113,280 bytes. The fifth brought the requested total to 35,141,600 bytes, exceeding the 32 MiB limit. Removing the last authored event allowed a generated-only version 1 save. These are local observations of retained buffers and worker lifetime. Whole-process memory, physical device performance and hosted deployment remain separate.

**Distribution.** All 59 packaged files matched 9C.5. SHA-256 `135841e3ae739451a487e8f100c9c16c92f3b8098c181d65e4825d17369e813f`. No new dependencies. The next discussion is [9D · Multi-event playback and illumination](#9d-multi-event-playback-and-illumination).

### 9D verification

**9D complete on the M9 branch.** Runtime and guide changes are in `20f5ab8`. The follow-up `d029772` excludes routine status messages from the screenshot helper. These revisions build the same application. The first Chromium recovery comparison caught the shadow of the temporary file-open message in the top four rows of the 512 px crop. Removing the routine overlay left exact scene comparisons intact, including on both sides of a WebGL interruption. Error alerts remain visible. Both attempts are retained in local evidence.

| Check                                                     | Result                                                                                                                                                                               | Local evidence                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `VITEST_MAX_WORKERS=4 npm run check`                      | 1,660 tests across 226 files, lint, formatting, strict types, license notices and production build                                                                                   | Precommit run                                                               |
| `npm run check:authored`                                  | 126 tests across 16 files, 18 reference skies, six environmental and 16 direct visual replays, eight cross-engine comparisons and three packaged journeys including the 9C.4 upgrade | `release-evidence/2026-12-21T16-34-41.606Z-authored-61349cb4/authored.md`   |
| `npm run check:science`                                   | Perseids, Gold references and materials                                                                                                                                              | `release-evidence/2026-12-21T16-34-01.230Z-science-06645270/summary.md`     |
| `npm run bench:illumination` and `npm run bench:surfaces` | Existing source, probe, sky grid and surface comparisons passed                                                                                                                      | Local runs                                                                  |
| `npm run check:production`                                | 55 cases across eight files and four standalone guides                                                                                                                               | `release-evidence/2026-12-21T16-35-18.547Z-production-4b3479e5/summary.md`  |
| `npm run check:integration`                               | 523 cases across 99 files, zero retries and zero resize errors                                                                                                                       | `release-evidence/2026-12-21T16-29-44.407Z-integration-baf37607/summary.md` |
| `npm run test:accessibility`                              | 48 development and seven production cases                                                                                                                                            | Local rerun                                                                 |
| `npm run check:persistence`                               | 11 exports and 31 matching imports, 66 storage cases, 34 restarts, 24 rejected inputs, replay, study restoration and 9B.4 upgrade                                                    | `release-evidence/2026-12-21T16-41-08.182Z-persistence-672cc7df/summary.md` |

**Illumination.** The [D01–D08 collection](authored-meteors.md#eight-lighting-scenarios) exercises identical and staggered times, spectra at close range, simultaneous breakups, terrain, the four cardinal directions and 32 simultaneous intact entries. Each event contributes once in scheduled order. At the primary emission peak, the largest normalized difference between any combined grid channel and its isolated sum was 3.94 × 10⁻⁷ or less. D02 brightened the modeled eastern sky at 40° elevation by 101.29%. The horizontal reference received 11,294.02 µlx of direct and 2,460.10 µlx of scattered light. D06 had zero direct illuminance on the reference plane while the atmosphere still contributed 443.14 µlx.

**Directional lighting.** The earlier single-trajectory grouping applied to four directions underestimated the direct term on a 70° east-facing plane by about half. The new grouping agrees with the full D07 ray integral at 14,706.32 µlx on that plane. The [tests](../src/observer/authoredLighting.test.ts) allow less than 0.001% relative error on those four steep faces for D07 and less than 5% for D08. These checks describe the sampled configurations. Eight representative beams can still underestimate a grazing contribution in a dense display.

**Replay.** Both heads were outside the D02 camera at 230° azimuth, 6° elevation and 52° field of view. In Chromium, Firefox and WebKit, the two sources together lit both the sky and a terrain patch more than either source alone. All six environmental crops matched exactly after a rewind in the same engine and settings. The Chromium cases also forced graphics loss and restoration at peak. The [observer tests](../src/observer/observationFlashes.test.ts) cover the staged first draw, held and accelerated transport, changing zoom while paused, independent inspection and private checkpoint reconstruction. The toggle worked at 1280 × 800, 390 × 844 and 844 × 390 in a local Chromium profile. Physical devices remain unqualified.

**Playback cost.** The qualification report records timings while other suites were running. A separate isolated run of [the same sampler](../src/observer/authoredLighting.test.ts) reconstructed all eight files with identical scientific results. Its medians near the primary peak were 0.90 ms for D01, 1.69 ms for D02, 7.66 ms for D05, 3.20 ms for D07 and 24.96 ms for D08. Each sweep includes source integration, scattering, surface projection and beam packing over 48 changing instants after eight warmups. It excludes head integration, GL, workers and UI.

In the packaged client, the [Gold probe](../tools/release/performance/probe.ts) counted catalog draws in Chromium 160 at 1280 × 800 and DPR 1, using reduced motion. Open each file paused 1.3 seconds before primary peak, set 1×, play and measure for 1.5 seconds. On Apple M5 with ANGLE Metal, four D02 windows gave 60.4–60.6 submissions/s. Single windows gave 60.6 for D07, 60.1 for D05 and 38.4 for D08. With Chromium software rendering, D02 gave 10.3–10.9 submissions/s and D08 gave 7.1. Neither path lost context or waited for coverage. These short samples measure submissions, without establishing displayed frame rates or phone performance. The 32-event ceiling limits retained work and carries no frame-rate guarantee. Isolated samples, browser measurements and supplementary logs are in `release-evidence/2026-12-21T17-03-40.549Z-lighting-saEG9O/`.

Two visual accessibility cases paused at 08:01:25 UTC, just as the introductory hint disappeared, under concurrent browser load. Both passed unchanged during integration and on the isolated accessibility rerun.

**Distribution.** The 59 files total 8,839,853 bytes. SHA-256 `8e3eafa4ec9d5126dce72faeec3a996dbc5b20639be90c2488a0b888add4d736`. The same eight initial JS and CSS files total 1,669,650 bytes or 521,134 compressed individually with gzip, a 1,026-byte compressed increase from 9C.6. The numerical landscape helpers share the existing science bundle. No dependency, storage or file format changes. No publication.

### 9E verification

**Complete.** Prototype B was approved after the [9E study](aurora-study.md) on local commit `2d86ae1`. The 3D curtains preserve depth where folds cross. A remains available as a comparison. Use `?legacy` to open the original AU02 framing.

| Check                                             | Result                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITEST_MAX_WORKERS=4 npm run check`              | 1,670 tests in 229 files, lint, formatting, strict types, dependency notices and production build.                                                                                                                                                                                         |
| [Viewer checks](../tools/visual/aurora/review.ts) | Chromium 160, Firefox 162 and WebKit 27.2 passed switching, replay, exact paused images after seeking, touch or keyboard interaction, compact layout and recovery checks as applicable.                                                                                                    |
| Time and view                                     | In Chromium, both methods returned to the same pixels after 30, 60 and 120 Hz time steps and irregular steps. The overhead view matched after a full turn. Crossing north from 359.99° to 0.01° changed mean absolute display levels by less than 0.2. Recovery restored the paused image. |
| Existing sky                                      | Off matched the same ten reference views in a separate Chromium build of the normal scenario fixture with no study plugin. The real interface stayed readable in spot checks over a bright curtain at 1280 × 800, 390 × 844 and 844 × 390.                                                 |
| Review set                                        | 45 matched stills, six approximately eight second VP9 clips checked by decoding, and seven samples from a minute of AU03. Each method has its own expected appearance.                                                                                                                     |
| [Performance](aurora-study.md#frame-cost)         | Across 24 runs with headless Chromium and M5 Metal, all recorded 59.88–59.96 WebGL catalog submissions/s. Typical added GPU time at 1280 × 800 was 2.13 ms for A and 2.51 ms for B. Both cost more in the storm.                                                                           |
| `npm run check:authored`                          | 126 focused tests, all 18 reference skies, 25 browser cases and the 9C.4 upgrade passed. The study is absent from the production package.                                                                                                                                                  |

**Evidence.** Study measurements and review logs are local in `release-evidence/2026-12-21T18-03-13.406Z-aurora-yNQZ2W/`. See `release-evidence/2026-12-21T17-59-43.460Z-authored-4833f716/authored.md` for packaged regressions. Production matched 9D byte for byte across 59 files, totaling 8,839,853 bytes. SHA-256 `8e3eafa4ec9d5126dce72faeec3a996dbc5b20639be90c2488a0b888add4d736`. No new dependencies. No changes to saved scenarios, checkpoints, main, tags or the tester site.

**Limits.** These are staged artistic comparisons. Placement is fictional. Auroral brightness affects the picture only. Firefox logged nonfatal warnings about texture initialization and task ordering. Physical phone performance, native Safari, long term stability and production rendering remain unqualified. [9F](aurora.md) addresses geographic placement and native rendering.

### 9F verification

**Implemented on local commit `ce1b20c`, ready for artistic review.** Run `npm run study:aurora` and follow the [review guide](aurora.md). F draws the geographic or creative display in the native renderer. B preserves the approved 9E reference. Try AF02 through AF05 for motion, folds and perspective in both hemispheres. Then compare AF06 with AF07 and replay AF11 with seeds 61 and 311.

| Check           | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Development     | `VITEST_MAX_WORKERS=4 npm run check` passed lint, formatting, 1,701 tests across 233 files, license audit, type checking and production build.                                                                                                                                                                                                                                                                                                            |
| Model           | [Placement](../src/simulation/aurora/magnetic.test.ts), [evolution and reconstruction](../src/simulation/aurora/curtains.test.ts), [relative emission](../src/simulation/aurora/sampling.test.ts) and [render targets](../src/renderer/aurora.test.ts) cover both poles, nearby observers, historical and future clocks, quality independence, overlapping finite sheets and cleanup.                                                                     |
| Browser review  | Chromium 160, Firefox 162 and WebKit 27.2 passed the [viewer checks](../tools/visual/aurora/review.ts) at 1280 × 800, 390 × 844 and 844 × 390. Chromium also passed WebGL restoration, a forced 8-bit target, a full turn at zenith, irregular and 30/60/120 Hz sampling, AU08 off-camera replay and the isolated app overlay. Legacy Chromium comparison passed.                                                                                         |
| Replay          | On each browser, a paused frame returned exactly after changing quality and seed, pausing a 600× run and seeking to the next day and back. Comparing Low against Standard at AF02 changed mean absolute display levels by about 0.93, versus 23.51 after changing the seed.                                                                                                                                                                               |
| Visual evidence | 96 Off/B/F stills across 32 pairs of scene and terrain. All 22 reference Off views were pixel-identical to separate app fixture captures. Six 1280 × 800 WebM clips decoded with 473–480 frames each. AF10 ran continuously at 10× for ten simulated minutes, with seven distinct captures. AF06 and AF07 matched with the aurora off. Raising Kp from 1 to 9 changed the rendered aurora from zero added display levels to a mean of 28.43 in this view. |
| Regressions     | `npm run check:authored` passed 126 tests, 25 browser cases, 18 reference scenarios, six environmental and sixteen visual replays, eight cross-engine comparisons, three packaged journeys and the 9C.4 upgrade. No resize errors.                                                                                                                                                                                                                        |
| Performance     | See the [timing results](aurora.md#frame-cost).                                                                                                                                                                                                                                                                                                                                                                                                           |

**Evidence.** Study manifests and local media paths are in `release-evidence/2026-12-21T18-38-03.551Z-aurora-XpyV4j/`. Packaged regressions are recorded in `release-evidence/2026-12-21T18-34-51.035Z-authored-d5ae46c7/summary.md`. The reviewed production distribution has 59 files, 8,840,376 bytes and SHA-256 `9864d9c598a787da77a77b4bd02e7e915a575ac5c97077fae45c90b17b7bb874`. The main entry excludes the optional aurora implementation until a caller supplies the layer. No new dependencies or changes to public scenario or checkpoint formats.

**Limits.** Geographic conditions use a fixed dipole and synthetic activity. Relative emission is uncalibrated. The terrain and sighting model do not yet respond to auroras. Firefox logged nonfatal texture initialization and task ordering warnings. The forced byte test produced the expected extension warning. Native Safari and physical phone performance remain unverified. Final visual acceptance awaits review of motion, sharp tips at tight folds and the new placements.

## Scope and sequence

M9 supports one generated shower from the existing Geminids or Perseids, one optional auroral system and multiple individually authored meteors. The familiar opening remains available with the aurora off. Preserve Vue, TypeScript, Three.js, WebGL 2, the simulation boundary and the existing worker model. Extend shared behavior when two features actually need it.

Start with the [9A in-memory round trip](scenario-architecture.md). Use it for local persistence in 9B and authored events in 9C–9D. The visual study in 9E established the direction for 9F. Combine the two strands in 9G–9H and qualify them together in 9I. Each phase should leave a working simulator.

### 9B Scenario library and persistence

Save a named sky explicitly. Preserve private work automatically after edits. **Open** uses the creator's saved opening. **Resume work** uses a separate paused position in the working sky. A changed shower seed can remove an event from the saved sky while the checkpoint still reproduces the original. Keep the existing live startup.

| Step                                                                                                     | Status   | Deliverable and acceptance                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [9B.1 · Persistence contracts and storage foundation](scenario-storage.md)                               | Complete | [Verify](#9b1-verification) isolated native storage, independent revisions and atomic recovery across three engines.                                                                                       |
| [9B.2 · Scenario saving and local library](scenario-storage.md#saving-and-opening-a-sky)                 | Complete | [Verified](#9b2-verification) explicit saving, reopening after Chromium restart, independent variations, safe replacement and preservation of active inspections.                                          |
| [9B.3 · Personal workspace capture and restoration](#9b3-personal-workspace-capture-and-restoration)     | Complete | [Verified](#9b3f-verification) the private sky, active and previous experiments, drafts, Train, Recovery and unnamed work after Chromium restarts. Opening a saved sky leaves its unfinished study intact. |
| [9B.4 · Portable scenario files and compatibility](scenario-storage.md#portable-scenario-files-in-9b4)   | Complete | [Verified](#9b4-verification) saved-only downloads, exact site disclosure, strict compatibility checks, independent temporary opening and saving a personal copy.                                          |
| [9B.5 · Workflow integration and recovery](scenario-storage.md#workflow-integration-and-recovery-in-9b5) | Complete | [Verified](#9b5-verification) guarded removal of unavailable autosaves, scoped recovery actions, protection across navigation, keyboard focus and compact layouts.                                         |
| [9B.6 · Persistence and transfer verification](scenario-storage.md#persistence-qualification-in-9b6)     | Complete | [Verified](#9b6-verification) transfers across all three engines, recipient restarts, failure recovery, origin isolation and an upgrade from 9B.4.                                                         |

A hosting origin change requires an explicit transfer. The scenario file carries only the saved sky, opening and public title. Decide how to retain local private work before any migration. Review original and relocated event coordinates in [9C.5](#9c5-verification). Alternate-site previews belong to [9H](#9h-scenario-composition-and-sharing-experience).

### 9B.3 Personal workspace capture and restoration

| Step                                                                                                | Status   | Acceptance                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [9B.3a · Workspace contracts and ownership](scenario-storage.md#workspace-contracts-in-9b3a)        | Complete | [Verified](#9b3a-verification) private formats, dependency checks, legacy reads and safe concurrent storage.                                                               |
| [9B.3b · Complete workspace capture](scenario-storage.md#live-workspace-capture-in-9b3b)            | Complete | [Verified](#9b3b-verification) on-demand capture of the working sky, active and previous experiments, nested study positions, navigation and unapplied editor drafts.      |
| [9B.3c · Workspace reconstruction](scenario-storage.md#workspace-reconstruction-in-9b3c)            | Complete | [Verified](#9b3c-verification) paused restoration of the independent working sky and all three inspectors, exact sighting recall, staged forms, failed edits and rollback. |
| [9B.3d · Automatic checkpointing](scenario-storage.md#automatic-checkpointing-in-9b3d)              | Complete | [Verified](#9b3d-verification) automatic saves on edits, bounded writes, pauses, navigation, visibility, transfers, conflicts and idle behavior.                           |
| [9B.3e · Resume work and recovery interface](scenario-storage.md#resume-work-in-9b3e)               | Complete | [Verified](#9b3e-verification) paused resume, distinct sky and autosave states, deliberate discard, separate copies and conflict resolution in Explore and My scenarios.   |
| [9B.3f · Durability and integration verification](scenario-storage.md#workspace-durability-in-9b3f) | Complete | [Verified](#9b3f-verification) browser restarts, scientific replay, failed calculations, competing tabs, interrupted writes, drafts, screen changes and library growth.    |

The library retains one checkpoint per named sky and a single unnamed slot. Opening a saved sky for viewing leaves prior work unclaimed. The first successful concurrent write wins. Keep the other tab's edits available to save independently. **Save a copy** continues an owned study in the new copy while preserving the original. **Duplicate** copies only the saved scenario.

### 9C Authored meteors and experiment application

Make **Apply to sky** explicit. Unapplied trials remain private. Preserve the original generated event for restoration and keep the applied event independent of the active shower. Separate its authored identity, its source entry and the physical realization that determines its behavior. A duplicate has its own identity without claiming the same replacement.

Follow the [time and location rules](roadmap.md#apply-to-sky). Support fixed UTC and offsets from the configured start. Moving the observer changes what they can see. Relocation changes where the event occurs. Test seed and shower changes in both directions. Reconcile playback, inspection, searches and sighting reports so a replaced source appears only once. Distinguish authored events from the generated population in statistics.

| Step                                                                                                       | Status   | Acceptance                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [9C.1 · Authored meteor architecture and identity](authored-meteors.md)                                    | Complete | [Verified](#9c1-verification) an immutable event definition, explicit source claims, private input boundaries and deterministic reconstruction from a compatible source. |
| [9C.2 · Experiment application and restoration](authored-meteors.md#apply-to-sky-in-9c2)                   | Complete | [Verified](#9c2-verification) review, replacement, addition, update, restoration, undo, Watch in sky and independent working and saved versions.                         |
| [9C.3 · Scheduling, duplication and relocation](authored-meteors.md#scheduling-and-placement-in-9c3)       | Complete | [Verified](#9c3-verification) fixed and relative schedules, independent copies, an explicit geographic move and a site change with retained event positions.             |
| [9C.4 · Observation integration and scientific reporting](authored-meteors.md#combined-observation-in-9c4) | Complete | [Verified](#9c4-verification) local crossings, markers, merged rankings, all-sky reports, detection breakdown, picking and stable navigation.                            |
| [9C.5 · Scenario integration and authored meteor management](authored-meteors.md#manage-and-share-in-9c5)  | Complete | [Verified](#9c5-verification) names, hidden events, ownership, privacy disclosure, activation failure recovery and portable authored files.                              |
| [9C.6 · Determinism and integration verification](authored-meteors.md#determinism-and-verification-in-9c6) | Complete | [Verified](#9c6-verification) ten reference skies, three browser engines, observer and generator changes, overlaps, recovery and upgrades.                               |

9C.2 brought local compatibility and a minimal list forward from 9C.5 so an applied event can be saved, recovered and found even when hidden. [Version 2 local skies](authored-meteors.md#local-compatibility) keep their authored meteor definitions. Generated-only skies retain file version 1. [9C.4](#9c4-verification) covers timelines and reporting. [9C.5](#9c5-verification) enables version 2 file exchange for authored skies. [9C.6](#9c6-verification) closes this phase with a repeatable comparison of the existing direct light and flight replay. Ordinary environmental lighting followed in [9D](#9d-verification).

### 9D Multi-event playback and illumination

**Complete in one milestone.** The [Environmental flashes control](authored-meteors.md#environmental-flashes-in-9d) lets observers compare a scene with and without light from applied meteors. The renderer samples each whole event, including its emission and breakup, over the same 50 ms shutter used for the image. It combines the linear atmospheric field once and preserves up to eight direction groups for terrain. The 32-event and 32 MiB trajectory guards remain in place.

The local toggle, off-camera illumination, [numerical playback limits](numerical-sky.md) and private [Flight](illumination.md), [Train](trains.md) and [Recovery](recovery.md) studies have separate responsibilities. The [verification set](authored-meteors.md#eight-lighting-scenarios) covers paired light, direct and diffuse terms, spectral variation, steep slopes, occlusion, deterministic replay and the cost of dense overlap.

### 9E Aurora visual research and artistic direction

**Complete.** The [ten scenes](aurora-study.md#what-to-watch) cover quiet arcs, draped curtains, active bands, overhead coronas and extreme displays over Open Prairie and Mountain Valley. Judge depth when turning toward the zenith, fine rays, evolving structure, star visibility, dark gaps and readable controls.

The [comparison](aurora-study.md#results-and-recommendation) matched seed, camera, exposure and simulation time. The chosen method uses folded three-dimensional curtains. The [source list](aurora-study.md#references-and-artistic-choices) credits the observation and rendering references.

### 9F Aurora simulation and rendering

**Implemented in a single milestone, ready for artistic review.** [9F](aurora.md) uses the study’s approved 3D technique with a centered magnetic dipole, active regions, finite emission columns and an independent seed sampled at simulation UTC. Directional emission is available for 9G. The twelve new scenes include quiet and storm conditions at the same Chicago instant, a Southern Hemisphere view and a faint Geminid crossing. Public files and checkpoints remain unchanged.

### 9G Aurora controls and environmental interaction

Start with approachable presets, activity, coverage, brightness, movement and seed. Offer deeper placement, altitude, height, thickness, folds, rays, bands, color and variation controls. Allow fictional placement anywhere. Distinguish modeled light from artistic treatment at the point of adjustment.

Share broad directional brightness between rendering, stellar contrast and automatic meteor detection. Keep fine detail affordable. A bright curtain should reduce local meteor contrast without altering the meteor's trajectory, emitted power or direct received light. Respect a manual visibility limit. Strong auroras should cast a subtle ambient glow on terrain. Explain why the display and meteor are visible from the site.

### 9H Scenario composition and sharing experience

Make the authored event list easy to reach from the existing sky. Let a creator watch, inspect and manage events and choose opening time, camera, field of view, speed and autoplay. Default to a paused view at the saved instant. Preview framing on different screen shapes. Preserve keyboard, touch and nonvisual access.

Preview the location included in a shared copy. Offer a substitute site and explain hidden events and any location clues retained by geographically fixed meteors. Preserve the original. A recipient can explore immediately and save a personal copy. Include a guided example combining all three pillars.

### 9I Integration, optimization and qualification

Run the [Gold verification procedures](gold/verification.md) against the new candidate. Compare against the [C.5.5 desktop baseline](gold/qualification.md) under matched conditions. Check default startup and the aurora-off path, a standard display with a shower, overlapping flashes, repeated scenario switches, expensive seeks, paused idle and graphics recovery. Aim for 60 submissions/s on the reference desktop and qualify the 30 FPS phone target separately on hardware. Record limits explicitly.

Review scientific consistency, file compatibility, import failures, privacy, readability over bright backgrounds, reduced motion, keyboard navigation and responsive editing. Keep hosted publication and its approvals separate.

## End-to-end replay exercise

1. Save a seeded aurora and two overlapping authored fireballs. Give one a fixed UTC and the other an offset from the scenario start. Leave an unrelated study unfinished.
2. Open the file in a fresh browser on a second device. Verify the intended opening, exactly two events, both flashes and the same broad auroral structure. Check that the private study is absent.
3. Watch, rewind, turn away and seek directly to the overlap. Compare event times, geometry, emitted light, terrain response and sighting results at matching instants.
4. Change the generated shower seed, switch showers and return to the original. Check for duplicates in the sky, event list and reports. Move the start and verify that only the relative event moves in time.
5. Change simulated auroral brightness, then change only the display tint. Check the expected differences in visibility and the unchanged physical readings.
6. Save a variation, reopen the original and resume the creator's workspace independently.

## Deferred scope

Keep [8C–8E](milestone-8.md) deferred. Ordinary persistent trains belong to [M10](roadmap.md#10-natural-observation-and-persistent-trains), shower editing to [M11](roadmap.md#11-meteor-shower-creator), and concurrent generated showers and storms to [M12](roadmap.md#12-meteor-artistry-and-storms). Lighting every generated meteor remains a [separate idea](feature-backlog.md#315-meteor-and-fireball-illumination).

Additional auroral systems, live space weather, clouds, new landscapes, audio, cinematic capture, accounts, cloud storage, WebGPU migration and a general timeline editor are outside M9. [Gold D](gold/gold-d.md) remains an independent release decision.

## Progress log

| Date       | Decision and evidence                                                                                                                                                                                                                | Next step                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 2026-12-19 | Created the local M9 branch from `d252506`. Recorded the agreed 9A–9I sequence and separated proposed 9A decisions from the implementation record.                                                                                   | Discuss the scenario boundary, capture rules and replay guarantees before 9A implementation. |
| 2026-12-19 | 9A.1 complete on baseline `d6dce8d`. [Regression checks](#9a1-verification) distinguish requested flights from suspension, camera from reference field, and display intent from temporary motion and tour effects.                   | Review 9A.2 values and compatibility using the two reference skies.                          |
| 2026-12-19 | [9A.2 complete](#9a2-verification). Scenario values resolve in memory with independent scientific checks, compatible landscape updates and fixed or relative openings.                                                               | Plan capture in 9A.3, including private work and motion intent.                              |
| 2026-12-19 | [9A.3 complete](#9a3-verification) on the `1e9b633` baseline. Captures keep the visible direction, reject incomplete switches and match the underlying return sky during inspection.                                                 | Plan 9A.4 activation and restoration.                                                        |
| 2026-12-19 | [9A.4 activation and restoration](#9a4-verification) on the `d188816` baseline. Replaced ordinary and guided skies, tested recovery and measured temporary resource overlap.                                                         | Qualify deterministic replay and integration in 9A.5.                                        |
| 2026-12-19 | [9A.5 verification](#9a5-verification) on `c309167` completed 9A. Both showers replayed through the live observer and across the agreed Playwright matrix.                                                                           | Discuss 9B, local scenario storage and file exchange.                                        |
| 2026-12-19 | [9B.1 storage](#9b1-verification) on `98373c3`. Separate private checkpoints survive saved sky changes. First save can move the unnamed session atomically. Matching names are allowed. Revision conflicts protect concurrent edits. | Discuss 9B.2, library controls and binding a successful save to the live observation.        |
| 2026-12-19 | [9B.2 verified](#9b2-verification) through `0a81758`. Save and reopen named skies from Explore. A guided copy keeps its own link. Study saves preserve the underlying observation and leave trials in memory.                        | Discuss 9B.3, personal workspace capture and restoration.                                    |
| 2026-12-20 | [9B.3a verified](#9b3a-verification) on `00d2a06`. Version 2 checkpoints track a separate workspace identity, its local editing session and the reviewed revision. Version 1 reads preserve the original record.                     | Discuss 9B.3b, side-effect-free capture of live work and both return positions.              |
| 2026-12-20 | [9B.3b verified](#9b3b-verification) on `64dbfe0`. Keep all staged observation choices private. Capture Observation, Flight and study positions separately, including the last successful settings during pending or failed edits.   | Discuss 9B.3c, workspace reconstruction and safe fallback.                                   |
| 2026-12-20 | [9B.3c verified](#9b3c-verification) on `729eb8c`. Rebuild all four destinations in memory, preserve original work on failure and retain exact Last meteor samples in new snapshots.                                                 | Discuss 9B.3d, automatic checkpointing and write scheduling.                                 |
| 2026-12-20 | [9B.3d verified](#9b3d-verification) on `5f8ed95`. Protect edited work in local checkpoints. Keep ordinary playback idle and preserve existing work in competing tabs.                                                               | Discuss 9B.3e, Resume work and recovery controls.                                            |
| 2026-12-20 | [9B.3e verified](#9b3e-verification) on `3340867`. Resume paused from Explore and My scenarios, preserve the saved opening and review competing edits before taking action.                                                          | Discuss 9B.3f, durability and integration verification.                                      |
| 2026-12-20 | [9B.3f verified](#9b3f-verification). Private workspaces survive Chromium restarts with the same meteor, scientific readings, drafts and nested return positions. This completes 9B.3.                                               | Discuss 9B.4, portable scenario files and compatibility.                                     |
| 2026-12-20 | [9B.4 verified](#9b4-verification). Review and exchange saved skies, keep personal work local and open compatible files independently.                                                                                               | Discuss 9B.5, workflow integration and recovery.                                             |
| 2026-12-20 | [9B.5 verified](#9b5-verification). Protect live and parked work, distinguish storage failures and require a separate confirmation to remove one unavailable autosave.                                                               | Discuss 9B.6, persistence and transfer verification.                                         |
| 2026-12-20 | [9B.6 verified](#9b6-verification). All three engines exchanged skies and restored independent private studies. The historical client update, origin boundary and failed imports passed. This closes 9B.                             | Discuss 9C, authored meteors and experiment application.                                     |
| 2026-12-20 | [9C.1 verified](#9c1-verification) on `c7ab3c1`. Independently reconstructed authored trials preserve physical draws, exclusive replacement claims and private editing boundaries.                                                   | Discuss 9C.2, experiment application and restoration.                                        |
| 2026-12-20 | [9C.2 verified](#9c2-verification) on `10b4b5c`. Apply, watch, update, restore and undo an authored meteor. Save and resume working skies locally.                                                                                   | Discuss 9C.3, scheduling, duplication and relocation.                                        |
| 2026-12-20 | [9C.3 verified](#9c3-verification) on `78d363f`. Edit timing and location, duplicate a meteor, preview visibility and recover independent private work.                                                                              | Discuss 9C.4, observation integration and scientific reporting.                              |
| 2026-12-21 | [9C.4 verified](#9c4-verification) on `329f987`. Combine generated and authored observations with independent shower statistics and deterministic inspection.                                                                        | Discuss 9C.5, scenario integration and authored meteor management.                           |
| 2026-12-21 | [9C.5 verified](#9c5-verification) on `c0d72c8`. Named and managed authored events, protected private work and exchanged complete saved skies between Chromium, Firefox and WebKit.                                                  | Discuss 9C.6, determinism and integration verification.                                      |
| 2026-12-21 | [9C.6 verified](#9c6-verification) on `4c90cc3`. Qualified authored event replay, scientific readings, limits and upgrades. This closes 9C.                                                                                          | Discuss 9D, multi-event playback and illumination.                                           |
| 2026-12-21 | [9D verified](#9d-verification) on `20f5ab8` and `d029772`. Combined environmental flashes during observation and qualified replay on Open Prairie and Mountain Valley.                                                              | Discuss 9E, aurora visual research and artistic direction.                                   |
| 2026-12-21 | [9E verified](#9e-verification) on `2d86ae1`. Dedicated viewer, two live techniques, ten scenes and six clips. Prototype B approved.                                                                                                 | Use the folded 3D geometry in 9F.                                                            |
| 2026-12-21 | [9F implemented](#9f-verification) on `ce1b20c`. Native curtains, geographic and creative placement, deterministic evolution, directional sampling and twelve new review scenes.                                                     | Review the 9F display before 9G controls and environmental interaction.                      |
