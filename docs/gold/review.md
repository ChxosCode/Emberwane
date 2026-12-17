# Gold MVP · Pre-release review

[Release plan and progress](README.md) · [Gold A engineering plan](gold-a.md)

**Historical findings · December 16, 2026.** The initial review and the deeper Gold A investigation assessed the simulator through 8B.5. This record describes the starting point. Track fixes and new evidence in the [progress log](README.md#progress-log). No fixes or release approvals are implied by the results below.

## Baseline evidence

The review used an existing installation on Apple silicon macOS and a local production build with Playwright Chromium. It included desktop, touch emulation, portrait and short landscape layouts. There was no Git revision to identify this build. The first reproducible release reference belongs to A.1.

| Check at review time      | Result and limits                                                                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source and installation   | No tracked files, commits or remote. The lockfile and installed dependency versions agreed. Clean checkout still unverified.                                                                                    |
| Engineering               | Lint, formatting, strict type checking and production build passed.                                                                                                                                             |
| Vitest                    | 923 tests passed in 134 files.                                                                                                                                                                                  |
| Perseid checks            | Seven offline artifacts and the fit from 63,790 trajectories verified. 23 Python tests passed. The 225 focused Vitest tests overlap the full run.                                                               |
| Production browser sample | 58 selected tests passed. Covered startup, navigation, accessibility, settings, public showers, work protection, interrupted calculations, Train and Recovery. This was a subset of the full development suite. |
| Normal opening            | Correct title, visible controls, rendered sky and no application errors in the sampled journeys. No off-origin subresource requests appeared in the three initial timing samples.                               |
| Still to verify           | Clean checkout, hosted behavior and updates, actual phone hardware, Safari and Firefox release coverage, assistive technology, new users, dependency advisories and redistribution review.                      |

### Session integrity

**Critical · Saved work can be replaced without retaining the requested edit.** In Inspect a Geminid, edit mass to 316 mg and wait for the result. Move to the next entry, wait for Thermal and request CAMO photometry. Delay the replacement worker reply or return an error. Leave, accept **Replace saved experiment**, restore it and inspect Models. In both controlled cases the original record was replaced and CAMO was off on the restored meteor. The [history comparison and snapshot](../../src/observer/experimentHistory.ts) used different settings. Cover both paths in [calculation integrity](../../e2e/calculation-integrity.spec.ts) and [work protection](../../e2e/work-protection.spec.ts).

**High · Recovery changes the configured start on one exit path.** From Inspect a Geminid, open **After flight → Study recovery**. Leave at the peak using each path below and inspect Sky Map settings. The [temporary pre-flight origin](../../src/observer/useObserver.ts) was retained on the direct exit. Both Continue paths should preserve the configured start of 08:01:26 UTC.

| Path on December 14, 2026           | Displayed sky UTC | Configured start UTC |
| ----------------------------------- | ----------------- | -------------------- |
| Back to flight → Continue from here | 08:01:27          | 08:01:26             |
| Continue from here directly         | 08:01:27          | 08:00:26             |
| Return to observation               | 08:01:26          | 08:01:26             |

### Startup and resources

| Priority | Probe                                                                                          | Observed result                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Critical | Block the initial hashed JavaScript module.                                                    | After 14 seconds only “Starting the sky…” remained. No independent recovery control existed before mount.                  |
| High     | Simulate a missing WebGL 2 context.                                                            | The panorama, star catalog and Milky Way were requested before the compatibility message.                                  |
| High     | Hold the optional Milky Way request for 9.5 seconds.                                           | The sky waited on the optional layer. Controls appeared around 9.45 seconds in this stress run.                            |
| High     | Switch to Mountain Valley with a correctly sized, fully opaque mask on the first request only. | Open Prairie stayed intact. Two retries produced no new mask request.                                                      |
| High     | Open `?demo` with a similarly invalid prairie mask, then open Sky Map and retry.               | The horizon error returned. The invalid image was requested only once.                                                     |
| High     | Simulate a permanent 404 for the Flight module.                                                | Returning remained possible. Retry repeatedly requested the unavailable version. A real hosted update still needs testing. |
| Medium   | Simulate a 2,048-pixel texture limit, below the 4,096-pixel compact panorama width.            | The app advised checking the connection despite the graphics limit.                                                        |

See the [graphics lifecycle checks](../../e2e/lifecycle.spec.ts), [landscape replay checks](../../e2e/landscape-replay.spec.ts) and [workspace loader](../../src/observer/useWorkspaceModules.ts). The missing module, network and device faults were simulated locally.

### Worker responses

**High · Isolated fault injection.** The [sky service](../../src/observer/skyService.ts) and [buffer](../../src/observer/skyBuffer.ts) were exercised with a valid numerical trajectory, then with deliberately incomplete and malformed replies. A valid page installed normally. A missing trajectory ID reported failure but retained a partial cache entry. A malformed second trajectory threw during decoding and left the request pending. These checks demonstrate a recovery gap. They do not establish that the normal solver produces malformed data.

### Performance evidence

Each row is one cold visit. Timing ran from navigation to a visible Pause control. Sizes are encoded subresource bodies observed by then, excluding HTML and protocol overhead. Both throttled profiles used 80 ms simulated latency. The phone viewport did not simulate phone CPU, GPU or pixel density.

| Viewport   | Network | Controls visible | Resources |
| ---------- | ------- | ---------------: | --------: |
| 1280 × 800 | Local   |           1.27 s |   4.07 MB |
| 1280 × 800 | 10 Mbps |           4.49 s |   4.07 MB |
| 390 × 844  | 4 Mbps  |           7.21 s |   3.12 MB |

The optional survey was 1.94 MB. All three visits still showed the opening time of 08:01:20 UTC. Gold C should repeat both cold and warm measurements on hardware.

Earlier [panorama measurements](../panorama-production.md) recorded 153.24 MiB of temporary texture storage during a High-to-High switch. A separate [Thermal Perseid run](../perseids/numerical-sky.md) recorded 95.96 MiB of worker cache after 70 simulated seconds. These workloads are independent. Measure each before drawing conclusions about device limits.

## Product and distribution findings

- **Gold B.** The first-use gesture hint competes with watching the opening Geminid. The clock advanced behind Explore. Flight offered three exits with distinct consequences. The out-of-season warning was separated from its remedy.
- **Gold B and D.** All 48 relative link occurrences in the [four guide downloads](../../src/components/ObserverHelp.vue) were unresolved in the production artifact. The counts were 20 in numerical sky, 16 in inspection, 8 in recovery and 4 in trains. The files downloaded successfully. Test their contents outside the repository.
- **Gold C.** At 844 × 390, Flight camera controls crowded the probability reading. Compact labels lost important context. An invalid mass retained the prior result and linked the error to the field, but the instructions relied on Enter and Escape even on touch.
- **Gold D.** The project had no Firebase Hosting or continuous integration configuration. Hosting headers, delivery of binary and worker files, security, privacy, notices, updates and rollback remained unverified.

## Prioritization

Treat loss of work, unrecoverable startup and the missing source baseline as critical. Prioritize the high-severity timing, resource, worker and production verification gaps next. Investigate memory pressure and ownership on measured workloads. Refactor large components where a specific maintenance problem or failed transition justifies the change. Routine renaming and benchmark command cleanup can wait.
