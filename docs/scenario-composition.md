# 9H · Compose and share a night

[Milestone 9](milestone-9.md#9h-scenario-composition-and-sharing-experience) · [Current observation guide](guides/observation.md#save-your-view-or-frame-a-meteor) · [Local library](scenario-storage.md#saving-and-opening-a-sky) · [Applied meteors](authored-meteors.md) · [Aurora](aurora-controls.md)

**Historical milestone.** This walkthrough describes the 9H editor, retained for local research. See [R3](saved-observations.md) for the current opening, Library and sharing workflow.

## Try Winter’s Last Light

Run `npm run dev`, open the local app and choose **Explore → Winter’s Last Light**. Give the sky about 22 seconds at 1×. The display is a creative aurora over an illustrative Mountain Valley at the Chicago example coordinates. The three applied Geminids use one original crossing and two independent copies.

| Event            | Entry from opening |   Mass | Schedule   |
| ---------------- | -----------------: | -----: | ---------- |
| First glint      |           +5.100 s | 100 mg | Fixed UTC  |
| Through the veil |          +10.800 s |   15 g | From start |
| Last light       |          +17.800 s |   1 kg | From start |

Open **Scenario** and select **Last light** on the event timeline. Choose **Inspect** to examine the meteor. Return to the example sky, change the aurora and choose **Replay opening** to watch the same flights under the new conditions. Save to make an independent local version. **Leave example** returns to the original observation. The default startup still uses Open Prairie with the aurora off.

The [example definition](../src/observer/winterSky.ts) pins the original identity, timing, geographic entry points, experiment inputs, aurora and camera. Its solutions come from the ordinary Thermal worker. The camera stays free. The three entries above are the authored events. Ordinary generated meteors may appear too.

## Browse the working composition

Open **Sky → View all**. On desktop the selected item appears next to the list. In portrait, a sheet opens above playback. In short landscape it sits on the left. Choose **Opening details** on compact screens or **Overview** on desktop to see the configured opening and the link to Scenario. If the display says **Opening not set**, times are measured from the observation start.

In Winter’s Last Light, pause about twelve seconds in. Select **Through the veil**. The filled diamond marks its entry at +10.800 s. The upright line marks your current position. Resume playback. The cursor continues past **Last light** at +17.800 s while the selection stays on Through the veil. Choosing an item never seeks or aims the camera. Watch and Inspect have their own actions.

**Sky → View all** also lets you adjust live controls, including Aurora. Choose **Scenario** for a held view of the composition. The workspace rail connects Explore, Library, Observation, Scenario, Opening and Meteors. Switching workspaces keeps playback held. Use the rail to return to an unfinished settings or opening draft during the same visit. Closing the workspace ends the visit to the editors.

**Observation** starts with the shower, UTC and site. **Meteors** inside this form configures the generated shower and visibility switches. **Sky & display** includes the landscape and sky conditions. Open **Preview details** to check viewing limitations. **Restart observation** starts a separate sky at 1×. If an opening exists, **Keep scenario opening** carries the chosen rule and camera to the new sky. The named original stays in the library.

## Choose the opening

**Scenario** is available beside Find during an astronomical observation, in **Explore** and under **More** on compact screens. Use **Library** or **Explore → My scenarios** for named skies and private work. In Flight, Train and Recovery, **Save underlying sky** uses the return observation.

| Position          | What it controls                                                                  |
| ----------------- | --------------------------------------------------------------------------------- |
| Observation start | The anchor for relative times and the minute grid.                                |
| Opening           | The time, camera, vertical field of view, rate and autoplay received by a viewer. |
| Working position  | The creator's own cursor, camera and private studies. Resume opens paused.        |
| Preview position  | Temporary rehearsal time and framing. Closing the preview releases them.          |

1. Choose **Opening** on the rail or **Edit opening** in Scenario. A new observation suggests the current UTC, camera and speed, with autoplay off. Existing scenarios use their opening rule.
2. In **Time**, enter **Fixed UTC** or signed seconds **From start**. Changing the rule preserves a valid instant. **Copy live time** takes the held observation’s time. Set the opening speed and autoplay separately.
3. In **Camera**, type the angles and vertical field of view or choose **Copy live camera**. **Find aurora** aims at a strong unobstructed patch at opening time.
4. In **Meteor**, choose an authored meteor and a lead time, then **Frame for opening**. This frames the luminous path at 1× and copies the meteor’s time rule once. The card shortcut **Frame for opening · 3 s lead** starts three seconds before first light. In the editor you can use zero or a positive lead with up to three decimal places. Changing the lead requires framing again. **Lead not applied** shows which time Apply will keep. Later scheduling changes leave the opening alone.
5. Try **Desktop**, **Portrait** and **Landscape**. **Current** uses the window’s aspect ratio. Drag or pinch the preview. On the focused sky, arrow keys turn, plus and minus zoom, and Space plays or pauses. **Use preview camera** copies that framing into the opening draft. **Replay preview** returns to the proposed time and camera and starts playback.
6. **Apply opening** updates the working composition and leaves the live cursor and camera alone. **Cancel** drops the draft. Save explicitly to update a named version. A private autosave can contain a different working opening.

**Reset view** restores the camera alone. **Replay opening** plays the current composition at its opening speed, even for a paused opening. **Reopen** loads the saved definition. **Resume** reconstructs the private checkpoint and pauses there.

## Read the composition

The **Linked Strip** connects each meteor’s name to its atmospheric entry on the time axis. Names have room to read even where entry ticks coincide. Scroll the strip to find more events. The times are measured from the opening. A negative offset marks an earlier entry. For example, moving the opening to +8 s makes the +10.800 s entry of Through the veil read +2.800 s. It still enters at 08:01:30.800 UTC.

- In **Scenario**, selecting a meteor changes the card and keeps the time and camera fixed. Switch between the selected card and the full list with **All** and **Selected only**. Use **Watch** or **Inspect** to leave the overview for a meteor. A hidden meteor remains inspectable.
- In **Opening preview** and **Edit opening**, selecting a meteor on the timeline seeks the brightest received instant when it is available at or after the opening. **Preview peak** does the same from its card. Neither action aims the camera. **Outside this frame** describes the received peak in the current preview camera and aspect. Try turning the camera or changing the preview shape. The strip’s label still shows entry. Scrub the preview slider to compare nearby instants.
- In **Meteors** on the rail, select an event to reach its card. **Edit → Timing** sets **Fixed UTC** or **From start**. **Entry preview** compares the UTC and both offsets. Expand **Visibility and location** for first light, peak emission and the brightest received instant. **Manage** in Scenario opens the same [meteor manager](authored-meteors.md#manage-and-share-in-9c5).
- With shortcuts enabled outside form fields, **A** attaches or detaches the visible timeline, **T** toggles it and **K** folds or reopens the panel. The timeline stays usable when the panel folds. Use **Hide preview controls** for an unobstructed view. Tap the sky or press Escape to show controls again.

The [assessment](../src/observer/composition.ts) uses the actual site, terrain mask, luminous intervals, received peak, fragment peaks and sampled directions. Framing is an estimate of the luminous path inside a stationary perspective camera. Very narrow gaps, brief fragments and individual rays can differ from the sampled estimate. The preview omits interface markers and path guides. It shows the current device’s rendering, with its own motion preferences, landscape quality and environmental flashes.

- **Outside frame** can still mean a bright event behind the observer. Its light can reach the atmosphere and terrain.
- **Hidden by terrain**, **Below the horizon** and **No emitted light** describe different circumstances. Moving the camera alone cannot fix them.
- Low contrast uses the existing estimate for someone watching the path. It can differ from the fixed reference observer's result. The aurora warning checks the same solution with auroral light removed. Display tint alone leaves visibility estimates unchanged.
- Overlap, fast playback and poor framing are advisory. Above 1× all authored flights and generated numerical flights are suspended during playback. Pause or return to 1× to see them. A frame can contain a visible meteor even if it occurs before playback starts.

## Share a copy

Select **Share saved sky** in Scenario for a named sky or choose **Share** beside its entry in **Library**. Back or Cancel restores the selection, scroll position and focus in the initiating view. The review reads the saved revision. To include unsaved edits, save them before sharing. Changing the public title leaves the saved name alone.

**Choose another location** edits the observer in the file. Enter signed latitude, signed longitude and elevation. Check **Preview** for the new horizon, timing and contrast. A nearby change can move a fireball outside a portrait frame. Moving overseas can put it below the horizon. Type a new camera, choose **Frame meteor**, or look around and select **Use preview camera**. **Use in file** returns to review with the proposed camera and a framing report. Editing the location again clears the review and resets the proposed framing.

**A different site cannot guarantee anonymity.** Anyone with the file can read the included coordinates. Choose **Review** beside **Exact coordinates** to check the proposed site. Check the public title, meteor names, recoverable source locations and explicit entry points. A creative aurora can retain an exact anchor at a previous observer site even while off. The optional exclusion removes the entire disabled creative configuration from the file. Moving the observer leaves all remaining anchors and meteors geographically fixed. The saved sky and workspace stay local and unchanged.

Choose **Download file**. A recipient can use **Explore → My scenarios → Open scenario file**, review the sky and open it without a local save. **Save a copy** establishes personal ownership. No account, upload or host is involved.

## Implementation and verification

- [Timeline layout](../src/observer/linkedTimeline.ts) maps chronological cards to entry times. [LinkedTimeline](../src/components/LinkedTimeline.vue) shares selection and placement across the scientific event views. The preview cursor can move independently of the schedule.
- [Opening capture and replay](../src/observer/useObserver.ts) and the [library controller](../src/observer/useScenarioLibrary.ts) distinguish intentional opening changes from camera motion. The [store](../src/persistence/index.ts) checks the expected revision on both the ordinary update and explicit opening update.
- [Preview](../src/observer/scenarioPreview.ts) has its own clock and bounded worker coverage. [Opening preparation](../src/observer/scenarioActivation.ts) shares the presentation code and reuses matching authored solutions. Only one native canvas draws. A temporary landscape uses a reversible texture swap. Cancel, retry and teardown release borrowed state and temporary resources. The preview never installs a sky, takes a library session or writes a checkpoint.
- [Shared-copy preparation](../src/observer/sharedScenario.ts) derives the reviewed copy from the saved record with original compatibility stamps. The ordinary file encoder validates it again. Versions 1–3 remain readable. For the original atmosphere, omitting an inactive aurora restores format 2 for authored skies or 1 for plain ones. A [Phase B sky](scenario-storage.md#clear-sky-compatibility) always retains format 4 and its atmosphere revision, even if the creator leaves the aurora out of the file.

Run `npm test -- src/observer/composition.test.ts` for projections, opening rules, disclosure and replay. Run `npm run test:e2e -- e2e/scenario-composition.spec.ts --workers=1` for the integrated workflows. See [9H verification](milestone-9.md#9h-verification) for the browser coverage and limitations.
