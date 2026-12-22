# 9I · Qualifying a complete night

[Milestone 9](milestone-9.md#9i-integration-optimization-and-qualification) · [Replay exercise](milestone-9.md#end-to-end-replay-exercise) · [Composition](scenario-composition.md) · [Gold baseline](gold/qualification.md)

## Reproduce the checks

Keep one clean revision, the Node version in `.nvmrc`, npm 11 and the locked Playwright engines. Use local production builds, an awake machine on power and one run at a time. Keep the display and other loads stable. The [Gold procedure](gold/verification.md#performance-qualification) provides the ordinary control. Check both the root and project path. No step publishes a build.

```sh
npm run check:release
VITE_BASE_PATH=/Emberwane/ npm run check
npm run check:pages
npm run check:browsers -- <release> <pages>
npm run bench:performance -- --cycles=20 --minutes=30 --repeats=3
npm run check:performance -- <release> <pages> <performance>
npm run check:authored
npm run check:persistence
npm run test:accessibility
npm run check:m9
```

Replace the angle-bracket arguments with the corresponding evidence directories. Compare root inventories by digest and verify both builds came from the same commit and lockfile. Keep each attempt in the ignored `release-evidence/` folder. A failed assertion blocks qualification. Incomplete or flagged timing evidence requires review. Preserve previous runs when repeating a measurement.

## What the suites establish

- [Sharing](scenario-storage.md#verify-file-exchange) sends the actual saved downloads between engines. A version 3 pair includes a fixed replacement, a relative addition, a creative aurora and disclosed locations. Review each event and anchor. Private experiments, unsaved seeds and local display preferences stay separate. The persistence run includes restarts and failed replacements. Reopen the saved variation independently of Resume work.
- [Authored references](authored-meteors.md#determinism-and-verification-in-9c6) cover source identity, physics and received light before screen processing. Local entries, all-sky candidates, reference detections and the last in-view event have different inclusion rules.
- [Composition journeys](../e2e-m9/journey.spec.ts) create the pair in the UI, edit a separate meteor, share the saved sky and recover the private trial. Change the seed, shower and configured start. Moving the start by −2 s shifts the relative opening and addition, leaving the fixed crossing alone. The compact journey rotates Winter’s Last Light in preview.
- [Combined sky checks](../e2e-m9/combined.spec.ts) compare the north and south fireballs separately, together and with environmental flashes off at 08:01:28.297 UTC on both landscapes. Simultaneous peaks can look like a single pulse. Use the matched off-axis terrain and sky patches. The screen response compresses highlights. Require both sources together to exceed each alone. Rewind and graphics recovery use exact crops within one engine and settings.
- At the 08:01:24 UTC opening, subtract a clear control from the visible curtain. Average positive green-channel differences over 96 tiles of 64 × 64 pixels. Compare the sum of absolute tile differences against 15% of the Chromium signal, an engineering tolerance for broad structure. This comparison makes no claim about real auroral brightness. For [the faint crossing](aurora-controls.md#reproduce-the-geminid-comparison), compare the worker's minute result, received magnitude and Flight estimates with simulated light, tint and quality varied independently.

## Timing and recovery

The [M9 runner](../tools/release/m9.ts) builds and checks the root distribution, runs the combined journeys in Chromium, Firefox and WebKit, then runs [isolated timing workloads](../e2e-m9/timing.spec.ts) in Chromium at 1280 × 800, DPR 2 with motion enabled. Inspect `summary.md`, `combined.json`, `m9.md`, `timing-data.json` and `samples/`. The timing pass uses the same drawing buffer dimensions as the sustained desktop control. The separate cross-engine comparisons use DPR 1. Chromium counts stellar catalog submissions. A displayed frame rate requires separate evidence.

- Measure ten continuous minutes with northern curtains and five with a creative storm. Follow each with a full settled minute requiring no draws and no clock movement.
- Replay the overlap 20 times at 1×. Measure the 32-fireball ceiling separately and require ordinary pacing again after the burst. Use the [Gold pacing rules](../tools/release/performance/qualification.ts) for the two sustained sessions, ordinary pairs and recovery. Flag a rate below 58/s, p95 over 20 ms or more than one gap above 33.3 ms in a workload. Join the continuous timestamps across minute boundaries. Review clock drift over 1.5 s. A software renderer requires review.
- Make 20 round trips from a Thermal valley pair through preview and back to the clear prairie. Require the temporary numerical worker to leave on every dismissal. Compare WebGL buffer, texture, bitmap and worker counts at matching warm returns. The probe measures tracked allocations, not total system memory or battery consumption.

To repeat the paused preview microbenchmark, run `EMBER_PROFILE_PREVIEW=1 node_modules/.bin/vitest run src/observer/authoredLighting.test.ts -t "preview flash" --maxWorkers=1 --reporter=verbose`. It measures CPU assembly and lighting inputs during 48 camera turns after eight warmups. It uses the upper middle sample, as in the original lighting benchmark. The sample belongs to a single immutable opening at one exact UTC and expires on a time change or suspension. Rendering the heads, WebGL and the interface are outside this measurement.

Physical devices, browser-native testing and publication remain separate from local qualification. See [deferred checks](gold/README.md#deferred-checks).

## Local qualification results

**December 21, 2026 · candidate `4dbc017` on `codex/m9-scenarios-and-aurora`.** Application changes were complete at `c3b45cb`. Later verification changes left its packaged bytes identical. The final runs used one clean revision, Node 26.13.1, npm 11.20.0, Playwright 1.66.0 and the same lockfile. Chromium 160, Firefox 162 and WebKit 27.2 ran locally on an Apple M5 MacBook Air. The desktop measurements used Chromium and ANGLE Metal. Evidence names use UTC. During an earlier attempt the Mac briefly reported battery discharge. Charging had resumed before the final timed runs. The runs did not measure energy consumption.

### Interaction and science

- The real editor created a simultaneous pair, including a 1 kg replacement. Moving the start from 08:01:20 to 08:01:18 UTC moved the addition to 08:01:24.533. The replacement stayed at 08:01:26.533. The relative opening moved two seconds. Returning to the original Geminids restored 23 generated local entries and 69 generated all-sky candidates, plus two authored events in each list. The private 741 mg trial remained independently resumable.
- Every engine wrote an Aurora pair and opened all three writers’ exact files. Each 1 kg event peaked at 08:01:28.297 UTC with 11.44 MW of optical output. The reference observer saw North at −8.91 mag. South at −9.33 mag was outside the field. A recipient's seed 311 variation survived a full process restart with its separate private 710 mg southern trial. The shared file retained seed 150. A second physical device remains untested.
- With observer seed 9, the +4.49 mag crossing yielded 6.46% and Missed in the bright curtain. Local Low quality and a custom blue tint preserved those readings. Lowering the simulated brightness to 1% gave 9.81% and Seen. At normal brightness, aurora seed 311 gave 9.88% and Seen. The same outcomes and magnitudes appeared in all three engines.
- Each engine recovered identical crops after a seek in each landscape. Both off-camera sources together brightened the sampled ground and sky more than either alone. The broad curtain differed from Chromium by less than 0.04% across the other engines in the opening comparison. The native activation, editor, touch rotation, bright preview and invalid file cases all ran in the packaged application. The keyboard checks retain the original focus and verify the selected member of a coincident pair.

### Timing

| Workload                                 | Submissions/s | Interval p95 | Worst gap | Gaps over 33.3 ms |
| ---------------------------------------- | ------------: | -----------: | --------: | ----------------: |
| Geminids, 30 min                         |         60.00 |      18.2 ms |   24.8 ms |                 0 |
| Perseids, 5 min                          |         60.00 |      18.5 ms |   26.4 ms |                 0 |
| Northern curtains, 10 min                |         60.00 |      18.2 ms |   24.9 ms |                 0 |
| Creative storm, 5 min                    |         60.00 |      18.7 ms |   33.6 ms |                 1 |
| Twin fireballs, 20 replays               |         60.33 |      17.5 ms |   21.0 ms |                 0 |
| Recovery after 32 simultaneous fireballs |         59.92 |      18.7 ms |   23.4 ms |                 0 |

For the 20 twin replays, report medians of the individual rates and p95 intervals and the largest gap across all runs. The 32-event burst reached 39.84 submissions/s. The two active aurora sessions each ended with zero draws and no time movement over a settled minute. Across the 20 preview cycles, the extra numerical worker closed after every preview. Warm prairie returns retained 26 explicitly tracked GL buffers, 10 textures (127.3 MiB), 51.2 MiB of image bitmaps and zero active workers. Those counters cover tracked resources only.

Of the 24 cold and warm visits, the closest to a limit was High at 4 Mbps. The median was 4,835 ms and the worst visit was 4,839 ms, leaving 161 ms. The equivalent Gold median was 4,707 ms. The nine HTML-referenced JavaScript and CSS resources were 540,936 bytes compressed individually with gzip, up from 477,476 on Gold. Keep watching this margin. Aurora and Scenario editors remain deferred. The initial landscape quality is unchanged.

Camera drag p95 was 4.3 ms, wheel and keyboard p95 was 14.9 ms. Flight feedback took at most 37.3 ms and Recovery gaze feedback at most 4.2 ms. Four Thermal erosion seeks took 3,454 ms, 3,721 ms, 47 ms and 1,906 ms. The longest wait remains close to the Gold result. The first submission after the graphics restore request took 40 ms. The paused crop, UTC, camera and settings matched.

During paused preview turns the same opening now reuses its latest world-space light. A fractional time change, suspension or disabling flashes invalidates it. The isolated CPU measurement fell from 1.71 ms, 7.03 ms and 22.77 ms for D02, D05 and D08 respectively to below 0.01 ms in each case. This saving applies to an unchanged instant.

### Corrections and evidence

The first comparison caught one green-channel step in one pixel in each of two V15 frames. Preserving the original order of terrain lighting restored exact agreement with the pinned reference. No reference images, scientific constants or performance thresholds changed. The original Explore test missed the new destinations. Concurrent alerts and a transient loading dialog exposed two ambiguous assertions. The desktop journey now checks the occupied unnamed slot and explicitly discards its temporary edit before exercising lifecycle events. A software-rendered live storm exceeded the old 30-second total test timeout. It completed in 28.3 seconds on the final run with a 60-second allowance. Failed and interrupted attempts remain in the local evidence directory.

Root packages matched at 64 files, 8,974,395 bytes, SHA-256 `94a1cad65753b4aa3bac99a643f53769a93a8bd8bf1395a3de587908c12a8ed9`. The project path has a separate inventory with digest `c52caf2225f6ef217f5fda20283eaf2048d662413cf0cb2af547fc347ee8f8c2`.

| Local run             | Directory under `release-evidence/`               |
| --------------------- | ------------------------------------------------- |
| Clean release         | `2026-12-21T23-43-48.061Z-release-335c8f36`       |
| Pages path            | `2026-12-22T00-13-09.905Z-pages-98bedd70`         |
| Browser matrix        | `2026-12-22T00-13-24.909Z-browsers-753afe77`      |
| Extended performance  | `2026-12-22T00-14-23.332Z-performance-a6c4563b`   |
| Desktop qualification | `2026-12-22T00-50-38.154Z-qualification-0db0ac9c` |
| Authored meteors      | `2026-12-22T00-57-57.134Z-authored-1f1da942`      |
| Persistence           | `2026-12-22T01-00-21.542Z-persistence-f19cebd0`   |
| Combined skies        | `2026-12-22T01-14-45.198Z-m9-34105524`            |

The complete local runs leave the launch decision, native browser and physical phone checks, motion review and newcomer study open. A desktop touch viewport cannot qualify battery life, lock-screen recovery or the phone's 30 FPS target.
