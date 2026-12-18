# Gold C.1.1 — Visual assessment and direction

[Gold C checklist](gold-c.md) · [Progress tracker](README.md)

**Assessment · December 18, 2026.** Keep the opening sky clear. The largest gains are in compact Flight and Experiment, where the screen can hide the measurement someone wants or obscure the distinction between two correct times. This report describes the original interface and static studies at `f711dd9`. All six proposals were subsequently approved for [C.1.2](gold-c.md#c12-acceptance-cases).

## Review the evidence

Open `release-evidence/2026-12-18-c11-review/index.html` locally. The gallery contains 24 matched views, 24 additional checks and six proposals. Select either side of a comparison to enlarge it and switch between the original and proposal at the same scale. **Workspaces** follows the eight steps below. **Checks** covers unusual sizes and states. **Findings** links each recommendation to its images.

The gallery is a single offline file. The images, editable source and geometry records stay in the ignored review folder. The frame identifiers below allow the review to be repeated from the project without those local files.

## Direction

Preserve the [existing design system](../design-system.md), edge controls, dark panels, scientific colors, chart line patterns and restrained keyboard cue. Keep the marker and trajectory readable before adding emphasis to secondary controls. On phones, first recover room from repeated headings and explanatory text. Keep the time, playback, stepping and immediate return route visible.

**Protect the meaning of measurements.** The overlay and model cards can both show 4,522 W in Flight. Switch the graph to remaining mass and the Empirical card reads **Unavailable**, while the overlay still reports emitted power. Keep a value accessible for the same body, unit and instant across graph modes. Detection describes the entire event. In the north-facing Thermal comparison, the best path reads 100.00% and the reference field reads 1.81% Missed. Preserve those pairings.

## Reproduce the eight views

Use the [production journeys](../../e2e-production/journeys.spec.ts) as entry points. Start each independent observation over Open Prairie, pause and rewind to the start. Keep the original framing. For each row capture desktop at 1280 × 800 and emulated touch at 390 × 844 and 844 × 390. For example, `04-portrait` is the fourth row at 390 × 844. Open compact actions through **Tools** or **More** as needed. Wait for the fonts, star survey, landscape and selected result.

| ID  | Screen and route                                                                   | What to preserve                                                                    | What needs attention                                                                                         |
| --- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 01  | Observation · Geminids at 08:01:20 UTC after rewind                                | Open center, perimeter controls and clear Play button.                              | The phone date handle drops the Sky map name. Test recognition in B.5.6.                                     |
| 02  | Explore · open at the top of the list                                              | All three primary destinations are visible. All 14 choices fit on desktop.          | The last landscape heading sits alone at the scroll edge.                                                    |
| 03  | Observation settings · telescope, unchanged defaults                               | The preview retains start time, playback and restart.                               | In landscape the editable date and time fall behind the scroll boundary.                                     |
| 04  | Flight · Inspect a Perseid, Empirical, 08:18:22.000 UTC                            | Curve color, model identity and peak agree.                                         | The facts overlap the portrait path. At 568 × 320 received magnitude disappears.                             |
| 05  | Experiment · Inspect a Geminid, Thermal, 08:01:27.711 UTC, Physical                | The 110.7338 mg input keeps its precision. The head remains visible.                | The first landscape view fits only a single complete field and slider. Check sticky edges during correction. |
| 06  | Train · Follow a persistent train, Wind, Shear, +1:00                              | The train remains visible, with source and received light distinguished on desktop. | Context and help consume much of the phone editor before the first pair of fields.                           |
| 07  | Recovery · Inspect a Geminid, After flight, Study recovery, +5 s, Observer B, Gaze | The target, reticle and time remain visible.                                        | Observer, response and tool look alike. The lower gaze buttons meet the sheet edge.                          |
| 08  | Help · from the paused opening, Using this view                                    | Task guidance, playback state and download come first.                              | Landscape shows 241 of 544 px of body content. Preserve scrolling and check enlarged tab text.               |

## Ranked recommendations

Priority reflects the impact on the captured task. Effort is a relative estimate for C.1.2. The first six items have mockups. The final four cover shared components or conditions that warrant verification before changing a style.

### 1. Keep received brightness visible · High priority · Small effort

**Flight · 04-short, 20-short, 16-desktop.** At 568 × 320 the user sees 100% Seen beside a power graph and no site brightness. Selecting Received magnitude and opening Chart readings reveals −1.24 mag, but the panel covers the meteor. The [short layout](../../src/components/FlightInspector.vue) hides the measurement list as a group.

The proposal keeps one signed **Received mag** row above the reference result. It costs 17 px in this example. Retain warnings and the detail route for states that cannot fit. Verify long model names, blocked light, no light and the north-field comparison without crowding the marker.

### 2. Show the complete correction and name both times · High priority · Medium effort

**Experiment · 17-narrow, 17-portrait, 17-short, 21-narrow.** Apply 316 mg, enter −1 mg and press Tab. At 320 × 568 the input starts near y = 321 under a handle ending at y = 326. The marker reads 1.240 s while the transport shows +1.178 s. The first marks the new emission peak and the second preserves the selected instant.

Bring the [whole correction](../../src/components/ValidatedNumber.vue) between the sticky edges. Label Peak and Cursor and group the long range limit. The proposed 8 px clearance leaves room for the full field and Restore value. The wider marker needs a collision check at the edge. Confirm that restoring the value returns focus to 316 mg without a time jump, including rotation with the keyboard open.

### 3. Protect the portrait path · Medium priority · Medium effort

**Flight · 04-portrait, 04-narrow, 04-tablet, 15-portrait.** The incoming trajectory passes behind a 146 × 195 px column at 390 × 844. A 362 × 100 px strip fits between this particular track and the camera row. It groups the four cursor measurements above the whole-flight result.

The strip occupies more width. Test long vertical paths, camera movement, longer values and selected fragments. Retain a narrow arrangement when space is insufficient. Avoid moving the panel as a streak crosses the screen. Switch graph quantities and verify all readings remain available.

### 4. Use the width of landscape settings · Medium priority · Medium effort

**Observation settings · 03-landscape, 03-short, 13-short.** At 844 × 390 the form shows 261 of 1,043 px, with about 13 of the 44 px date and time fields exposed. The pinned start summary cannot edit those values.

Place the shower and shortcuts beside [location and time](../../src/components/ObservationDialog.vue) in one scrolling region. Keep the pinned action, warning, Details and start information. The wider dialog covers more sky but fits all five inputs at first open. Keep a single column when space is tight. Recheck keyboard order, advanced sections, saved work and invalid latitude.

### 5. Expose the first wind pair · Medium priority · Small effort

**Train · 06-landscape, 06-portrait.** In the landscape [Train settings](../../src/components/TrainInspector.vue) rail the 95 km row starts at y = 384 inside a panel ending near y = 389. The visible column labels have almost no values beneath them.

Merge model and shower with the panel heading and shorten the explanatory text. Keep the synthetic wind, source versus received light and temporary edit warnings. The proposal exposes both 40 px fields with their signed values. Check longer experiment titles and partial flight warnings before adopting it.

### 6. Distinguish the observer, response and tool · Medium priority · Medium effort

**Recovery · 07-portrait, 07-landscape.** Repeated headings and three similar selected states obscure which choice changes the observer. At 390 × 844 the second gaze action row extends about 10 px below the sheet edge.

Pair A/B with the title, name the response group and mark the active tool with an underline. The mockup clears the bottom edge by 39 px. Keep the [header controls](../../src/components/RecoveryControls.vue) separate from the drag target. Test folding, focus, slot changes and both gaze actions with the same star and cursor.

### 7. Protect space around compact targets · Medium priority · Medium effort

**Shared controls · 04-portrait, 04-landscape, 04-seam, 12-desktop.** The five camera buttons measure 30 × 34 px with 1 px gaps in portrait and 26 × 24 px with 2 px gaps in landscape. At 761 × 601 the reference result box ends only 0.7 px above the camera row. Actual touch accuracy still needs testing.

Use spare horizontal space to enlarge targets and separate groups before reducing the chart. The portrait mockup tests 39 × 40 px. Check adjacent taps, the subtle focus cue on Play, forced colors and 200% zoom around the 760 px and 600 px layout boundaries.

### 8. Keep scrolling cues inside their surfaces · Medium priority · Small effort

**Shared panels · 02-landscape, 05-landscape, 08-landscape, 10-valley.** A partial heading, clipped field or isolated label gives a weak indication of what follows. In daylight a dark strip appears below the rounded Sky map. Observer seed is visible and its field can be reached by scrolling.

Check the panel clipping and use a subtle inside edge only while more content remains. Avoid covering text or adding a permanent treatment to short panels. Verify that scrolling to the last control clears the cue and moving focus reveals the field and label together.

### 9. Test exposed camera readings over terrain · Low priority · Small effort

**Observation and Flight · 09-night, 10-valley, 11-flash.** At the 1 kg peak the bare camera bearing crosses a ridge. It remains legible in this frame. Pan the same scene and check contrast before considering the existing daylight backing for those readings. A permanent surface would add visual weight.

Preserve the separate display conventions for 11.44 MW in the standalone reading and 1.144e7 W in the model comparison. Neither value needs a precision change.

### 10. Improve scanning within long lists · Low priority · Small effort

**Explore and Help · 02-desktop, 02-portrait, 08-portrait.** Group headings and destination names have similar emphasis. Adjust separation between groups and keep the first three choices visible. More padding can push useful actions below the fold. Recheck a 320 px window and enlarged Help tabs. Retain the current action order and concise descriptions.

## Decision for C.1.2

1. Review the brightness row and correction group first. Their verification cases have exact readings and positions.
2. Evaluate the Flight strip separately from the short-screen fix. Test alternate path angles and long values before adopting a default. Compare the widened settings dialog and compact study headers against the same scenes.
3. Apply shared styling only where the evidence supports it. Keep isolated exceptions local. Recheck C.1.1 states, scientific comparisons and existing [design system tests](../../e2e/design-system.spec.ts) after approved changes.

## Evidence and limits

The local production build on `f711dd9` matched all 52 files of the [verified B.5 distribution](gold-b.md#b5-engineering-verification) on `970ce42`. Chromium 160.0.8195.19 ran with reduced motion at one pixel per CSS pixel. The 24 primary views use the visible interface. The separate [sky references](../visual-baselines.md) hide controls and remain unchanged.

The 24 supplemental views include 320 × 568, 568 × 320, 761 × 601 and 768 × 1024. Pause at the first draw and sample the opening crossing at +7.462 s for frames 18 and 19. For 09 use Moonlit Geminids at +7.991 s. For 10 restart the December sky at 15:00 UTC in Mountain Valley, open Sky conditions and center the Sun. For 11 use Explore a fireball at 08:01:28.297 UTC. Both openings leave their crossing clear. Other checks cover invalid latitude, model and graph selection, More, focus, correction and restoration.

Local metadata in `qa/manifest.json` records the route, viewport, file digest and evidence type. `source/variants.mjs` describes the mockups in isolated browser sessions. The gallery reproduced all 54 PNGs byte for byte offline. Its 33 main routes passed width and paired-size checks across five viewport sizes. The accepted application captures had no page errors or failed HTTP responses. Chromium logged GPU readback warnings during screenshots.

Static comparisons cannot establish motion quality, accessibility conformance, physical touch accuracy, thermal behavior or newcomer comprehension. Carry those checks to C.2–C.5 and the deferred [B.5.6 study](newcomer-study.md). No C.1.2 changes or deployment are approved by this report.
