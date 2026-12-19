# Gold C.4.5 — Physical device checks

[Gold C](gold-c.md#c4-responsive-layouts-and-physical-devices) · [Accessibility journeys](accessibility.md#journeys-and-expected-evidence) · [Candidate evidence](verification.md#read-the-evidence)

**Prepared in C.4.4. All hardware checks are pending.** Record what happens on the device. Browser automation and simulated screen sizes have separate results.

## Identify the build

1. Start with the [candidate recorded in Gold C](gold-c.md#c44-browser-and-device-preparation). Copy its full revision, artifact SHA-256 and base path from the matching verification report. Record the run ID. The root and `/Emberwane/` builds have different digests.
2. On the Mac, [serve the verified root copy](accessibility.md#device-follow-up-in-c4). The loopback address works only there. On another device use a separately approved, reachable build. For [GitHub Pages](verification.md#github-pages-testing), record the workflow run, deployment ID and deployed revision. Match the files to the reviewed **Pages** digest before starting. If the site still serves an earlier build, leave these checks pending.
3. Start each numbered task in a fresh test tab with the default Chicago observation. Keep that tab open throughout the task. Reloading discards the session. Use **Tools** for Flight editors and **More** for additional camera, playback and exit actions on small displays.

## Coverage

Run the essential tasks first on each available pairing. Record separate results for each browser, input method and display condition. The Mac's Safari 27.2 driver reported Remote Automation disabled during C.4.4. Keep the setting unchanged and test Safari by hand. One Mac can cover the desktop rows.

| Hardware                  | Browser        | Additional conditions                                                                            | Status  |
| ------------------------- | -------------- | ------------------------------------------------------------------------------------------------ | ------- |
| Apple silicon MacBook Air | Safari, Chrome | Built-in display and standard-density display if available, narrow window, trackpad and keyboard | Pending |
| Desktop                   | Firefox        | Narrow and wide windows, mouse or trackpad and keyboard                                          | Pending |
| iPhone                    | Safari         | Portrait, both landscape directions, cutout and home indicator                                   | Pending |
| iPad                      | Safari         | Full screen and constrained window, docked software keyboard, rotation mid-edit                  | Pending |
| Android phone             | Chrome         | Portrait and landscape, browser bars, system navigation area and software keyboard               | Pending |

## Essential tasks

1. **Watch, replay and return.** Watch the opening Geminid over Open Prairie about seven seconds in. Turn away and choose **Geminids activity → Watch again**. Expect the original framing and a replay at 1×. Pause, note UTC, then choose the featured **Inspect**. Expect Empirical at 08:01:27.462 UTC. **Back to observation** restores the paused sky. Visit **Explore → Watch Perseids** and choose **Leave example**. Confirm the original UTC, direction and pause state.
2. **Keep the meteor in view.** Choose **Explore → Inspect a Perseid**. Enable **Follow**, zoom the graph using **Zoom graph → Zoom in → Done**, then choose **Hide controls** (in More on compact screens). Rotate or resize in both directions. Check the meteor **before** restoring the controls. Tap the sky or press Escape. Expect the same graph range, Follow and 08:18:22.000 UTC. Try fullscreen and the browser's exit where offered. Check that the reference reading clears the camera controls and that the step buttons still work.
3. **Correct a draft.** Choose **Explore → Inspect a Geminid → Experiment → Physical**. Enter `6` for Efficiency, outside the 0–5% range. While editing, rotate or narrow the window. On touch devices keep the software keyboard open. Verify the draft, error, cursor, playback and exit remain reachable. Scroll if needed. Tap **Restore value** once. Expect 0.7% and focus back in the field. Close the keyboard and editor. Confirm the chart still reads 08:01:27.711 UTC.
4. **Suspend and return.** Note UTC and speed during 1× playback. Switch tabs for ten seconds and return. Repeat by locking and unlocking the device where available. Expect a redraw and playback from the last visible instant, without a ten-second jump. Repeat while paused with a draft from task 3. Verify the draft and cursor survive. Record a browser reload separately from a clock jump or a graphics interruption. If offered, try **Retry** before considering reload.
5. **Check the horizon.** Choose **Explore → Compare landscapes**. At 08:03:48.871 UTC, switch from Open Prairie to Mountain Valley and back. The reference result should change from Seen to Obscured and back to Seen at the same instant. In the Perseid example, switch between Empirical and Thermal peaks. Check that the head, marker and chart agree once each change has drawn. Record any visible lag and whether it persists while paused.

## Additional checks

- **Desktop.** Repeat [journeys A–G](accessibility.md#journeys-and-expected-evidence) with native 200% page zoom and increased system contrast. Check keyboard navigation with single-key shortcuts off. Restore the original settings afterward.
- **Touch.** Follow the [device checks](accessibility.md#device-follow-up-in-c4) with browser bars visible and retracted where possible. Pinch the sky, graph and surrounding interface separately. Expect camera FOV, graph span and page magnification respectively. Lift both fingers before dragging. Verify touch-only corrections in both orientations.
- **Study editors.** In **Follow a persistent train → Train settings → Wind**, enter `123` for East at 95 km. Change the window size or orientation and restore the value. Expect −15 m/s and +1:00. In a fresh **Explore a fireball → After flight → Study recovery** visit, select B and open **Stars**. Type `999999` in Catalog ID, rotate or resize, and choose **Find star**. Expect the draft to survive, B to stay selected and a no-match message. Confirm **Back to flight** works from each study.

## Record one result per check

Keep individual notes, screenshots and recordings private. Omit names, device identifiers, personal locations and unrelated screen content. Use this template in a private record. Summarize coverage, findings, open gaps and retests in the tracker.

| Field       | Record                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Build       | Date, revision, base path, artifact digest, run and deployment reference if hosted                                       |
| Environment | Device model, OS and browser versions, input, orientation, display scale, page zoom, contrast, keyboard and browser bars |
| Check       | Task and step, expected and observed result, impact, reproducibility                                                     |
| Outcome     | Pending, Pass, Fail or Blocked with reason                                                                               |
| Follow-up   | Issue, owner, corrective revision, retested build, date and return-path result                                           |

Leave unavailable hardware pending. Record unsupported actions separately and check the available alternative. A lost edit, inaccessible correction, trapped navigation or misleading reading blocks sign-off. Retest the failed step and the route back on the corrected build. Keep [newcomer research](newcomer-study.md) and release approval separate.
