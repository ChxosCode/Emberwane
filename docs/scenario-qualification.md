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
