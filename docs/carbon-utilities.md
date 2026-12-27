# Carbon II.E · Shared controls

[Carbon observation](carbon-neutral.md) · [Scientific workspaces](carbon-studies.md) · [Observation and scenario dialogs](carbon-dialogs.md) · [Design system](design-system.md)

The approved design combines Quick Look’s independent reading, Reference’s inline feedback and Utility Shelf navigation. The shelf is for short visits to a tool. The six workspace destinations still own changes to the observation and its composition.

## Read a moment without stopping the sky

1. Start **Winter’s Last Light** in Explore. Choose **Capture current view** on a wide screen, **More → Current view** on a phone, or press **S** with the sky focused.
2. Compare the capture time with the live clock. The reading records the camera, the active shower and the selected object, when present. Expand **Observation details** for the site, atmosphere and presentation settings.
3. Open **Reading guide → Keyboard shortcuts**. The shortcut reference separates the active workspace from other editors. For example, **T** controls flight paths in the live sky and the Linked Strip in the opening editor.
4. Switch to **Camera**. Change altitude and switch back to **Current view**. The angle in the sky has changed. The original reading stays fixed until **Refresh**.
5. Close the reading to finish the visit. Opening it again takes a fresh sample. Reading history is confined to the current visit. It does not enter a scenario or private checkpoint.

When **Current view** floats over the sky, Tab skips controls it fully covers. Turning the device, folding panels or closing the reading makes exposed actions available again. Visible playback controls remain usable. Closing the reading returns focus to the launcher when available.

On roomy displays the reading can stay beside a second tool. When there is insufficient space, the tool temporarily covers it. Close the tool to return to the reading. On a phone find the shelf across the panel in portrait and down its side in landscape. A command appears only where the workspace can use it.

| Surface      | Time and actions                                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current view | The displayed capture time and measurements stay together. Refresh samples the active workspace without seeking. The heading reports the live playback state.           |
| Camera       | Holds the clock. Valid adjustments apply immediately. Turning releases tracking. Zoom preserves it. Camera direction and a Recovery observer’s gaze remain independent. |
| Help         | Leaves the clock alone. The active workspace determines the initial topic and guide. Changing sections or leaving Help cancels a pending download.                      |
| More         | Groups the existing navigation, playback, view and save actions available at the current screen size. Choosing a destination hands control to it.                       |

In Observation, **Camera → Reset view** restores the original framing without changing time. The opening editor has its own camera. Copying a framing into that editor changes a draft. **Apply opening** updates the working sky. Saving a scenario is a separate action.

## Feedback and unfinished work

The Linked Strip explains a result where the action occurred, even when the opening editor is folded. Try **Scenario → Edit opening → From start**, enter **10** seconds, fold the editor and select **First glint**. Its brightest received instant is 3.722 seconds before that opening. The selected card changes, and the preview stays put. **Through the veil** can still seek to its peak at 08:01:32.279 UTC.

Scientific reset and copy messages use the active flyout’s feedback area. In a short landscape Models editor, a calculation that needs attention temporarily uses the summary’s space. This keeps the selected model option and recovery actions reachable without shifting the projected meteor. A folded editor can still report a result without stealing focus or covering a chart. Field errors remain next to their inputs. The sky reserves a shared area for interruptions, work recovery and brief results. A routine success must never displace a retry action. There is no notification history.

Switching between workspace destinations parks compatible editing state. A parked cursor or a visit to a tab alone requires no confirmation. When an exit would discard a changed draft, **Keep editing** leaves the draft and applied sky available. An explicit **Cancel** abandons that editor’s changes. A separate draft in another editor still needs protection if the same action ends the whole visit. An existing save, conflict or experiment warning can require its own decision.

## Implementation boundaries

- [UtilityShelf](../src/components/UtilityShelf.vue) owns utility navigation, the native dialog, the camera hold and the lifetime of a reading. The reading moves into the native top layer when paired with a tool. Only the current inspector supplies its measurements.
- [CurrentView](../src/components/CurrentView.vue) presents a [string snapshot](../src/observer/readingSummary.ts). Directional cloud transmission is measured for the instant and direction of the request. The Cloud conditions editor owns a separate sample.
- [Carbon workspace state](../src/observer/carbonWorkspace.ts) distinguishes resumable form state from actual changes. The controllers that own each editor validate whether a parked draft can still be used. No simulation, save format, weather preset, or dependency changes are required.
- [Inline study feedback](../src/components/StudyFeedback.vue) and [sky status](../src/components/SkyStatus.vue) have separate owners. Interruptions that prevent observation retain their own [recovery controls](../src/components/SkyInterruption.vue), including when the main controls are hidden.

## Verification and review

The browser checks cover the [utility visit](../e2e/carbon-utilities.spec.ts), [draft exits](../e2e/carbon-guards.spec.ts), [cloud sampling](../e2e/carbon-weather.spec.ts), keyboard and touch journeys and guide recovery. The tester suite exercises a real working sky with **Opening → Library → Opening** in the [mounted Pages build](../e2e-pages/hosted.spec.ts). Check the restored cursor, selection, framing, live time and draft.

Run engineering and integration checks at the root. Verify the packaged app there before rebuilding for `/Emberwane/` and checking that distribution separately. The local tester checks do not publish. Integration into main, deployment and the deferred [Gold D](gold/gold-d.md) release checks remain separate decisions.

### Local verification record

The initial full Chromium run exercised 605 cases. It identified four failures. The Train instructions needed the distance and cloud explanation, the emission replay assertion matched unrelated held clocks, and the compact Thermal controls obscured a setting or moved the editor. The corrections preserve the checks for stable layout, meteor projection, focus, camera direction and exact replay.

All four passed in the subsequent standard 34-case run. The two runs together cover all 619 case IDs in the expanded development suite, including new draft, camera and weather regressions. This is cumulative coverage across revisions. The original run remains recorded with its four failures. Focused WebKit journeys also exercised returning to a captured reading across rotation. Emulated viewports do not establish physical phone or screen-reader qualification.
