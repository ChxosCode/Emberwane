# Carbon II.B · Flight and scientific interaction

This is the first live implementation of the D2 Flyout. It follows [Carbon Neutral observation](carbon-neutral.md) on the Milestone 9 branch. The [visitor guide](guides/flight.md) walks through a comparison. [Inspection](inspection.md) covers the other scientific controls and limitations.

[Carbon II.C](carbon-studies.md) extends D2 with configurable scientific summaries and independent Train and Recovery layouts. [Carbon polish P2](carbon-polish.md) adds graph visits, on-demand adjustments and direct study entry.

## A quick review

1. Choose **Explore → Inspect a Geminid**. Watch opens paused at the Thermal peak, 08:01:27.711 UTC. Graph starts hidden. Check the playback clock, immediate way back and the reference-field result.
2. Open **Experiment** and choose **316** mg. The original emits about 1,480 W at the cursor. The trial emits 3,887 W at the same time and reaches 4,162 W another 61.4 ms later. The 2.86× comparison concerns the brightest received light over each flight at the observer. It uses different measurements from the two power values at the cursor.
3. Choose **Peak detail** for a closer look. Enter 0.009 mg. Fold the editor, choose **Visit graph**, open **Mass** and return with **Folded view**. Reopen the editor. The invalid text belongs to the draft. It cannot replace the applied calculation. Choose **Restore value** to recover 316 mg.
4. Choose **Detach**, then resize the plot or hide and show it. Reattach it. Try folding during playback. These layout choices preserve the current time range and playback intent.
5. Open **Apply to sky** and review the original and proposed event. Cancel to keep the trial private, or apply it and try **Undo meteor change**. Saving the underlying sky and resuming a private study are still separate actions.

For an unprompted trial with friends, ask them to make a meteor brighter, set the editor aside while examining its graph, and return to the same edit. Watch where they hesitate before offering control names. The [tester site](https://chxoscode.github.io/Emberwane/) is available for this exercise. Broader dialog and study refinements and the Milestone 9 retrospective remain separate.

## Interaction decisions

| Intent                   | Behavior                                                                                                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| See the meteor           | Watch shows phase, measurements, nearby entries or all-sky navigation and the whole-event detection outcome. Fold keeps playback and the way back accessible.                                                                                  |
| Compare predictions      | Models keeps one table of available solutions, confidence, cursor readings and emission peaks. Choosing a model retains UTC. Choosing its peak seeks. Compare adds the other predictions.                                                      |
| Make a private trial     | Physical retains manual values and the logarithmic slider alongside the mass shortcuts. Material and Breakup stay with Experiment. Additional settings scroll inside the editor.                                                               |
| Revisit an applied event | An unchanged applied event needs one curve. A new private edit compares with that applied solution. For a generated meteor the reference is its valid Thermal prediction. An unapplied Thermal change cannot supply an implicit new reference. |
| Inspect another effect   | Tools groups Overview, Models, Experiment, Emission, Appearance, Illumination and After flight. The existing specialized editors and dialogs remain reachable, including Train and Recovery.                                                   |
| Keep a draft             | Fold leaves the editor mounted. K folds or reopens it. The phone grip supports the same action and drag resizing. Escape first restores a numeric draft, then folds an open compact editor, then closes it.                                    |
| Place the plot           | G toggles Graph. Expansion temporarily lifts an attached plot. Restore returns it to the editor unless Keep detached was selected. Explicit detachment survives size changes. Attach ends that choice.                                         |
| Change time              | Playback, stepping and seeking retain the shared clock. A direct time zoom holds the sampled instant. Display size and docking never invoke a seek. The existing zoom group retains its temporary hold when opened without adjustment.         |

## Implementation boundaries

- [App](../src/App.vue) owns a [display record](../src/observer/flightLayout.ts) for the active inspection and stable header destinations. Returning from a study retains layout choices. Entry changes and private reconstruction start a fresh layout. The existing checkpoint restores the metric, valid range, panel and fold state. The new chart placement and display size stay in memory only.
- [FlightInspector](../src/components/FlightInspector.vue) mounts one [plot](../src/components/FlightPlot.vue). [Layout measurement](../src/observer/useFlightLayout.ts) uses the visible editor, plot, playback row, header and keyboard. A narrow portrait viewport stacks the detached plot above the editor. A landscape phone puts it in the right column. A short screen may need scrolling or temporarily lend the plot space to the software keyboard.
- [Experiment](../src/components/ExperimentPanel.vue) and [impact readings](../src/components/ExperimentImpact.vue) use the live Flight conditions. Apply reviews the destination sky. A transferred fragment has ended at the transfer instant. The component keeps whole-event visibility distinct from selected-branch measurements.
- The desktop interface retains the named exits, camera controls, saving, additional time jumps and detailed physical inputs that the study abbreviated. On phones the secondary actions move to More. The actual meteor and scene come from the renderer. Their framing uses the available sky and the current camera.
- No new dependencies, solver, renderer, worker protocol, scenario format, storage migration or notification service. The dedicated Train and Recovery interiors and specialized dialogs retain their own layouts.

## Verification and tester deployment

On December 22, 2026, `main` advanced from hosted revision `117b597` to `216dd93` by fast-forward. The [push validation](https://github.com/ChxosCode/Emberwane/actions/runs/51122400221) and [manual Pages deployment](https://github.com/ChxosCode/Emberwane/actions/runs/51122399901) both passed for that commit. The two existing tags were preserved. This is a tester build. Gold D and production release decisions are still deferred.

The local evidence directories below are relative to the ignored `release-evidence/` folder. The initial browser run identified a tablet plot overflow and a focus handoff across the smallest landscape breakpoint. A separate production check caught a Thermal failure message covering its setting. These results use the corrected candidate.

| Check                      | Result                                                                                                                                                                                                                        | Local evidence                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Development and root build | Lint, formatting, 1,757 tests in 243 files, dependency notices, type checking and Vite passed                                                                                                                                 | `carbon-iib/root-final.log`                                         |
| Browser integration        | 562 cases across 106 files, zero retries and zero ResizeObserver errors                                                                                                                                                       | `2026-12-22T17-11-49.854Z-integration-69f84d1c/summary.md`          |
| Packaged application       | 55 cases including accessibility, recovery, storage, cutouts, keyboard and touch                                                                                                                                              | `2026-12-22T17-06-54.076Z-production-969ad46d/summary.md`           |
| Replay                     | 20 scientific tests, 12 browser journeys and six matched comparisons across Chromium, Firefox and WebKit                                                                                                                      | `2026-12-22T17-33-12.715Z-replay-00ebc8c9/summary.md`               |
| Visual baselines           | 42 stills and 35 controls                                                                                                                                                                                                     | `2026-12-22T17-10-32.114Z-visual-9e12f59a/summary.md`               |
| Mounted build              | Four Pages journeys, all four downloads and documentation links. The local root build was restored afterward                                                                                                                  | `2026-12-22T17-11-25.020Z-pages-2ac7d3fd/summary.md`                |
| Public site                | The served HTML matched the local Pages candidate. In each engine, open the guided Geminid, choose 316 mg, detach, fold, reopen and return. Both runs preserved the trial value and reported the expected power and peak time | `carbon-iib/hosted-chromium.log` and `carbon-iib/hosted-webkit.log` |

The public checks used 390 × 844 touch emulation. Physical phones, native Safari and the newcomer study remain separate checks. Vite continues to warn about the entry script size at 518.84 kB minified. Flight still loads separately on demand.

### Performance follow-up

The [workspace benchmark](../tools/release/performance/workspaces.ts) passed three landscape and study cycles. Median openings took 812 ms for Flight and 350 ms for Recovery. The 137-track erosion case took 298 ms to open Train, compared with 66 ms in the first Carbon assessment. Two long tasks occurred in the new Train opening samples. See `2026-12-22T17-10-04.758Z-performance-7a83eff4/performance.md` and the previous `2026-12-22T08-12-53.296Z-performance-300b8332/performance.md`.

In a separate diagnostic, each packaged build repeated the stress case three times. The test recorded when the browser actually delivered the click to **Simulate persistent train**. The median time before that click was 237 ms on D2 and 31 ms on the earlier build. The median from the click to the requested Train reading was 57 ms and 34 ms respectively. The drawer entry animation was active at the start of measurement. This small sample cannot isolate the cause or establish a mobile budget. Review action readiness during panel transitions and the remaining post-click cost during the dedicated study refinement. The two timing logs are `carbon-iib/trainprofile.log` and `carbon-iib/priorprofile.log`.
