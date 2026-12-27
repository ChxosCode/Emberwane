# Carbon II.D · Observation and scenario dialogs

The local Milestone 9 build combines the six-destination Carbon rail, the compact opening editor and **L · Linked Strip**. [Carbon II.C](carbon-studies.md) covers Flight, Train and Recovery. [Compose a night](scenario-composition.md) covers the underlying scenario rules.

## Try it

1. From **Explore**, choose **Winter’s Last Light**. Open **Scenario** and select **Through the veil**. The selected event changes while the held observation remains at the same instant.
2. Choose **Edit opening** and select **Last light** on the strip. Its atmospheric entry is +17.800 s from the original opening. The rehearsal shows the brightest received instant at +19.564 s. The opening remains at 08:01:20 UTC.
3. Choose **Camera**. Drag the preview or use its arrow keys. **Use preview camera** copies the rehearsal framing into the draft. **Copy live camera** brings in the held observation's framing.
4. **Attach** the strip, fold the editor and try another meteor. An attached strip makes room for the first field and its correction when space is tight. Folding restores the strip without changing its attachment. **Detach** returns it to its floating position. With single-key shortcuts on, **A** moves the strip, **T** shows or hides it and **K** folds or reopens the editor. Focused form fields retain native keyboard behavior.
5. Use the rail to go to **Library**, then **Opening**. An unfinished opening returns with its draft, preview camera and cursor, paused. Choose **Apply opening** to update the working sky. Saving the named version remains a separate action.

## Six destinations

| Destination | Purpose                                                                                                                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Explore     | Browse temporary examples by Watch, Investigate or Compare. Leave an example to restore the previous visit.                                                                                              |
| Library     | Open a saved sky or resume private work. Review the saved revision and included location before exporting. Save, replacement and conflict prompts retain their own confirmation and cancellation routes. |
| Observation | Stage the Start, Meteors and Sky & display sections together. A retained opening can be reviewed from both the sky title and Scenario. The explicit start action describes the replacement.              |
| Scenario    | Review the working composition, select a meteor, compare framing and visibility, save or share.                                                                                                          |
| Opening     | Edit Time, Camera or Meteor framing over a full-sky preview. The marker positions reflect the proposed opening.                                                                                          |
| Meteors     | Review the list and edit entry timing or location. Compare signed offsets from observation start and opening alongside resolved UTC.                                                                     |

Use the rail to park an observation form, opening edit or meteor placement during a workspace visit. Cancel abandons the current edit. Closing the last dialog ends the visit. [Carbon II.E](carbon-utilities.md) asks before a changed draft would be discarded. **Keep editing** returns to the interrupted action. A new observation invalidates parked work. Draft indicators, attachment and selection are UI state. They do not add fields to the existing scenario or private workspace formats. The existing autosave rules for eligible private drafts still apply. **Live sky** leaves the held dialogs and returns to the live composition navigator with the selected event when available.

## How the strip works

[LinkedTimeline](../src/components/LinkedTimeline.vue) gives each event a distinct focusable control keyed by its authored identity. Label order follows atmospheric entry. The [scale](../src/observer/linkedTimeline.ts) spans the opening and events, including entries before the opening. Each connector runs from the center of the corresponding control to its true entry time. Coincident events can share a tick and remain independently selectable. Narrow viewports can scroll through the strip.

The **3 s lead** shortcut on the card is separate from **Meteor → Frame for opening**, which uses the entered lead. Changing the field alone keeps the last opening time until you frame again. Parked edits preserve both values.

The slider seeks the rehearsal. It starts at the opening and cannot seek to an earlier event. Selecting an obscured or already-past peak still lets you identify the event and see why rehearsal cannot show it. Selecting a card leaves the original entry, opening rule and held sky unchanged. **Outside this frame** follows the preview camera and aspect at the received peak. Off-camera, faint and obstructed events retain their separate scientific meanings.

[Event frames](../src/observer/eventFrames.ts) request small, event-centered images of visible cards at peak received light. These are identification crops. **Preview** is the place to judge the creator's actual framing. The sampler reuses solved authored flights and the current renderer. It captures at most one pending image per draw before the visible frame is painted. Preview crops use separate lighting and atmospheric state and cannot select a lower device quality tier. The sampler starts no trajectory workers. It skips a pending or unavailable crop and keeps the labeled card usable. The cache belongs to the current sky visit and does not enter a save or download.

## Verification and handoff

[Dialog journeys](../e2e/carbon-dialogs.spec.ts), [authored meteor checks](../e2e/carbon-meteors.spec.ts), [exact frame comparisons](../e2e/carbon-thumbnail-replay.spec.ts) and [scale tests](../src/observer/linkedTimeline.test.ts) exercise state handoff, attachment, placement drafts, dense timing and the held sky. Preview tests compare the image before and after thumbnail generation, including a cloudy scene.

[Carbon II.E](carbon-utilities.md) completes the shared controls and records the verification workflow. Publishing to the tester site and merging into main remain separate decisions.
