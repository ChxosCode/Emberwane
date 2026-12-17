# Gold C — Visual polish, accessibility and device quality

[Gold MVP release plan and progress](README.md)

**Proposed · Awaiting phase discussion.**

Make Observation, Flight, Experiment, Train and Recovery feel consistent and usable across supported devices. Preserve the open sky, amber and teal palette, scientific color conventions and existing navigation. Gold A addresses loading and recovery. Gold B defines the user journeys and wording. Gold C verifies those journeys on real hardware and records remaining limits for Gold D.

Prioritize blocked tasks, unreadable measurements and unstable playback. Refine motion and decoration once essential controls work reliably.

## C.1 Visual consistency

Compare the [design system](../design-system.md) with actual screens. Audit typography, unit formatting, alignment, spacing, panel density, icon weight, button emphasis and chart labels. Check borders, shadows and transparency against darkness, dawn, daylight and bright fireballs over both landscapes.

At 1280 × 800 the opening view kept the sky clear. In compact Flight, “100.00%” and “Seen” lost their visible qualifiers. Keep detection probability and the reference observer's outcome distinguishable at every size.

- [ ] Compare matched captures across workspaces. Record intentional differences from the [visual references](../visual-baselines.md).
- [ ] Verify selected, disabled, focused and error states remain legible against each background.

## C.2 Interaction polish

Review hover and press feedback, drawers, workspace changes, camera gestures, chart scrubbing, sliders, model switching, loading, successful edits and resets. Keep feedback near the affected control. A transition should never hide the meteor or delay an updated reading.

- [ ] Confirm controls, cursor, graph and applied model agree during rapid input and interrupted transitions.
- [ ] Verify reduced motion suppresses unnecessary animation while preserving timing and replay.

## C.3 Accessibility

Use applicable [WCAG 2.2 AA criteria](https://www.w3.org/TR/WCAG22/) as the proposed review target. Check keyboard order, accessible names, status announcements, contrast, target spacing, browser zoom at 200%, forced colors and screen-reader access to sky and chart readings. Preserve subtle visible keyboard focus on individual controls and restore it after closing a drawer.

In the phone review, invalid mass input retained the applied value but advised pressing Enter or Escape. Provide a touch-accessible way to correct or revert a draft.

- [ ] Complete essential flows by keyboard and with VoiceOver. Verify unavailable and covered controls do not trap focus.
- [ ] Correct invalid inputs and recover from errors using touch alone. Check the software keyboard leaves the field, explanation and remedy reachable.

## C.4 Responsive layouts and physical devices

The initial Chromium review used emulated touch and viewport sizes. At 844 × 390, camera controls crowded the visibility reading. Reflow secondary facts before shrinking controls. Keep time, stepping, playback and a labeled way back visible.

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

The initial local build took 4.49 seconds to show playback controls at 10 Mbps and 7.21 seconds at 4 Mbps with a phone viewport. Both used 80 ms simulated latency. These were single cold visits. Repeat cold and warm runs on hardware before agreeing budgets.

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
