# Gold C.5.2 — Startup and resource loading

[Gold progress](README.md#progress-tracker) · [C.5 priorities](gold-c.md#c5-performance) · [C.5.1 reference](performance.md#reference-results)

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
