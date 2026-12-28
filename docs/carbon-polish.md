# Milestone 9 · Carbon Neutral polish

The local M9 branch keeps the existing sky, science, storage formats and Carbon presentation. The product audit identified 42 findings. The working plan assigns 36 to three implementation passes and reserves six for user evidence. Integrated verification checks the results together.

| Pass | Scope                                                                | Status                                 |
| ---- | -------------------------------------------------------------------- | -------------------------------------- |
| P1   | Interaction correctness, trust and recovery · 12 findings, five High | 12 reviewed                            |
| P2   | Scientific workspaces · 14 findings, five High                       | 12 reviewed, two revisited in P5       |
| P3   | Observation, discovery and creation · 10 findings, two High          | 9 reviewed, one revisited in P5        |
| P4   | Integrated verification of the 36 changes on one revision            | Three reopened, one additional finding |
| P5   | Targeted corrective polish · AX-02, OB-12, SC01 and P4-01            | Verified locally · see retrospective   |

## P1 · Interaction correctness, trust and recovery

### Frame an opening

- **CR-01** · Choose **Scenario → Edit opening → Meteor**. The sole **Frame for opening** command uses the entered lead before first light. Changing the lead shows that it has yet to take effect and identifies the time Apply will keep. Escape on an invalid lead restores the last framed value. A rail visit preserves both. The card shortcut states its three-second lead. **Frame meteor** in file preview changes the proposed camera only.
- **CR-07** · **Preview peak** seeks the received peak without moving the camera. **Outside this frame** follows the preview direction, field of view and shape at that instant. Earlier peaks and hidden events keep separate explanations.
- **CR-08** · On compact screens the attached [Linked Strip](carbon-dialogs.md) makes room for the selected meteor and any input correction. Folding restores the thumbnails. Selection, attachment and playback survive the transition.

[Opening journeys](../e2e/scenario-composition.spec.ts) cover zero, fractional, invalid, out-of-range and unapplied leads. In the two-Geminid fixture a seven-second lead gives **08:01:34.997 UTC**. Preview direction and aspect can change the peak notice without seeking. The compact checks include 390 × 844, 844 × 390 and 568 × 320.

### Share or remove a sky

- **CR-04** · **Review** beside **Exact coordinates** leads to the proposed file's location. The summary follows an alternate site, original meteor sources and any included creative aurora anchor, even while off. Omitting inactive settings updates the copy. Download is always a separate action.
- **CR-05** · Matching names keep their distinct local identities. Compare the short sky ID and local save time in the list and removal prompt. The prefix expands for collisions. No identity is added to the shared file.
- **CR-06** · Use **Share saved sky** in Scenario or **Share** on a Library row. Back, Cancel or Escape returns to the initiating view with its selection, scroll position and focus. Successful download requests and stale revisions retain separate outcomes.

[File review](../e2e/scenario-files.spec.ts), [authored locations](../e2e/authored-files.spec.ts), [aurora anchors](../e2e/aurora-files.spec.ts) and [library actions](../e2e/scenario-library.spec.ts) use disposable skies. See [sharing and privacy](scenario-composition.md#share-a-copy) for what travels with the file.

### Navigate and recover

- **AX-01** · [Current view](carbon-utilities.md) stays independent. The reading excludes fully covered controls from focus while exposed controls remain available. Exercise Tab and Shift+Tab, rotate, switch to Camera and close the reading without changing a paused cursor or losing a draft.
- **AX-03** · The observation settings button includes the visible sky name. Place and date supply the description. The Highlights search action uses its visible wording.
- **AX-05** · The HUD owns the named workspace region. The editor's sequence heading follows the dialog title at the next level.
- **OB-10** · The navigation rail measures its labels. When they no longer fit, the same named buttons use icons. The held clock and Live sky can wrap beside the panel. Labels return when space allows.
- **CP01** · [Restore last experiment](guides/observation.md) is in **Sky → Meteors → Meteor activity**. Current view includes a step to enable flights when both layers are off. The dated title opens settings.
- **CP02** · The [Flight comparison](guides/flight.md) uses the times under **Jump to peak**. At **0.929 s**, selecting Thermal by name keeps the cursor still. Its **1.178 s** time advances to the Thermal peak.

[Reading focus](../e2e/reading-focus.spec.ts), [wayfinding](../e2e/carbon-wayfinding.spec.ts), [guide journeys](../e2e/help.spec.ts) and [packaged accessibility checks](../e2e-production/accessibility.spec.ts) cover these routes. Browser viewport emulation and automated accessibility checks leave physical devices, voice control and screen reader listening unverified.

### Verification · December 27, 2026

- The standalone engineering run passed lint, formatting, 2,078 unit cases, licensing, strict type checking and the production build. Three calculation suites had timed out during concurrent browser rendering. The standalone run used the original limits.
- A 352-case Chromium regression run covered the changed navigation selectors. A focused 115-case run covered the integrated interactions after layout corrections. The selections overlap. Nine packaged guide and navigation checks include the final recovery routes with flights on and off.
- All 57 packaged Chromium cases passed on the local root build using Metal. The browser report recorded zero resize errors. Across 42 accessibility scans, the scanner reported zero violations. All 16 contrast checks requiring separate measurements passed. All six local Chromium journeys under `/Emberwane/` passed.
- The rail check sampled 99 browser, size and text combinations in Chromium, WebKit and Firefox, including a Firefox minimum font of 20 px. Separate Chromium and WebKit checks covered opening, sharing and keyboard traversal. See the combined P4 review below for the additional conditions tested.

## P2 · Scientific workspaces

**K · On Demand** is the temporary graph view. [Flight](guides/flight.md), [Train](guides/train.md) and [Recovery](guides/recovery.md) use the same controls for entering, pinning and returning. Their individual scientific editors and time semantics remain distinct.

### Try it

1. Choose **Explore → Inspect a Geminid → Experiment → 316**. The cursor stays at 08:01:27.711 UTC. The trial emits **3,887 W** at that instant and peaks at **4,162 W** at +1.240 s. Received light is −0.67 mag at the cursor and reaches −0.77 mag at +1.246 s.
2. Choose **Visit graph** beside the curve. Open **Mass**, type **0.001** and hide the adjustment. The graph still describes the applied mass. Choose **Editor**, switch to Models and return to Experiment. Correct the unfinished field with **Restore value**.
3. Select **Pin to playback**, fold the editor and visit the graph again. Move the cursor. **Folded view** should return with the changed time, accessible reopening control and pinned strip.
4. Try **Tools → Train**. Leave Wind closed. Use **Back to flight → Tools → Observer recovery** and expand Observer. Revisit all three. Each remembers its own choice. A different meteor starts its own inspection and a reload clears the three choices.

### Layout and interaction contracts

- **SC02, AX-02** · [Graph visits](../src/observer/graphVisit.ts) keep the existing plot, clock and editor mounted. The layout remembers the origin, including scroll and folded state. Only an explicit pin moves a strip beside playback. Removing it restores the earlier placement. Detach or Attach replaces an incompatible pin. The graph can stay explicitly hidden. Very small viewports can scroll or temporarily yield space to a correction without changing a preference.
- **SC01, AX-04** · Study headers prioritize the study and Back to flight. Less frequent commands move to More on narrower screens. Tab to **Skip to flight tools** and press Enter while the editor is available. More places the utilities after Close. Native input handling and single-key shortcut opt-out still apply.
- **SC03, SC05, SC06** · The two direct study commands keep the existing Thermal requirements. Use After flight for details. Center gaze and Target marker are distinct from the editor tabs. Response identifies the selected mode before its settings. Copy names both slots. The observer reset names one slot. Train time zero means flight end. Back uses the current cursor within the Flight interval and otherwise restores the prior Flight cursor.

### Experiments and saving

- **SC07, CP04** · The [draft registry](../src/observer/workspaceDrafts.ts) owns one investigation draft per Physical or Breakup field. The [same mass control](../src/components/FlightMass.vue) serves both views. Layout gestures do not submit raw text. Compatible drafts can return through private Resume. A reset, incompatible edit, new investigation or departure can end a draft. The one-step meteor restore retains calculated inputs separately.
- **CR-03, SC04, SC08** · [Experiment results](../src/components/ExperimentImpact.vue) name the Thermal or applied baseline, the cursor, the emitted peak and whole-flight received peak. The eligible action beside the peak opens the existing meteor review. Private autosave can retain a trial. Applying changes the working sky. An explicit save updates the library. A new draft or unfinished calculation cannot become a confirmed meteor.
- **SC09, CP03** · Material links to **Composition · Element mixture** without changing the graph, color or model. Help starts from the hidden Watch graph and describes the controls by visible label and icon. **G** controls visibility, **K** folds the editor and **P** seeks the emission peak. Escape handles an open menu, Zoom or an active field correction first, then the adjustment and the graph visit.

### Verification

[Graph visits](../e2e/graph-visit.spec.ts), [draft and worker checks](../e2e/trial-drafts.spec.ts), [study controls](../e2e/study-actions.spec.ts) and [keyboard and save journeys](../e2e/flight-tools.spec.ts) use the running application. The small-screen coverage includes 568 × 320 and 320 × 440, enlarged text, keyboard panning, rotation, folded and detached views. These are emulated viewports. At 320 × 256 an open adjustment can temporarily replace the curve. Closing the adjustment restores the time axis. No new scenario or private checkpoint fields, persistence formats, scientific models or dependencies were introduced.

Local checks on December 27, 2026 passed 2,082 unit cases, the production build, licensing, lint and strict type checking. The broad Chromium run found one high-zoom correction failure in 289 cases. Its regression passed after the fix. Subsequent overlapping selections passed all 91 focused journeys, 19 graph, draft and reflow checks, 57 packaged Chromium cases and 24 packaged WebKit cases. The worker-count fixture ran separately on the development server. Opening, pinning and returning without committing a field did not start another trial calculation.

## P3 · Observation, discovery and creation

### Choose a shower and a start

- **OB-02** · In **Find**, type “Perseids”. **Watch Perseids** offers an August visit in Chicago. **Visit example** begins it. **Set up Perseids here** opens the existing draft without restarting. A named object or radiant still precedes controls in catalog results. “Speed” distinguishes playback from cloud motion. “Seed” separates generated meteors, observer reports, aurora and weather. A featured replay is offered only while that event is available.
- **OB-01 and OB-12** · On the December sky, stage Perseids. **Use peak date** shows the calculated UTC date for the selected year and keeps the site and time of day. **Use Chicago preset** replaces all three. The start remains explicit. A deliberately inactive date is valid. The title follows the simulated stream through playback and rewind, independently of the count in a local minute. Authored events retain their schedules. **Markers only** and **Meteors off** report layer choices.
- **OB-08** · The Back arrow names the parent stored in the current panel’s history. **Back to results** restores the query, selected row and scroll position. **Return to previous view** uses the camera’s separate history. A pointer action records its actual launcher even when the browser leaves keyboard focus elsewhere.

### Create a first meteor

- **CR-02** · Open **Scenario → Meteors** or **Sky → View all**. The empty list uses an eligible featured or local crossing. A quiet minute offers **Meteor activity → Find a meteor**. When the current sky cannot support a trial, the explanation and temporary example stay together. A warning protects parked drafts. Practice changes apply to the example only.
- The [first meteor route](../src/observer/firstMeteor.ts) reads the existing minute and checks model and material support. Browsing does not start a search or calculate an experimental flight. The [authoring journey](../e2e/first-meteor.spec.ts) applies and saves a 316 mg meteor, then verifies that Resume recovers a private 710 mg edit without changing the saved version.

### Adjust the environment

- **OB-03** · In Chicago, enable Aurora at Kp 3. If the oval is out of sight, **Place here · Creative** appears beside the explanation and simulated Kp remains adjustable. Geographic placement changes only on request. Terrain, cloud, daylight and emission limits retain their own explanations.
- **OB-05** · The live editors share a switch, a preset row and timing feedback. Back keeps live edits. **Undo weather edit** reverses the last weather or placement change. **Restore preset** restores aurora parameters while keeping the placement mode, anchor and bearing.
- **OB-06 and OB-07** · **Sky → Observation** separates the landscape name from the brightness and clarity summary. **Sky conditions** has jumps for Visibility, Observer and Appearance. Find can focus the actual field or a disabled layer’s switch without applying a change. Observation settings stages choices until the explicit start action.

### Guidance and checks

**CP05** · Help, shortcuts and the four standalone [visitor guides](../README.md#help-and-visitor-guides) use the visible terms. **Default** restores summary readings only. **Reset observer A** or **Reset observer B** applies to one observer. **Reset study** restores the comparison. The [discovery and guidance journeys](../e2e/discovery-intent.spec.ts) exercise these actions from desktop and phone layouts.

The [season checks](../e2e/season-guidance.spec.ts) cross an actual stream boundary and rewind. The [environment checks](../e2e/atmosphere-controls.spec.ts) cover separate undo and restore effects, hidden-layer focus and staged changes. P3 adds no new simulation model, saved field, dependency or hosted behavior. P4 reviews all 36 implementation findings together.

Local verification on December 27, 2026 passed 2,105 unit cases, lint, strict type checking, formatting, the license audit and the production build. The 303 broader Chromium checks and 43 focused checks overlap. The packaged application passed 57 Chromium and 26 WebKit cases. All 42 packaged accessibility scans reported zero violations. The 16 contrast checks that needed separate measurements passed.

The package verifier requires the shared layer script and stylesheet for P3. Earlier weather builds retain their separate dice icon module. Tests cover both inventories. The local root and `/Emberwane/` builds passed file and standalone guide checks. Browser sizes emulate devices. Physical phones and native screen reader listening remain untested.

## P4 · Integrated verification and review

**December 27, 2026 · Baseline for P5.** The application under review is `91853694be84d9593bbf4b9411dd7c3c11975971` on the local M9 branch. The pre-polish comparison uses `2d87448`. P4 changes verification and documentation only. The reference root build contains 80 files, totaling 9,599,788 bytes. Its SHA-256 inventory digest is `bd80e4620565e2788e8700ebafe66a4ce3f2912cda341d64af054e0cf3fc135c`.

The 23 scripted audit journeys ran through 15 packaged browser cases, including a first authored meteor from the current sky, a seven-second opening, same-name copies, file review, import in a second profile, private recovery and a missing catalog. All completed. The local review packet links each journey and all 36 implementation findings to named tests and original and current visuals. Reopened findings override a passing test of a narrower condition. Reviewed means a local technical review. Product approval remains open.

### Review first

| Finding                                            | Reproduction and result                                                                                                                                                                                                                                                                         | What to verify next                                                                                                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AX-02 · High                                       | At 568 × 320 with a 20 px Firefox minimum, visit the graph in a 316 mg trial. Enter 0.001 in Mass and press Tab. Restore value has keyboard focus but the footer covers all 87 px. Centering reveals 51 px. Enter restores 316 mg.                                                              | Keep the entire focused correction visible. Give it space from the graph when necessary and retain the time and return action. Check forward and reverse navigation.           |
| OB-12 · New constraint on the original Low finding | At 568 × 320 with the same minimum, choose Find → Perseids → Set up Perseids here. Only 10 of 34 px of Latitude and Longitude are visible, even after scrolling. The original 390 px preview and narrow navigation rail still work.                                                             | Give the form room for the active label, value and error together. Compact the surrounding summary before shrinking the field area. Treat this as a usability blocker.         |
| SC01 · High                                        | At 844 × 390 with 47 px side insets and standard text, Train gets 13 of 35 px and Recovery gets 16 of 64 px. At 1280 × 720 and a 20 px minimum, the Train title disappears. Back to flight remains available.                                                                                   | Keep the study name and return action ahead of secondary actions as the usable width changes. Include insets, font minimum and text spacing in the check.                      |
| P4-01 · Additional Medium finding                  | With Primary reading open, rotate from portrait to 844 × 390, then apply the 47 px side insets. The picker stays at x = 12 in Flight, Train and Recovery. Swapping cutout sides at a fixed width can leave 47 px inside the reserved area. Center taps still select a reading and return focus. | Recheck placement when only an inset or anchor position changes. Cover both event orders, choice, scroll, focus and time. Keep the [rotation check](../e2e/safe-area.spec.ts). |

In the [Firefox focus journey](../e2e/reading-focus.spec.ts), after typing an invalid Mass, folding Experiment and opening Current view, forward Tab can return from the browser at playback and skip the header. The stock loop failed twice. All 78 stops sampled in a separate traversal from the actual reading were visible. Shift+Tab reached the header, Escape restored More and both the cursor and draft survived. The original AX-01 hidden-control issue did not recur. Verify browser re-entry on a physical keyboard before changing focus behavior.

### Evidence and limits

The screen review covered 14 viewport sizes from 320 × 440 through 1920 × 1080, including short landscape and the 760, 768 and 780 px transitions. Its 373 main cases include 102 stress views. Additional probes cover text minimums, zoom, focus, safe areas and the settled fireball. All 857 sampled standard-text control centers were exposed in the main matrix. The 142 standard scientific views each had one timeline. The [draft and worker check](../e2e/trial-drafts.spec.ts) confirmed a single calculation for a committed trial. These counts overlap other checks.

At 200% Firefox site zoom the page reflowed and keyboard Pause worked. A pointer check hit the canvas and remains unresolved. The smallest Linked Strip controls measured 23 × 31 px. A 320 × 440 text override clipped part of Activity. In Share and Recovery, keyboard focus could expose the clipped controls. The 20 px browser minimum and page style overrides were tested separately from zoom. No physical phone, mobile keyboard, voice control or screen reader session was run.

The [private checkpoint](scenario-storage.md) restored an invalid seed once storage had committed it. Two immediate reload attempts missed the pending edit. The final write at page hide is best effort. The saved version remained available.

### Verification record

| Check                         | Local result                                                                                                                                                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering                   | 2,105 Vitest cases across 311 files, lint, formatting, licensing, strict type checking and root build passed.                                                                                                                |
| Development                   | Initial Chromium run on `9185369` passed 666 of 678. The unfiltered rerun on `ec66667` passed 676 of 678. Both runs used three workers with no skips or retries. P4-01 failed in both.                                       |
| Packaged root                 | 57 of 57 passed. The dedicated accessibility command passed 50 development and eight packaged cases. The packaged suite included 42 scans with zero reported violations and 16 passing contrast measurements.                |
| Assets and local project path | Both landscapes, survey, shaders and four downloadable guides passed. The separate `/Emberwane/` build passed engineering and all six mounted browser cases. Restoring the root build reproduced all 80 files byte for byte. |
| Focused engines               | Chromium 31 of 31, WebKit 31 of 31, Firefox 30 of 31. The Firefox focus caveat above remains. These selections are separate from formal browser qualification.                                                               |

The 165 distinct browser cases linked to the original findings and audit journeys passed on the combined application. Selections overlap. The initial unfiltered run found ten outdated expectations. The verification-only change `ec66667` checks the animated [Help frame](../e2e/grip-motion.spec.ts), the [Landscape row](../e2e/landscape-replay.spec.ts) in Observation, and the [browser storage and private study explanation](../e2e/scenario-library.spec.ts). No product logic, timers or test limits changed. The 30-second compact sweep timed out under load and took 12.2 seconds alone. The picker also passed on isolated repeat, but changing the order of the resize and inset updates reproduced the defect. Neither full run reported a resize loop.

The second run passed all ten revised cases but caught a test race on [return from a study](../e2e/flight-tools.spec.ts). At 375 × 667, the loading dialog and the workspace behind it briefly supplied two DOM matches for Back to flight. A deliberate delay confirmed that only the modal action was exposed to accessibility APIs, focus and hit testing. The corrected test waits for playback in the chosen study and a single exit. It passed three concurrent focused runs. There was no third full run. The development gate remains open.

Four alternating pairs on an Apple M5 in headless Chromium compared startup and a combined Mountain Valley sky with aurora, sparse clouds and three authored meteors. Median survey readiness was about 875 ms in both builds. After file review, opening the combined sky took 311 ms before and 308 ms after polish. Aurora editing opened 1.75 ms later in the median pair. Initial response bodies grew by 25.2 KiB. These local checks measure short browser operations and submission times. Physical display latency and sustained mobile performance remain unmeasured.

## P5 · Targeted corrective polish

P5 starts at `9272490` and addresses only the four layout problems recorded above. It preserves the simulation, stored data, trial values and playback rules.

- **AX-02 · Flight.** In a graph visit, the Mass correction scrolls independently of the return bar. When the adjustment is open, the field shows its range and applied value once. The collapsed control still identifies an invalid draft. [Keyboard checks](../e2e/graph-visit.spec.ts) cover Tab in both directions, restoring 316 mg and returning to the editor at the same instant.
- **OB-12 · Observation.** The form measures the space available for a label, input and inline correction. When space runs short it can scroll the surrounding controls with the fields, keeping the restart action and preview pinned where they fit. [The site correction journey](../e2e/observation-field-fit.spec.ts) rotates with a draft, restores the latitude and checks that focus returns to the input.
- **SC01 · Train and Recovery.** Header layout responds to the space left by the editor and display cutouts. Secondary controls move into **More** when the full toolbar would crowd the study name. On very narrow screens the name and **Back to flight** can share a column. [Header checks](../e2e/study-actions.spec.ts) cover both studies.
- **P4-01 · Measurement picker.** While a picker is open, two invisible corner measurements let its existing resize observer detect changes in each screen inset. This also works when the cutout changes sides without a viewport resize. [The safe-area cases](../e2e/safe-area.spec.ts) exercise both event orders, focus on a scrolled choice and selection in all three scientific workspaces.

### Focused verification · December 27, 2026

- The engineering check passed lint, formatting, 2,105 unit cases, dependency notices, strict type checking and the root build. All 89 focused Chromium cases passed without retries, skips or resize-loop reports. Five automated accessibility scans in those journeys reported zero violations.
- The packaged comparison repeated the P4 checks on localhost. At 568 × 320 with a 20 px Firefox minimum, both coordinate fields exposed 34 of 34 px and Flight’s focused Restore value exposed 62 of 62 px. At 1280 × 720 both study names fit. At 844 × 390 with 47 px side insets, the rotated picker aligned at x = 47 px. All 24 picker positions across the three workspaces were within the safe area.
- Supplemental Chromium, Firefox and WebKit checks exercised enlarged text, wider spacing, keyboard focus and simulated viewport changes. At 320 × 256, Mass and Restore value can take turns in the scroll area. The tightest study headers can hide secondary hints to retain the name and the return action.

These are focused browser results. P4’s two unfiltered runs remain on record. Physical phones, native mobile keyboards, screen reader listening, Firefox’s forward Tab re-entry and pointer behavior at 200% Firefox zoom remain outside this pass. The [Milestone 9 retrospective](milestone-9-retrospective.md) covers the completed pass. Release-readiness review and deployment remain separate decisions.

## Remaining evidence

Revisit OB-04 (featured replay), OB-09 (parallel panels), OB-11 (desktop More), CR-09 (Resume summary), OB-13 (return from hidden controls) and OB-14 (loading feedback) only if observation of real use or measured delays justify a change. The newcomer study, physical device testing, longer cloud qualification and Gold D remain deferred. Publishing and merging into main require separate approval.
