# Carbon II.C · Scientific workspaces

**M · Summary First** extends [D2 Flight](carbon-flight.md) to the scientific editors, Train and Recovery. It runs on the Milestone 9 branch. Start with **Explore → Follow a persistent train** to see the controls in a paused study.

## What stays in view

| Workspace                      | Lead reading   | Alongside it                 | Other choices                                             |
| ------------------------------ | -------------- | ---------------------------- | --------------------------------------------------------- |
| [Flight](guides/flight.md)     | Emitted power  | Received magnitude, altitude | Air-relative speed, relative sodium emission, added light |
| [Train](guides/train.md)       | Received light | Source light, mean drift     | Length, width σ, deposited mass                           |
| [Recovery](guides/recovery.md) | Star margin    | Sensitivity loss             | Exposure, first return                                    |

Flight opens in Watch with the graph hidden. Open an editor to see the summary. Flight and Train stack the supporting pair beside the lead reading. Recovery puts two readings side by side with the observer selector, target and threshold status above them.

- Select any reading to change that position. Choosing one already displayed exchanges positions. **Make primary** exchanges a supporting reading with the lead. **Restore default strip** affects only the current summary.
- A position keeps its meaning as the cursor or model changes. An em dash marks unavailable data. A zero drift and an unlocatable train have different meanings. Thermal-only readings never switch calculation models on your behalf.
- **K** folds or reopens the editor. The summary stays interactive and preserves drafts. **G** hides or shows the graph independently. Choose **Visit graph** for a temporary full chart and optional Mass, Wind or Observer adjustment. **Editor** or **Folded view** returns you to the starting layout. **Pin to playback** moves the strip to the clock when space allows. Desktop retains independent timeline sizing and detachment.
- Use the arrow keys or Home and End in the measurement picker. Escape cancels and returns focus. With shortcuts disabled, use the on-screen controls. Compact screens use a bottom sheet or landscape side panel. A keyboard or an invalid field can temporarily take priority over a reading or chart.
- Each workspace remembers its own arrangement for the inspected meteor. Switching between studies preserves the parked Flight. **Back to flight** parks the study. Resume Train returns paused at its saved offset with the camera, speed, path and loop choices intact. Recovery retains its observer comparison and cursor relative to flight end.

## Review the live workflows

1. **Explore → Inspect a Geminid → Experiment**. Try 316 mg and move to **Emission peak**. Look for 4,162 W. Open **Tools → Emission → Composition**. Compare the mixture preview with the active color mode. Select **Na · relative** in the summary and verify the graph stays put. **Plot line emission** is a separate action. Emission, Appearance and Illumination share a shortcut row.
2. **Explore → Follow a persistent train**. Make mean drift primary, try **Still** and **Shear** at the same instant and compare the path. Detach the graph and fold the editor. Return to Flight and resume Train through **Tools → Train**.
3. **Explore → Explore a fireball → Tools → Observer recovery**. Jump to **+5s** and compare HIP 760 with HIP 104756 in Target. Check the sign of the margin and the status. Switch observers with the editor folded. The initial graph follows star margin. Existing studies keep their selected quantity.

## Engineering boundaries

The design study switched between two prerecorded skies for its Clear and Scattered comparison. The live Train uses the observation’s weather. Light and Data show the applied cloud setting. Change the sky in **Sky → Atmosphere → Edit clouds** before inspection. This keeps the received signal, the rendered sky and the observation in sync.

[ScientificSummary](../src/components/ScientificSummary.vue) reads the active simulation at the cursor. [Selection and formatting](../src/observer/summaryReadings.ts) are independent of the model, graph and playback. [StudyFlyout](../src/components/StudyFlyout.vue), [StudyPlotActions](../src/components/StudyPlotActions.vue) and [StudyTransport](../src/components/StudyTransport.vue) share the Train and Recovery layout. Both studies retain their specialist editors, time windows and sampling rules.

The additional layout choices live in memory for this inspection. Existing private checkpoints still store their supported scientific settings, drafts, cursor and view. The new strip and graph presentation preferences do not change the checkpoint, scenario or share-file formats. A pause between rendered frames now holds the displayed instant so a capture and the next paint agree.

## Verification and scope

[Selection and units](../src/observer/summaryReadings.test.ts), [workspace capture](../src/observer/workspaceCapture.test.ts) and [browser journeys](../e2e/carbon-studies.spec.ts) cover measurement swaps, picker focus, scientific independence, and return paths. The [design system](design-system.md) describes compact layout checks.

[Carbon polish P2](carbon-polish.md) covers On Demand, private edits, direct study access and compact layout checks. Local verification does not publish this branch or change the [tester build](carbon-flight.md#verification-and-tester-deployment).
