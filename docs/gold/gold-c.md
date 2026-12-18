# Gold C — Visual polish, accessibility and device quality

[Gold MVP release plan and progress](README.md)

**C.1.2 in progress · December 18, 2026.** All six [visual proposals](visual-assessment.md) were approved. The [newcomer study](gold-b.md#b56-newcomer-study) remains deferred.

Make Observation, Flight, Experiment, Train and Recovery feel consistent and usable across supported devices. Preserve the open sky, amber and teal palette, scientific color conventions and existing navigation. Gold A addresses loading and recovery. Gold B defines the user journeys and wording. Gold C verifies those journeys on real hardware and records remaining limits for Gold D.

Prioritize blocked tasks, unreadable measurements and unstable playback. Refine motion and decoration once essential controls work reliably.

## C.1 Visual consistency

Compare the [design system](../design-system.md) with actual screens. Audit typography, unit formatting, alignment, spacing, panel density, icon weight, button emphasis and chart labels. Check borders, shadows and transparency against darkness, dawn, daylight and bright fireballs over both landscapes.

At 1280 × 800 the opening view kept the sky clear. [Gold B.4](gold-b.md#b4-verification) restored the reference field label in compact Flight. Check that the label, probability and outcome stay legible together across backgrounds and screen sizes.

- [x] **C.1.1 — Visual assessment and direction.** Review eight workspaces at three matched sizes and 24 supplemental states. Record [priorities and evidence](visual-assessment.md#ranked-recommendations). Preserve the [sky references](../visual-baselines.md).
- [ ] **C.1.2 — Visual refinements.** Verify the six implementations against matched captures and record intentional differences.
- [ ] Verify selected, disabled, focused and error states remain legible against each background.

### C.1.2 acceptance cases

| View                            | Check                                                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Flight, 390 × 844               | The four readings clear the full Perseid path by at least 8 px. The layout holds through a drag, playback and tracking. Recheck once framing settles.     |
| Flight, 568 × 320               | Show −1.24 mag above the reference outcome, with space for warnings and the north-facing Thermal comparison.                                              |
| Experiment, 320 × 568           | Apply 316 mg, enter −1 mg and press Tab. Keep the correction together, distinguish Peak from Cursor and restore the last valid value without a time jump. |
| Observation settings, 844 × 390 | Show both shortcuts and all five inputs above the summary. Check scrolling, saved work, keyboard order and rotation.                                      |
| Train, 844 × 390                | Keep the first pair of wind fields visible with units, model, shower and warnings.                                                                        |
| Recovery, 390 × 844             | Keep A/B independent of the folding handle. Show all four gaze actions and retain the target, time and focused slot across resizing.                      |

The four remaining observations in the [assessment](visual-assessment.md#ranked-recommendations) inform later checks. C.1.2 changes shared controls only where the six approved layouts need them.

## C.2 Interaction polish

Review hover and press feedback, drawers, workspace changes, camera gestures, chart scrubbing, sliders, model switching, loading, successful edits and resets. Keep feedback near the affected control. A transition should never hide the meteor or delay an updated reading.

- [ ] Confirm controls, cursor, graph and applied model agree during rapid input and interrupted transitions.
- [ ] Verify reduced motion suppresses unnecessary animation while preserving timing and replay.

## C.3 Accessibility

Use applicable [WCAG 2.2 AA criteria](https://www.w3.org/TR/WCAG22/) as the proposed review target. Check keyboard order, accessible names, status announcements, contrast, target spacing, browser zoom at 200%, forced colors and screen-reader access to sky and chart readings. Preserve subtle visible keyboard focus on individual controls and restore it after closing a drawer.

[Gold B.5](gold-b.md#b5-engineering-verification) added **Restore value** for invalid drafts. Verify that someone can hear the field's units, correct an error or restore the applied value and keep their place.

- [ ] Complete essential flows by keyboard and with VoiceOver. Verify unavailable and covered controls do not trap focus.
- [ ] Correct invalid inputs and recover from errors using touch alone. Check the software keyboard leaves the field, explanation and remedy reachable.

## C.4 Responsive layouts and physical devices

The [compact Flight tests](../../e2e/scientific-clarity.spec.ts) check that camera controls clear the visibility reading in portrait and short landscape. Repeat those checks on hardware with browser controls visible. Reflow secondary facts before shrinking controls. Keep time, stepping, playback and a labeled way back visible.

| Proposed coverage         | Exercise                                                                      |
| ------------------------- | ----------------------------------------------------------------------------- |
| Apple silicon MacBook Air | Safari and Chrome at standard and high pixel densities                        |
| Desktop                   | Chrome, Firefox and Safari where available, including narrow windows and zoom |
| iPhone                    | Safari in portrait and landscape, safe areas, browser bars and keyboards      |
| iPad                      | Safari, rotation and constrained windows                                      |
| Android phone             | Chrome on representative consumer hardware, gestures and keyboard             |

- [ ] Record device, OS, browser and results. Verify rotation during edits, fullscreen where available, lock, backgrounding and resume.
- [ ] Confirm no essential content clips, overlaps or becomes unreachable. Report any untested combinations explicitly.

## C.5 Performance

Playback controls appeared after 2.25 seconds at 10 Mbps and 2.87 seconds at 4 Mbps in [B.5](gold-b.md#b5-engineering-verification), down from 4.49 and 7.21 seconds in the [initial review](review.md#performance-evidence). The [benchmark](../../tools/bench-startup.mjs) observes the Pause button on one cold visit per profile. Repeat cold and warm runs on hardware and measure when the sky first responds to input before agreeing budgets.

| Measure                                  | Proposed target                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| First usable sky at 10 Mbps              | Under 3 seconds                                                            |
| First usable sky at 4 Mbps               | Under 5 seconds                                                            |
| Natural observation                      | About 60 FPS on desktop and sustained 30 FPS or better on supported phones |
| Settled pause                            | No unnecessary continuous rendering                                        |
| Continuous observation                   | 30 minutes without progressive degradation                                 |
| Repeated landscape and workspace changes | Stable memory after warm-up                                                |

- [ ] Record download size, time to a drawn and controllable sky, frame pacing, GPU and worker memory, battery impact and sustained performance.
- [ ] Stress [landscape swaps](../panorama-production.md), [Thermal and erosion](../perseids/numerical-sky.md), seeks and graphics recovery separately from natural playback. Verify the agreed budgets and rerun scientific and visual checks before handoff.
