# Emberwane 4H.5 product QA

Tested on 14 December 2026 on Apple silicon macOS with Node 26.13.1. The production build was served on the loopback interface. No deployment took place.

## Verification

| Check                 | Result                                                                                |
| --------------------- | ------------------------------------------------------------------------------------- |
| Development checks    | Lint, formatting, strict Vue and TypeScript checks, and Vite production build passed. |
| Vitest                | 569 tests passed in 83 files.                                                         |
| Playwright            | 141 of 141 browser tests passed in 3.9 minutes against the production build.          |
| Scientific benchmarks | All 11 commands completed successfully.                                               |
| macOS WebKit          | Targeted checks passed in isolated WKWebView windows at 1050 × 720 and 390 × 844.     |

The local browser suite uses Chromium and SwiftShader. Test sizes range from 320 × 568 and 568 × 320 through 1440 × 900. Checks include touch emulation, orientation changes, 200% page magnification, reduced motion and keyboard operation. The tests cover representative workflows at different sizes. Each workflow has its own viewport coverage.

## What was checked

| Area                             | Evidence                                                                                                                                                                                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startup and interrupted graphics | [Lifecycle tests](../e2e/lifecycle.spec.ts) inject catalog, landscape, WebGL, terrain, draw and workspace failures. They exercise retry, leaving a pending workspace, overlapping visibility and context loss, draft retention, Recovery state and fullscreen denial.                                                      |
| Observation and examples         | [Guided visits](../e2e/guided.spec.ts), [observation](../e2e/observer.spec.ts) and [discovery](../e2e/discovery.spec.ts) cover all four examples, seeded replay, the off-camera meteor, custom setup, quiet skies and cancellation.                                                                                        |
| Shared sky worker                | [Sky recovery tests](../e2e/sky-resilience.spec.ts) check local ranking retries, resuming an interrupted minute search, cancellation and a missing exposure while controls are hidden.                                                                                                                                     |
| Scientific model integrity       | [Calculation tests](../e2e/calculation-integrity.spec.ts) check applied Thermal settings during replacement, retry, reversion, retired worker replies, missing initial results and a stalled calculation. The Experiment workflow continues to withdraw superseded trials.                                                 |
| Protecting work                  | [Confirmation tests](../e2e/work-protection.spec.ts) cover cancellation, safe initial focus, selective A/B replacement, retaining a different edited meteor, untouched examples and a phone reset. [Observer unit tests](../src/observer/examples.test.ts) check full reset scope and deferred camera and time navigation. |
| Numeric drafts                   | [Composition](../e2e/composition.spec.ts), [Train](../e2e/trains.spec.ts), [experiments](../e2e/experiments.spec.ts) and [work protection](../e2e/work-protection.spec.ts) cover invalid values, unchanged applied data, Escape and correction.                                                                            |
| Display and perception           | The browser suite checks model comparison, breakup, spectral color, camera exposure, atmospheric illumination, landscape response, train replay and fixed-gaze comparisons. It exercises both floating-point and 8-bit fallback paths.                                                                                     |
| Accessible controls              | [Keyboard](../e2e/a11y.spec.ts), [chart readings](../e2e/chart-readings.spec.ts) and [adaptive layout](../e2e/adaptive.spec.ts) cover accessible names and descriptions, browser magnification, focus, touch resizing and camera alignment.                                                                                |

### Scientific and visual spot checks

- The running Vite development server opened the seeded Thermal inspector at 08:01:27.711 UTC without a framework overlay or a page error.
- With an edited train playing at 10×, **End experiment** held the playhead at 60.400 seconds after flight end and focused **Cancel**. Cancelling resumed the clock. Confirming on a second attempt returned to Flight.
- In macOS WebKit the guided Geminid opened at 08:01:27.711 UTC with 1,480 W of emitted light. After editing the mass to 354 mg, the reset confirmation focused **Cancel**. Cancelling retained the value. On the narrow layout, inducing WebGL context loss and restoration preserved the same UTC and mass. The study could then switch to Observer B.
- In Chromium, a paused 844 × 390 fireball rendered with the controls hidden reproduced the same full-frame pixels after a WebGL interruption. Pixel comparisons use the same browser session.
- The initial complete run exposed an older test that skipped the new replacement confirmation and a test that queried the compact toolbar before reflow completed. Both checks were updated and passed twice in focused reruns.

## Reproducing the automated checks

Run the following from the project root with the project's matching Playwright Chromium browser installed.

```sh
npm run check
npm run preview -- --host 127.0.0.1 --port 5173 --strictPort
```

With the preview running, use a second terminal.

```sh
npm run test:e2e -- --workers=3 --timeout=50000
for suite in solutions fragmentation emission composition appearance trains illumination surfaces perception visibility numerical-sky
do
  npm run "bench:$suite" || break
done
```

These benchmarks exercise existing scientific models. Their completion does not establish real-device frame rates, new astronomical calibration or a performance improvement.

## Remaining coverage

WebKit checks used the system engine in a nonpersistent window. Safari's full browser interface, physical phones and tablets, actual screen locking, and VoiceOver were not exercised. Visibility events, software-keyboard dimensions and WebGL loss were simulated. Device checks should include returning from lock with a running sky, correcting numeric drafts with a hardware or software keyboard, and hearing the confirmation, interruption and chart descriptions in VoiceOver.

Milestone 5 remains deferred for review of these results.
