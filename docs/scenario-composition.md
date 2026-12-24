# 9H · Compose and share a night

[Milestone 9](milestone-9.md#9h-scenario-composition-and-sharing-experience) · [Observation guide](guides/observation.md#compose-an-opening) · [Local library](scenario-storage.md#saving-and-opening-a-sky) · [Applied meteors](authored-meteors.md) · [Aurora](aurora-controls.md)

## Try Winter’s Last Light

Run `npm run dev`, open the local app and choose **Explore → Winter’s Last Light**. Give the sky about 22 seconds at 1×. The display is a creative aurora over an illustrative Mountain Valley at the Chicago example coordinates. The three applied Geminids use one original crossing and two independent copies.

| Event            | Entry from opening |   Mass | Schedule   |
| ---------------- | -----------------: | -----: | ---------- |
| First glint      |           +5.100 s | 100 mg | Fixed UTC  |
| Through the veil |          +10.800 s |   15 g | From start |
| Last light       |          +17.800 s |   1 kg | From start |

Choose **Explore → Scenario**. Select the third marker, then **Inspect** to examine the meteor. Return to the example sky, change the aurora and choose **Replay opening** to watch the same flights under the new conditions. Save to make an independent local version. **Leave example** returns to the original observation. The default startup still uses Open Prairie with the aurora off.

The [example definition](../src/observer/winterSky.ts) pins the original identity, timing, geographic entry points, experiment inputs, aurora and camera. Its solutions come from the ordinary Thermal worker. The camera stays free. The three entries above are the authored events. Ordinary generated meteors may appear too.

## Browse the working composition

Open **Sky → View all**. On desktop the selected item appears next to the list. In portrait, a sheet opens above playback. In short landscape it sits on the left. Choose **Opening details** on compact screens or **Overview** on desktop to see the configured opening and the link to Scenario. If the display says **Opening not set**, times are measured from the observation start.

In Winter’s Last Light, pause about twelve seconds in. Select **Through the veil**. The filled diamond marks its entry at +10.800 s. The upright line marks your current position. Resume playback. The cursor continues past **Last light** at +17.800 s while the selection stays on Through the veil. Choosing an item never seeks or aims the camera. Watch and Inspect have their own actions.

**Sky → View all** also lets you adjust live controls, including Aurora. Choose **Scenario** for the rendered preview and opening edits. Entering that workspace holds the observation.

## Choose the opening

**Scenario** is available beside Find during an astronomical observation, in **Explore** and under **More** on compact screens. Open **My scenarios** separately to manage the library. In Flight, Train and Recovery, **Save underlying sky** continues to use the return observation.

| Position          | What it controls                                                                  |
| ----------------- | --------------------------------------------------------------------------------- |
| Observation start | The anchor for relative times and the minute grid.                                |
| Opening           | The time, camera, vertical field of view, rate and autoplay received by a viewer. |
| Working position  | The creator's own cursor, camera and private studies. Resume opens paused.        |
| Preview position  | Temporary rehearsal time and framing. Closing the preview releases them.          |

1. Choose **Edit opening**. A new observation suggests the current UTC, visible view and speed with autoplay off. An existing scenario starts with its own opening rule.
2. Enter a **Fixed UTC** date and clock, or choose **From start** and enter signed seconds. Changing the rule preserves the resolved instant. Earlier openings use the existing temporary rewind boundary. Observation settings opened through Scenario offer **Keep scenario opening** when a rule exists. Starting that separate sky keeps the chosen rule by default. The ordinary settings route retains its original restart behavior.
3. For an event, **Frame for opening** aims along the visible luminous path and moves the proposed opening three seconds before first light at 1×. **Begin before a meteor** accepts another lead time. This copies the selected meteor’s rule once. Moving or removing the meteor later leaves the opening alone.
4. Drag or pinch in the preview, focus it and use arrows and plus or minus, or type the camera angles. **Use this view** copies temporary framing into the draft. **Use current view** and **Use current time** read the held observation. **Find aurora** aims at the strongest unobstructed patch found at the opening.
5. Try **Desktop**, **Portrait** and **Landscape**. **Current** uses the window’s aspect ratio. Use the slider to seek, **Preview peak** to see the brightest received moment of a later meteor, and the replay button to start again. Hide the controls for a larger view. Tap the sky or press Escape to reveal them. A phone in portrait can expand its sheet with the arrow or a vertical drag on that control.
6. **Apply opening** updates the working composition while leaving the live cursor and camera alone. **Cancel** drops the draft. Save explicitly to update the named version. A private autosave can keep an applied change before the named sky is updated. When resuming a different working sky, review the opening choice before replacing the named version.

**Reset view** restores the camera alone. **Replay opening** plays the working sky from the opening at its chosen speed, even for a paused opening. **Reopen** replaces the sky with the saved definition. **Resume work** reconstructs the separate checkpoint.

## Read the composition

Each marker indicates entry relative to the opening. Nearby markers share a picker. The chronological list includes events outside the current minute, hidden meteors and earlier events. Inspect remains available even when a meteor cannot be watched. **Details and actions** offers rename, duplicate and removal or restoration. **Manage** opens the full existing [meteor manager](authored-meteors.md#manage-and-share-in-9c5).

The [assessment](../src/observer/composition.ts) uses the actual site, terrain mask, luminous intervals, received peak, fragment peaks and sampled directions. Framing is an estimate of the luminous path inside a stationary perspective camera. Very narrow gaps, brief fragments and individual rays can differ from the sampled estimate. The preview omits interface markers and path guides. It shows the current device’s rendering, with its own motion preferences, landscape quality and environmental flashes.

- **Outside frame** can still mean a bright event behind the observer. Its light can reach the atmosphere and terrain.
- **Hidden by terrain**, **Below the horizon** and **No emitted light** describe different circumstances. Moving the camera alone cannot fix them.
- Low contrast uses the existing estimate for someone watching the path. It can differ from the fixed reference observer's result. The aurora warning checks the same solution with auroral light removed. Display tint alone leaves visibility estimates unchanged.
- Overlap, fast playback and poor framing are advisory. Above 1× all authored flights and generated numerical flights are suspended during playback. Pause or return to 1× to see them. A frame can contain a visible meteor even if it occurs before playback starts.

## Share a copy

Select **Share scenario** for a named sky or **My scenarios → More actions → Export saved sky**. The review reads the saved revision. To include unsaved edits, save them before sharing. Changing the public title leaves the saved name alone.

**Choose another location** edits the observer in the file. Enter signed latitude, signed longitude and elevation. Check **Preview shared sky** for the new horizon, timing and contrast. A nearby change can move a fireball outside a portrait frame. Moving overseas can put it below the horizon. Type a new camera, choose **Frame meteor**, or look around and select **Use this view**. **Use in file** returns to review with the proposed camera and a framing report. Editing the location again clears the review and resets the proposed framing.

**A different site cannot guarantee anonymity.** Anyone with the file can read the included coordinates. Check the public title, meteor names, recoverable source locations and explicit entry points. A creative aurora can retain an exact anchor at a previous observer site even while off. The optional exclusion removes the entire disabled creative configuration from the file. Moving the observer leaves all remaining anchors and meteors geographically fixed. The saved sky and workspace stay local and unchanged.

Choose **Download file**. A recipient can use **Explore → My scenarios → Open scenario file**, review the sky and open it without a local save. **Save a copy** establishes personal ownership. No account, upload or host is involved.

## Implementation and verification

- [Opening capture and replay](../src/observer/useObserver.ts) and the [library controller](../src/observer/useScenarioLibrary.ts) distinguish intentional opening changes from camera motion. The [store](../src/persistence/index.ts) checks the expected revision on both the ordinary update and explicit opening update.
- [Preview](../src/observer/scenarioPreview.ts) has its own clock and bounded worker coverage. [Opening preparation](../src/observer/scenarioActivation.ts) shares the presentation code and reuses matching authored solutions. Only one native canvas draws. A temporary landscape uses a reversible texture swap. Cancel, retry and teardown release borrowed state and temporary resources. The preview never installs a sky, takes a library session or writes a checkpoint.
- [Shared-copy preparation](../src/observer/sharedScenario.ts) derives the reviewed copy from the saved record with original compatibility stamps. The ordinary file encoder validates it again. Versions 1–3 remain readable. For the original atmosphere, omitting an inactive aurora restores format 2 for authored skies or 1 for plain ones. A [Phase B sky](scenario-storage.md#clear-sky-compatibility) always retains format 4 and its atmosphere revision, even if the creator leaves the aurora out of the file.

Run `npm test -- src/observer/composition.test.ts` for projections, opening rules, disclosure and replay. Run `npm run test:e2e -- e2e/scenario-composition.spec.ts --workers=1` for the integrated workflows. See [9H verification](milestone-9.md#9h-verification) for the browser coverage and limitations.
