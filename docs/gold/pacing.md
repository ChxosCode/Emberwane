# Gold C.5.3 — Rendering and frame pacing

[Gold tracker](README.md#progress-tracker) · [Original measurements](performance.md#reference-results) · [Startup and resource loading](loading.md)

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
