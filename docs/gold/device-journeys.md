# Gold C.4.5 — Physical device checks

[Gold C](gold-c.md#c4-responsive-layouts-and-physical-devices) · [Accessibility journeys](accessibility.md#journeys-and-expected-evidence) · [Candidate evidence](verification.md#read-the-evidence)

**Remaining checks deferred · December 19, 2026.** See the [Gold deferral list](README.md#deferred-checks). The initial native Safari review used the Mac's screen, window controls, native menus, pointer and keyboard via desktop UI control. Keep [recorded results](#mac-safari-results) separate from the Playwright runs and from hands-on phone checks.

## Identify the build

1. Start with the [C.4.5 tester deployment](gold-c.md#c45-tester-update-and-deferral). Copy its full revision, artifact SHA-256 and base path from the matching verification report. Record the run ID. The root and `/Emberwane/` builds have different digests.
2. On the Mac, [serve the verified root copy](accessibility.md#device-follow-up-in-c4). The loopback address works only there. On another device use a separately approved, reachable build. For [GitHub Pages](verification.md#github-pages-testing), record the workflow run, deployment ID and deployed revision. Match the files to the reviewed **Pages** digest before starting. If the site serves a different build, identify it before testing and report its results separately.
3. Start each numbered task in a fresh test tab with the default Chicago observation. Keep that tab open throughout the task. Reloading discards the session. Use **Tools** for Flight editors and **More** for additional camera, playback and exit actions on small displays.

## Coverage

When testing resumes, run the essential tasks first on each available pairing. Record separate results for each browser, input method and display condition. Leave Safari Remote Automation, macOS contrast and keyboard preferences unchanged. In Safari use Option-Tab and Shift-Option-Tab when Tab skips buttons. One Mac can cover the desktop rows.

| Hardware                  | Browser     | Additional conditions                                                              | Status                                                                 |
| ------------------------- | ----------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Apple silicon MacBook Air | Safari 27.2 | Built-in Retina, 100% and 200%, wide, narrow, short, tab switch and fullscreen     | [Mac review recorded](#mac-safari-results) · remaining checks deferred |
| Apple silicon MacBook Air | Chrome      | Native desktop, trackpad and keyboard                                              | Deferred · browser unavailable                                         |
| Desktop                   | Firefox     | Native desktop in narrow and wide windows                                          | Deferred · browser unavailable                                         |
| iPhone                    | Safari      | Portrait, both landscape directions, cutout and home indicator                     | Deferred · untested                                                    |
| iPad                      | Safari      | Full screen and constrained window, docked software keyboard, rotation mid-edit    | Deferred · unavailable                                                 |
| Android phone             | Chrome      | Portrait and landscape, browser bars, system navigation area and software keyboard | Deferred · unavailable                                                 |

## iPhone first pass

Use the [tester site](https://chxoscode.github.io/Emberwane/) in a fresh Safari tab. The last verified [deployment](gold-c.md#c45-tester-update-and-deferral) is `8681112424`, revision `117b597`. It includes the Safari dialog fix. Check the [tracker](README.md) for any newer approved deployment and log the actual version tested. Record the iPhone model and iOS version. The Mac-only address cannot be reached from the phone.

1. Watch for the opening crossing. Use the featured replay in task 1 if you missed it. Check that each landscape direction leaves the controls clear of the cutout.
2. Follow task 3 with the software keyboard visible. Use `6` for Efficiency. For a separate Mass check use `0` if there is no minus key. Confirm **Restore value** works with one tap and stays reachable after a swipe.
3. Repeat the invalid edit. Switch tabs for ten seconds, then return. If convenient, repeat with a lock and unlock. Record both results separately. Check the paused draft and repeat with playback running as in task 4.
4. In compact Flight, open **More → Current view**, close it and confirm **Tools** and **Camera** are reachable. Finish tasks 2 and 5, then the touch and study checks. Note the exact step and orientation of any obstruction, lost selection, unexpected reload or jump in time. Leave unattempted steps pending.

## Essential tasks

1. **Watch, replay and return.** Watch the opening Geminid over Open Prairie about seven seconds in. Turn away and choose **Geminids activity → Watch again**. Expect the original framing and a replay at 1×. Check that the initial view returns to 349° azimuth, 45° altitude and 72° FOV. Pause, note UTC, then choose the featured **Inspect**. Reopen **Geminids activity** if the brief prompt has gone. Expect Empirical at 08:01:27.462 UTC. **Back to observation** restores the paused sky. Visit **Explore → Watch Perseids** and choose **Leave example**. Confirm the original UTC, direction and pause state.
2. **Keep the meteor in view.** Choose **Explore → Inspect a Perseid**. Enable **Follow**, zoom the graph using **Zoom graph → Zoom in → Done**, then choose **Hide controls** (in More on compact screens). Rotate or resize in both directions. Check the meteor **before** restoring the controls. Tap the sky or press Escape. Expect the same graph range, Follow and 08:18:22.000 UTC. Try fullscreen and the browser's exit where offered. Check that the reference reading clears the camera controls and that the step buttons still work.
3. **Correct a draft.** Choose **Explore → Inspect a Geminid → Experiment → Physical**. Enter `6` for Efficiency, outside the 0–5% range. While editing, rotate or narrow the window. On touch devices keep the software keyboard open. Verify the draft, error, cursor, playback and exit remain reachable. Scroll if needed. Tap **Restore value** once. Expect 0.7% and focus back in the field. Close the keyboard and editor. Confirm the chart still reads 08:01:27.711 UTC.
4. **Suspend and return.** Note UTC and speed during 1× playback. Switch tabs for ten seconds and return. Repeat by locking and unlocking the device where available. Expect a redraw and playback from the last visible instant, without a ten-second jump. Repeat while paused with a draft from task 3. Verify the draft and cursor survive. Record a browser reload separately from a clock jump or a graphics interruption. If offered, try **Retry** before considering reload.
5. **Check the horizon.** Choose **Explore → Compare landscapes**. At 08:03:48.871 UTC, switch from Open Prairie to Mountain Valley and back. The reference result should change from Seen to Obscured and back to Seen at the same instant. Leave the comparison through **Other exits** or **More**. In **Explore → Inspect a Perseid**, switch between Empirical at 08:18:22.000 UTC and Thermal at 08:18:22.207 UTC. Check that the head, marker and chart agree once each change has drawn. Record any visible lag and whether it persists while paused.

## Additional checks

- **Desktop.** Repeat [journeys A–G](accessibility.md#journeys-and-expected-evidence) with native 200% page zoom and increased system contrast. Check keyboard navigation with single-key shortcuts off. Restore the original settings afterward.
- **Touch.** Follow the [device checks](accessibility.md#device-follow-up-in-c4) with browser bars visible and retracted where possible. Pinch the sky, graph and surrounding interface separately. Expect camera FOV, graph span and page magnification respectively. Lift both fingers before dragging. Verify touch-only corrections in both orientations.
- **Study editors.** On wide screens the settings panel may already be open. In **Follow a persistent train → Train settings → Wind**, enter `123` for East at 95 km. Change the window size or orientation and restore the value. Expect −15 m/s and +1:00. In a fresh **Explore a fireball → After flight → Study recovery** visit, select B and open **Stars**. Type `999999` in Catalog ID, rotate or resize, and choose **Find star**. Expect the draft to survive, B to stay selected and a no-match message. Confirm **Back to flight** works from each study.

## Mac Safari results

The first pass used Safari 27.2 on macOS 27.2.1, Apple M5, built-in Liquid Retina display, and the verified local root from `e510c77`. Its [inventory](gold-c.md#c43-verification) differs from the hosted Pages inventory because the base paths differ. The full window, a side-by-side window and a quarter-screen window exercised both sides of the compact breakpoint. The browser zoom started and finished at 100%. No macOS display, accessibility or automation setting changed.

| Task                  | Observed result                                                                                                                                                                                                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Replay            | After a turn to 004°, Watch again restored 349° / 45° / 72° and 1×. Inspect opened at 08:01:27.462 UTC. Both the Flight return and leaving Watch Perseids restored the paused 08:01:28 observation. On the local fix the bright head appeared near center at 08:01:27, followed by Watch again and Inspect. |
| 2 · Hidden resize     | The tracked head remained visible with the controls hidden in wide and tall views. The 908 ms graph span, Follow and 08:18:22.000 UTC survived fullscreen and Escape. The 10 ms buttons stepped forward and back. The reference result cleared the camera row.                                              |
| 3 · Draft             | Efficiency 6 remained focused through a sheet and desktop change. Restore returned 0.7% in one action. The paused chart returned at 08:01:27.711 UTC.                                                                                                                                                       |
| 4 · Suspension        | After 13 seconds in a different tab, the invalid draft and cursor were intact. During a separate 14-second tab absence at 1×, the displayed time went from 08:01:20 to 08:01:21. The Mac was not locked.                                                                                                    |
| 5 · Terrain and peaks | At 08:03:48.871 UTC the comparison went Seen → Obscured → Seen. The Perseid marker aligned with the visible head at both expected peak times. The Thermal chart read 6,415 W.                                                                                                                               |
| Study editors         | Wind 123 survived a resize and restored to −15 m/s at +1:00. Observer B retained `999999` until Find star reported no match. Both studies returned to paused Flight.                                                                                                                                        |
| Magnification         | [A–G results](accessibility.md#native-safari-review) identified a reproducible issue after opening More. The [local retest](gold-c.md#c45-local-verification) passed. Repeat after any hosted update.                                                                                                       |

The standard-density display, physical trackpad gestures, OS lock, increased system contrast, phone rotation and software keyboard remain unverified. No iPhone result has been assumed from a narrow Mac window.

## Record one result per check

Keep individual notes, screenshots and recordings private. Omit names, device identifiers, personal locations and unrelated screen content. Use this template in a private record. Summarize coverage, findings, open gaps and retests in the tracker.

| Field       | Record                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Build       | Date, revision, base path, artifact digest, run and deployment reference if hosted                                       |
| Environment | Device model, OS and browser versions, input, orientation, display scale, page zoom, contrast, keyboard and browser bars |
| Check       | Task and step, expected and observed result, impact, reproducibility                                                     |
| Outcome     | Deferred, Pending, Pass, Fail or Blocked with reason                                                                     |
| Follow-up   | Issue, owner, corrective revision, retested build, date and return-path result                                           |

When testing resumes, keep unavailable hardware marked deferred. Record unsupported actions separately and check the available alternative. A lost edit, inaccessible correction, trapped navigation or misleading reading blocks sign-off. Retest the failed step and the route back on the corrected build. Keep [newcomer research](newcomer-study.md) and release approval separate.
