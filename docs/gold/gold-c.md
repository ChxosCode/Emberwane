# Gold C — Visual polish, accessibility and device quality

[Gold MVP release plan and progress](README.md)

**Desktop performance qualified · December 19, 2026.** See the [desktop results](qualification.md) and the [deferred checks](README.md#deferred-checks). The [local motion gallery](#motion-review) awaits human approval. All six [C.1.2 refinements](#c12-verification) are implemented. The [newcomer study](gold-b.md#b56-newcomer-study) remains deferred.

Make Observation, Flight, Experiment, Train and Recovery feel consistent and usable across supported devices. Preserve the open sky, amber and teal palette, scientific color conventions and existing navigation. Gold A addresses loading and recovery. Gold B defines the user journeys and wording. Gold C verifies those journeys on real hardware and records remaining limits for Gold D.

Prioritize blocked tasks, unreadable measurements and unstable playback. Refine motion and decoration once essential controls work reliably.

## C.1 Visual consistency

Compare the [design system](../design-system.md) with actual screens. Audit typography, unit formatting, alignment, spacing, panel density, icon weight, button emphasis and chart labels. Check borders, shadows and transparency against darkness, dawn, daylight and bright fireballs over both landscapes.

At 1280 × 800 the opening view kept the sky clear. [Gold B.4](gold-b.md#b4-verification) restored the reference field label in compact Flight. Check that the label, probability and outcome stay legible together across backgrounds and screen sizes.

- [x] **C.1.1 — Visual assessment and direction.** Review eight workspaces at three matched sizes and 24 supplemental states. Record [priorities and evidence](visual-assessment.md#ranked-recommendations). Preserve the [sky references](../visual-baselines.md).
- [x] **C.1.2 — Visual refinements.** Verify the six implementations against matched captures and record intentional differences.
- [x] Review selected, disabled, focused and error states against sampled night, dawn, daylight and fireball scenes. Formal contrast and physical display checks remain in C.3 and C.4.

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

### C.1.2 verification

Candidate `e649ee84376ea1380ad68d26b40e983538fcae12` passed `npm run check`, the clean `npm run check:release` and `npm run check:pages` with the project path. Both verification commands returned exit 0. The [GitHub validation](https://github.com/ChxosCode/Emberwane/actions/runs/50326978311) matched the local Pages digest and skipped both upload and deployment. The tester deployment remained `8648969701` at `a915761`. All 52 hosted hashes and both annotated tags matched their previous values.

| Evidence            | Result                                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Engineering         | Lint, formatting, strict types, build and 1,119 Vitest cases across 158 files passed.                                                                                                            |
| Browser checks      | 320 development, 33 production, five upgrade and four Pages cases passed. The development run logged 15 resize notifications, production zero. Investigate the development notifications in C.4. |
| Science and assets  | 23 Python tests, Perseid activity, calibration and material checks, shaders, panoramas, all four guides and the numerical, fragmentation and perception benchmarks passed.                       |
| Visual references   | 42 stills, 35 sky controls, measurements and three automated clip checks passed against the existing reference. Human motion review remains in C.2.                                              |
| Performance samples | Playback controls appeared after 292 ms locally, 2,258 ms at 10 Mbps and 2,865 ms at 4 Mbps. Combined trajectory buffers peaked at 137.35 MiB. C.5 owns hardware measurements.                   |
| Root distribution   | 52 files, 8,844,791 bytes, SHA-256 `3b78dbe58ec0f3651c29d9174e60b6df74cc747a2b12e8d6b7d9aa7cc7440846`                                                                                            |
| Pages distribution  | 52 files, 8,845,111 bytes, SHA-256 `bfdd6a0c40755f47c870d9d3fdd462bbc802d7f76419fbadd53b32c2dac3f3dc`                                                                                            |

Open `release-evidence/2026-12-18-c12/index.html` locally. **Refinements** places each original and approved mockup beside the implementation. **Workspaces** and **Extra checks** repeat the [C.1.1 capture routes](visual-assessment.md#reproduce-the-eight-views). All 48 views matched the original routes and dimensions. Thirty PNGs were identical, including all eight primary desktop screens. The offline gallery passed 55 route checks at six sizes. These phone profiles use touch emulation in Chromium.

- **Flight.** The featured portrait Perseid cleared the strip by 16 px. The implementation chooses a side column for a clipped or crowded path. In short landscape the signed magnitude and reference outcome both fit. The [readout tests](../../e2e/flight-readout.spec.ts) verify gesture stability, resizing and graph changes.
- **Experiment.** The invalid mass input cleared the handle by 11 px. The trial peak stayed at 1.240 s and the cursor at +1.178 s. The [correction tests](../../e2e/experiments.spec.ts) cover keyboard space, rotation and restoring 316 mg. A very short view uses a marker alone.
- **Observation settings.** The wide opening showed five full fields and both shortcuts. The [layout tests](../../e2e/map-accessibility.spec.ts) also cover the single-column keyboard fallback and focus.
- **Train and Recovery.** The first wind inputs measured 40 px high. The lower gaze actions cleared the edge by 40 px. The compact A/B targets use 44 px and stay mounted through tablet resizing. [Study checks](../../e2e/adaptive.spec.ts) cover folding, taps and focus.

The local `qa/` folder also contains the control-state checks for both landscapes at 08:01:20, 13:12 and 15:00 UTC on December 14, 2026, plus a 1 kg experiment at its emission peak. Review the selected Local entries control, disabled Last meteor, invalid date, Restore value focus and invalid experiment mass. Screenshot collection logged GPU readback warnings. The clean verification reports remain under `release-evidence/2026-12-18T15-09-18.046Z-release-6fcbee4b/` and `release-evidence/2026-12-18T15-28-49.085Z-pages-a4b99d2f/`.

## C.2 Interaction polish

Review hover and press feedback, drawers, workspace changes, camera gestures, chart scrubbing, sliders, model switching, loading, successful edits and resets. Keep feedback near the affected control. A transition should never hide the meteor or delay an updated reading.

- [x] **C.2.1 Input.** Check tap tolerance, primary drag, pinch, full release, pointer cancellation, both drawer grips and keyboard repeat. Preserve Follow through a tap to reveal controls and through zoom.
- [x] **C.2.2 Camera.** Redirect from the visible frame and keep one settled return point. Verify Back after a manual interruption, UI hiding, Help, suspension and a mid-turn change to reduced motion.
- [x] **C.2.3 Feedback.** Check hover, pressed, selected and drag cues without delaying dismissal, trapping focus or moving the camera preview during a grip drag.
- [x] **C.2.4 Scientific controls.** Verify timeline jumps, gesture cancellation and the difference between requested direction and applied Recovery results. Retain the existing worker cancellation and clock holds.
- [x] **C.2.5 Engineering.** Verify the release build, Pages build and offline motion gallery. Keep automated evidence separate from subjective assessment.
- [ ] **Human motion approval.** Review the ten interaction pairs, reduced-motion examples and three astronomical reference clips. Record the owner's decision and any follow-up before closing C.2.

### Reproduction and expected behavior

With default motion and the opening paused, center Jupiter from **Find in sky**. Choose **Back to view** and press H about 128 ms into the turn. In a controlled C.1.2 run the camera stopped at 111° azimuth and 60° altitude. It should reach 349° and 45° at 72° FOV without changing UTC. A deliberate pan stops the move and keeps Back available. Choosing another object before arrival preserves the last settled origin.

In **Inspect a Perseid**, enable Follow, hide controls and tap the sky. Tracking should remain active, as it should through zoom. Dragging releases it. In a complex Recovery trial, set gaze azimuth to 43°, 13° and 17° in quick succession. Center gaze should point to 17° immediately while the clock holds and the previous readings stay labeled. A later pan takes precedence over the final calculation.

### C.2 verification

The verified implementation is `27f8bd1cf56edcf8f7a0ffeee5c4c13920d0d1d7`. The first candidate, `da4d954`, passed automated verification. A follow-up check found a camera race when opening Appearance 64 ms into the Flight entrance. A 1° setting could revert to 30°. The corrected build finishes framing before an editor can write the lens or save a view. The [regression](../../e2e/motion.spec.ts) verifies that the zoom stays at 1° and time remains 08:01:27.462 UTC.

Two science tests exceeded five seconds in a local check that overlapped the first browser suite. The sequential rerun and the corrected candidate's complete clean run passed with the original limits. Both `npm run check:release` and `npm run check:pages` returned exit 0.

| Check               | Result                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Engineering         | Lint, formatting, strict typing, build and 1,130 Vitest cases across 161 files passed.                                                                                                                       |
| Browser             | 332 development, 34 production, five upgrade and four Pages cases passed. Development recorded 15 resize notifications. Production recorded none. C.4 retains the investigation.                             |
| Data and rendering  | All 23 Python tests, calibration, materials, sky, shader, landscape and numerical checks passed. All four guides passed. The existing 42 stills, 35 sky controls, measurements and three clip checks passed. |
| Performance samples | Controls appeared after 291 ms locally, 2,247 ms at 10 Mbps and 2,866 ms at 4 Mbps. Combined worker and playback trajectories peaked at 137.35 MiB. These samples inform C.5.                                |
| Root                | 53 files, 8,851,332 bytes, SHA-256 `2680ae382370e961869a48bceed9b68c52dfd4fc38e2ef766590ef34f6fbe48a`                                                                                                        |
| Pages               | 53 files, 8,851,652 bytes, SHA-256 `c8e76759cb361fe53a3854018d0e6ce2d8c38ab25717c2a266c51451fb6bd435`                                                                                                        |

The shared gestures and elapsed-time display changed the production chunk names. The reviewed inventory now includes the startup gesture chunk and the shared timeline stylesheet. The [startup and workspace checks](../../e2e-production/boot.spec.ts) exercise missing files, including the shared study styles. Clean verification evidence is in `release-evidence/2026-12-18T16-31-04.567Z-release-29a74f17/` and `release-evidence/2026-12-18T16-48-15.119Z-pages-27fa8c3f/`.

The [candidate GitHub check](https://github.com/ChxosCode/Emberwane/actions/runs/50342194484) reproduced the Pages digest and skipped upload and deployment. The public tester site remained on deployment `8648969701` at `a915761` with all 52 existing file hashes unchanged. The original `pre-gold` and `gold-a-complete` tag objects were preserved.

### Motion review

Open `release-evidence/2026-12-18-c2-motion/index.html` in a WebM-capable browser. This local file embeds 32 silent recordings. Compare C.1.2 (`e649ee8`) and C.2 (`27f8bd1`) at normal speed first. Use the speed, loop and seek controls to examine an interruption. Six interactions also offer a separate C.2 reduced-motion run.

| Cases         | What to inspect                                                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01–04         | Enter Flight, center Jupiter, return and hide controls during the return. The original recorded interruption stopped at 104° / 63°. C.2 finished at 349° / 45°. The exact intermediate bearing varies with input timing. |
| 05–07         | Check the directional grip cue, a single resize on release, scrub reversal and recovery from an invalid mass. Compare the [grip](../../e2e/grip-motion.spec.ts) and [plot](../../e2e/plot.spec.ts) checks.               |
| 08            | In the scripted [Recovery burst](../../e2e/recovery-updates.spec.ts), the first Center gaze action targets 17° during a held update. The reticle settles at the horizontal center once the calculation catches up.       |
| 09–10         | Check Help dismissal, hidden controls and the 1× opening crossing.                                                                                                                                                       |
| V02, V04, V08 | Inspect the short wake, fast crossing and illuminated terrain. V08 includes a bright flash. These are canvas-only references.                                                                                            |

The gallery aligns the first interaction or modeled peak. Later inputs differ by up to 31 ms between recordings. Browser capture and compression affect apparent pacing. The offline checks verified hashes, decoding, seeking, playback, looping, downloading, 19 paired comparisons and 24 layout cases at six viewport sizes. The source scripts, original clips and metadata remain local. Actual hardware, assistive technology, sustained performance and the owner's motion judgment are separate checks.

## C.3 Accessibility

Use applicable [WCAG 2.2 AA criteria](https://www.w3.org/TR/WCAG22/) as the proposed review target. Check keyboard order, accessible names, status announcements, contrast, target spacing, browser zoom at 200%, forced colors and screen-reader access to sky and chart readings. Preserve subtle visible keyboard focus on individual controls and restore it after closing a drawer.

[Gold B.5](gold-b.md#b5-engineering-verification) added **Restore value** for invalid drafts. Verify that someone can hear the field's units, correct an error or restore the applied value and keep their place.

- [x] Verify complete keyboard journeys with shortcuts disabled and check exposed control names, relationships and status messages.
- [x] Verify touch-only correction in Camera, Experiment and settings with a simulated keyboard.
- VoiceOver was skipped for C.3.5 by owner decision. This supersedes the earlier listening assignments. Browser accessibility tree evidence does not verify speech.
- [x] Verify production controls and run the development-only scanner on the root and Pages builds. Carry [device checks](accessibility.md#decision-record) into C.4.

### C.3.1 Accessible controls and scientific semantics

The C.2 [tester deployment](https://chxoscode.github.io/Emberwane/) is `8669314482` from `49e8c4e`. Pushes to main run checks only. Keep the site and both historical tags unchanged.

- **Quantities.** Give native number fields a stable label and associate their unit and hint with the field. [Control descriptions](../../src/observer/controlSemantics.ts) use plain English for units, signs and exponents. Use the actual displayed quantity for sliders, including logarithmic mass, abundance, percentages, multipliers and requested gaze. Keep seeds, identifiers and counts unitless. Distinguish unavailable values from zero.
- **Validation.** Show inline errors and set invalid state immediately. Announce one field-specific correction on failed Enter, leaving the field or submitting. Repeated attempts share a message until the draft changes. Reveal the first invalid field on submission. Preserve the applied trial value or last committed observation draft and restore focus after correction.
- **Time.** Flight uses UTC with milliseconds. [Train and Recovery](../../src/observer/timelineSteps.ts) describe elapsed time before, at or after physical flight end to the nearest millisecond. For example, one Right Arrow at 60 seconds in the full Train window reaches 60.1 seconds. The visual clock still shows +1:00. The on-screen transport and focused graph have separate increments.
- **Actions.** Name a changing action for its visible destination and describe its current state separately. Train offers First 30 seconds or All 15 minutes. Enhanced, Follow and Loop retain stable names and pressed states. When comparison slots change, copy actions identify the destination and the observer launcher reflects the selected slot.
- **Calculation feedback.** Preserve visible status and previous-result labels. Announce each outcome from one place per workspace. Allow 250 ms for rapid edits to settle, cancel obsolete notices, and keep failures and recovery actions available. Flight retains its visible-time progress, slow and stalled thresholds. Playback ticks and chart updates stay quiet.

Browser checks assert the accessible name, description, value, focus and changes to live regions. Actual speech and complete VoiceOver journeys remain open for C.3.5. C.3.2 covers keyboard and alternative input, C.3.3 covers nonvisual sky and chart interpretation, and C.3.4 covers contrast and magnification.

### C.3.1 verification

The first candidate `747493d` exposed a test ambiguity in both development and production. The solver-limit check matched the visible message and the new announcement together. [The shared check](../../e2e/tools.ts) now verifies both independently, including recovery after reducing the number of mass bins. The corrected candidate `c463abf` produced the same distribution and passed both `npm run check:release` and `npm run check:pages` with exit 0.

| Check               | Result                                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, build and all 1,149 Vitest cases across 164 files passed.                                                                                                                 |
| Browser             | 335 development, 35 production, five upgrade and four Pages cases passed. Development recorded 17 ResizeObserver notifications versus 15 in the C.2 run. Production recorded none. C.4 retains the investigation.     |
| Science and visuals | Both shower references, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. All 42 stills, 35 sky controls and three clips passed against the existing references. |
| Root                | 53 files, 8,860,359 bytes, SHA-256 `7af7b72bc86521db648d0d8f7cd2a5faf6d52d093a2fa6a6defb2a954ef75ddd`                                                                                                                 |
| Pages               | 53 files, 8,860,679 bytes, SHA-256 `ae747cc3113b5adfabab6299ddc7c03a07350ad924ce91302b20900f3dd354ee`                                                                                                                 |

Vite now names the shared Flight and Recovery module `calculationNotice`. The reviewed inventory and [production interruption checks](../../e2e-production/boot.spec.ts) cover it. [The candidate GitHub check](https://github.com/ChxosCode/Emberwane/actions/runs/50358498192) reproduced the Pages digest and skipped both upload and deployment. All 53 public files matched the C.2 inventory. Both `pre-gold` and `gold-a-complete` retained their original tag objects.

Local reports are in `release-evidence/2026-12-18T17-57-00.934Z-release-9305ff3d/` and `release-evidence/2026-12-18T18-15-30.887Z-pages-c75f6ebb/`. The initial failed run remains in `release-evidence/2026-12-18T17-39-58.582Z-release-2668cddf/`. Screen-reader speech and real-device input checks remain open.

### C.3.2 Keyboard, focus and alternative interaction

- **Camera.** Open the four-arrow button in the desktop toolbar, **More → Camera** in compact layouts, or Camera beside Frame relationship. The [camera controls](../../src/components/CameraPanel.vue) reuse the keyboard turn step and zoom scale. A turn releases tracking. Zoom alone keeps tracking. Recovery gaze and the fixed reference field are independent. Closing restores focus to the current layout’s launcher.
- **Flight graph.** Zoom temporarily replaces the graph header. The [range calculation](../../src/observer/flightZoom.ts) keeps the cursor anchored through repeated steps, with a 20 ms minimum. The graph keeps its measured bounds while the header changes. Full restores the complete flight. Done and Escape restore the usual controls.
- **Playback.** Camera and graph zoom hold the last presented instant independently. A hidden tab or graphics interruption can keep time held after either closes. Closing an unchanged tool resumes only if previously playing. A graph adjustment pauses Flight until explicit playback. A camera adjustment preserves playback intent.
- **Observation timelines.** Enter, Space and assistive activation inspect the closest displayed tick. Local uses crossing UTC, All sky uses peak UTC and opens at best contrast. Pointer taps use their own coordinates. During report changes, keep the focused control available to keyboard navigation and prevent stale selections.
- **Hidden controls.** Space toggles playback on the sky. Tab reaches Show controls, which appears on keyboard focus only. Enter and Space on the button restore the interface. Escape and tapping the sky remain direct routes. A graphics retry can replace the canvas, so return focus to the new one if the interface is still hidden.

The [camera checks](../../e2e/camera.spec.ts) exercise normal and guided layouts, tracking, drafts, orientation and a simulated keyboard. The [plot checks](../../e2e/plot.spec.ts) compare cursor, time range and graph bounds across zoom and rotation. [Keyboard checks](../../e2e/a11y.spec.ts) and [timeline selection](../../e2e/timeline-selection.spec.ts) cover keyboard focus, disabled shortcuts and minute rollover. Keep these browser checks separate from the canvas comparisons. Physical-device and VoiceOver review remain open.

### C.3.2 verification

The clean candidate `a0a8a4e` passed `npm run check:release` and the separate `/Emberwane/` build passed `npm run check:pages`. Both returned exit 0. The [candidate GitHub run](https://github.com/ChxosCode/Emberwane/actions/runs/50377277231) reproduced the Pages digest and skipped upload and deployment. All 53 public files matched the C.2 inventory on deployment `8669314482`. The `pre-gold` and `gold-a-complete` tag IDs were unchanged.

| Check               | Result                                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, build and 1,162 Vitest cases across 167 files passed.                                                                                                             |
| Browser             | 351 development, 35 production, five upgrade and four Pages cases passed. Development logged 17 ResizeObserver notifications, the same count as C.3.1. Production logged none. C.4 retains the investigation. |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. The existing 42 stills, 35 sky controls and three clips matched.                         |
| Root                | 53 files, 8,876,824 bytes, SHA-256 `ee41c7b6a5920b1994cc326d6952f75fe6593b2075e8331ae9567bab4a31ef18`                                                                                                         |
| Pages               | 53 files, 8,877,144 bytes, SHA-256 `057c5f4c183ad94c61ee58af550433b473e98689a7313302f461389e8331f14c`                                                                                                         |

The compact graph checks caught overflow at 320 px and a focus handoff during rotation. The corrected rotation case passed three consecutive trials before the release run. At 08:01:27.711 UTC in the guided Geminid, three Zoom in actions narrowed the graph to 811 ms while preserving the cursor. Browser checks used Chromium and simulated viewport and keyboard changes. Actual VoiceOver speech and physical-device review remain open.

Local verification reports are in `release-evidence/2026-12-18T19-40-27.083Z-release-f811115e/` and `release-evidence/2026-12-18T19-59-59.430Z-pages-d669d222/`.

### C.3.3 Nonvisual observation and scientific interpretation

- **Capture on request.** Expand Current view inside Help, press S with the sky focused or use More → Current view in compact layouts. The [snapshot](../../src/components/CurrentView.vue) holds text and values at the displayed UTC or demo elapsed time. Playback continues independently. Refresh replaces all sections together and acknowledges the action once. Opening Help alone leaves its normal task guidance first.
- **Sky orientation.** Distinguish the center constellation and camera angles from a selected object and the mean shower radiant. Leave object discovery in Find in sky. Describe a sky with disabled layers and keep the fictional demo independent of catalog positions and UTC.
- **Applied measurements.** The active inspector supplies readings on request. Flight separates the [cursor and whole-event visibility](../../src/observer/flightSnapshot.ts). [Train and Recovery](../../src/observer/studyInterpretation.ts) distinguish source and received light, missing geometry, and the selected observer’s effective margin. No second observer history is computed. A previous result stays labeled with its source.
- **Chart access.** [Chart readings](../../src/components/ChartReadings.vue) explains visible series at the cursor. The slider has a separate quiet description with expanded symbols, signs and units. Stepping preserves exact time and omits the explanatory sentence. Results at one instant cannot establish a trend across the graph.
- **Checks.** The [snapshot journeys](../../e2e/current-view.spec.ts) cover delayed expansion, shortcuts, selection, obstruction, tiny signals, A/B switching, drafts and rotation. The [chart checks](../../e2e/chart-readings.spec.ts) include a 1 ms step and keyboard scrolling at 568 × 320. Actual VoiceOver speech and physical devices remain separate checks.

### C.3.3 verification

The first candidate `cb374f0` lost focus when a slow Recovery update temporarily removed the selected observer button. The [inspector](../../src/components/RecoveryInspector.vue) now keeps the observer controls mounted and withholds readings until the replacement history is available. The test forces a calculation to yield and checks that the original button keeps focus. It passed three consecutive forced delays and the full clean run. Both `npm run check:release` and the separate `/Emberwane/` build with `npm run check:pages` returned exit 0 for `82cb285`.

| Check               | Result                                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, notices, production build and 1,194 Vitest cases across 170 files passed.                                                                                                    |
| Browser             | 362 development, 35 production, five upgrade and four Pages cases passed. Development logged 17 ResizeObserver notifications, the same count as C.3.2. Production logged none. C.4 retains the investigation. |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. All 42 stills, 35 sky controls and three clips matched.                                  |
| Root                | 53 files, 8,896,088 bytes, SHA-256 `5ed1b94ea3c5f9af4ef26be7ac6a06fe246c2273feda8c67129b8a41e265bf00`                                                                                                         |
| Pages               | 53 files, 8,896,408 bytes, SHA-256 `0ebb0890c3340b6acc0ef544e4fd03b871a6879bad0ceec142d6fe8a1b1a359b`                                                                                                         |

The shared chart script and stylesheet now use the `studyInterpretation` bundle name. The reviewed inventory and [interruption checks](../../e2e-production/boot.spec.ts) cover both files. The [candidate GitHub run](https://github.com/ChxosCode/Emberwane/actions/runs/50393390963) reproduced the Pages digest and skipped upload and deployment. All 53 live files matched C.2 on deployment `8669314482`. Both historical tag IDs were unchanged.

The Chromium accessibility tree distinguished Observer A’s negative 0.052 magnitude margin from Observer B’s positive 0.064 at the same instant. Keyboard and touch checks covered narrow screens and a 1 ms step. Actual VoiceOver speech and physical-device behavior remain open.

Local reports are in `release-evidence/2026-12-18T21-15-28.715Z-release-fe59799e/` and `release-evidence/2026-12-18T21-35-56.593Z-pages-83357170/`. The first attempt remains in `release-evidence/2026-12-18T20-53-19.848Z-release-96d55656/`.

### C.3.4 Visual accessibility and magnification

- **Sky and controls.** Check bearings, time, playback speed and the FOV track against a bright background. The [browser checks](../../e2e/visual-accessibility.spec.ts) sample rendered backgrounds without glyphs or shadows, then compare them with the foreground colors. Keyboard focus stays on the bottom edge. A selected control has a leading mark or a switch with a moving thumb.
- **System colors.** Check light and dark palettes on the two activity timelines and the [scientific plots](../../e2e/chart-contrast.spec.ts). Keep diamond markers, cursor positions and matching line patterns visible. Verify that the original model colors return on leaving forced colors. The rendered sky and spectral samples keep their scientific colors.
- **Magnification.** Test the [dialogs](../../e2e/dialog-reflow.spec.ts) and [inspection workspaces](../../e2e/inspection-reflow.spec.ts) with increased spacing, especially at 640 × 400 and 320 × 256. Check focus after resizing, corrections, model selection, observer switching and wind edits. Distinguish these CSS viewport checks from [pinch magnification](../../e2e/adaptive.spec.ts) and camera zoom.
- **Limited space.** Keep Play and the time reachable. In short narrow windows an open panel takes the direction and lens row. Close it to recover those controls. Use Tools → Models if Flight has no space for model cards. Observation settings can scroll as one form when a fixed preview would cover the fields.

Keep these checks separate from manual assistive technology testing, physical devices and any claim of conformance.

### C.3.4 verification

The first run for `0bebadb` was interrupted after a focus regression was reproduced in the production build. At 320 × 200, the timed replay prompt could hide the FOV slider during keyboard input. The prompt now waits while a camera control has focus. The regression stepped from 72° to 70° across the prompt, then moved to playback speed and revealed Watch again. It passed three consecutive trials and the clean run for `284eaaf`.

Both `npm run check:release` and the separate `/Emberwane/` build with `npm run check:pages` returned exit 0.

| Check               | Result                                                                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, production build and 1,194 Vitest cases across 170 files passed.                                                                                  |
| Browser             | 381 development, 35 production, five upgrade and four Pages cases passed. The 17 development ResizeObserver notifications match C.3.3. Production logged none. C.4 retains the investigation. |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. The existing 42 stills, 35 sky controls and three clips matched.         |
| Root                | 53 files, 8,909,694 bytes, SHA-256 `c9242c5d5f2047796d34685fd397283b7ba5cb7648ed3bb57fc60081cd1f4292`                                                                                         |
| Pages               | 53 files, 8,910,014 bytes, SHA-256 `13d3b5ceb4e6ebfc3868c33f84cc12b305bc2bf16dce6ddf97a9f8b5b5cb017d`                                                                                         |

On the production build, a white background behind the opening controls gave minimum sampled ratios of 7.52 to 1 for the labels and 4.13 to 1 for the FOV track. Additional checks covered Open Prairie at 13:12 UTC, Mountain Valley at 15:00 UTC and the −9.48 magnitude trial at 08:01:28.297 UTC. Preserving the chart patterns made all three model traces identifiable in a single ink. The browser checks used Chromium 160 with emulated display preferences, adjusted CSS viewports, increased text spacing and a separate 2× page scale test. Native browser zoom, system themes, VoiceOver and physical-device review remain open.

The [candidate GitHub run](https://github.com/ChxosCode/Emberwane/actions/runs/50402305574) reproduced the Pages digest and skipped upload and deployment. Deployment `8669314482` still served the C.2 inventory from `49e8c4e`. All 53 hosted files and both annotated tags matched their original hashes.

Local reports are in `release-evidence/2026-12-18T22-09-41.611Z-release-fb5258fe/` and `release-evidence/2026-12-18T22-31-29.766Z-pages-7a60fa29/`. The interrupted attempt remains in `release-evidence/2026-12-18T22-06-55.945Z-release-1ada10cd/`.

### C.3.5 Accessibility verification

The [verification guide](accessibility.md) separates repeatable browser checks from physical-device review. The focused command `npm run test:accessibility` builds the root client and runs development and production tests. VoiceOver was deliberately skipped.

- With single-key shortcuts off, navigate through Observation, Flight, Experiment, Train and Recovery. Return to the same paused UTC. Use sequential keyboard input and check that the focused control is reachable.
- Check the Chromium accessibility tree for modal exclusion, active observer and signed readings, restoration, hidden controls and quiet playback. Test the actual DOM time text separately.
- Swipe above an emulated software keyboard, then tap Restore value once. In Camera and Experiment an automatic scroll on button focus could move the target between press and release. The [shared focus handler](../../src/observer/keyboardViewport.ts) leaves pointer-focused buttons in place while retaining keyboard and resize handling.
- Scan the full document with the pinned axe-core development tool. Match the name of each Flight peak button to its displayed time. Keep the two observation clocks labeled as quiet timers. Measure unresolved contrast on the three known sky overlays separately.
- Check names and relationships after loading each scientific workspace. Expose conditions, spectral samples, elemental curves and Train measurements as named groups. Recover from a missing catalog by keyboard in the packaged app.

### C.3.5 verification

Candidate `025cb83` passed `npm run check:release` and the separate `/Emberwane/` build with `npm run check:pages`. Both returned exit 0. [The focused command](accessibility.md#repeat-the-automated-checks) passed 48 development and three production tests. These cases are part of the full totals below.

| Check               | Result                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, production build and 1,194 Vitest cases across 170 files passed.                                                                                              |
| Browser             | 390 development, 38 production, five upgrade and four Pages cases passed. Development logged 18 ResizeObserver notifications, up from 17 in C.3.4. Production logged none. C.4 retains the investigation. |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. The existing 42 stills, 35 sky controls and three clips matched.                     |
| Root                | 53 files, 8,909,818 bytes, SHA-256 `8ef8b382bacae2fe2b3dbe4833b8be1a981f20e374596a8a27e9b3680179aba7`                                                                                                     |
| Pages               | 53 files, 8,910,138 bytes, SHA-256 `290494363a0edfd29eabd42c3c17582a24b29ada6e38f53d34013a844a6d0343`                                                                                                     |

- **Input.** On desktop and compact layouts, keyboard-only routes restored the parked observation with shortcuts disabled. In touch emulation a single tap after scrolling restored 110.7338 mg, 349° azimuth and 41.8781° latitude. The Flight cursor stayed at 08:01:27.711 UTC.
- **Accessible output.** The Chromium 160 tree exposed the selected observer’s signed margin, separate best-path and fixed-field chances, the frozen Train snapshot and its refresh acknowledgement. During a delayed import only the modal’s exit was exposed. Focus returned to Flight when the import completed. VoiceOver was skipped as requested. No speech or conformance claim follows from these results.
- **Scanner.** Axe-core 4.14.1 reported zero violations across 24 root states and two Pages states. All 15 incomplete findings involved sky label contrast. The [rendered checks](accessibility.md#scanner-results) measured a minimum of 6.14 to 1 over white. The development license inventory includes both scanner notices. The 31-package public notices are unchanged.
- **Delivery.** The [GitHub check](https://github.com/ChxosCode/Emberwane/actions/runs/50413179168) reproduced the Pages digest and skipped upload and deployment. All 53 hosted files still matched deployment `8669314482` from `49e8c4e`. Both annotated tags were unchanged.

Local reports are in `release-evidence/2026-12-18T23-24-10.156Z-release-ed4d843a/` and `release-evidence/2026-12-18T23-48-00.009Z-pages-69896ea6/`. The initial pre-scanner run was superseded. The next run at `dc11751` caught a [dismissal check](../../e2e/dismissal.spec.ts) that could match the underlying header before the loading dialog closed. The corrected test forces a delayed download and checks each state separately. It passed three times before the complete clean run. Both earlier attempts were interrupted and remain in `release-evidence/2026-12-18T23-06-23.267Z-release-08dba5a9/` and `release-evidence/2026-12-18T23-18-06.406Z-release-424819a0/`.

## C.4 Responsive layouts and physical devices

- [x] Check [native Safari page zoom](accessibility.md#native-safari-review) on the Mac at 100% and 200%.
- [ ] Deferred · Check increased system contrast and repeat touch-only input correction in portrait and landscape on a phone with its software keyboard visible.
- [x] Investigate the 18 development ResizeObserver notifications and verify the production result independently. See [C.4.1 verification](#c41-verification).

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

### C.4.1 Layout stability and resize diagnostics

**Baseline.** The C.3.5 development log counted 18 ResizeObserver messages while production logged none. Only Vite reported them in the captured server output. Replaying the same [fragmentation limit](../../e2e/tools.ts) against the retained `025cb83` root build with a direct window error listener recorded four events at 1280 × 800 and four at 390 × 844. The desktop deck grew from 284 to 320 px, shrinking the editor from 438 to 402 px. Reversing the change produced a second event. The same sequence recurred after correction. The clock stayed at 08:01:27.711 UTC. The historical counts are log observations and cannot be compared directly with the new event counts.

**Layout.** [Flight](../../src/components/FlightInspector.vue) now gives the timeline its intrinsic height and lets CSS size the editor from the remaining row. The observer still measures the camera preview. The observed Flight drawer no longer takes its height from a measurement of its sibling. The Models panel keeps Thermal settings, the previous result, and Retry or Revert together. If the editor folds or closes, feedback returns to the timeline. Physical and Breakup show ordinary progress locally, with slow and stalled actions still accessible. The existing live announcement remains in one place.

**Checks.** Run both [development](../../e2e/solver-limits.spec.ts) and [production](../../e2e-production/journeys.spec.ts) journeys. Generate a real solver limit with 16 mass bins and recover with eight. Hold and reject a Thermal update, then run a genuine retry. Check the paused clock, focus, hit targets and the editor and meteor positions through the transition. See [diagnostics and evidence](verification.md#resize-diagnostics).

### C.4.1 verification

Local candidate `d065d3b` passed `npm run check:release` and a separate `/Emberwane/` build with `npm run check:pages`. Both returned exit 0. The commits remain local for review. No GitHub check or deployment was requested.

| Check               | Result                                                                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, production build and 1,197 Vitest cases across 171 files passed.                                                                           |
| Browser             | All 393 development, 41 production, five upgrade and four Pages cases passed. All 443 reported zero direct ResizeObserver events. The 26 axe scans reported zero violations.           |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. The 42 reference stills, 35 sky controls and three clips matched. |
| Root                | 53 files, 8,911,507 bytes, SHA-256 `6f40ad2b13a53d0bcdebb6ade9ef76576d404ba1bec3721e700a912bbf6d9fbc`                                                                                  |
| Pages               | 53 files, 8,911,827 bytes, SHA-256 `f47cecd5db001c2a3462c6aaa66846c0b2b5cef5a405f7c21ad5784540bbf602`                                                                                  |

The same detector caught four errors on the previous packaged solver journey. With the fix, the 16-bin failure and eight-bin recovery preserved the focused input and 08:01:27.711 UTC. The delayed Thermal check also kept the meteor, editor and playback controls in place while showing the previous solution and recovery actions. On a 390 × 844 screen, the editor stayed at y = 416 px and 374 px tall from the ready state through failure and revert. Previously its top moved to 386 px during calculation and 365 px on failure.

The paired tests exercise CAMO in portrait and the two-zone option in a 568 × 320 side panel. Both check access to Retry and Revert. The [calculation tests](../../e2e/calculation-integrity.spec.ts) also cover folding with a pending change and the single announcement. This evidence comes from Chromium 160 with emulated viewports and touch. It does not cover physical rotation or real software keyboards.

Local evidence is in `release-evidence/2026-12-19T00-21-09.647Z-release-d50dfeb4/` and `release-evidence/2026-12-19T00-44-16.556Z-pages-3ed5d516/`.

### C.4.2 Camera and workspace continuity

- **Reproduce the camera failure.** Choose Explore → Inspect a Perseid. At 08:18:22.000 UTC, hide the controls at 844 × 390 and rotate to 390 × 844. Before the fix the canvas changed size but the projection still placed the head near x = 422, outside the portrait screen. Showing the interface restored the framing.
- **Measure the destination.** Keep the [inspection controls](../../src/App.vue) in layout while hidden, inert and invisible. The [preview calculation](../../src/observer/view.ts) can reuse an unobstructed frame while an editor expands on the same screen. When the screen or side inset changes, discard stale coordinates and use the space between the header and timeline if the editor covers the sky. Where even that leaves too little room, use the full surface. Preserve view direction, lens, tracking and the paused cursor.
- **Move focus with controls.** The [shared layout queries](../../src/observer/compactLayout.ts) update the toolbar and editor together. When a focused command moves inside More, give focus to its launcher. Opening More resumes the command. If it returns to the toolbar while focused, restore it there without invoking it. Keep existing dialogs, drafts and deliberate focus changes intact.
- **Respect workspace boundaries.** Hiding the interface closes Chart readings and cancels pending gestures. Fullscreen changes invalidate the canvas even if a window resize never arrives. The radiant comparison uses the whole canvas for both rendering and drag distance.
- **Check the output.** Compare [rendered sky samples](../../e2e/skyContinuity.ts) with the controls still hidden. Repeat the tracked Perseid on the [production build](../../e2e-production/sky-continuity.spec.ts). Verify [fullscreen, draft and study state](../../e2e/workspace-continuity.spec.ts) and the [one-pixel focus transitions](../../e2e/focus-continuity.spec.ts) at 700 × 421 ↔ 420 and 390 × 501 ↔ 500.

### C.4.2 verification

Local candidate `cf23549` passed `npm run check:release` and a separate `/Emberwane/` build with `npm run check:pages`. Both returned exit 0. The commits remain local with C.4.1. No GitHub check or deployment ran.

| Check               | Result                                                                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, production build and 1,200 Vitest cases across 171 files passed.                                                                           |
| Browser             | All 406 development, 42 production, five upgrade and four Pages cases passed. All 457 recorded zero direct ResizeObserver events. All 26 axe scans reported zero violations.           |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. The 42 reference stills, 35 sky controls and three clips matched. |
| Root                | 53 files, 8,914,373 bytes, SHA-256 `5051ecc679a73cc5d5b56f8af631e659812e5384db6d2701bde4c57e703381bc`                                                                                  |
| Pages               | 53 files, 8,914,693 bytes, SHA-256 `695f794e45df1a0e69fbe4cd7cb66c422de1834e2f634a8be5a46dfb94cf07ff`                                                                                  |

- The tracked Perseid check failed on the previous packaged client at the first hidden portrait rotation. On the corrected client, the 64 × 64 patches around the head matched the destination frames in both orientations. An independent full-frame comparison also matched at 390 × 844 and 844 × 390 with the same 08:18:22.000 UTC cursor.
- The Train check preserved a manual turn and zoom at +60 seconds. Recovery retained Observer B, the margin graph and +5 seconds. An expanded Experiment editor survived rotation with an invalid mass intact. Fullscreen entry and exit preserved the paused Flight, Follow and the zoomed graph range.
- The 16 focused gesture, framing and workspace cases passed twice. Coverage includes a grip released after hiding and showing controls, chart dismissal, and focus in both directions across the menu thresholds.

Chromium 160 exercised viewport changes and emulated touch. Native mobile rotation, browser bars, display cutouts and software keyboards still require the later device checks. Local reports are in `release-evidence/2026-12-19T01-00-53.180Z-release-b64b2b38/` and `release-evidence/2026-12-19T01-24-54.082Z-pages-264e5d45/`.

### C.4.3 Adaptive layouts and keyboard accommodation

**Baseline.** On the C.4.2 packaged build, a 768 × 1024 tablet with 600 px visible left the invalid Efficiency field above the keyboard, but **Restore value** began at 615 px and **Play** at 968 px. In an 844 × 390 landscape view with 47 px insets on both sides, the Flight reading began at 12 px and the rightmost peak button ended 12 px from the edge. The header and playback row already cleared both sides.

- **Measure the visible sky.** [Keyboard tracking](../../src/observer/keyboardViewport.ts) distinguishes panned, resized and magnified viewports. Count any overlap with a cutout once. Keep the canvas full size. A pan can move the projected meteor even when the visible area stays the same size.
- **Preserve the edit.** Keep the same field, draft, observer, cursor and playback state through resizing. The tablet uses its existing drawer and temporarily borrows the chart space. Retain the time, stepping, playback and a labeled exit. Let a short editor heading scroll away before it can cover a correction. Preserve the map panel's own controls when its global toolbar cannot fit.
- **Fit controls to the actual space.** Keep the Flight reference result clear of the camera actions. Prioritize the current model and its peak when the full list needs more height. All models remain in Tools → Models. Respect both edges in Train, Recovery and Chart readings. Size dialogs, pinned actions and the sky search list to the usable window.
- **Verify the transitions.** Check [changing insets](../../e2e/safe-area.spec.ts), [drafts and keyboard panning](../../e2e/keyboard-viewport.spec.ts) and [dialog controls](../../e2e/dialog-viewport.spec.ts). Repeat the [Flight cutout](../../e2e-production/safe-area.spec.ts) and [tablet correction](../../e2e-production/keyboard-viewport.spec.ts) on the packaged client. Include the [existing touch corrections](../../e2e/touch-recovery.spec.ts) so moving an editor never consumes the first tap.

### C.4.3 verification

Local candidate `e510c77` passed `npm run check:release` in a clean checkout and a separate `/Emberwane/` build with `npm run check:pages`. Both returned exit 0. The changes remain local for review. No push, tag change or deployment ran.

| Check               | Result                                                                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering         | Lint, formatting, strict typing, licensing, production build and 1,203 Vitest cases across 172 files passed.                                                                           |
| Browser             | All 420 development, 44 production, five upgrade and four Pages cases passed. All 473 recorded zero direct ResizeObserver events. All 26 axe scans reported zero violations.           |
| Science and visuals | Both showers, 23 Python tests, material comparisons, numerical, fragmentation, perception and runtime checks passed. The 42 reference stills, 35 sky controls and three clips matched. |
| Root                | 53 files, 8,921,780 bytes, SHA-256 `2bc39c8d5979d1d0f1faf82bb51873638120c03c7e87cea186cde7ac34ce1a6b`                                                                                  |
| Pages               | 53 files, 8,922,100 bytes, SHA-256 `1a174be8d0a65edec02a410eac1eb3bc5c6c36497ba21103ab39d39c6c9911e4`                                                                                  |

- With 600 px visible on the tablet, **Restore value** ended at 524 px and **Play** at 596 px. The control strip, draft and projected head stayed in view at offsets of 0, 210 and 424 px. A single tap restored 0.7% efficiency. The chart reopened at 08:01:27.711 UTC.
- With 47 px cutouts and a 21 px bottom inset at 844 × 390, the reference result and camera actions began 47 px from the left. Model peak actions ended 52 px from the right. The 844 × 320 check also passed with the right inset widened to 59 px. A keyboard leaving only 150 px at 568 × 320 still allowed selecting Castor by touch.
- All 17 focused keyboard, dialog, cutout and touch cases passed twice. They include a Train correction through split and rotated windows, Observer B's unsubmitted star ID, a simulation seed correction while the viewport changes height, and 2× pinch zoom while editing.

Chromium 160 used emulated touch, cutouts and visual viewport changes. The [device journeys](accessibility.md#device-follow-up-in-c4) still need native browser bars, software keyboards and hardware. Local reports are in `release-evidence/2026-12-19T01-42-22.406Z-release-14b7be00/` and `release-evidence/2026-12-19T02-06-34.587Z-pages-5018b2d2/`.

### C.4.4 Browser and device preparation

**Candidate.** Use application revision `e510c77f3b2780f8d1bcbce29c9dbaf12fe210cc` and the two [C.4.3 inventories](#c43-verification). These are the last fully verified application bytes. The C.4.4 runner and supporting documents have their own revision. Record the actual revision and digest separately if a later build is selected for hosting.

- [x] Identify both verified builds and bind the local browser check to their exact bytes. Reject mixed revisions, stale files and incomplete reports.
- [x] Prepare the [physical device sheet](device-journeys.md) with expected results, build identification, private note fields and retest rules.
- [x] Verify the [portable journeys](../../e2e-browsers/journeys.spec.ts) against both local builds on Playwright Chromium, Firefox and WebKit. Check browser diagnostics and review screenshots.

These are engineering checks for the candidate. Native Safari, Chrome and Firefox, device-specific input and lifecycle behavior remain open. Keep the Chromium visual references and the full release suite independent. Publishing the tester build requires a separate decision.

### C.4.4 verification

The [cross-browser check](verification.md#cross-browser-preparation) passed on macOS 27.2.1, arm64, Playwright 1.66.0. The local runner `0ff1466` tested the retained C.4.3 root and Pages distributions from `e510c77`. Independent rebuilds matched all 53 files on each path. The existing full release evidence applies to the application. Only verification tooling, tests and documentation changed.

| Playwright engine      | WebGL 2 texture limit | Root | Local Pages |
| ---------------------- | --------------------: | ---: | ----------: |
| Chromium 160.0.8195.19 |              8,192 px |  4/4 |         4/4 |
| Firefox 162.0          |              8,192 px |  4/4 |         4/4 |
| WebKit 27.2            |             16,384 px |  4/4 |         4/4 |

- All 24 cases completed with no retries, skips, unexpected errors or direct resize events. The checks included 1280 × 800 desktop, 390 × 844 portrait, and 768 × 1024 to 844 × 390 and back. Each engine exercised both showers and landscapes, both simulation workers, the demo return, popup readings, Train, Recovery, invalid input, keyboard restoration and graph zoom.
- One initial WebKit capture recorded the previous head position as the Thermal chart appeared. Six follow-up probes showed the correct position. The strengthened check waits for two animation frames and samples the actual saved image inside the marker at visible peaks. The occluded case requires the marker to disappear. On the final run 11 of the 12 root and Pages screenshot pairs were byte-identical. The Chromium Geminid pair differed by at most one channel level at 27 pixels. Verify transition timing on hardware. Chromium logged readback stalls and Firefox logged microtask ordering warnings. No corresponding failed action was observed.
- `npm run check` passed with 1,216 tests in 173 files. The existing production and Pages checks passed 44 and four cases respectively with zero resize events and zero violations in 26 axe scans. No new deployment or GitHub validation ran.
- **Native Safari remains untested.** Safari 27.2 WebDriver declined the local session because Allow Remote Automation was disabled. The setting was left unchanged. Keep Safari, Chrome, stock Firefox, real touch, native zoom and system contrast on the [physical device sheet](device-journeys.md). Playwright viewport changes cannot certify these.

Local reports are in `release-evidence/2026-12-19T02-25-19.794Z-browsers-abe3421c/`, `release-evidence/2026-12-19T02-21-20.159Z-production-0054a28c/` and `release-evidence/2026-12-19T02-23-28.144Z-pages-ff82fb74/`. To repeat the browser verification against these application bytes, keep both [original evidence directories](#c43-verification) and run the following from the project root.

```sh
npm run check:browsers -- release-evidence/2026-12-19T01-42-22.406Z-release-14b7be00 release-evidence/2026-12-19T02-06-34.587Z-pages-5018b2d2
```

### C.4.5 Physical devices

**Remaining checks deferred · December 19, 2026.** Preserve the [Mac Safari results](device-journeys.md#mac-safari-results). Device sign-off remains open.

#### Initial tester build

The [push checks](https://github.com/ChxosCode/Emberwane/actions/runs/50434534962) passed. [Manual dispatch](https://github.com/ChxosCode/Emberwane/actions/runs/50434876157) published [deployment `8680345164`](https://github.com/ChxosCode/Emberwane/actions/runs/50434876157/job/155618113642) from `f371c4608dd165bc7cd1183b1c3f560c7a1715b6`. The [tester site](https://chxoscode.github.io/Emberwane/) and its [demo](https://chxoscode.github.io/Emberwane/?demo) returned the reviewed entry HTML. All 53 files matched the [C.4.3 Pages digest](#c43-verification) both after deployment and at the start of device testing. The eight hosted Chromium cases cover the two entry paths, both showers, downloads, credits, terrain visibility and the editor. Their report is in `release-evidence/2026-12-19T02-59-54.353Z-hosted-pages-50434876157/`.

Use the [device sheet](device-journeys.md) for coverage and [accessibility checks](accessibility.md#device-follow-up-in-c4) for zoom and keyboard details. Only native browsers already available on the test hardware are in scope for this pass. Keep macOS settings unchanged. Leave unavailable devices and unobserved tasks pending.

### C.4.5 local verification

**Mac Safari pass · December 18, 2026.** The [task results](device-journeys.md#mac-safari-results) and [A–G observations](accessibility.md#native-safari-review) cover Safari 27.2 on an M5 MacBook Air with macOS 27.2.1 and its built-in Retina display. The review used native window resizing, fullscreen, keyboard and pointer actions, a background tab and 100% and 200% site zoom. It left Remote Automation off and restored the original window dimensions and zoom.

**Finding.** After using More in compact Flight, the next visible dialog could have no descendants in the native accessibility snapshot. This reproduced by keyboard even when More closed before S opened Current view. It also affected Camera, Tools and the warning about leaving an edited example. A wide reflow restored access. Removing the playback selectors from a diagnostic build stopped the symptom. Changing the height, explicitly marking More modal or moving it outside the HUD ahead of the other dialogs did not.

**Correction.** Place [More after the other dialogs](../../src/App.vue) and preserve its native selectors and deferred destinations. The [browser regression](../../e2e/focus-continuity.spec.ts) checks order, step choice, keyboard dismissal, focus and cursor continuity. The native retest on `1eeb1b8` exposed the controls on both routes at both zoom levels. A 100 ms step took the Perseid to 08:18:22.100 UTC and back. Canceling the leave warning kept the ready 316 mg trial. This is an accessibility-tree observation. VoiceOver was skipped.

| Local check         | Result                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Candidate           | `1eeb1b8bd41b94cb1296b314d42d9d2faf149834` · `npm run check:release` and `npm run check:pages` both passed. No push or deployment.                                              |
| Engineering         | Lint, formatting, strict types, notices, builds and 1,216 Vitest cases across 173 files passed.                                                                                 |
| Browser             | 421 development, 44 production, five upgrade and four Pages cases passed. Zero direct resize events in all 474 cases. All 26 axe scans reported zero violations.                |
| Science and visuals | Both showers, 23 Python tests, material comparisons and numerical, fragmentation, perception and runtime checks passed. All 42 stills, 35 sky controls and three clips matched. |
| Root                | 53 files, 8,921,802 bytes, SHA-256 `87415f2108ec3ef018186b8a35c6d92afcd633fe66177c7634fbe08174a90775`                                                                           |
| Pages               | 53 files, 8,922,122 bytes, SHA-256 `2f953f3a457a1d6e7d8f7c0e217dd165f688a73a5575dc79afdee97058d2797b`                                                                           |

Reports are in `release-evidence/2026-12-19T03-40-52.640Z-release-b3e684d5/` and `release-evidence/2026-12-19T04-01-12.405Z-pages-07bb13d5/`. Keep individual device notes private.

### C.4.5 tester update and deferral

The [December 18 deployment](https://github.com/ChxosCode/Emberwane/actions/runs/50441069611/job/155637998370) published `117b597` as `8681112424`, superseding `8680345164`. It includes the Safari fix. Both entry URLs and all 53 files matched the [locally verified Pages inventory](#c45-local-verification). Nine hosted Chromium checks passed, including the More menu regression. The local deployment record is in `release-evidence/2026-12-19T04-03-56.686Z-hosted-pages-50441069611/`.

The [remaining checks](README.md#deferred-checks) include iPhone Safari, iPad Safari, Android Chrome, native desktop Chrome and Firefox, standard-density display, physical gestures, lock and unlock, and increased system contrast. No iPhone results have been reported. When testing resumes, confirm the deployed revision and repeat the [iPhone first pass](device-journeys.md#iphone-first-pass), including More → Current view, before recording results against that build.

## C.5 Performance

**[C.5.5 desktop qualification](qualification.md) passed locally · December 19, 2026.** The [loading study](loading.md) and [frame pacing report](pacing.md) extend the [desktop reference](performance.md). The physical device deferral stands.

Playback controls appeared after 2.25 seconds at 10 Mbps and 2.87 seconds at 4 Mbps in [B.5](gold-b.md#b5-engineering-verification), down from 4.49 and 7.21 seconds in the [initial review](review.md#performance-evidence). The [benchmark](../../tools/bench-startup.mjs) observes the Pause button on one cold visit per profile. C.5.1 adds three cold and warm pairs per profile and verifies a changed camera draw. Retain the earlier single-visit metric for continuity.

| Measure                                  | Proposed target                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| First usable sky at 10 Mbps              | Under 3 seconds                                                            |
| First usable sky at 4 Mbps               | Under 5 seconds                                                            |
| Natural observation                      | About 60 FPS on desktop and sustained 30 FPS or better on supported phones |
| Settled pause                            | No unnecessary continuous rendering                                        |
| Continuous observation                   | 30 minutes without progressive degradation                                 |
| Repeated landscape and workspace changes | Stable memory after warm-up                                                |

- [x] **C.5.1.** Record startup, interaction, rendering, GPU query, worker, memory and idle evidence for the current production build. The local [benchmark](../../tools/release/performance/run.ts) adds no shipping code. The extended run on `fed33f1` verified all 16 cases and matched the C.4.5 root inventory. The development suite passed 1,227 tests across 174 files, including 11 new measurement cases. The separate packed trajectory benchmark passed three visits per workload.
- [x] **C.5.2.** The High startup margin at 4 Mbps grew from 83 to 307 ms. Match the selected quality from the first frame. [The two Flight experiments](loading.md#experiments-left-out) did not improve readiness consistently. Retain the original scheduling and memory policy.
- [x] **C.5.3.** Reduced horizon processing and retested ordinary and accelerated playback. The [paired study](pacing.md#switching-landscapes) found no browser long tasks during the candidate landscape switches. High panorama decoding remains the longest stage.
- [x] **C.5.4 · Light pass.** [Reused the whole-flight assessment and released inactive Train storage](#c54-light-pass). A short Thermal observation passed. Longer sessions, battery use and device memory pressure remain for future review.
- [x] **C.5.5 · Desktop.** [Qualified the selected build](qualification.md) against the startup, observation, idle and resource targets. Measured landscape swaps, Thermal, erosion, seeks and graphics recovery separately. Scientific and visual references passed. The phone target remains open under C.4.5.

### C.5.2 verification

The [loading tool](loading.md#how-to-repeat-the-measurements) separates early feedback, complete guided readiness and the live inspector. The controlled run on `9576f4b` verified 48 cold and warm startup visits across the ordinary and fixed viewport profiles, 12 guided and live inspections and an uninterrupted meteor crossing with a late survey. The first guided Thermal view took a median 555 ms from selection, including a median 17 ms to feedback. Keep the previous 813 ms test as a separate measure that includes menu interaction.

- Both root and Pages development checks passed with 1,235 unit tests in 176 files. The release suite passed 422 development, 45 production and five upgrade browser cases, 23 Python tests, the scientific checks and the comparison of 42 stills, 35 controls and three clips. Packed worker and playback buffers still peaked at 137.35 MiB.
- The [packaged test](../../e2e-production/boot.spec.ts) verifies that browsing Explore starts no inspection. It holds the peak interval to check that the progress dialog protects the unprepared view. The [guided journey](../../e2e/guided.spec.ts) plays through the next second at both rates, checks steps and replay, and returns to the paused sky.
- All four local Pages checks and all 24 cross-browser cases passed. Both [verified inventories](loading.md#verification-and-local-evidence) remained intact. All browser suites reported zero direct resize errors. The physical device deferral remains in effect. No GitHub push, tag change or deployment occurred.

### C.5.3 verification

The [frame pacing study](pacing.md) records matched experiments against C.5.2, the fixed UTC comparison, the constrained viewport and reproduction commands. In the paired runs the median longest High valley callback gap fell from 58.7 to 27.8 ms. In the low-radiant Perseids, the 3600× rate improved from 26.6 to 41.8 submissions/s. Ordinary playback resumed at 59.9/s. Physical device and energy measurements remain open.

- The [verified candidate](pacing.md#verification-and-evidence) passed the root and Pages development checks with 1,246 tests in 176 files. The release suite passed 422 development, 45 production and five upgrade browser cases, 23 Python tests, the scientific and runtime checks and all visual comparisons.
- Four local Pages checks and 24 cross-browser cases on both builds passed. All browser suites reported zero direct resize errors. No push or deployment occurred. The original release deferrals remain in effect.

### C.5.4 light pass

**Two targeted changes.** Profiling the [137-track erosion study](performance.md#repeated-edits-and-landscape-changes) showed that reopening Flight recalculated visibility for the entire event. The [observer](../../src/observer/useObserver.ts) now owns that single result. It updates on demand when the flight, shower, site, conditions or terrain change. Moving the camera, changing the cursor and returning from Recovery can reuse it. An eager version made editing slower, so the final version waits until the inspector needs the reading.

The [renderer](../../src/renderer/flights.ts) releases the Train drawing buffer on the first frame without a Train sample. Panning away, temporarily empty segments and visits to Flight or Recovery with the train still active retain the buffer. This leaves the experiment and its playback intact.

Three local cycles per build used the same Apple M5, Chromium with Metal and 1280 × 800 viewport at DPR 2. The comparison used the C.5.3 release and the new production build. It sampled resources two animation frames after each interface check.

| Measurement                                      |     C.5.3 |     C.5.4 |
| ------------------------------------------------ | --------: | --------: |
| Median Recovery to Flight                        |  169.8 ms |  100.2 ms |
| Long tasks during that return                    |         3 |         0 |
| Median Train opening                             |   64.6 ms |   66.8 ms |
| Tracked textures after restoring the observation | 158.6 MiB | 127.3 MiB |
| Next High valley swap, peak tracked textures     | 243.6 MiB | 212.3 MiB |

The texture estimates cover requested WebGL storage. They exclude browser and driver overhead. The short sample gives no basis for a battery life or hardware qualification claim.

**Verification.** One minute of 1× Thermal Geminids over Chicago advanced the whole-second UTC clock by 60 seconds. Each 20-second window averaged about 60 catalog submissions per second. No coverage waits or long tasks were recorded. After settling, a five-second pause had zero draws and no clock movement. Local measurements and profiles are in `release-evidence/c54-20261219T2314/`.

The development check passed all 1,247 unit tests, lint, formatting, notices, strict typing and production build. Eight focused Chromium cases passed against the packaged app, covering observer settings, terrain, train replay, touch and study restoration. See the [C.5.5 candidate results](qualification.md) for the extended run.

### C.5.5 performance qualification

On the [reference Mac](qualification.md), all 24 startup visits met their targets. The default sky averaged 60.00 submissions/s over 30 minutes. No gaps exceeded 33.3 ms. A separate five-minute Perseids session matched that rate. Both settled pauses recorded zero draws. After warm-up, 19 returns to the same prairie checkpoint retained identical tracked textures and worker counts.

The [erosion test](qualification.md#thermal-erosion-and-graphics-recovery) recovered the same paused sky after four seeks and a graphics interruption. A 192 ms playback gap and one 3.72 s seek warrant future numerical profiling. The [verification procedure](verification.md#performance-qualification) preserves the evidence for later comparisons. The C.2 motion review and [deferred checks](README.md#deferred-checks) remain open for release review.
