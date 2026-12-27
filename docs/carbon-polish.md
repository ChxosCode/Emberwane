# Milestone 9 · Carbon Neutral polish

The local M9 branch keeps the existing sky, science, storage formats and Carbon presentation. The product audit identified 42 findings. The working plan assigns 36 to three implementation passes and reserves six for user evidence. Integrated verification checks the results together.

| Pass | Scope                                                                | Status                           |
| ---- | -------------------------------------------------------------------- | -------------------------------- |
| P1   | Interaction correctness, trust and recovery · 12 findings, five High | Verified locally, pending review |
| P2   | Scientific workspaces · 14 findings, five High                       | Verified locally, pending review |
| P3   | Observation, discovery and creation · 10 findings, two High          | Planned                          |
| P4   | Integrated verification of the 36 changes on one revision            | Pending P3                       |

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
- The rail check sampled 99 browser, size and text combinations in Chromium, WebKit and Firefox, including a Firefox minimum font of 20 px. Separate Chromium and WebKit checks covered opening, sharing and keyboard traversal. These checks leave the combined P4 qualification pending.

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

[Graph visits](../e2e/graph-visit.spec.ts), [draft and worker checks](../e2e/trial-drafts.spec.ts), [study controls](../e2e/study-actions.spec.ts) and [keyboard and save journeys](../e2e/flight-tools.spec.ts) use the running application. The small-screen coverage includes 568 × 320 and 320 × 440, enlarged text, keyboard panning, rotation, folded and detached views. These are emulated viewports. At 320 × 256 an open adjustment can temporarily replace the curve. Closing the adjustment restores the time axis. P4 remains the combined qualification pass. No new scenario or private checkpoint fields, persistence formats, scientific models or dependencies were introduced.

Local checks on December 27, 2026 passed 2,082 unit cases, the production build, licensing, lint and strict type checking. The broad Chromium run found one high-zoom correction failure in 289 cases. Its regression passed after the fix. Subsequent overlapping selections passed all 91 focused journeys, 19 graph, draft and reflow checks, 57 packaged Chromium cases and 24 packaged WebKit cases. The worker-count fixture ran separately on the development server. Opening, pinning and returning without committing a field did not start another trial calculation.

## Remaining evidence

Revisit OB-04 (featured replay), OB-09 (parallel panels), OB-11 (desktop More), CR-09 (Resume summary), OB-13 (return from hidden controls) and OB-14 (loading feedback) only if observation of real use or measured delays justify a change. The newcomer study, physical device testing, longer cloud qualification and Gold D remain deferred. Publishing and merging into main require separate approval.
