# Milestone 9 · Carbon Neutral polish

The local M9 branch keeps the existing sky, science, storage formats and Carbon presentation. The product audit identified 42 findings. The working plan assigns 36 to three implementation passes and reserves six for user evidence. Integrated verification checks the results together.

| Pass | Scope                                                                | Status                                                                                   |
| ---- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| P1   | Interaction correctness, trust and recovery · 12 findings, five High | Verified locally, pending review                                                         |
| P2   | Scientific workspaces · 14 findings, five High                       | Planned. On Demand with a separate adjustment preference for Flight, Train and Recovery. |
| P3   | Observation, discovery and creation · 10 findings, two High          | Planned                                                                                  |
| P4   | Integrated verification of the 36 changes on one revision            | Pending P2 and P3                                                                        |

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

## Remaining evidence

Revisit OB-04 (featured replay), OB-09 (parallel panels), OB-11 (desktop More), CR-09 (Resume summary), OB-13 (return from hidden controls) and OB-14 (loading feedback) only if observation of real use or measured delays justify a change. The newcomer study, physical device testing, longer cloud qualification and Gold D remain deferred. P1 does not authorize publishing or merging into main.
